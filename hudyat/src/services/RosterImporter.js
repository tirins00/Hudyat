import Papa from 'papaparse';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, firebaseConfig } from '../firebase/config.js';
import { DAYS_OF_WEEK, ROLES } from '../types/models.js';
import { normalizeDayOfWeek } from './ScheduleResolver.js';

const MAX_BATCH_OPERATIONS = 400;
const MIN_PASSWORD_LENGTH = 6;

const VALID_DAYS = new Set(Object.values(DAYS_OF_WEEK));
const VALID_ROLES = new Set(Object.values(ROLES));
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const SAMPLE_ROSTER_CSV = [
  'email,displayName,role,studentNo,password',
  'maria.santos@cit.edu,Maria Santos,teacher,,Hudyat2026!',
  'ana.cruz@cit.edu,Ana Marie Cruz,student,2024-00101,Hudyat2026!',
  'carlo.reyes@cit.edu,Carlo James Reyes,student,2024-00102,Hudyat2026!',
  'bea.lim@cit.edu,Bea Sofia Lim,student,2024-00103,Hudyat2026!',
  'miguel.santos@cit.edu,Miguel Paolo Santos,student,2024-00104,Hudyat2026!',
  'dianne.tan@cit.edu,Dianne Grace Tan,student,2024-00105,Hudyat2026!',
  'rafael.gomez@cit.edu,Rafael Luis Gomez,student,2024-00106,Hudyat2026!',
].join('\n');

export const SAMPLE_SCHEDULE_CSV = [
  'sectionCode,teacherEmail,roomId,dayOfWeek,startTime,endTime',
  'BSIT-3A,maria.santos@cit.edu,NGE-301,Mon,08:00,12:00',
  'BSIT-3A,maria.santos@cit.edu,NGE-301,Mon,13:00,17:00',
  'BSIT-3A,maria.santos@cit.edu,NGE-301,Tue,08:00,12:00',
  'BSIT-3A,maria.santos@cit.edu,NGE-301,Tue,13:00,17:00',
  'BSIT-3A,maria.santos@cit.edu,NGE-301,Wed,08:00,12:00',
  'BSIT-3A,maria.santos@cit.edu,NGE-301,Wed,13:00,17:00',
  'BSIT-3A,maria.santos@cit.edu,NGE-301,Thu,08:00,12:00',
  'BSIT-3A,maria.santos@cit.edu,NGE-301,Thu,13:00,17:00',
  'BSIT-3A,maria.santos@cit.edu,NGE-301,Fri,08:00,12:00',
  'BSIT-3A,maria.santos@cit.edu,NGE-301,Fri,13:00,17:00',
  'BSIT-3A,maria.santos@cit.edu,NGE-301,Sat,08:00,12:00',
  'BSIT-3B,maria.santos@cit.edu,NGE-302,Mon,08:00,12:00',
  'BSIT-3B,maria.santos@cit.edu,NGE-302,Mon,13:00,17:00',
  'BSIT-3B,maria.santos@cit.edu,NGE-302,Tue,08:00,12:00',
  'BSIT-3B,maria.santos@cit.edu,NGE-302,Tue,13:00,17:00',
  'BSIT-3B,maria.santos@cit.edu,NGE-302,Wed,08:00,12:00',
  'BSIT-3B,maria.santos@cit.edu,NGE-302,Wed,13:00,17:00',
  'BSIT-3B,maria.santos@cit.edu,NGE-302,Thu,08:00,12:00',
  'BSIT-3B,maria.santos@cit.edu,NGE-302,Thu,13:00,17:00',
  'BSIT-3B,maria.santos@cit.edu,NGE-302,Fri,08:00,12:00',
  'BSIT-3B,maria.santos@cit.edu,NGE-302,Fri,13:00,17:00',
  'BSIT-3B,maria.santos@cit.edu,NGE-302,Sat,08:00,12:00',
].join('\n');

/**
 * @typedef {Object} CsvRowError
 * @property {number} rowNumber - 1-based CSV row number (1 = header, 2+ = data rows).
 * @property {string} message
 */

/**
 * @typedef {Object} RosterCsvRow
 * @property {string} studentNo
 * @property {string} name
 * @property {string} displayName
 * @property {string} email
 * @property {import('../types/models.js').Role} role
 * @property {string} sectionName
 * @property {string} sectionCode
 * @property {string} password
 * @property {string} [subjectCode]
 * @property {string} [scheduleCode]
 */

/**
 * @typedef {Object} ScheduleCsvRow
 * @property {string} sectionName
 * @property {string} sectionCode
 * @property {string} teacherEmail
 * @property {import('../types/models.js').DayOfWeek} day
 * @property {import('../types/models.js').DayOfWeek} dayOfWeek
 * @property {string} start
 * @property {string} startTime
 * @property {string} end
 * @property {string} endTime
 * @property {string} roomId
 * @property {string} [subjectCode]
 * @property {string} [scheduleCode]
 */

