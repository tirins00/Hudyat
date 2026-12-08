import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getHeadcountFirestore } from '../firebase/headcountClient.js';
import { NODE_TYPES } from '../types/models.js';

export const SOS_FALLBACK_ZONES = Object.freeze([
  { nodeId: 'restroom', label: 'Restroom' },
  { nodeId: 'canteen', label: 'Canteen' },
  { nodeId: 'library', label: 'Library' },
  { nodeId: 'other', label: 'Hallway / Other' },
]);

const SOS_ZONE_TYPE_ORDER = Object.freeze({
  [NODE_TYPES.ROOM]: 0,
  [NODE_TYPES.CORRIDOR]: 1,
  [NODE_TYPES.STAIR]: 2,
  [NODE_TYPES.EXIT]: 3,
  [NODE_TYPES.COMMON]: 4,
});

/**
 * Builds the SOS "Current / Last known zone" dropdown options dynamically from
 * campus `mapNodes` (excluding assembly areas and lifts, formatted with
 * building and floor labels like `NGE 301 (NGE · F3)`), with general fallback
 * zones appended at the bottom and deduplicated.
 */
export function buildSosZoneOptions(mapNodes = []) {
  const mapped = [];
  const seenIds = new Set();
  const seenBaseLabels = new Set();

  if (Array.isArray(mapNodes)) {
    const eligible = mapNodes
      .filter(
        (node) =>
          node?.id &&
          node.type !== NODE_TYPES.ASSEMBLY &&
          node.type !== NODE_TYPES.LIFT,
      )
      .sort((a, b) => {
        const typeDiff =
          (SOS_ZONE_TYPE_ORDER[a.type] ?? 99) -
          (SOS_ZONE_TYPE_ORDER[b.type] ?? 99);
        if (typeDiff !== 0) return typeDiff;

        const bldgA = String(a.buildingId || '').trim().toUpperCase();
        const bldgB = String(b.buildingId || '').trim().toUpperCase();
        const bldgDiff = bldgA.localeCompare(bldgB);
        if (bldgDiff !== 0) return bldgDiff;

        const floorDiff = Number(a.floor ?? 0) - Number(b.floor ?? 0);
        if (floorDiff !== 0) return floorDiff;

        return String(a.label || a.id).localeCompare(String(b.label || b.id));
      });

    for (const node of eligible) {
      const nodeId = String(node.id).trim();
      if (!nodeId || seenIds.has(nodeId.toLowerCase())) {
        continue;
      }
      const baseLabel = String(node.label || nodeId).trim();
      const bldg = String(node.buildingId || '').trim().toUpperCase();
      const floorNum = Number(node.floor);
      const floorTag = Number.isFinite(floorNum) ? `F${floorNum}` : '';
      const meta = [bldg, floorTag].filter(Boolean).join(' · ');
      const label = meta ? `${baseLabel} (${meta})` : baseLabel;

      seenIds.add(nodeId.toLowerCase());
      seenBaseLabels.add(baseLabel.toLowerCase());
      mapped.push({ nodeId, label });
    }
  }

  for (const fallback of SOS_FALLBACK_ZONES) {
    if (
      seenIds.has(fallback.nodeId.toLowerCase()) ||
      seenBaseLabels.has(fallback.label.toLowerCase())
    ) {
      continue;
    }
    mapped.push(fallback);
  }

  return mapped;
}

export const SOS_PRESETS = Object.freeze([
  {
    id: 'injured',
    label: 'Injured / Need medical help',
    shortText: 'I am hurt',
  },
  {
    id: 'trapped',
    label: 'Trapped / Cannot exit',
    shortText: 'I am trapped',
  },
  {
    id: 'blocked-exit',
    label: 'Blocked exit / Hazard',
    shortText: 'I cannot find the exit',
  },
  {
    id: 'helping',
    label: 'Need assistance',
    shortText: 'I am helping someone',
  },
]);

const STATUS_PRIORITY = Object.freeze({
  active: 0,
  open: 0,
  acknowledged: 1,
  resolved: 2,
});

function timestampMillis(ts) {
  if (!ts) return 0;
  return typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
}

