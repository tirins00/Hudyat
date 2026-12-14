import { Timestamp, doc, setDoc } from 'firebase/firestore';
import { findActiveDrillForCampus } from './AlertCoordinator.js';
import { DrillService } from './DrillService.js';

export const NOT_IN_CLASS_GROUP = 'Not in class';

export const HEADCOUNT_SCOPES = Object.freeze({
  MY_SECTIONS: 'my-sections',
  ALL_CAMPUS: 'all-campus',
});

export const ROSTER_STATUSES = Object.freeze({
  ACCOUNTED: 'ACCOUNTED',
  PENDING: 'PENDING',
  UNACCOUNTED: 'UNACCOUNTED',
  MISSING: 'MISSING',
  SOS: 'SOS',
  STANDBY: 'STANDBY',
});

const ROSTER_STATUS_ORDER = Object.freeze({
  [ROSTER_STATUSES.SOS]: 0,
  [ROSTER_STATUSES.MISSING]: 1,
  [ROSTER_STATUSES.PENDING]: 2,
  [ROSTER_STATUSES.UNACCOUNTED]: 3,
  [ROSTER_STATUSES.ACCOUNTED]: 4,
  [ROSTER_STATUSES.STANDBY]: 5,
});

/**
 * Subscribes to campus drills using the same `DrillService.subscribeToDrills`
 * query as `DrillDashboard` (`drills` ordered by `startedAt` desc) and emits
 * the active (non-ended: `dch` or `evacuate`) drill for `campusId`.
 *
 * @param {{
 *   campusId?: string,
 *   drillService?: typeof DrillService,
 *   onActiveDrill: (drill: Record<string, any> | null) => void,
 * }} params
 * @returns {() => void}
 */
export function subscribeActiveHeadcountDrill({
  campusId = 'cit-u',
  drillService = DrillService,
  onActiveDrill,
}) {
  if (!drillService || typeof drillService.subscribeToDrills !== 'function') {
    onActiveDrill(null);
    return () => {};
  }

  return drillService.subscribeToDrills((drills) => {
    const list = Array.isArray(drills) ? drills : [];
    onActiveDrill(findActiveDrillForCampus(list, campusId));
  });
}

/**
 * Resolves the effective drill ID and header input display value for
 * `HeadcountBoard` in Live Firestore mode.
 *
 * Auto-populates the discovered active drill ID whenever the user has not
 * manually typed another ID, while preserving any manual override.
 *
 * @param {{
 *   manualDrillId?: string,
 *   activeDrill?: { id?: string } | null,
 *   campusActiveDrillId?: string | null,
 * }} params
 * @returns {{
 *   autoDrillId: string,
 *   effectiveDrillId: string,
 *   drillIdInputValue: string,
 * }}
 */
export function resolveHeadcountDrillSelection({
  manualDrillId = '',
  activeDrill = null,
  campusActiveDrillId = null,
} = {}) {
  const rawManual = typeof manualDrillId === 'string' ? manualDrillId : '';
  const trimmedManual = rawManual.trim();
  const discoveredId =
    typeof activeDrill?.id === 'string' ? activeDrill.id.trim() : '';
  const fallbackCampusId =
    typeof campusActiveDrillId === 'string' ? campusActiveDrillId.trim() : '';
  const autoDrillId = discoveredId || fallbackCampusId || '';

  return {
    autoDrillId,
    effectiveDrillId: trimmedManual || autoDrillId,
    drillIdInputValue: rawManual || autoDrillId,
  };
}

/**
 * Converts a Firestore Timestamp, Date, or epoch ms value to epoch milliseconds.
 */
export function toMillis(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'object') {
    if (typeof value.toMillis === 'function') {
      return value.toMillis();
    }
    if (typeof value.seconds === 'number') {
      return value.seconds * 1000;
    }
  }
  return null;
}

/**
 * Business rule (UC-5.2 / UC-5.3):
 * A student is Accounted only if they have a verified check-in:
 * - QR (`method === 'qr'`)
 * - Manual code (`method === 'manual_code'`)
 * - Teacher (`method === 'teacher'`)
 * - Peer (`method === 'peer'`) with `verifiedBy` set to a non-empty string.
 */