const GENERIC_FILENAME_WORDS = new Set([
  'roster',
  'sample',
  'hudyat',
  'clean',
  'class',
  'classlist',
  'list',
  'student',
  'students',
  'accounts',
  'users',
  'template',
  'import',
  'data',
  'test',
  'csv',
]);

const SUBJECT_CODE_REGEX = /^[A-Za-z]{2,6}\d{2,4}[A-Za-z]?$/;
const SCHEDULE_TOKEN_REGEX = /^SCHED(?:[-A-Za-z0-9]*)?$|^SCH[-A-Za-z0-9]+$/i;
const LEADING_FILENAME_NOISE_REGEX =
  /^(?:clean|hudyat|sample|classlist|class|students|student|roster|list|import|export)[-_]+/i;

/**
 * Extracts optional Subject Code, Section Code, and Schedule Code from a roster
 * CSV filename when encoded in patterns such as:
 * - `CSIT342_BSIT-3A_SCHED-3A.csv`
 * - `clean-roster-CSIT342-BSIT-3A.csv`
 * - `clean-roster-CSIT342-BSIT-3A-SCHED-3A.csv`
 *
 * @param {string} fileName
 * @returns {{ subjectCode: string, sectionCode: string, scheduleCode: string }}
 */
export function parseClassMetadataFromFilename(fileName) {
  const empty = { subjectCode: '', sectionCode: '', scheduleCode: '' };
  const raw = String(fileName || '').trim();
  if (!raw) {
    return empty;
  }

  let base = raw.replace(/^.*[\\/]/, '').replace(/\.csv$/i, '').trim();
  while (LEADING_FILENAME_NOISE_REGEX.test(base)) {
    base = base.replace(LEADING_FILENAME_NOISE_REGEX, '').trim();
  }

  if (!base || GENERIC_FILENAME_WORDS.has(base.toLowerCase())) {
    return empty;
  }

  let subjectCode = '';
  let sectionCode = '';
  let scheduleCode = '';

  if (base.includes('_')) {
    const parts = base
      .split('_')
      .map((part) => part.trim())
      .filter(Boolean);

    if (parts.length > 0 && SCHEDULE_TOKEN_REGEX.test(parts[parts.length - 1])) {
      scheduleCode = parts.pop().toUpperCase();
    } else if (
      parts.length >= 3 &&
      SUBJECT_CODE_REGEX.test(parts[0]) &&
      /[A-Za-z0-9]/.test(parts[parts.length - 1])
    ) {
      scheduleCode = parts.pop().toUpperCase();
    }

    if (parts.length >= 2 && SUBJECT_CODE_REGEX.test(parts[0])) {
      subjectCode = parts.shift().toUpperCase();
      sectionCode = parts.join('-').toUpperCase();
      return { subjectCode, sectionCode, scheduleCode };
    }

    base = parts.join('-');
  }

  const trailingScheduleMatch = base.match(
    /(?:^|-)(SCHED(?:-[A-Za-z0-9]+)*|SCH-[A-Za-z0-9]+)$/i,
  );
  if (trailingScheduleMatch) {
    scheduleCode = trailingScheduleMatch[1].toUpperCase();
    base = base
      .slice(0, base.length - trailingScheduleMatch[0].length)
      .replace(/-+$/, '')
      .trim();
  }

  if (!base || GENERIC_FILENAME_WORDS.has(base.toLowerCase())) {
    return { subjectCode, sectionCode, scheduleCode };
  }

  const subjectSectionMatch = base.match(
    /^([A-Za-z]{2,6}\d{2,4}[A-Za-z]?)-(.+)$/,
  );
  if (subjectSectionMatch) {
    subjectCode = subjectSectionMatch[1].toUpperCase();
    sectionCode = base.toUpperCase();
    return { subjectCode, sectionCode, scheduleCode };
  }

  if (/[A-Za-z]/.test(base) && /\d/.test(base)) {
    sectionCode = base.toUpperCase();
  }

  return { subjectCode, sectionCode, scheduleCode };
}

/**
 * Triggers a client-side CSV file download in the browser.
 * @param {string} filename
 * @param {string} content
 */
export function downloadCsvFile(filename, content) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Converts a string into a safe deterministic slug for Firestore document IDs.
 * @param {string} value
 * @returns {string}
 */
