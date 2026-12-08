#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import Papa from 'papaparse';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const DEFAULT_CAMPUS_ID = 'cit-u';
const DEFAULT_SERVICE_ACCOUNT_PATH = 'serviceAccountKey.json';

const EXPECTED_COLUMNS = Object.freeze([
  'studentNo',
  'displayName',
  'email',
  'role',
  'sectionName',
  'password',
]);

const REQUIRED_COLUMNS = Object.freeze(['displayName', 'email', 'role']);

const VALID_ROLES = new Set(['student', 'teacher', 'coordinator', 'admin']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Converts a string into the same deterministic Firestore document slug used
 * by `src/services/RosterImporter.js`.
 *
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
 * Parses CLI flags:
 * - `--csv <path>` / `--csv=<path>` (required)
 * - `--campus <campusId>` / `--campus=<campusId>` (default: `cit-u`)
 * - `--key <path>` / `--key=<path>` (optional override for serviceAccountKey.json)
 * - `--help` / `-h`
 *
 * @param {string[]} argv
 * @returns {{ csvPath: string, campusId: string, keyPath: string, help: boolean }}
 */
export function parseCliArgs(argv) {
  let csvPath = '';
  let campusId = DEFAULT_CAMPUS_ID;
  let keyPath = '';
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--csv') {
      csvPath = String(argv[i + 1] ?? '').trim();
      i += 1;
    } else if (arg.startsWith('--csv=')) {
      csvPath = arg.slice('--csv='.length).trim();
    } else if (arg === '--campus') {
      campusId = String(argv[i + 1] ?? '').trim() || DEFAULT_CAMPUS_ID;
      i += 1;
    } else if (arg.startsWith('--campus=')) {
      campusId = arg.slice('--campus='.length).trim() || DEFAULT_CAMPUS_ID;
    } else if (arg === '--key') {
      keyPath = String(argv[i + 1] ?? '').trim();
      i += 1;
    } else if (arg.startsWith('--key=')) {
      keyPath = arg.slice('--key='.length).trim();
    }
  }

  return { csvPath, campusId, keyPath, help };
}

/**
 * Parses and validates an account provisioning CSV.
 * Expected columns: `studentNo,displayName,email,role,sectionName,password`.
 *
 * @param {string} csvText
 * @returns {{
 *   rows: Array<{
 *     rowNumber: number,
 *     studentNo: string,
 *     displayName: string,
 *     email: string,
 *     role: string,
 *     sectionName: string,
 *     password: string,
 *   }>,
 *   errors: Array<{ rowNumber: number, message: string }>,
 * }}
 */
export function parseProvisioningCsv(csvText) {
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
    transformHeader: (header) => header.trim(),
  });

  const headers = parsed.meta?.fields || [];
  const missingColumns = REQUIRED_COLUMNS.filter(
    (col) => !headers.includes(col),
  );

  if (missingColumns.length > 0) {
    return {
      rows: [],
      errors: [
        {
          rowNumber: 1,
          message: `Missing required column(s): ${missingColumns.join(', ')}. Expected header: ${EXPECTED_COLUMNS.join(',')}.`,
        },
      ],
    };
  }

  const rows = [];
  const errors = [];

  for (let i = 0; i < parsed.data.length; i += 1) {
    const raw = parsed.data[i] || {};
    const rowNumber = i + 2;

    const studentNo = String(raw.studentNo ?? '').trim();
    const displayName = String(raw.displayName ?? '').trim();
    const email = String(raw.email ?? '')
      .trim()
      .toLowerCase();
    const role = String(raw.role ?? '')
      .trim()
      .toLowerCase();
    const sectionName = String(raw.sectionName ?? '').trim();
    const password = String(raw.password ?? '').trim();

    const rowErrors = [];

    if (!displayName) {
      rowErrors.push('displayName is required');
    }

    if (!email) {
      rowErrors.push('email is required');
    } else if (!EMAIL_REGEX.test(email)) {
      rowErrors.push(`invalid email format ("${email}")`);
    }

    if (!role) {
      rowErrors.push('role is required');
    } else if (!VALID_ROLES.has(role)) {
      rowErrors.push(
        `invalid role "${role}" (expected student, teacher, coordinator, or admin)`,
      );
    }

    if (rowErrors.length > 0) {
      errors.push({
        rowNumber,
        message: `${rowErrors.join('; ')}.`,
      });
    } else {
      rows.push({
        rowNumber,
        studentNo,
        displayName,
        email,
        role,
        sectionName,
        password,
      });
    }
  }

  return { rows, errors };
}