export function isVerifiedCheckIn(checkIn) {
  if (!checkIn) return false;
  if (
    checkIn.method === 'qr' ||
    checkIn.method === 'teacher' ||
    checkIn.method === 'manual_code'
  ) {
    return true;
  }
  if (checkIn.method === 'peer') {
    return Boolean(checkIn.verifiedBy && checkIn.verifiedBy.trim().length > 0);
  }
  return false;
}

/**
 * Returns true if the check-in is an unverified peer check-in (Pending verification).
 */
export function isPendingPeerCheckIn(checkIn) {
  if (!checkIn) return false;
  return checkIn.method === 'peer' && !isVerifiedCheckIn(checkIn);
}

/**
 * Returns true when an expected entry belongs to the "Not in class" group.
 */
export function isNotInClassEntry(entry) {
  if (entry.group === NOT_IN_CLASS_GROUP) return true;
  const sec = (entry.sectionId ?? '').trim().toLowerCase();
  return (
    sec === '' ||
    sec === 'not_in_class' ||
    sec === 'not in class' ||
    sec === 'not-in-class'
  );
}

/**
 * Returns true when `drill` represents a valid, currently active drill
 * (non-empty ID, not `'active-drill'`, and neither `phase` nor `status` is `'ended'`).
 */
export function isDrillActive(drill) {
  if (!drill || typeof drill !== 'object') return false;
  const id = String(drill.id ?? '').trim();
  if (!id || id === 'active-drill') return false;
  const phase = String(drill.phase ?? '').trim().toLowerCase();
  const status = String(drill.status ?? '').trim().toLowerCase();
  return phase !== 'ended' && status !== 'ended';
}

/**
 * Returns true if the student's response record confirms Step 1 (Drop, Cover & Hold).
 */
export function hasConfirmedStep1Dch(response) {
  if (!response || typeof response !== 'object') return false;
  if (
    response.dchConfirmed === true ||
    Boolean(response.dchConfirmedAt) ||
    Boolean(response.dchConfirmedAtMillis)
  ) {
    return true;
  }
  const phase = String(response.phase ?? '').trim().toLowerCase();
  const status = String(response.status ?? '').trim().toLowerCase();
  return phase === 'dch' || status === 'dch_acknowledged';
}

/**
 * Bug #2: Returns true when a student confirmed Step 2 (verified check-in during
 * Evacuate/Ended) without having confirmed Step 1 (Drop, Cover & Hold).
 */
export function missedStep1ConfirmedStep2(checkIn, response, drill) {
  if (!isVerifiedCheckIn(checkIn)) return false;
  if (!drill) return false;
  const phase = String(drill.phase ?? '').trim().toLowerCase();
  if (phase !== 'evacuate' && phase !== 'ended') {
    return false;
  }
  return !hasConfirmedStep1Dch(response);
}

/**
 * Bug #4: Detects newly arrived or newly verified Assisted Check-In updates
 * between two Firestore snapshots so Teacher Headcount Board can show immediate
 * live feedback.
 *
 * @param {{
 *   previousCheckIns?: Array<Record<string, any>>,
 *   nextCheckIns?: Array<Record<string, any>>,
 *   scopedStudentUids?: Set<string> | null,
 *   usersById?: Map<string, Record<string, any>>,
 * }} params
 * @returns {{ tone: 'warning' | 'success', message: string, studentUid: string, method: string } | null}
 */
export function detectIncomingCheckInNotification({
  previousCheckIns = [],
  nextCheckIns = [],
  scopedStudentUids = null,
  usersById = new Map(),
} = {}) {
  const prevByUid = new Map();
  for (const ci of previousCheckIns ?? []) {
    if (ci?.studentUid) {
      prevByUid.set(ci.studentUid, ci);
    }
  }

  for (const next of nextCheckIns ?? []) {
    const uid = next?.studentUid;
    if (!uid) continue;
    if (scopedStudentUids && !scopedStudentUids.has(uid)) {
      continue;
    }

    const prev = prevByUid.get(uid);
    const studentName =
      usersById.get(uid)?.displayName || next.displayName || uid;

    if (!prev) {
      if (isPendingPeerCheckIn(next)) {
        return {
          tone: 'warning',
          studentUid: uid,
          method: 'peer',
          message: `New peer assisted check-in for ${studentName} — Pending your approval.`,
        };
      }
      if (next.method === 'teacher') {
        return {
          tone: 'success',
          studentUid: uid,
          method: 'teacher',
          message: `${studentName} marked present via Assisted Check-In (Accounted).`,
        };
      }
      if (next.method === 'peer' && isVerifiedCheckIn(next)) {
        return {
          tone: 'success',
          studentUid: uid,
          method: 'peer',
          message: `Verified peer assisted check-in for ${studentName} (Accounted).`,
        };
      }
    } else if (isPendingPeerCheckIn(prev) && isVerifiedCheckIn(next)) {
      return {
        tone: 'success',
        studentUid: uid,
        method: next.method || 'peer',
        message: `Peer check-in verified for ${studentName} (Accounted).`,
      };
    }
  }

  return null;
}