export function slugify(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Parses a validated 24-hour `HH:MM` string into total minutes since midnight.
 * @param {string} timeStr
 * @returns {number}
 */
function timeToMinutes(timeStr) {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Normalizes a CSV header name by stripping BOM and trimming whitespace.
 * @param {string} header
 * @returns {string}
 */
function cleanHeader(header) {
  return String(header || '')
    .replace(/^\uFEFF/, '')
    .trim();
}

/**
 * Parses and validates a Roster & Enrollments CSV string.
 * Supports the 5-column uniform class-list format
 * `email, displayName, role, studentNo, password` with file-level
 * `{ sectionCode, subjectCode, scheduleCode }` options, while keeping full
 * backwards compatibility for legacy CSVs with per-row `sectionCode` /
 * `sectionName`, `name`, and `studentNumber` columns.
 *
 * @param {string} csvText
 * @param {{
 *   sectionCode?: string,
 *   subjectCode?: string,
 *   scheduleCode?: string,
 * }} [options]
 * @returns {{ rows: RosterCsvRow[], errors: CsvRowError[], hasSectionColumn: boolean }}
 */
export function parseRosterCsv(csvText, options = {}) {
  const text = String(csvText || '').trim();
  if (!text) {
    return {
      rows: [],
      errors: [{ rowNumber: 1, message: 'CSV file is empty.' }],
      hasSectionColumn: false,
    };
  }

  const parsed = Papa.parse(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: cleanHeader,
  });

  const headers = parsed.meta?.fields || [];
  const headerSet = new Set(headers);
  const hasSectionColumn =
    headerSet.has('sectionCode') || headerSet.has('sectionName');

  const defaultSectionCode = String(options?.sectionCode ?? '').trim();
  const defaultSubjectCode = String(options?.subjectCode ?? '').trim();
  const defaultScheduleCode = String(options?.scheduleCode ?? '').trim();

  /** @type {string[]} */
  const missingColumns = [];
  if (!headerSet.has('email')) {
    missingColumns.push('email');
  }
  if (!headerSet.has('displayName') && !headerSet.has('name')) {
    missingColumns.push('displayName / name');
  }
  if (
    !headerSet.has('role') &&
    !headerSet.has('studentNo') &&
    !headerSet.has('studentNumber')
  ) {
    missingColumns.push('studentNo');
  }

  if (missingColumns.length > 0) {
    return {
      rows: [],
      errors: [
        {
          rowNumber: 1,
          message: `Missing required column(s): ${missingColumns.join(', ')}.`,
        },
      ],
      hasSectionColumn,
    };
  }

  /** @type {RosterCsvRow[]} */
  const rows = [];
  /** @type {CsvRowError[]} */
  const errors = [];

  for (let i = 0; i < parsed.data.length; i += 1) {
    const raw = parsed.data[i] || {};
    const rowNumber = i + 2;

    const studentNo = String(raw.studentNo ?? raw.studentNumber ?? '').trim();
    const displayName = String(raw.displayName ?? raw.name ?? '').trim();
    const email = String(raw.email ?? '')
      .trim()
      .toLowerCase();
    const rawRole = String(raw.role ?? '')
      .trim()
      .toLowerCase();
    const role = rawRole || ROLES.STUDENT;
    const rowSectionCode = String(
      raw.sectionCode ?? raw.sectionName ?? '',
    ).trim();
    const sectionCode = rowSectionCode || defaultSectionCode;
    const subjectCode =
      String(raw.subjectCode ?? '').trim() || defaultSubjectCode;
    const scheduleCode =
      String(raw.scheduleCode ?? '').trim() || defaultScheduleCode;
    const password = String(raw.password ?? '').trim();

    /** @type {string[]} */
    const rowErrors = [];

    if (!VALID_ROLES.has(role)) {
      rowErrors.push(
        `invalid role "${role}" (must be student, teacher, coordinator, or admin)`,
      );
    }

    if (role === ROLES.STUDENT && !studentNo) {
      rowErrors.push('studentNo is required');
    }
    if (!displayName) {
      rowErrors.push('displayName is required');
    }
    if (!email) {
      rowErrors.push('email is required');
    } else if (!EMAIL_REGEX.test(email)) {
      rowErrors.push(`invalid email format ("${email}")`);
    }
    if (hasSectionColumn && role === ROLES.STUDENT && !sectionCode) {
      rowErrors.push('sectionCode / sectionName is required');
    }
    if (password && password.length < MIN_PASSWORD_LENGTH) {
      rowErrors.push(
        `password must be at least ${MIN_PASSWORD_LENGTH} characters`,
      );
    }

    if (rowErrors.length > 0) {
      errors.push({
        rowNumber,
        message: `${rowErrors.join('; ')}.`,
      });
    } else {
      /** @type {RosterCsvRow} */
      const normalizedRow = {
        studentNo,
        name: displayName,
        displayName,
        email,
        role: /** @type {import('../types/models.js').Role} */ (role),
        sectionName: sectionCode,
        sectionCode,
        password,
      };
      if (subjectCode) {
        normalizedRow.subjectCode = subjectCode;
      }
      if (scheduleCode) {
        normalizedRow.scheduleCode = scheduleCode;
      }
      rows.push(normalizedRow);
    }
  }

  return { rows, errors, hasSectionColumn };
}

/**
 * Parses and validates a Class Schedules CSV string.
 * Supports exact headers `sectionCode, teacherEmail, roomId, dayOfWeek, startTime, endTime`
 * alongside legacy aliases `sectionName`, `day`, `start`, `end`, and `roomNodeId`.
 *
 * @param {string} csvText
 * @returns {{ rows: ScheduleCsvRow[], errors: CsvRowError[] }}
 */
export function parseScheduleCsv(csvText) {
  const text = String(csvText || '').trim();
  if (!text) {
    return {
      rows: [],
      errors: [{ rowNumber: 1, message: 'CSV file is empty.' }],
    };
  }

  const parsed = Papa.parse(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: cleanHeader,
  });

  const headers = parsed.meta?.fields || [];
  const headerSet = new Set(headers);

  /** @type {string[]} */
  const missingColumns = [];
  if (!headerSet.has('sectionCode') && !headerSet.has('sectionName')) {
    missingColumns.push('sectionCode / sectionName');
  }
  if (!headerSet.has('dayOfWeek') && !headerSet.has('day')) {
    missingColumns.push('dayOfWeek / day');
  }
  if (!headerSet.has('startTime') && !headerSet.has('start')) {
    missingColumns.push('startTime / start');
  }
  if (!headerSet.has('endTime') && !headerSet.has('end')) {
    missingColumns.push('endTime / end');
  }
  if (!headerSet.has('roomId') && !headerSet.has('roomNodeId')) {
    missingColumns.push('roomId');
  }

  if (missingColumns.length > 0) {
    return {
      rows: [],
      errors: [
        {
          rowNumber: 1,
          message: `Missing required column(s): ${missingColumns.join(', ')}.`,
        },
      ],
    };
  }

  /** @type {ScheduleCsvRow[]} */
  const rows = [];
  /** @type {CsvRowError[]} */
  const errors = [];

  for (let i = 0; i < parsed.data.length; i += 1) {
    const raw = parsed.data[i] || {};
    const rowNumber = i + 2;

    const sectionCode = String(raw.sectionCode ?? raw.sectionName ?? '').trim();
    const teacherEmail = String(raw.teacherEmail ?? '')
      .trim()
      .toLowerCase();
    const rawDay = String(raw.dayOfWeek ?? raw.day ?? '').trim();
    const normalizedDay = normalizeDayOfWeek(rawDay);
    const start = String(raw.startTime ?? raw.start ?? '').trim();
    const end = String(raw.endTime ?? raw.end ?? '').trim();
    const roomId = String(raw.roomId ?? raw.roomNodeId ?? '').trim();
    const subjectCode = String(raw.subjectCode ?? '').trim();
    const scheduleCode = String(raw.scheduleCode ?? '').trim();

    /** @type {string[]} */
    const rowErrors = [];

    if (!sectionCode) {
      rowErrors.push('sectionCode is required');
    }

    if (teacherEmail && !EMAIL_REGEX.test(teacherEmail)) {
      rowErrors.push(`invalid teacherEmail format ("${teacherEmail}")`);
    }

    if (!rawDay) {
      rowErrors.push('dayOfWeek is required');
    } else if (!normalizedDay || !VALID_DAYS.has(normalizedDay)) {
      rowErrors.push(
        `invalid day "${rawDay}" (must be Mon–Sat, Monday–Saturday, or 1–6)`,
      );
    }

    const hasValidStart = TIME_24H_REGEX.test(start);
    const hasValidEnd = TIME_24H_REGEX.test(end);

    if (!start) {
      rowErrors.push('startTime is required');
    } else if (!hasValidStart) {
      rowErrors.push(`invalid start time "${start}" (expected 24-hour HH:MM)`);
    }

    if (!end) {
      rowErrors.push('endTime is required');
    } else if (!hasValidEnd) {
      rowErrors.push(`invalid end time "${end}" (expected 24-hour HH:MM)`);
    }

    if (hasValidStart && hasValidEnd) {
      if (timeToMinutes(start) >= timeToMinutes(end)) {
        rowErrors.push(
          `start time (${start}) must be earlier than end time (${end})`,
        );
      }
    }

    if (!roomId) {
      rowErrors.push('roomId is required');
    }

    if (rowErrors.length > 0) {
      errors.push({
        rowNumber,
        message: `${rowErrors.join('; ')}.`,
      });
    } else {
      const dayCode = /** @type {import('../types/models.js').DayOfWeek} */ (
        normalizedDay
      );
      /** @type {ScheduleCsvRow} */
      const normalizedScheduleRow = {
        sectionName: sectionCode,
        sectionCode,
        teacherEmail,
        day: dayCode,
        dayOfWeek: dayCode,
        start,
        startTime: start,
        end,
        endTime: end,
        roomId,
      };
      if (subjectCode) {
        normalizedScheduleRow.subjectCode = subjectCode;
      }
      if (scheduleCode) {
        normalizedScheduleRow.scheduleCode = scheduleCode;
      }
      rows.push(normalizedScheduleRow);
    }
  }

  return { rows, errors };
}