/**
 * Orders SOS alerts so `active`/`open` alerts appear first, followed by
 * `acknowledged`, then `resolved` (and newest first within the same status).
 */
export function sortSosAlerts(alerts) {
  return [...alerts].sort((a, b) => {
    const rankA = STATUS_PRIORITY[a?.status] ?? 0;
    const rankB = STATUS_PRIORITY[b?.status] ?? 0;
    const statusDiff = rankA - rankB;
    if (statusDiff !== 0) return statusDiff;
    return timestampMillis(b?.createdAt) - timestampMillis(a?.createdAt);
  });
}

/**
 * Returns the highest-priority unresolved SOS alert (`status !== 'resolved'`,
 * e.g., `active`, `open`, or `acknowledged`), or `null` if all are resolved.
 */
export function findUnresolvedSos(sosList = []) {
  if (!Array.isArray(sosList) || sosList.length === 0) {
    return null;
  }
  const unresolved = sosList.filter(
    (sos) => sos && String(sos.status || '').toLowerCase() !== 'resolved',
  );
  if (unresolved.length === 0) {
    return null;
  }
  return sortSosAlerts(unresolved)[0] ?? null;
}

/**
 * Pure helper returning `true` when any SOS alert in `sosList` is still
 * unresolved (`status !== 'resolved'`).
 */
export function hasUnresolvedSos(sosList = []) {
  return Boolean(findUnresolvedSos(sosList));
}

/**
 * Creates an in-memory SOS store for unit tests and interactive Demo Mode.
 */
export function createMemorySosStore(initial = []) {
  const items = new Map();
  for (const s of initial) {
    items.set(s.id, s);
  }

  const listeners = new Map();

  const listForDrill = (drillId) =>
    sortSosAlerts(
      Array.from(items.values()).filter((item) => item.drillId === drillId),
    );

  const notifyDrill = (drillId) => {
    const subs = listeners.get(drillId);
    if (!subs) return;
    const snapshot = listForDrill(drillId);
    for (const cb of subs) {
      cb(snapshot);
    }
  };

  return {
    async create(sos) {
      items.set(sos.id, sos);
      notifyDrill(sos.drillId);
    },

    async acknowledge(drillId, sosId, responderUid, at) {
      const existing = items.get(sosId);
      if (!existing || existing.drillId !== drillId) {
        throw new Error(`SOS alert "${sosId}" not found.`);
      }
      if (existing.status === 'resolved') {
        throw new Error('Cannot acknowledge an already resolved SOS alert.');
      }
      items.set(sosId, {
        ...existing,
        status: 'acknowledged',
        acknowledgedBy: responderUid,
        acknowledgedAt: at,
      });
      notifyDrill(drillId);
    },

    async resolve(drillId, sosId, responderUid, at) {
      const existing = items.get(sosId);
      if (!existing || existing.drillId !== drillId) {
        throw new Error(`SOS alert "${sosId}" not found.`);
      }
      items.set(sosId, {
        ...existing,
        status: 'resolved',
        resolvedBy: responderUid,
        resolvedAt: at,
      });
      notifyDrill(drillId);
    },

    subscribe(drillId, callback, _onError, filterUid) {
      let subs = listeners.get(drillId);
      if (!subs) {
        subs = new Set();
        listeners.set(drillId, subs);
      }
      const wrapped = (alerts) => {
        callback(
          filterUid ? alerts.filter((a) => a.uid === filterUid) : alerts,
        );
      };
      subs.add(wrapped);
      wrapped(listForDrill(drillId));

      return () => {
        subs?.delete(wrapped);
      };
    },

    getAll(drillId) {
      return drillId
        ? listForDrill(drillId)
        : sortSosAlerts(Array.from(items.values()));
    },

    clear(drillId) {
      if (!drillId) {
        const affected = new Set(Array.from(items.values()).map((i) => i.drillId));
        items.clear();
        for (const d of affected) notifyDrill(d);
        return;
      }
      for (const [id, item] of items.entries()) {
        if (item.drillId === drillId) {
          items.delete(id);
        }
      }
      notifyDrill(drillId);
    },
  };
}

/**
 * Shared Demo Mode SOS store so SOS alerts sent from Check-In / SOS Sheet appear
 * immediately on the Coordinator's Headcount Board.
 */