/**
 * Returns true if a verified check-in occurred strictly after the drill's assembly deadline.
 */
export function isLateCheckIn(checkIn, drill) {
  if (!isVerifiedCheckIn(checkIn) || !checkIn) return false;
  const deadlineMs = toMillis(drill.deadlineAt);
  const checkInMs = toMillis(checkIn.checkedInAt);
  if (deadlineMs === null || checkInMs === null) return false;
  return checkInMs > deadlineMs;
}

/**
 * Returns true only when the drill is in the `evacuate` (or `ended` post-evacuation)
 * phase AND `now >= drill.deadlineAt`. During `dch` or before `deadlineAt`,
 * unaccounted students must not be flagged as `missing`.
 *
 * @param {Record<string, any> | null | undefined} drill
 * @param {Date | number} [now]
 * @returns {boolean}
 */
export function isAssemblyDeadlinePassed(drill, now = new Date()) {
  if (!drill) return false;
  if (drill.phase !== 'evacuate' && drill.phase !== 'ended') {
    return false;
  }
  const deadlineMs = toMillis(drill.deadlineAt);
  if (deadlineMs === null) {
    return false;
  }
  const nowMs = toMillis(now) ?? Date.now();
  return nowMs >= deadlineMs;
}

/**
 * Filters expected entries to only the sections assigned to `teacherUid`
 * (matching `sections` where `teacherUid === authUser.uid`) when `scope` is
 * `my-sections`. Excludes campus-wide "Not in class" entries in teacher scope.
 *
 * @param {{
 *   expectedEntries?: Array<Record<string, any>>,
 *   sections?: Array<Record<string, any>>,
 *   teacherUid?: string,
 *   scope?: string,
 * }} params
 * @returns {Array<Record<string, any>>}
 */
export function filterExpectedEntriesByTeacherScope({
  expectedEntries = [],
  sections = [],
  teacherUid = '',
  scope = HEADCOUNT_SCOPES.ALL_CAMPUS,
} = {}) {
  const entries = Array.isArray(expectedEntries) ? expectedEntries : [];
  if (scope !== HEADCOUNT_SCOPES.MY_SECTIONS) {
    return entries;
  }

  const normalizedTeacherUid = String(teacherUid || '').trim();
  if (!normalizedTeacherUid) {
    return [];
  }

  const sectionById = new Map();
  const assignedSectionIds = new Set();
  for (const section of sections ?? []) {
    if (!section?.id) continue;
    sectionById.set(section.id, section);
    if (String(section.teacherUid || '').trim() === normalizedTeacherUid) {
      assignedSectionIds.add(section.id);
    }
  }

  return entries.filter((entry) => {
    if (!entry || isNotInClassEntry(entry)) {
      return false;
    }
    const entrySectionId = String(entry.sectionId || '').trim();
    if (entrySectionId && sectionById.has(entrySectionId)) {
      return assignedSectionIds.has(entrySectionId);
    }
    return String(entry.teacherUid || '').trim() === normalizedTeacherUid;
  });
}

/**
 * Builds a teacher's standby section roster from `sections`, `enrollments`,
 * and `users` when no drill is currently active.
 *
 * @param {{
 *   teacherUid?: string,
 *   sections?: Array<Record<string, any>>,
 *   enrollments?: Array<Record<string, any>>,
 *   users?: Array<Record<string, any>>,
 *   groupKey?: string | null,
 * }} params
 */