/**
 * Commits an array of Firestore set operations in chunks of <= 400 writes
 * per `writeBatch` to remain safely under Firestore's 500-operation limit.
 *
 * @param {Array<{
 *   ref: import('firebase/firestore').DocumentReference,
 *   data: Record<string, unknown>,
 *   options?: import('firebase/firestore').SetOptions,
 * }>} operations
 * @returns {Promise<void>}
 */
async function commitChunkedOperations(operations) {
  for (let i = 0; i < operations.length; i += MAX_BATCH_OPERATIONS) {
    const chunk = operations.slice(i, i + MAX_BATCH_OPERATIONS);
    const batch = writeBatch(db);
    for (let j = 0; j < chunk.length; j += 1) {
      const op = chunk[j];
      batch.set(op.ref, op.data, op.options || { merge: true });
    }
    await batch.commit();
  }
}

const SYNTHETIC_STUDENT_PREFIX = 'student__';

/**
 * Normalizes an email address for case-insensitive matching and storage.
 * @param {string} email
 * @returns {string}
 */
function normalizeEmail(email) {
  return String(email || '')
    .trim()
    .toLowerCase();
}

/**
 * Returns true if the given UID is a synthetic roster-generated student ID
 * rather than a Firebase Auth UID.
 * @param {string} uid
 * @returns {boolean}
 */