/**
 * Initializes the Firebase Admin SDK using `--key`, `GOOGLE_APPLICATION_CREDENTIALS`,
 * or `./serviceAccountKey.json`.
 *
 * @param {string} [explicitKeyPath]
 * @returns {{ auth: import('firebase-admin/auth').Auth, db: import('firebase-admin/firestore').Firestore }}
 */
function initFirebaseAdmin(explicitKeyPath) {
  if (getApps().length === 0) {
    const candidatePath =
      explicitKeyPath ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      DEFAULT_SERVICE_ACCOUNT_PATH;
    const resolvedKeyPath = path.resolve(process.cwd(), candidatePath);

    if (!fs.existsSync(resolvedKeyPath)) {
      throw new Error(
        `Firebase service account key not found at "${resolvedKeyPath}". ` +
          `Download your service account JSON from Firebase Console, save it as ` +
          `"${DEFAULT_SERVICE_ACCOUNT_PATH}" in the project root (or set GOOGLE_APPLICATION_CREDENTIALS / --key), and retry.`,
      );
    }

    const serviceAccount = JSON.parse(fs.readFileSync(resolvedKeyPath, 'utf8'));
    initializeApp({
      credential: cert(serviceAccount),
    });
  }

  return {
    auth: getAuth(),
    db: getFirestore(),
  };
}

/**
 * Formats a clean ASCII summary table for created vs. updated resources.
 *
 * @param {{
 *   authAccounts: { created: number, updated: number, failed: number },
 *   userProfiles: { created: number, updated: number, failed: number },
 *   sections: { created: number, updated: number, failed: number },
 *   enrollments: { created: number, updated: number, failed: number },
 * }} summary
 * @returns {string}
 */
export function formatSummaryTable(summary) {
  const entries = [
    ['Auth Accounts', summary.authAccounts],
    ['User Profiles (users)', summary.userProfiles],
    ['Sections (sections)', summary.sections],
    ['Enrollments (enrollments)', summary.enrollments],
  ];

  const headers = ['Resource', 'Created', 'Updated', 'Failed', 'Total'];
  const tableRows = entries.map(([label, counts]) => {
    const total = counts.created + counts.updated;
    return [
      label,
      String(counts.created),
      String(counts.updated),
      String(counts.failed),
      String(total),
    ];
  });

  const widths = headers.map((header, colIdx) =>
    Math.max(
      header.length,
      ...tableRows.map((row) => row[colIdx].length),
    ),
  );

  const border = `+${widths.map((w) => '-'.repeat(w + 2)).join('+')}+`;
  const formatRow = (cells) =>
    `|${cells
      .map((cell, idx) =>
        idx === 0
          ? ` ${cell.padEnd(widths[idx])} `
          : ` ${cell.padStart(widths[idx])} `,
      )
      .join('|')}|`;

  return [
    border,
    formatRow(headers),
    border,
    ...tableRows.map(formatRow),
    border,
  ].join('\n');
}

/**
 * Provisions Firebase Auth accounts, `users/{uid}` profiles, `sections/{sectionId}`,
 * and student `enrollments/{sectionId}__{uid}` from validated CSV rows.
 *
 * @param {{
 *   auth: import('firebase-admin/auth').Auth,
 *   db: import('firebase-admin/firestore').Firestore,
 *   campusId: string,
 *   rows: Array<{
 *     rowNumber: number,
 *     studentNo: string,
 *     displayName: string,
 *     email: string,
 *     role: string,
 *     sectionName: string,
 *     password: string,
 *   }>,
 * }} params
 */