export const demoSosStore = createMemorySosStore();

/**
 * Creates a Firestore-backed SOS store targeting `drills/{drillId}/sos`.
 */
export function createFirestoreSosStore(db) {
  return {
    async create(sos) {
      const ref = doc(db, 'drills', sos.drillId, 'sos', sos.id);
      await setDoc(ref, sos);
    },

    async acknowledge(drillId, sosId, responderUid, at) {
      const ref = doc(db, 'drills', drillId, 'sos', sosId);
      await updateDoc(ref, {
        status: 'acknowledged',
        acknowledgedBy: responderUid,
        acknowledgedAt: at,
      });
    },

    async resolve(drillId, sosId, responderUid, at) {
      const ref = doc(db, 'drills', drillId, 'sos', sosId);
      await updateDoc(ref, {
        status: 'resolved',
        resolvedBy: responderUid,
        resolvedAt: at,
      });
    },

    subscribe(drillId, callback, onError, filterUid) {
      const colRef = collection(db, 'drills', drillId, 'sos');
      const q = filterUid
        ? query(colRef, where('uid', '==', filterUid))
        : query(colRef);
      return onSnapshot(
        q,
        (snap) => {
          const alerts = snap.docs.map((d) => ({
            ...d.data(),
            id: d.id,
          }));
          callback(sortSosAlerts(alerts));
        },
        (err) => {
          onError?.(err);
        },
      );
    },
  };
}

function resolveStore(options) {
  if (options?.store) return options.store;
  if (options?.useDemoMode) return demoSosStore;
  const db = getHeadcountFirestore();
  return db ? createFirestoreSosStore(db) : demoSosStore;
}

function createSosId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sos-${crypto.randomUUID()}`;
  }
  return `sos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Resolves the effective drill ID for student SOS submission.
 * Priority in live mode:
 * 1. Explicit `?drillId=` query parameter (or manual override when demo controls enabled)
 * 2. Live active drill discovered from `DrillService.subscribeToDrills`
 * 3. `campuses/{campusId}.activeDrillId` fallback if populated
 * Never falls back to a hardcoded `'active-drill'` string.
 */
export function resolveSosDrillSelection({
  queryDrillId = '',
  manualDrillId = '',
  activeDrill = null,
  campusActiveDrillId = null,
  useDemoMode = false,
  demoDrillId = 'demo-drill-2026-12-03',
} = {}) {
  const trimmedManual =
    typeof manualDrillId === 'string' ? manualDrillId.trim() : '';

  if (useDemoMode) {
    return {
      effectiveDrillId:
        trimmedManual || String(demoDrillId || 'demo-drill-2026-12-03').trim(),
      source: 'demo',
      hasActiveDrill: true,
    };
  }

  if (trimmedManual) {
    return {
      effectiveDrillId: trimmedManual,
      source: 'manual',
      hasActiveDrill: true,
    };
  }

  const trimmedQuery =
    typeof queryDrillId === 'string' ? queryDrillId.trim() : '';
  if (trimmedQuery) {
    return {
      effectiveDrillId: trimmedQuery,
      source: 'query',
      hasActiveDrill: true,
    };
  }

  const discoveredId =
    typeof activeDrill?.id === 'string' ? activeDrill.id.trim() : '';
  if (discoveredId) {
    return {
      effectiveDrillId: discoveredId,
      source: 'active-drill',
      hasActiveDrill: true,
    };
  }

  const fallbackCampusId =
    typeof campusActiveDrillId === 'string' ? campusActiveDrillId.trim() : '';
  if (fallbackCampusId) {
    return {
      effectiveDrillId: fallbackCampusId,
      source: 'campus-doc',
      hasActiveDrill: true,
    };
  }

  return {
    effectiveDrillId: '',
    source: 'none',
    hasActiveDrill: false,
  };
}

/**
 * Sends a student SOS alert with a required preset or custom message and indoor zone ID.
 */