function isSyntheticStudentUid(uid) {
  return String(uid || '').startsWith(SYNTHETIC_STUDENT_PREFIX);
}

/**
 * Selects the preferred user document from a Firestore query result for an email,
 * prioritizing real Firebase Auth UIDs over synthetic `student__` IDs.
 *
 * @param {Array<{ id: string }>} docs
 * @returns {{ id: string } | null}
 */
function pickPreferredUserDoc(docs) {
  if (!Array.isArray(docs) || docs.length === 0) {
    return null;
  }

  for (let i = 0; i < docs.length; i += 1) {
    if (!isSyntheticStudentUid(docs[i].id)) {
      return docs[i];
    }
  }

  return docs[0];
}

/**
 * Looks up an existing Firestore `users` document by email within `campusId`,
 * falling back to a global email query if no campus-scoped match is found.
 *
 * @param {string} campusId
 * @param {string} normalizedEmail
 * @returns {Promise<{ id: string } | null>}
 */
async function findExistingUserByEmail(campusId, normalizedEmail) {
  if (!normalizedEmail) {
    return null;
  }

  const campusUsersSnap = await getDocs(
    query(
      collection(db, 'users'),
      where('campusId', '==', campusId),
      where('email', '==', normalizedEmail),
    ),
  );
  const campusMatched = pickPreferredUserDoc(campusUsersSnap?.docs || []);
  if (campusMatched) {
    return campusMatched;
  }

  const globalUsersSnap = await getDocs(
    query(collection(db, 'users'), where('email', '==', normalizedEmail)),
  );
  return pickPreferredUserDoc(globalUsersSnap?.docs || []);
}

/**
 * Upserts sections, user profiles (optionally provisioning live Firebase Auth
 * accounts via an isolated secondary Firebase App when `password` is present),
 * and student enrollments to Firestore in chunked batches.
 *
 * - Never signs out the active Admin/Coordinator session because Auth account
 *   creation runs against a temporary secondary Firebase App instance that is
 *   signed out between users and deleted in a `finally` block.
 * - On `auth/email-already-in-use`, matches the existing Firestore `users`
 *   document by email so its real Auth `uid` is preserved and updated without
 *   aborting the batch.
 *
 * Accepts either `{ campusId, rows, sectionCode, subjectCode, scheduleCode, onProgress }`
 * or `(rows, { campusId, sectionCode, subjectCode, scheduleCode, onProgress })`.
 *
 * @param {RosterCsvRow[] | {
 *   campusId: string,
 *   rows: RosterCsvRow[],
 *   sectionCode?: string,
 *   subjectCode?: string,
 *   scheduleCode?: string,
 *   onProgress?: (progress: {
 *     stage: 'lookup' | 'auth' | 'firestore' | 'done',
 *     processed: number,
 *     total: number,
 *     email?: string,
 *     authCreatedCount: number,
 *     existingLinkedCount: number,
 *     errorCount: number,
 *   }) => void,
 * }} paramsOrRows
 * @param {{
 *   campusId: string,
 *   sectionCode?: string,
 *   subjectCode?: string,
 *   scheduleCode?: string,
 *   onProgress?: (progress: {
 *     stage: 'lookup' | 'auth' | 'firestore' | 'done',
 *     processed: number,
 *     total: number,
 *     email?: string,
 *     authCreatedCount: number,
 *     existingLinkedCount: number,
 *     errorCount: number,
 *   }) => void,
 * }} [maybeOptions]
 */