export async function provisionAccounts({ auth, db, campusId, rows }) {
  const summary = {
    authAccounts: { created: 0, updated: 0, failed: 0 },
    userProfiles: { created: 0, updated: 0, failed: 0 },
    sections: { created: 0, updated: 0, failed: 0 },
    enrollments: { created: 0, updated: 0, failed: 0 },
  };

  /** @type {Map<string, 'created' | 'updated'>} */
  const authOutcomeByUid = new Map();
  /** @type {Map<string, 'created' | 'updated'>} */
  const profileOutcomeByUid = new Map();
  /** @type {Map<string, 'created' | 'updated'>} */
  const sectionOutcomeById = new Map();
  /** @type {Map<string, 'created' | 'updated'>} */
  const enrollmentOutcomeById = new Map();
  /** @type {Array<{ rowNumber: number, email: string, message: string }>} */
  const rowErrors = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];

    try {
      // a. Look up user by email in Firebase Auth; create if not found.
      let userRecord = null;
      let createdAuthAccount = false;

      try {
        userRecord = await auth.getUserByEmail(row.email);
      } catch (error) {
        if (error?.code !== 'auth/user-not-found') {
          throw error;
        }
      }

      if (!userRecord) {
        if (!row.password || row.password.length < 6) {
          throw new Error(
            'password (minimum 6 characters) is required to create a new Firebase Auth account.',
          );
        }

        userRecord = await auth.createUser({
          email: row.email,
          password: row.password,
          displayName: row.displayName,
        });
        createdAuthAccount = true;
      } else if (userRecord.displayName !== row.displayName) {
        userRecord = await auth.updateUser(userRecord.uid, {
          displayName: row.displayName,
        });
      }

      const uid = userRecord.uid;
      if (!authOutcomeByUid.has(uid)) {
        authOutcomeByUid.set(uid, createdAuthAccount ? 'created' : 'updated');
      }

      // b. Upsert users/{uid} using the exact schema Hudyat expects.
      const userRef = db.collection('users').doc(uid);
      const existingUserSnap = await userRef.get();
      const userPayload = {
        uid,
        email: row.email,
        displayName: row.displayName,
        role: row.role,
        campusId,
        active: true,
        updatedAt: FieldValue.serverTimestamp(),
      };

      if (!existingUserSnap.exists) {
        userPayload.createdAt = FieldValue.serverTimestamp();
      }

      if (row.role === 'student' && row.studentNo) {
        userPayload.studentNo = row.studentNo;
        userPayload.studentNumber = row.studentNo;
      }

      await userRef.set(userPayload, { merge: true });

      if (!profileOutcomeByUid.has(uid)) {
        profileOutcomeByUid.set(
          uid,
          existingUserSnap.exists ? 'updated' : 'created',
        );
      }

      // c. Ensure section exists; link teacherUid or upsert student enrollment.
      if (row.sectionName) {
        const sectionId = `${campusId}__${slugify(row.sectionName)}`;
        const sectionRef = db.collection('sections').doc(sectionId);
        const existingSectionSnap = await sectionRef.get();

        const sectionPayload = {
          id: sectionId,
          campusId,
          code: row.sectionName,
          name: row.sectionName,
          updatedAt: FieldValue.serverTimestamp(),
        };

        if (!existingSectionSnap.exists) {
          sectionPayload.createdAt = FieldValue.serverTimestamp();
        }

        if (row.role === 'teacher') {
          sectionPayload.teacherUid = uid;
        }

        await sectionRef.set(sectionPayload, { merge: true });

        if (!sectionOutcomeById.has(sectionId)) {
          sectionOutcomeById.set(
            sectionId,
            existingSectionSnap.exists ? 'updated' : 'created',
          );
        }

        if (row.role === 'student') {
          const enrollmentId = `${sectionId}__${uid}`;
          const enrollmentRef = db.collection('enrollments').doc(enrollmentId);
          const existingEnrollmentSnap = await enrollmentRef.get();

          await enrollmentRef.set(
            {
              id: enrollmentId,
              campusId,
              sectionId,
              studentUid: uid,
              enrolledAt: FieldValue.serverTimestamp(),
            },
            { merge: true },
          );

          if (!enrollmentOutcomeById.has(enrollmentId)) {
            enrollmentOutcomeById.set(
              enrollmentId,
              existingEnrollmentSnap.exists ? 'updated' : 'created',
            );
          }
        }
      }
    } catch (error) {
      summary.authAccounts.failed += 1;
      rowErrors.push({
        rowNumber: row.rowNumber,
        email: row.email,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  for (const outcome of authOutcomeByUid.values()) {
    summary.authAccounts[outcome] += 1;
  }
  for (const outcome of profileOutcomeByUid.values()) {
    summary.userProfiles[outcome] += 1;
  }
  for (const outcome of sectionOutcomeById.values()) {
    summary.sections[outcome] += 1;
  }
  for (const outcome of enrollmentOutcomeById.values()) {
    summary.enrollments[outcome] += 1;
  }

  return { summary, rowErrors };
}

function printUsage() {
  console.log(
    [
      'Usage:',
      '  npm run seed:csv -- --csv <path-to-accounts.csv> [--campus <campusId>] [--key <serviceAccountKey.json>]',
      '',
      'Options:',
      '  --csv <path>       Path to CSV file (required)',
      `  --campus <id>      Campus ID (default: ${DEFAULT_CAMPUS_ID})`,
      `  --key <path>       Path to Firebase service account JSON (default: GOOGLE_APPLICATION_CREDENTIALS or ./${DEFAULT_SERVICE_ACCOUNT_PATH})`,
      '  -h, --help         Show this help message',
      '',
      'CSV Columns:',
      `  ${EXPECTED_COLUMNS.join(',')}`,
    ].join('\n'),
  );
}

async function main() {
  const { csvPath, campusId, keyPath, help } = parseCliArgs(
    process.argv.slice(2),
  );

  if (help) {
    printUsage();
    return;
  }

  if (!csvPath) {
    console.error('Error: --csv <path> is required.\n');
    printUsage();
    process.exitCode = 1;
    return;
  }

  const resolvedCsvPath = path.resolve(process.cwd(), csvPath);
  if (!fs.existsSync(resolvedCsvPath)) {
    console.error(`Error: CSV file not found at "${resolvedCsvPath}".`);
    process.exitCode = 1;
    return;
  }

  const csvText = fs.readFileSync(resolvedCsvPath, 'utf8');
  const { rows, errors: parseErrors } = parseProvisioningCsv(csvText);

  if (parseErrors.length > 0) {
    console.error('CSV validation errors:');
    for (const err of parseErrors) {
      console.error(`  Row ${err.rowNumber}: ${err.message}`);
    }
    if (rows.length === 0) {
      process.exitCode = 1;
      return;
    }
  }

  const { auth, db } = initFirebaseAdmin(keyPath);

  console.log(
    `Provisioning ${rows.length} account(s) for campus "${campusId}" from "${resolvedCsvPath}"...`,
  );

  const { summary, rowErrors } = await provisionAccounts({
    auth,
    db,
    campusId,
    rows,
  });

  console.log('\nProvisioning Summary:');
  console.log(formatSummaryTable(summary));

  if (rowErrors.length > 0) {
    console.error('\nRow errors:');
    for (const err of rowErrors) {
      console.error(`  Row ${err.rowNumber} (${err.email}): ${err.message}`);
    }
    process.exitCode = 1;
  }
}

const currentFilePath = fileURLToPath(import.meta.url);
const isDirectExecution =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === currentFilePath;

if (isDirectExecution) {
  main().catch((error) => {
    console.error(
      `Provisioning failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  });
}