export function buildTeacherStandbyRoster({
  teacherUid = '',
  sections = [],
  enrollments = [],
  users = [],
  groupKey = null,
} = {}) {
  const normalizedTeacherUid = String(teacherUid || '').trim();
  if (!normalizedTeacherUid) {
    return {
      assignedSections: [],
      groupCounts: [],
      rosterRows: [],
      totalStudents: 0,
    };
  }

  const assignedSections = (Array.isArray(sections) ? sections : [])
    .filter(
      (section) =>
        section?.id &&
        String(section.teacherUid || '').trim() === normalizedTeacherUid,
    )
    .sort((a, b) => {
      const labelA = String(a.code || a.name || a.id);
      const labelB = String(b.code || b.name || b.id);
      return labelA.localeCompare(labelB);
    });

  const assignedById = new Map();
  const groupBucketById = new Map();
  for (const section of assignedSections) {
    const label = String(section.code || section.name || section.id);
    assignedById.set(section.id, { section, label });
    groupBucketById.set(section.id, {
      key: section.id,
      group: label,
      displayLabel: label,
      sectionId: section.id,
      roomNodeId: null,
      roomLabel: '—',
      expected: 0,
      accounted: 0,
      pending: 0,
      unaccounted: 0,
      missing: 0,
      late: 0,
    });
  }

  const usersById = new Map();
  for (const user of Array.isArray(users) ? users : []) {
    if (user?.uid) {
      usersById.set(user.uid, user);
    }
  }

  const seenPairs = new Set();
  const allRows = [];
  for (const enrollment of Array.isArray(enrollments) ? enrollments : []) {
    if (!enrollment?.sectionId || !enrollment?.studentUid) continue;
    const assigned = assignedById.get(enrollment.sectionId);
    if (!assigned) continue;

    const studentUid = String(enrollment.studentUid).trim();
    if (!studentUid) continue;

    const pairKey = `${enrollment.sectionId}::${studentUid}`;
    if (seenPairs.has(pairKey)) continue;

    const user = usersById.get(studentUid);
    if (user && (user.active === false || (user.role && user.role !== 'student'))) {
      continue;
    }

    seenPairs.add(pairKey);
    const bucket = groupBucketById.get(enrollment.sectionId);
    if (bucket) {
      bucket.expected += 1;
    }

    const displayName = user?.displayName ?? studentUid;
    const studentNo = String(
      user?.studentNo ?? user?.studentNumber ?? '',
    ).trim();

    allRows.push({
      rowKey: pairKey,
      studentUid,
      displayName,
      studentNo,
      groupKey: enrollment.sectionId,
      group: assigned.label,
      displayLabel: assigned.label,
      sectionId: enrollment.sectionId,
      status: ROSTER_STATUSES.STANDBY,
      late: false,
      checkInMethod: null,
      sosMessage: null,
    });
  }

  allRows.sort((a, b) => {
    const groupDiff = a.displayLabel.localeCompare(b.displayLabel);
    if (groupDiff !== 0) return groupDiff;
    return a.displayName.localeCompare(b.displayName);
  });

  const groupCounts = Array.from(groupBucketById.values());
  const rosterRows = groupKey
    ? allRows.filter((row) => row.groupKey === groupKey)
    : allRows;

  return {
    assignedSections,
    groupCounts,
    rosterRows,
    totalStudents: allRows.length,
  };
}

/**
 * Computes live headcount totals, missing student rows past the assembly deadline,
 * and teacher/coordinator proximity alerts for Module 5.3.
 */
export class HeadcountService {
  constructor(input) {
    this.drill = input.drill;
    this.expectedEntries = input.expectedEntries;
    this.routeService = input.routeService;
    this.db = input.db;
    this.onWriteAlert = input.onWriteAlert;
    this.explicitCoordinatorUid = input.coordinatorUid;
    this.hasResponseTracking = Array.isArray(input.responses);

    const checkInMap = new Map();
    for (const checkIn of input.checkIns) {
      checkInMap.set(checkIn.studentUid, checkIn);
    }
    this.checkInsByStudent = checkInMap;

    const responseMap = new Map();
    for (const response of input.responses ?? []) {
      const uid = response?.uid || response?.id;
      if (!uid) continue;
      const existing = responseMap.get(uid);
      const existingMs = toMillis(existing?.updatedAt) ?? -1;
      const incomingMs = toMillis(response.updatedAt) ?? 0;
      if (!existing || incomingMs >= existingMs) {
        responseMap.set(uid, { ...response, uid });
      }
    }
    this.responsesByUser = responseMap;

    const alertMap = new Map();
    for (const alert of input.alerts ?? []) {
      if (!alert.studentUid) continue;
      const existing = alertMap.get(alert.studentUid);
      const existingMs = toMillis(existing?.at ?? existing?.createdAt) ?? -1;
      const incomingMs = toMillis(alert.at ?? alert.createdAt) ?? 0;
      if (!existing || incomingMs >= existingMs) {
        alertMap.set(alert.studentUid, alert);
      }
    }
    this.latestAlertByStudent = alertMap;

    const userMap = new Map();
    for (const user of input.users ?? []) {
      userMap.set(user.uid, user);
    }
    this.usersById = userMap;

    const sectionMap = new Map();
    for (const section of input.sections ?? []) {
      sectionMap.set(section.id, section);
    }
    this.sectionsById = sectionMap;

    const nodeMap = new Map();
    for (const node of input.mapNodes ?? []) {
      nodeMap.set(node.id, node);
    }
    this.nodesById = nodeMap;
  }

