import {
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  updateDoc,
} from 'firebase/firestore';

export const NO_ACTIVE_DRILL_ERROR =
  'No active drill — headcount actions are disabled.';

/**
 * Enforces that a check-in mutation targets a real, active drill ID
 * (rejecting empty IDs, the placeholder `'active-drill'`, and ended drills).
 *
 * @param {string | null | undefined} drillId
 * @param {{ phase?: string, status?: string } | null | undefined} [drill]
 */
export function assertValidActiveDrillId(drillId, drill = null) {
  const normalized = String(drillId ?? '').trim();
  if (!normalized || normalized === 'active-drill') {
    throw new Error(NO_ACTIVE_DRILL_ERROR);
  }
  if (drill) {
    const phase = String(drill.phase ?? '').trim().toLowerCase();
    const status = String(drill.status ?? '').trim().toLowerCase();
    if (phase === 'ended' || status === 'ended') {
      throw new Error(NO_ACTIVE_DRILL_ERROR);
    }
  }
  return normalized;
}

/**
 * Firestore-backed CheckInStore using `drills/{drillId}/checkIns/{studentUid}`
 * with transaction-guarded create-if-absent to guarantee at most one check-in per student.
 */
export function createFirestoreCheckInStore(db, drillId) {
  const refFor = (studentUid) => {
    const validDrillId = assertValidActiveDrillId(drillId);
    return doc(db, 'drills', validDrillId, 'checkIns', studentUid);
  };

  return {
    async getCheckIn(studentUid) {
      const normalized = String(drillId ?? '').trim();
      if (!normalized || normalized === 'active-drill') return null;
      const snap = await getDoc(refFor(studentUid));
      if (!snap.exists()) return null;
      return { ...snap.data(), studentUid: snap.id };
    },

    async createIfAbsent(checkIn) {
      const ref = refFor(checkIn.studentUid);
      return runTransaction(db, async (tx) => {
        const existingSnap = await tx.get(ref);
        if (existingSnap.exists()) {
          const existing = {
            ...existingSnap.data(),
            studentUid: existingSnap.id,
          };
          return { checkIn: existing, created: false };
        }
        tx.set(ref, checkIn);
        return { checkIn, created: true };
      });
    },

    async setVerifiedBy(studentUid, verifiedBy) {
      await updateDoc(refFor(studentUid), {
        verifiedBy,
        checkedInBy: verifiedBy,
      });
    },

    async deleteCheckIn(studentUid) {
      await deleteDoc(refFor(studentUid));
    },
  };
}

/**
 * In-memory CheckInStore for unit tests and interactive Demo Mode.
 */
export function createMemoryCheckInStore(initial = [], callbacks) {
  const map = new Map();
  for (const c of initial) {
    map.set(c.studentUid, c);
  }

  const notify = () => {
    callbacks?.onChange?.(Array.from(map.values()));
  };

  return {
    async getCheckIn(studentUid) {
      return map.get(studentUid) ?? null;
    },

    async createIfAbsent(checkIn) {
      const existing = map.get(checkIn.studentUid);
      if (existing) {
        return { checkIn: existing, created: false };
      }
      map.set(checkIn.studentUid, checkIn);
      notify();
      return { checkIn, created: true };
    },

    async setVerifiedBy(studentUid, verifiedBy) {
      const existing = map.get(studentUid);
      if (!existing) return;
      map.set(studentUid, { ...existing, verifiedBy });
      notify();
    },

    async deleteCheckIn(studentUid) {
      if (map.delete(studentUid)) {
        notify();
      }
    },
  };
}

/**
 * Manages student QR check-ins (UC-5.1) and teacher/peer assisted check-ins (UC-5.2).
 *
 * - Document ID is `studentUid` so each student has at most one check-in per drill.
 * - Duplicate check-ins are ignored and the original timestamp is preserved.
 * - QR and teacher check-ins are immediately verified; peer check-ins remain Pending
 *   (`verifiedBy: null`) until confirmed or rejected by a teacher.
 */
export class CheckInService {
  constructor(options) {
    this.drillId = options.drillId;
    this.drill = options.drill ?? null;
    this.actorUid = options.actorUid;
    this.qrCodeParser = options.qrCodeParser;
    this.store = options.store;
    this.defaultAssemblyNodeId = options.defaultAssemblyNodeId ?? '';
    this.now = options.now ?? (() => Timestamp.now());
    this.onDuplicate = options.onDuplicate;
  }