export async function sendSos(input, options) {
  const trimmedMessage = input.message.trim();
  if (!trimmedMessage) {
    throw new Error('Please select an SOS message before sending.');
  }
  if (!input.drillId.trim()) {
    throw new Error('A drill ID is required to send an SOS.');
  }
  if (!input.uid.trim()) {
    throw new Error('A user ID is required to send an SOS.');
  }

  const trimmedNote = input.note?.trim();
  const createdAt = (options?.now ?? (() => Timestamp.now()))();
  const id = (options?.generateId ?? createSosId)();

  const sos = {
    id,
    drillId: input.drillId.trim(),
    uid: input.uid.trim(),
    nodeId: input.nodeId.trim() || 'unknown',
    ...(input.zoneLabel ? { zoneLabel: input.zoneLabel } : {}),
    ...(input.buildingId ? { buildingId: input.buildingId } : {}),
    ...(input.floor !== undefined ? { floor: input.floor } : {}),
    message: trimmedMessage,
    ...(trimmedNote ? { note: trimmedNote } : {}),
    status: 'active',
    createdAt,
    acknowledgedAt: null,
    resolvedAt: null,
  };

  const store = resolveStore(options);
  await store.create(sos);
  return sos;
}

/**
 * Marks an SOS alert as acknowledged by a coordinator or assigned teacher.
 */
export async function acknowledgeSos(drillId, sosId, responderUid, options) {
  if (!responderUid.trim()) {
    throw new Error('Responder UID is required to acknowledge an SOS.');
  }
  const at = (options?.now ?? (() => Timestamp.now()))();
  const store = resolveStore(options);
  await store.acknowledge(drillId, sosId, responderUid.trim(), at);
}

/**
 * Marks an SOS alert as resolved by a coordinator or responder.
 */
export async function resolveSos(drillId, sosId, responderUid, options) {
  if (!responderUid.trim()) {
    throw new Error('Responder UID is required to resolve an SOS.');
  }
  const at = (options?.now ?? (() => Timestamp.now()))();
  const store = resolveStore(options);
  await store.resolve(drillId, sosId, responderUid.trim(), at);
}

/**
 * Subscribes to `drills/{drillId}/sos` (or the Demo Mode store when Firebase is unconfigured).
 * Falls back to Demo Mode if Firestore subscription fails (e.g., locked rules).
 */
export function subscribeToSosAlerts(drillId, callback, options) {
  if (options?.store) {
    return options.store.subscribe(
      drillId,
      callback,
      options.onError,
      options.uid,
    );
  }
  if (options?.useDemoMode) {
    return demoSosStore.subscribe(
      drillId,
      callback,
      options.onError,
      options.uid,
    );
  }

  const db = getHeadcountFirestore();
  if (!db) {
    return demoSosStore.subscribe(
      drillId,
      callback,
      options?.onError,
      options?.uid,
    );
  }

  let activeUnsub = null;
  let fallbackUnsub = null;
  const firestoreStore = createFirestoreSosStore(db);

  activeUnsub = firestoreStore.subscribe(
    drillId,
    callback,
    (err) => {
      options?.onError?.(err);
      if (!fallbackUnsub) {
        fallbackUnsub = demoSosStore.subscribe(
          drillId,
          callback,
          undefined,
          options?.uid,
        );
      }
    },
    options?.uid,
  );

  return () => {
    activeUnsub?.();
    fallbackUnsub?.();
  };
}

/**
 * Subscribes to `drills/{drillId}/sos` for a single student and reports
 * real-time unresolved SOS state (`{ hasUnresolved, activeSos, alerts }`).
 * Automatically lifts when a coordinator or marshal resolves the SOS.
 */
export function subscribeStudentActiveSos(
  drillId,
  studentUid,
  callback,
  options = {},
) {
  const normalizedDrillId = String(drillId || '').trim();
  const normalizedUid = String(studentUid || '').trim();

  if (!normalizedDrillId || !normalizedUid || typeof callback !== 'function') {
    callback?.({ hasUnresolved: false, activeSos: null, alerts: [] });
    return () => {};
  }

  return subscribeToSosAlerts(
    normalizedDrillId,
    (alerts) => {
      const list = Array.isArray(alerts) ? alerts : [];
      const activeSos = findUnresolvedSos(list);
      callback({
        hasUnresolved: Boolean(activeSos),
        activeSos,
        alerts: list,
      });
    },
    {
      ...options,
      uid: normalizedUid,
    },
  );
}