  resolveGroupInfo(entry) {
    if (isNotInClassEntry(entry)) {
      return {
        key: 'not-in-class',
        group: NOT_IN_CLASS_GROUP,
        sectionId: null,
        roomNodeId: null,
        roomLabel: '—',
        displayLabel: NOT_IN_CLASS_GROUP,
      };
    }

    const section = this.sectionsById.get(entry.sectionId);
    const group =
      entry.group ??
      entry.sectionCode ??
      section?.code ??
      entry.sectionId;
    const roomId = entry.expectedRoomId ?? entry.roomNodeId ?? null;
    const roomNode = roomId ? this.nodesById.get(roomId) : undefined;
    const roomLabel = roomNode?.label ?? roomId ?? '—';
    const displayLabel =
      roomLabel && roomLabel !== '—' ? `${group} (${roomLabel})` : group;

    return {
      key: entry.sectionId,
      group,
      sectionId: entry.sectionId,
      roomNodeId: roomId,
      roomLabel,
      displayLabel,
    };
  }

  /**
   * Computes Expected, Accounted, Pending, Unaccounted, and deadline-gated Missing
   * totals per section (with room) and for the "Not in class" group.
   *
   * `missing` remains 0 until `phase === 'evacuate'` (or `ended`) and `now >= deadlineAt`.
   *
   * @param {Date | number} [now]
   */
  counts(now = new Date()) {
    const groups = new Map();
    const deadlinePassed = isAssemblyDeadlinePassed(this.drill, now);

    for (const entry of this.expectedEntries) {
      const info = this.resolveGroupInfo(entry);
      let bucket = groups.get(info.key);
      if (!bucket) {
        bucket = {
          ...info,
          expected: 0,
          accounted: 0,
          pending: 0,
          unaccounted: 0,
          missing: 0,
          late: 0,
        };
        groups.set(info.key, bucket);
      }

      bucket.expected += 1;
      const checkIn = this.checkInsByStudent.get(entry.studentUid);
      const response = this.responsesByUser.get(entry.studentUid);
      if (isVerifiedCheckIn(checkIn)) {
        bucket.accounted += 1;
        const missedStep1 =
          this.hasResponseTracking &&
          missedStep1ConfirmedStep2(checkIn, response, this.drill);
        if (isLateCheckIn(checkIn, this.drill) || missedStep1) {
          bucket.late += 1;
        }
      } else {
        bucket.unaccounted += 1;
        if (deadlinePassed) {
          bucket.missing += 1;
        }
        if (isPendingPeerCheckIn(checkIn)) {
          bucket.pending += 1;
        }
      }
    }

    return Array.from(groups.values()).sort((a, b) => {
      if (a.key === 'not-in-class') return 1;
      if (b.key === 'not-in-class') return -1;
      return a.displayLabel.localeCompare(b.displayLabel);
    });
  }

  /**
   * Aggregates overall Expected, Accounted, Pending, Unaccounted, Missing, and Late
   * counts across all groups.
   *
   * @param {Date | number} [now]
   */
  totals(now = new Date()) {
    return this.counts(now).reduce(
      (acc, g) => ({
        expected: acc.expected + g.expected,
        accounted: acc.accounted + g.accounted,
        pending: acc.pending + g.pending,
        unaccounted: acc.unaccounted + g.unaccounted,
        missing: acc.missing + g.missing,
        late: acc.late + g.late,
      }),
      {
        expected: 0,
        accounted: 0,
        pending: 0,
        unaccounted: 0,
        missing: 0,
        late: 0,
      },
    );
  }