export async function importRosterToFirestore(paramsOrRows, maybeOptions) {
  const options = Array.isArray(paramsOrRows)
    ? { ...(maybeOptions || {}), rows: paramsOrRows }
    : paramsOrRows || {};
  const {
    campusId,
    rows,
    sectionCode: rawFileSectionCode = '',
    subjectCode: rawFileSubjectCode = '',
    scheduleCode: rawFileScheduleCode = '',
    onProgress,
  } = options;

  const defaultSectionCode = String(rawFileSectionCode || '').trim();
  const defaultSubjectCode = String(rawFileSubjectCode || '').trim();
  const defaultScheduleCode = String(rawFileScheduleCode || '').trim();

  if (!campusId) {
    throw new Error('A campusId is required to import roster data.');
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('No valid roster rows to import.');
  }

  const missingStudentSection = rows.some((row) => {
    const role =
      String(row.role ?? '')
        .trim()
        .toLowerCase() || ROLES.STUDENT;
    const effectiveSection = String(
      row.sectionCode || row.sectionName || defaultSectionCode || '',
    ).trim();
    return role === ROLES.STUDENT && !effectiveSection;
  });
  if (missingStudentSection) {
    throw new Error(
      'A sectionCode is required to import student roster rows.',
    );
  }

  /** @type {string[]} */
  const uniqueEmails = [];
  /** @type {Set<string>} */
  const seenEmails = new Set();
  /** @type {Map<string, { email: string, password: string }>} */
  const authCandidateByEmail = new Map();

  for (let i = 0; i < rows.length; i += 1) {
    const normalizedEmail = normalizeEmail(rows[i].email);
    if (normalizedEmail && !seenEmails.has(normalizedEmail)) {
      seenEmails.add(normalizedEmail);
      uniqueEmails.push(normalizedEmail);
    }

    const password = String(rows[i].password ?? '').trim();
    if (
      normalizedEmail &&
      password.length >= MIN_PASSWORD_LENGTH &&
      !authCandidateByEmail.has(normalizedEmail)
    ) {
      authCandidateByEmail.set(normalizedEmail, {
        email: normalizedEmail,
        password,
      });
    }
  }

  onProgress?.({
    stage: 'lookup',
    processed: 0,
    total: uniqueEmails.length,
    authCreatedCount: 0,
    existingLinkedCount: 0,
    errorCount: 0,
  });

  /** @type {Map<string, string>} */
  const uidByEmail = new Map();

  await Promise.all(
    uniqueEmails.map(async (normalizedEmail) => {
      const matchedDoc = await findExistingUserByEmail(
        campusId,
        normalizedEmail,
      );
      if (matchedDoc) {
        uidByEmail.set(normalizedEmail, matchedDoc.id);
      }
    }),
  );

  const authCandidates = Array.from(authCandidateByEmail.values());
  let authCreatedCount = 0;
  let existingLinkedCount = 0;
  /** @type {Set<string>} */
  const linkedEmails = new Set();
  /** @type {Set<string>} */
  const failedEmails = new Set();
  /** @type {Array<{ email: string, message: string }>} */
  const importErrors = [];

  if (authCandidates.length > 0) {
    const secondaryApp = initializeApp(
      firebaseConfig,
      `roster-import-secondary-${Date.now()}`,
    );
    const secondaryAuth = getAuth(secondaryApp);

    try {
      for (let i = 0; i < authCandidates.length; i += 1) {
        const candidate = authCandidates[i];
        onProgress?.({
          stage: 'auth',
          processed: i,
          total: authCandidates.length,
          email: candidate.email,
          authCreatedCount,
          existingLinkedCount,
          errorCount: importErrors.length,
        });

        try {
          const credential = await createUserWithEmailAndPassword(
            secondaryAuth,
            candidate.email,
            candidate.password,
          );
          const createdUid = credential?.user?.uid;
          if (!createdUid) {
            throw new Error(
              `Firebase Auth did not return a UID for ${candidate.email}.`,
            );
          }
          uidByEmail.set(candidate.email, createdUid);
          authCreatedCount += 1;
        } catch (error) {
          if (error?.code === 'auth/email-already-in-use') {
            let existingUid = uidByEmail.get(candidate.email) || '';
            if (!existingUid) {
              const matchedDoc = await findExistingUserByEmail(
                campusId,
                candidate.email,
              );
              if (matchedDoc) {
                existingUid = matchedDoc.id;
                uidByEmail.set(candidate.email, existingUid);
              }
            }

            if (existingUid) {
              if (!linkedEmails.has(candidate.email)) {
                linkedEmails.add(candidate.email);
                existingLinkedCount += 1;
              }
            } else {
              failedEmails.add(candidate.email);
              importErrors.push({
                email: candidate.email,
                message:
                  'Email already exists in Firebase Auth, but no matching Firestore user document was found to preserve its UID.',
              });
            }
          } else {
            failedEmails.add(candidate.email);
            importErrors.push({
              email: candidate.email,
              message:
                error instanceof Error
                  ? error.message
                  : 'Failed to create Firebase Auth account.',
            });
          }
        } finally {
          await signOut(secondaryAuth).catch(() => {});
        }

        onProgress?.({
          stage: 'auth',
          processed: i + 1,
          total: authCandidates.length,
          email: candidate.email,
          authCreatedCount,
          existingLinkedCount,
          errorCount: importErrors.length,
        });
      }
    } finally {
      await deleteApp(secondaryApp);
    }
  }

  // Count non-password rows that matched an existing Firestore user profile.
  for (let i = 0; i < uniqueEmails.length; i += 1) {
    const email = uniqueEmails[i];
    if (
      !authCandidateByEmail.has(email) &&
      uidByEmail.has(email) &&
      !linkedEmails.has(email)
    ) {
      linkedEmails.add(email);
      existingLinkedCount += 1;
    }
  }

  /** @type {Map<string, { ref: import('firebase/firestore').DocumentReference, data: Record<string, unknown> }>} */
  const sectionOps = new Map();
  /** @type {Map<string, { ref: import('firebase/firestore').DocumentReference, data: Record<string, unknown> }>} */
  const userOps = new Map();
  /** @type {Map<string, { ref: import('firebase/firestore').DocumentReference, data: Record<string, unknown> }>} */
  const enrollmentOps = new Map();

  let studentsCount = 0;
  let teachersCount = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const normalizedEmail = normalizeEmail(row.email);
    if (failedEmails.has(normalizedEmail)) {
      continue;
    }

    const sectionCode = String(
      row.sectionCode || row.sectionName || defaultSectionCode || '',
    ).trim();
    const subjectCode = String(
      row.subjectCode || defaultSubjectCode || '',
    ).trim();
    const scheduleCode = String(
      row.scheduleCode || defaultScheduleCode || '',
    ).trim();
    const studentNo = String(row.studentNo ?? row.studentNumber ?? '').trim();
    const displayName = String(row.displayName ?? row.name ?? '').trim();
    const role =
      String(row.role ?? '')
        .trim()
        .toLowerCase() || ROLES.STUDENT;

    let userUid = uidByEmail.get(normalizedEmail);
    if (!userUid) {
      userUid = `${SYNTHETIC_STUDENT_PREFIX}${campusId}__${slugify(studentNo || normalizedEmail)}`;
      if (normalizedEmail) {
        uidByEmail.set(normalizedEmail, userUid);
      }
    }

    if (sectionCode) {
      const sectionId = `${campusId}__${slugify(sectionCode)}`;
      const existingSectionOp = sectionOps.get(sectionId);
      const sectionData = existingSectionOp
        ? { ...existingSectionOp.data }
        : {
            id: sectionId,
            campusId,
            code: sectionCode,
            sectionCode,
            name: sectionCode,
            updatedAt: serverTimestamp(),
          };

      if (subjectCode) {
        sectionData.subjectCode = subjectCode;
      }
      if (scheduleCode) {
        sectionData.scheduleCode = scheduleCode;
      }
      if (role === ROLES.TEACHER) {
        sectionData.teacherUid = userUid;
      }

      sectionOps.set(sectionId, {
        ref: doc(db, 'sections', sectionId),
        data: sectionData,
      });

      if (role === ROLES.STUDENT) {
        const enrollmentId = `${sectionId}__${userUid}`;
        if (!enrollmentOps.has(enrollmentId)) {
          /** @type {Record<string, unknown>} */
          const enrollmentData = {
            id: enrollmentId,
            campusId,
            sectionId,
            sectionCode,
            studentUid: userUid,
            enrolledAt: serverTimestamp(),
          };
          if (subjectCode) {
            enrollmentData.subjectCode = subjectCode;
          }
          if (scheduleCode) {
            enrollmentData.scheduleCode = scheduleCode;
          }
          enrollmentOps.set(enrollmentId, {
            ref: doc(db, 'enrollments', enrollmentId),
            data: enrollmentData,
          });
        }
      }
    }

    if (!userOps.has(userUid)) {
      /** @type {Record<string, unknown>} */
      const userData = {
        uid: userUid,
        email: normalizedEmail,
        displayName,
        role,
        active: true,
        campusId,
        updatedAt: serverTimestamp(),
      };

      if (role === ROLES.STUDENT || studentNo) {
        userData.studentNumber = studentNo;
        userData.studentNo = studentNo;
      }

      userOps.set(userUid, {
        ref: doc(db, 'users', userUid),
        data: userData,
      });

      if (role === ROLES.STUDENT) {
        studentsCount += 1;
      } else if (role === ROLES.TEACHER) {
        teachersCount += 1;
      }
    }
  }

  onProgress?.({
    stage: 'firestore',
    processed: authCandidates.length,
    total: authCandidates.length,
    authCreatedCount,
    existingLinkedCount,
    errorCount: importErrors.length,
  });

  const allOperations = [
    ...sectionOps.values(),
    ...userOps.values(),
    ...enrollmentOps.values(),
  ];

  if (allOperations.length > 0) {
    await commitChunkedOperations(allOperations);
  }

  onProgress?.({
    stage: 'done',
    processed: authCandidates.length,
    total: authCandidates.length,
    authCreatedCount,
    existingLinkedCount,
    errorCount: importErrors.length,
  });

  return {
    sectionsCount: sectionOps.size,
    studentsCount,
    teachersCount,
    usersCount: userOps.size,
    enrollmentsCount: enrollmentOps.size,
    authCreatedCount,
    existingLinkedCount,
    errors: importErrors,
  };
}