  /**
   * Ensures a valid, active drill exists before mutating any check-in document.
   */
  assertActiveDrill() {
    return assertValidActiveDrillId(this.drillId, this.drill);
  }

  /**
   * UC-5.1: Scans and validates an assembly QR code, then records a verified QR check-in.
   * Accepts any valid assembly area on campus (even if different from assigned area).
   */
  async checkInQr(code, studentUid = this.actorUid) {
    const validDrillId = this.assertActiveDrill();
    const nodeRef = this.qrCodeParser.parseAssembly(code);
    const checkIn = {
      studentUid,
      drillId: validDrillId,
      method: 'qr',
      assemblyNodeId: nodeRef.nodeId,
      checkedInBy: studentUid,
      byUid: studentUid,
      verifiedBy: null,
      checkedInAt: this.now(),
    };

    const result = await this.store.createIfAbsent(checkIn);
    if (!result.created) {
      this.onDuplicate?.(result.checkIn);
    }
    return result.checkIn;
  }

  /**
   * Camera-broken fallback: validates a printed assembly code against campus assembly nodes
   * and records an idempotent verified check-in with `method: 'manual_code'`.
   */
  async checkInManualCode(code, studentUid = this.actorUid) {
    const validDrillId = this.assertActiveDrill();
    const nodeRef = this.qrCodeParser.parseAssembly(code);
    const checkIn = {
      studentUid,
      drillId: validDrillId,
      method: 'manual_code',
      assemblyNodeId: nodeRef.nodeId,
      checkedInBy: studentUid,
      byUid: studentUid,
      verifiedBy: null,
      checkedInAt: this.now(),
    };

    const result = await this.store.createIfAbsent(checkIn);
    if (!result.created) {
      this.onDuplicate?.(result.checkIn);
    }
    return result.checkIn;
  }

  /**
   * UC-5.2: Teacher marks a student present (immediately verified).
   */
  async markPresent(
    studentUid,
    assemblyNodeId = this.defaultAssemblyNodeId,
    sectionId,
  ) {
    const validDrillId = this.assertActiveDrill();
    const checkIn = {
      studentUid,
      drillId: validDrillId,
      method: 'teacher',
      assemblyNodeId,
      ...(sectionId ? { sectionId } : {}),
      checkedInBy: this.actorUid,
      byUid: this.actorUid,
      verifiedBy: this.actorUid,
      checkedInAt: this.now(),
    };

    const result = await this.store.createIfAbsent(checkIn);
    if (!result.created) {
      this.onDuplicate?.(result.checkIn);
    }
    return result.checkIn;
  }

  /**
   * UC-5.2: Classmate submits a peer check-in as Pending (`verifiedBy: null`).
   */
  async peerCheckIn(
    studentUid,
    assemblyNodeId = this.defaultAssemblyNodeId,
    sectionId,
  ) {
    const validDrillId = this.assertActiveDrill();
    const checkIn = {
      studentUid,
      drillId: validDrillId,
      method: 'peer',
      assemblyNodeId,
      ...(sectionId ? { sectionId } : {}),
      checkedInBy: this.actorUid,
      byUid: this.actorUid,
      verifiedBy: null,
      checkedInAt: this.now(),
    };

    const result = await this.store.createIfAbsent(checkIn);
    if (!result.created) {
      this.onDuplicate?.(result.checkIn);
    }
    return result.checkIn;
  }

  /**
   * UC-5.2: Teacher confirms a pending peer check-in, setting `verifiedBy`.
   */
  async verify(studentUid) {
    this.assertActiveDrill();
    const existing = await this.store.getCheckIn(studentUid);
    if (!existing) {
      throw new Error('No check-in record found for this student.');
    }
    if (existing.method !== 'peer' || existing.verifiedBy) {
      return;
    }
    await this.store.setVerifiedBy(studentUid, this.actorUid);
  }

  /**
   * UC-5.2 (4a): Teacher rejects a pending peer check-in, removing it so the student
   * returns to Unaccounted.
   */
  async rejectPeerCheckIn(studentUid) {
    this.assertActiveDrill();
    const existing = await this.store.getCheckIn(studentUid);
    if (!existing) return;
    if (existing.method !== 'peer' || existing.verifiedBy) {
      throw new Error('Only pending peer check-ins can be rejected.');
    }
    await this.store.deleteCheckIn(studentUid);
  }
}