  /**
   * Returns a live student roster showing each expected student's `displayName`,
   * `studentNo`, group info, and real-time status (`ACCOUNTED`, `PENDING`,
   * `UNACCOUNTED`, `MISSING`, or `SOS`).
   *
   * @param {Date | number} [now]
   * @param {{ sosAlerts?: Array<Record<string, any>>, groupKey?: string | null }} [options]
   */
  roster(now = new Date(), { sosAlerts = [], groupKey = null } = {}) {
    const deadlinePassed = isAssemblyDeadlinePassed(this.drill, now);
    const activeSosByUid = new Map();
    for (const alert of sosAlerts ?? []) {
      if (alert?.uid && alert.status !== 'resolved') {
        activeSosByUid.set(alert.uid, alert);
      }
    }

    const rows = [];
    for (const entry of this.expectedEntries) {
      const info = this.resolveGroupInfo(entry);
      if (groupKey && info.key !== groupKey) {
        continue;
      }

      const user = this.usersById.get(entry.studentUid);
      const displayName =
        user?.displayName ?? entry.displayName ?? entry.studentUid;
      const studentNo = String(
        user?.studentNo ??
          user?.studentNumber ??
          entry.studentNo ??
          entry.studentNumber ??
          '',
      ).trim();

      const checkIn = this.checkInsByStudent.get(entry.studentUid);
      const response = this.responsesByUser.get(entry.studentUid);
      const activeSos = activeSosByUid.get(entry.studentUid) ?? null;

      let status;
      let late = false;
      let missedStep1 = false;
      if (activeSos) {
        status = ROSTER_STATUSES.SOS;
      } else if (isVerifiedCheckIn(checkIn)) {
        status = ROSTER_STATUSES.ACCOUNTED;
        missedStep1 =
          this.hasResponseTracking &&
          missedStep1ConfirmedStep2(checkIn, response, this.drill);
        late = isLateCheckIn(checkIn, this.drill) || missedStep1;
      } else if (isPendingPeerCheckIn(checkIn)) {
        status = ROSTER_STATUSES.PENDING;
      } else if (deadlinePassed) {
        status = ROSTER_STATUSES.MISSING;
      } else {
        status = ROSTER_STATUSES.UNACCOUNTED;
      }

      rows.push({
        rowKey: `${info.key}::${entry.studentUid}`,
        studentUid: entry.studentUid,
        displayName,
        studentNo,
        groupKey: info.key,
        group: info.group,
        displayLabel: info.displayLabel,
        sectionId: info.sectionId,
        status,
        late,
        missedStep1,
        checkInMethod: checkIn?.method ?? null,
        sosMessage: activeSos?.message ?? null,
      });
    }

    return rows.sort((a, b) => {
      const rankDiff =
        (ROSTER_STATUS_ORDER[a.status] ?? 99) -
        (ROSTER_STATUS_ORDER[b.status] ?? 99);
      if (rankDiff !== 0) return rankDiff;
      return a.displayName.localeCompare(b.displayName);
    });
  }