/**
 * Upserts sections (resolving `teacherEmail` to each teacher's real Firestore/Auth
 * `uid` and storing `teacherUid` on the section) and writes normalized
 * `scheduleSlots` documents to Firestore in chunked batches (<= 400 writes/batch).
 *
 * @param {{ campusId: string, rows: ScheduleCsvRow[] }} params
 * @returns {Promise<{
 *   sectionsCount: number,
 *   slotsCount: number,
 *   teachersLinkedCount: number,
 *   unresolvedTeacherEmails: string[],
 * }>}
 */
export async function importSchedulesToFirestore({ campusId, rows }) {
  if (!campusId) {
    throw new Error('A campusId is required to import schedules.');
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('No valid schedule rows to import.');
  }

  /** @type {string[]} */
  const uniqueTeacherEmails = [];
  /** @type {Set<string>} */
  const seenTeacherEmails = new Set();

  for (let i = 0; i < rows.length; i += 1) {
    const teacherEmail = normalizeEmail(rows[i].teacherEmail);
    if (teacherEmail && !seenTeacherEmails.has(teacherEmail)) {
      seenTeacherEmails.add(teacherEmail);
      uniqueTeacherEmails.push(teacherEmail);
    }
  }

  /** @type {Map<string, string>} */
  const teacherUidByEmail = new Map();
  /** @type {string[]} */
  const unresolvedTeacherEmails = [];

  if (uniqueTeacherEmails.length > 0) {
    await Promise.all(
      uniqueTeacherEmails.map(async (teacherEmail) => {
        const matchedDoc = await findExistingUserByEmail(
          campusId,
          teacherEmail,
        );
        if (matchedDoc) {
          teacherUidByEmail.set(teacherEmail, matchedDoc.id);
        } else {
          unresolvedTeacherEmails.push(teacherEmail);
        }
      }),
    );
  }

  /** @type {Map<string, { ref: import('firebase/firestore').DocumentReference, data: Record<string, unknown> }>} */
  const sectionOps = new Map();
  /** @type {Map<string, { ref: import('firebase/firestore').DocumentReference, data: Record<string, unknown> }>} */
  const slotOps = new Map();
  /** @type {Set<string>} */
  const linkedTeacherUids = new Set();

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const sectionCode = String(row.sectionCode ?? row.sectionName ?? '').trim();
    const dayCode =
      normalizeDayOfWeek(row.dayOfWeek ?? row.day) ||
      String(row.dayOfWeek ?? row.day ?? '')
        .trim()
        .toUpperCase();
    const start = String(row.startTime ?? row.start ?? '').trim();
    const end = String(row.endTime ?? row.end ?? '').trim();
    const roomId = String(row.roomId ?? row.roomNodeId ?? '').trim();
    const subjectCode = String(row.subjectCode ?? '').trim();
    const scheduleCode = String(row.scheduleCode ?? '').trim();
    const teacherEmail = normalizeEmail(row.teacherEmail);
    const teacherUid = teacherEmail
      ? teacherUidByEmail.get(teacherEmail) || ''
      : '';

    const sectionId = `${campusId}__${slugify(sectionCode)}`;

    const existingSectionOp = sectionOps.get(sectionId);
    const sectionData = existingSectionOp
      ? { ...existingSectionOp.data }
      : {
          id: sectionId,
          campusId,
          code: sectionCode,
          sectionCode,
          name: sectionCode,
          updatedAt: serverTimestamp(),
        };

    if (subjectCode) {
      sectionData.subjectCode = subjectCode;
    }
    if (scheduleCode) {
      sectionData.scheduleCode = scheduleCode;
    }
    if (teacherUid) {
      sectionData.teacherUid = teacherUid;
      linkedTeacherUids.add(teacherUid);
    }

    sectionOps.set(sectionId, {
      ref: doc(db, 'sections', sectionId),
      data: sectionData,
    });

    const slotId = `${sectionId}__${dayCode}__${start.replace(':', '')}__${end.replace(':', '')}__${slugify(roomId)}`;
    if (!slotOps.has(slotId)) {
      /** @type {Record<string, unknown>} */
      const slotData = {
        id: slotId,
        campusId,
        sectionId,
        sectionCode,
        day: dayCode,
        dayOfWeek: dayCode,
        start,
        startTime: start,
        end,
        endTime: end,
        roomId,
        roomNodeId: roomId,
        updatedAt: serverTimestamp(),
      };

      if (subjectCode) {
        slotData.subjectCode = subjectCode;
      }
      if (scheduleCode) {
        slotData.scheduleCode = scheduleCode;
      }
      if (teacherUid) {
        slotData.teacherUid = teacherUid;
      }
      if (teacherEmail) {
        slotData.teacherEmail = teacherEmail;
      }

      slotOps.set(slotId, {
        ref: doc(db, 'scheduleSlots', slotId),
        data: slotData,
      });
    }
  }

  await commitChunkedOperations([...sectionOps.values(), ...slotOps.values()]);

  return {
    sectionsCount: sectionOps.size,
    slotsCount: slotOps.size,
    teachersLinkedCount: linkedTeacherUids.size,
    unresolvedTeacherEmails,
  };
}