  /**
   * Returns every expected student without a verified check-in once the drill's `deadlineAt`
   * has passed in the `evacuate` (or `ended`) phase, including their name, expected room,
   * last known zone, and who was alerted.
   * Returns `[]` during `dch` or before `deadlineAt` passes.
   */
  missing(now = new Date()) {
    if (!isAssemblyDeadlinePassed(this.drill, now)) {
      return [];
    }

    const rows = [];
    for (const entry of this.expectedEntries) {
      const checkIn = this.checkInsByStudent.get(entry.studentUid);
      if (isVerifiedCheckIn(checkIn)) {
        continue;
      }

      const info = this.resolveGroupInfo(entry);
      const user = this.usersById.get(entry.studentUid);
      const studentName =
        user?.displayName ?? entry.displayName ?? entry.studentUid;

      const response = this.responsesByUser.get(entry.studentUid);
      const lastZoneNodeId =
        response?.currentNodeId ?? response?.zoneNodeId ?? null;
      const lastZoneNode = lastZoneNodeId
        ? this.nodesById.get(lastZoneNodeId)
        : undefined;
      const lastZoneLabel = lastZoneNode?.label ?? lastZoneNodeId ?? 'Unknown';

      const section = info.sectionId
        ? this.sectionsById.get(info.sectionId)
        : undefined;
      const teacherUid =
        section?.teacherUid ??
        (entry.teacherUid && entry.teacherUid.trim().length > 0
          ? entry.teacherUid
          : null);

      const alert = this.latestAlertByStudent.get(entry.studentUid);
      const alertedTeacherUid = alert?.teacherUid ?? null;
      let alertedName = '—';
      if (alertedTeacherUid) {
        const alertedUser = this.usersById.get(alertedTeacherUid);
        if (alertedUser) {
          alertedName =
            alertedUser.role === 'coordinator'
              ? 'Coordinator'
              : alertedUser.displayName;
        } else if (alertedTeacherUid === this.resolveCoordinatorUid()) {
          alertedName = 'Coordinator';
        } else {
          alertedName = alertedTeacherUid;
        }
      }

      rows.push({
        studentUid: entry.studentUid,
        studentName,
        group: info.group,
        sectionId: info.sectionId,
        teacherUid,
        expectedRoomId: info.roomNodeId,
        expectedRoomLabel: info.roomLabel,
        lastZoneNodeId,
        lastZoneLabel,
        alertedTeacherUid,
        alertedName,
        pendingPeerCheckIn: isPendingPeerCheckIn(checkIn),
      });
    }

    return rows;
  }

  resolveCoordinatorUid() {
    if (this.explicitCoordinatorUid) {
      return this.explicitCoordinatorUid;
    }
    for (const user of this.usersById.values()) {
      if (user.role === 'coordinator') {
        return user.uid;
      }
    }
    return this.drill.createdBy || 'coordinator';
  }

  /**
   * Resolves the recipient UID for a missing-student alert:
   * 1. Nearest teacher to `row.lastZoneNodeId` using `RouteService.distance` (when available).
   * 2. Fallback to the student's section teacher (`row.teacherUid`).
   * 3. Fallback to the Coordinator (e.g., for "Not in class").
   */
  resolveAlertRecipientUid(row) {
    if (row.lastZoneNodeId && this.routeService) {
      let bestTeacherUid = null;
      let bestDistance = Infinity;

      for (const user of this.usersById.values()) {
        if (user.role !== 'teacher') continue;
        const teacherResponse = this.responsesByUser.get(user.uid);
        const teacherZoneId =
          teacherResponse?.currentNodeId ?? teacherResponse?.zoneNodeId;
        if (!teacherZoneId) continue;

        const d = this.routeService.distance(
          teacherZoneId,
          row.lastZoneNodeId,
          this.drill.blockedNodeIds,
        );
        if (Number.isFinite(d) && d < bestDistance) {
          bestDistance = d;
          bestTeacherUid = user.uid;
        }
      }

      if (bestTeacherUid) {
        return bestTeacherUid;
      }
    }

    if (row.teacherUid) {
      return row.teacherUid;
    }

    return this.resolveCoordinatorUid();
  }

  /**
   * Finds the nearest teacher (or fallback section teacher / coordinator) for a missing
   * student and writes a missing-student alert document to `drills/{drillId}/alerts`.
   */
  async alertNearest(row) {
    const teacherUid = this.resolveAlertRecipientUid(row);
    const nowTs = Timestamp.now();
    const alertId = `missing-${row.studentUid}`;

    const alert = {
      id: alertId,
      drillId: this.drill.id,
      phase: this.drill.phase,
      severity: 'warning',
      title: `Missing student: ${row.studentName}`,
      message: `${row.studentName} (${row.group}) has not checked in. Expected: ${row.expectedRoomLabel}. Last zone: ${row.lastZoneLabel}.`,
      visualCue: true,
      hapticCue: true,
      studentUid: row.studentUid,
      teacherUid,
      at: nowTs,
      createdBy: this.resolveCoordinatorUid(),
      createdAt: nowTs,
    };

    if (this.onWriteAlert) {
      await this.onWriteAlert(alert);
      return;
    }

    if (this.db) {
      const alertRef = doc(
        this.db,
        'drills',
        this.drill.id,
        'alerts',
        alertId,
      );
      await setDoc(alertRef, alert);
    }
  }
}
