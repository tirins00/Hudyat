import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockWriteBatch,
  mockDoc,
  mockCollection,
  mockQuery,
  mockWhere,
  mockGetDocs,
  mockServerTimestamp,
  mockInitializeApp,
  mockDeleteApp,
  mockGetAuth,
  mockCreateUserWithEmailAndPassword,
  mockSignOut,
  mockFirebaseConfig,
} = vi.hoisted(() => ({
  mockWriteBatch: vi.fn(),
  mockDoc: vi.fn((...args) => ({ path: args.slice(1).join('/') })),
  mockCollection: vi.fn((...args) => ({ path: args.slice(1).join('/') })),
  mockQuery: vi.fn((...args) => ({ queryArgs: args })),
  mockWhere: vi.fn((...args) => ({ whereArgs: args })),
  mockGetDocs: vi.fn(),
  mockServerTimestamp: vi.fn(() => 'SERVER_TIMESTAMP'),
  mockInitializeApp: vi.fn((_config, name) => ({ name })),
  mockDeleteApp: vi.fn(() => Promise.resolve()),
  mockGetAuth: vi.fn((app) => ({ app })),
  mockCreateUserWithEmailAndPassword: vi.fn(),
  mockSignOut: vi.fn(() => Promise.resolve()),
  mockFirebaseConfig: {
    apiKey: 'test-api-key',
    authDomain: 'test.firebaseapp.com',
    projectId: 'test-project',
  },
}));

vi.mock('../src/firebase/config.js', () => ({
  db: {},
  firebaseConfig: mockFirebaseConfig,
}));

vi.mock('firebase/app', () => ({
  initializeApp: (...args) => mockInitializeApp(...args),
  deleteApp: (...args) => mockDeleteApp(...args),
}));

vi.mock('firebase/auth', () => ({
  getAuth: (...args) => mockGetAuth(...args),
  createUserWithEmailAndPassword: (...args) =>
    mockCreateUserWithEmailAndPassword(...args),
  signOut: (...args) => mockSignOut(...args),
}));

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    writeBatch: (...args) => mockWriteBatch(...args),
    doc: (...args) => mockDoc(...args),
    collection: (...args) => mockCollection(...args),
    query: (...args) => mockQuery(...args),
    where: (...args) => mockWhere(...args),
    getDocs: (...args) => mockGetDocs(...args),
    serverTimestamp: (...args) => mockServerTimestamp(...args),
  };
});

import RosterCsvPanel from '../src/components/coordinator/RosterCsvPanel.jsx';
import ScheduleCsvPanel from '../src/components/coordinator/ScheduleCsvPanel.jsx';
import {
  SAMPLE_ROSTER_CSV,
  SAMPLE_SCHEDULE_CSV,
  importRosterToFirestore,
  importSchedulesToFirestore,
  parseClassMetadataFromFilename,
  parseRosterCsv,
  parseScheduleCsv,
} from '../src/services/RosterImporter.js';

describe('RosterImporter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('parseRosterCsv', () => {
    it('parses a legacy roster CSV with zero errors', () => {
      const csv = [
        'studentNo,name,email,sectionName',
        '2024-00101,Ana Cruz,Ana.Cruz@cit.edu,BSIT-3A',
        '2024-00102,Ben Reyes,ben.reyes@cit.edu,BSIT-3B',
      ].join('\n');

      const { rows, errors } = parseRosterCsv(csv);

      expect(errors).toEqual([]);
      expect(rows).toEqual([
        {
          studentNo: '2024-00101',
          name: 'Ana Cruz',
          displayName: 'Ana Cruz',
          email: 'ana.cruz@cit.edu',
          role: 'student',
          sectionName: 'BSIT-3A',
          sectionCode: 'BSIT-3A',
          password: '',
        },
        {
          studentNo: '2024-00102',
          name: 'Ben Reyes',
          displayName: 'Ben Reyes',
          email: 'ben.reyes@cit.edu',
          role: 'student',
          sectionName: 'BSIT-3B',
          sectionCode: 'BSIT-3B',
          password: '',
        },
      ]);
    });

    it('parses the exact email,displayName,role,studentNo,sectionCode,password headers and validates min 6-char password', () => {
      const csv = [
        'email,displayName,role,studentNo,sectionCode,password',
        'Maria.Santos@cit.edu,Maria Santos,teacher,,BSIT-3A,Hudyat2026!',
        'ana.cruz@cit.edu,Ana Cruz,student,2024-00101,BSIT-3A,secret123',
        'short.pw@cit.edu,Short Pw,student,2024-00102,BSIT-3A,12345',
      ].join('\n');

      const { rows, errors } = parseRosterCsv(csv);

      expect(rows).toHaveLength(2);
      expect(rows[0]).toEqual({
        studentNo: '',
        name: 'Maria Santos',
        displayName: 'Maria Santos',
        email: 'maria.santos@cit.edu',
        role: 'teacher',
        sectionName: 'BSIT-3A',
        sectionCode: 'BSIT-3A',
        password: 'Hudyat2026!',
      });
      expect(rows[1]).toEqual({
        studentNo: '2024-00101',
        name: 'Ana Cruz',
        displayName: 'Ana Cruz',
        email: 'ana.cruz@cit.edu',
        role: 'student',
        sectionName: 'BSIT-3A',
        sectionCode: 'BSIT-3A',
        password: 'secret123',
      });

      expect(errors).toHaveLength(1);
      expect(errors[0].rowNumber).toBe(4);
      expect(errors[0].message).toContain('password must be at least 6 characters');
    });

    it('parses the 5-column uniform class-list format with file-level sectionCode, subjectCode, and scheduleCode options', () => {
      const csv = [
        'email,displayName,role,studentNo,password',
        'Maria.Santos@cit.edu,Maria Santos,teacher,,Hudyat2026!',
        'ana.cruz@cit.edu,Ana Cruz,student,2024-00101,secret123',
      ].join('\n');

      const { rows, errors, hasSectionColumn } = parseRosterCsv(csv, {
        sectionCode: 'CSIT342-BSIT-3A',
        subjectCode: 'CSIT342',
        scheduleCode: 'SCHED-3A',
      });

      expect(hasSectionColumn).toBe(false);
      expect(errors).toEqual([]);
      expect(rows).toEqual([
        {
          studentNo: '',
          name: 'Maria Santos',
          displayName: 'Maria Santos',
          email: 'maria.santos@cit.edu',
          role: 'teacher',
          sectionName: 'CSIT342-BSIT-3A',
          sectionCode: 'CSIT342-BSIT-3A',
          subjectCode: 'CSIT342',
          scheduleCode: 'SCHED-3A',
          password: 'Hudyat2026!',
        },
        {
          studentNo: '2024-00101',
          name: 'Ana Cruz',
          displayName: 'Ana Cruz',
          email: 'ana.cruz@cit.edu',
          role: 'student',
          sectionName: 'CSIT342-BSIT-3A',
          sectionCode: 'CSIT342-BSIT-3A',
          subjectCode: 'CSIT342',
          scheduleCode: 'SCHED-3A',
          password: 'secret123',
        },
      ]);
    });

    it('reports missing required columns at row 1', () => {
      const csv = [
        'studentNo,name',
        '2024-00101,Ana Cruz',
      ].join('\n');

      const { rows, errors } = parseRosterCsv(csv);

      expect(rows).toEqual([]);
      expect(errors).toHaveLength(1);
      expect(errors[0].rowNumber).toBe(1);
      expect(errors[0].message).toContain('email');
    });

    it('reports invalid email and missing field errors with exact row numbers', () => {
      const csv = [
        'studentNo,name,email,sectionName',
        '2024-00101,Ana Cruz,ana.cruz@cit.edu,BSIT-3A',
        '2024-00102,Ben Reyes,not-an-email,BSIT-3A',
        ',Missing No,missing.no@cit.edu,BSIT-3B',
        '2024-00104,No Section,no.section@cit.edu,',
      ].join('\n');

      const { rows, errors } = parseRosterCsv(csv);

      expect(rows).toHaveLength(1);
      expect(rows[0].studentNo).toBe('2024-00101');

      expect(errors).toHaveLength(3);
      expect(errors[0].rowNumber).toBe(3);
      expect(errors[0].message.toLowerCase()).toContain('email');
      expect(errors[1].rowNumber).toBe(4);
      expect(errors[1].message).toContain('studentNo');
      expect(errors[2].rowNumber).toBe(5);
      expect(errors[2].message).toContain('sectionName');
    });

    it('validates the built-in 5-column SAMPLE_ROSTER_CSV cleanly with password column and file-level metadata', () => {
      const headerLine = SAMPLE_ROSTER_CSV.split('\n')[0];
      expect(headerLine).toBe(
        'email,displayName,role,studentNo,password',
      );
      const { rows, errors, hasSectionColumn } = parseRosterCsv(
        SAMPLE_ROSTER_CSV,
        {
          sectionCode: 'CSIT342-BSIT-3A',
          subjectCode: 'CSIT342',
          scheduleCode: 'SCHED-3A',
        },
      );
      expect(hasSectionColumn).toBe(false);
      expect(errors).toEqual([]);
      expect(rows.length).toBeGreaterThanOrEqual(6);
      expect(rows.every((r) => r.password.length >= 6)).toBe(true);
      expect(rows.every((r) => r.sectionCode === 'CSIT342-BSIT-3A')).toBe(true);
      expect(rows.every((r) => r.subjectCode === 'CSIT342')).toBe(true);
      expect(rows.every((r) => r.scheduleCode === 'SCHED-3A')).toBe(true);
    });
  });

  describe('parseClassMetadataFromFilename', () => {
    it('extracts subjectCode, sectionCode, and scheduleCode from supported filename patterns', () => {
      expect(
        parseClassMetadataFromFilename('CSIT342_BSIT-3A_SCHED-3A.csv'),
      ).toEqual({
        subjectCode: 'CSIT342',
        sectionCode: 'BSIT-3A',
        scheduleCode: 'SCHED-3A',
      });

      expect(
        parseClassMetadataFromFilename('clean-roster-CSIT342-BSIT-3A.csv'),
      ).toEqual({
        subjectCode: 'CSIT342',
        sectionCode: 'CSIT342-BSIT-3A',
        scheduleCode: '',
      });

      expect(
        parseClassMetadataFromFilename(
          'clean-roster-CSIT342-BSIT-3A-SCHED-3A.csv',
        ),
      ).toEqual({
        subjectCode: 'CSIT342',
        sectionCode: 'CSIT342-BSIT-3A',
        scheduleCode: 'SCHED-3A',
      });

      expect(
        parseClassMetadataFromFilename('hudyat-sample-roster.csv'),
      ).toEqual({
        subjectCode: '',
        sectionCode: '',
        scheduleCode: '',
      });
    });
  });

  describe('parseScheduleCsv', () => {
    it('parses legacy schedule headers and normalizes short, full, and numeric day names', () => {
      const csv = [
        'sectionName,day,start,end,roomId',
        'BSIT-3A,MON,08:00,10:00,NGE-301',
        'BSIT-3B,sat,13:30,15:00,NGE-302',
        'BSIT-3C,Monday,09:00,11:00,NGE-303',
        'BSIT-3D,4,14:00,16:00,NGE-304',
      ].join('\n');

      const { rows, errors } = parseScheduleCsv(csv);

      expect(errors).toEqual([]);
      expect(rows).toEqual([
        {
          sectionName: 'BSIT-3A',
          sectionCode: 'BSIT-3A',
          teacherEmail: '',
          day: 'MON',
          dayOfWeek: 'MON',
          start: '08:00',
          startTime: '08:00',
          end: '10:00',
          endTime: '10:00',
          roomId: 'NGE-301',
        },
        {
          sectionName: 'BSIT-3B',
          sectionCode: 'BSIT-3B',
          teacherEmail: '',
          day: 'SAT',
          dayOfWeek: 'SAT',
          start: '13:30',
          startTime: '13:30',
          end: '15:00',
          endTime: '15:00',
          roomId: 'NGE-302',
        },
        {
          sectionName: 'BSIT-3C',
          sectionCode: 'BSIT-3C',
          teacherEmail: '',
          day: 'MON',
          dayOfWeek: 'MON',
          start: '09:00',
          startTime: '09:00',
          end: '11:00',
          endTime: '11:00',
          roomId: 'NGE-303',
        },
        {
          sectionName: 'BSIT-3D',
          sectionCode: 'BSIT-3D',
          teacherEmail: '',
          day: 'THU',
          dayOfWeek: 'THU',
          start: '14:00',
          startTime: '14:00',
          end: '16:00',
          endTime: '16:00',
          roomId: 'NGE-304',
        },
      ]);
    });

    it('parses the exact sectionCode,teacherEmail,roomId,dayOfWeek,startTime,endTime headers', () => {
      const csv = [
        'sectionCode,teacherEmail,roomId,dayOfWeek,startTime,endTime',
        'BSIT-3A,Maria.Santos@cit.edu,NGE-301,Wed,08:00,10:30',
      ].join('\n');

      const { rows, errors } = parseScheduleCsv(csv);

      expect(errors).toEqual([]);
      expect(rows).toEqual([
        {
          sectionName: 'BSIT-3A',
          sectionCode: 'BSIT-3A',
          teacherEmail: 'maria.santos@cit.edu',
          day: 'WED',
          dayOfWeek: 'WED',
          start: '08:00',
          startTime: '08:00',
          end: '10:30',
          endTime: '10:30',
          roomId: 'NGE-301',
        },
      ]);
    });

    it('rejects Sunday and unrecognized day values with exact row numbers', () => {
      const csv = [
        'sectionName,day,start,end,roomId',
        'BSIT-3A,MON,08:00,10:00,NGE-301',
        'BSIT-3A,SUN,08:00,10:00,NGE-301',
        'BSIT-3B,FUNDAY,09:00,11:00,NGE-302',
      ].join('\n');

      const { rows, errors } = parseScheduleCsv(csv);

      expect(rows).toHaveLength(1);
      expect(errors).toHaveLength(2);
      expect(errors[0].rowNumber).toBe(3);
      expect(errors[0].message).toContain('SUN');
      expect(errors[1].rowNumber).toBe(4);
      expect(errors[1].message).toContain('FUNDAY');
    });

    it('rejects invalid time formats and start >= end with exact row numbers', () => {
      const csv = [
        'sectionName,day,start,end,roomId',
        'BSIT-3A,MON,8:00,10:00,NGE-301',
        'BSIT-3A,TUE,09:00,25:00,NGE-301',
        'BSIT-3B,WED,10:00,10:00,NGE-302',
        'BSIT-3B,THU,14:00,13:00,NGE-302',
      ].join('\n');

      const { rows, errors } = parseScheduleCsv(csv);

      expect(rows).toEqual([]);
      expect(errors).toHaveLength(4);

      expect(errors[0].rowNumber).toBe(2);
      expect(errors[0].message).toContain('start');

      expect(errors[1].rowNumber).toBe(3);
      expect(errors[1].message).toContain('end');

      expect(errors[2].rowNumber).toBe(4);
      expect(errors[2].message).toContain('earlier than end time');

      expect(errors[3].rowNumber).toBe(5);
      expect(errors[3].message).toContain('earlier than end time');
    });

    it('accepts optional subjectCode and scheduleCode columns in schedule CSV', () => {
      const csv = [
        'sectionCode,teacherEmail,roomId,dayOfWeek,startTime,endTime,subjectCode,scheduleCode',
        'CSIT342-BSIT-3A,Maria.Santos@cit.edu,NGE-301,Wed,08:00,10:30,CSIT342,SCHED-3A',
      ].join('\n');

      const { rows, errors } = parseScheduleCsv(csv);

      expect(errors).toEqual([]);
      expect(rows).toEqual([
        {
          sectionName: 'CSIT342-BSIT-3A',
          sectionCode: 'CSIT342-BSIT-3A',
          teacherEmail: 'maria.santos@cit.edu',
          day: 'WED',
          dayOfWeek: 'WED',
          start: '08:00',
          startTime: '08:00',
          end: '10:30',
          endTime: '10:30',
          roomId: 'NGE-301',
          subjectCode: 'CSIT342',
          scheduleCode: 'SCHED-3A',
        },
      ]);
    });

    it('validates the built-in SAMPLE_SCHEDULE_CSV cleanly', () => {
      const headerLine = SAMPLE_SCHEDULE_CSV.split('\n')[0];
      expect(headerLine).toBe(
        'sectionCode,teacherEmail,roomId,dayOfWeek,startTime,endTime',
      );
      const { rows, errors } = parseScheduleCsv(SAMPLE_SCHEDULE_CSV);
      expect(errors).toEqual([]);
      expect(rows.length).toBeGreaterThanOrEqual(12);
    });
  });

  describe('importRosterToFirestore', () => {
    it('reuses existing Auth UID for email-matched users when no password is provided, without initializing a secondary app', async () => {
      const batchSetCalls = [];
      const mockCommit = vi.fn().mockResolvedValue(undefined);
      mockWriteBatch.mockReturnValue({
        set: vi.fn((ref, data, options) => {
          batchSetCalls.push({ ref, data, options });
        }),
        commit: mockCommit,
      });

      mockGetDocs.mockImplementation(async (q) => {
        const filters = (q?.queryArgs || []).slice(1);
        const emailFilter = filters.find(
          (f) => f?.whereArgs?.[0] === 'email' && f?.whereArgs?.[1] === '==',
        );
        const queriedEmail = emailFilter?.whereArgs?.[2];

        if (queriedEmail === 'ana.cruz@cit.edu') {
          return {
            docs: [
              {
                id: 'student__cit-u__2024-00101',
                data: () => ({ email: 'ana.cruz@cit.edu', campusId: 'cit-u' }),
              },
              {
                id: 'authUidAna123',
                data: () => ({ email: 'ana.cruz@cit.edu', campusId: 'cit-u' }),
              },
            ],
          };
        }

        return { docs: [] };
      });

      const summary = await importRosterToFirestore({
        campusId: 'cit-u',
        rows: [
          {
            studentNo: '2024-00101',
            name: 'Ana Marie Cruz',
            email: 'Ana.Cruz@CIT.EDU',
            sectionName: 'BSIT-3A',
          },
          {
            studentNo: '2024-00102',
            name: 'Ben Reyes',
            email: 'ben.reyes@cit.edu',
            sectionName: 'BSIT-3A',
          },
        ],
      });

      expect(mockInitializeApp).not.toHaveBeenCalled();
      expect(mockDeleteApp).not.toHaveBeenCalled();

      expect(summary).toEqual({
        sectionsCount: 1,
        studentsCount: 2,
        teachersCount: 0,
        usersCount: 2,
        enrollmentsCount: 2,
        authCreatedCount: 0,
        existingLinkedCount: 1,
        errors: [],
      });
      expect(mockCommit).toHaveBeenCalledTimes(1);

      expect(mockWhere).toHaveBeenCalledWith('campusId', '==', 'cit-u');
      expect(mockWhere).toHaveBeenCalledWith('email', '==', 'ana.cruz@cit.edu');
      expect(mockWhere).toHaveBeenCalledWith('email', '==', 'ben.reyes@cit.edu');

      const existingUserWrite = batchSetCalls.find(
        (call) => call.ref.path === 'users/authUidAna123',
      );
      expect(existingUserWrite).toBeDefined();
      expect(existingUserWrite.options).toEqual({ merge: true });
      expect(existingUserWrite.data).toEqual({
        uid: 'authUidAna123',
        email: 'ana.cruz@cit.edu',
        displayName: 'Ana Marie Cruz',
        studentNumber: '2024-00101',
        studentNo: '2024-00101',
        role: 'student',
        active: true,
        campusId: 'cit-u',
        updatedAt: 'SERVER_TIMESTAMP',
      });

      const syntheticAnaWrite = batchSetCalls.find(
        (call) => call.ref.path === 'users/student__cit-u__2024-00101',
      );
      expect(syntheticAnaWrite).toBeUndefined();

      const existingEnrollmentWrite = batchSetCalls.find(
        (call) =>
          call.ref.path === 'enrollments/cit-u__bsit-3a__authUidAna123',
      );
      expect(existingEnrollmentWrite).toBeDefined();
      expect(existingEnrollmentWrite.data).toEqual({
        id: 'cit-u__bsit-3a__authUidAna123',
        campusId: 'cit-u',
        sectionId: 'cit-u__bsit-3a',
        sectionCode: 'BSIT-3A',
        studentUid: 'authUidAna123',
        enrolledAt: 'SERVER_TIMESTAMP',
      });

      const fallbackUserWrite = batchSetCalls.find(
        (call) => call.ref.path === 'users/student__cit-u__2024-00102',
      );
      expect(fallbackUserWrite).toBeDefined();
      expect(fallbackUserWrite.data).toMatchObject({
        uid: 'student__cit-u__2024-00102',
        email: 'ben.reyes@cit.edu',
      });
    });

    it('creates Firebase Auth accounts on a secondary app, signs out between users, deletes secondary app, and handles auth/email-already-in-use gracefully', async () => {
      const batchSetCalls = [];
      const mockCommit = vi.fn().mockResolvedValue(undefined);
      mockWriteBatch.mockReturnValue({
        set: vi.fn((ref, data, options) => {
          batchSetCalls.push({ ref, data, options });
        }),
        commit: mockCommit,
      });

      mockGetDocs.mockImplementation(async (q) => {
        const filters = (q?.queryArgs || []).slice(1);
        const emailFilter = filters.find(
          (f) => f?.whereArgs?.[0] === 'email' && f?.whereArgs?.[1] === '==',
        );
        const queriedEmail = emailFilter?.whereArgs?.[2];

        if (queriedEmail === 'existing.student@cit.edu') {
          return {
            docs: [
              {
                id: 'realAuthUidExisting',
                data: () => ({
                  email: 'existing.student@cit.edu',
                  campusId: 'cit-u',
                }),
              },
            ],
          };
        }

        return { docs: [] };
      });

      mockCreateUserWithEmailAndPassword.mockImplementation(
        async (_auth, email) => {
          if (email === 'existing.student@cit.edu') {
            const err = new Error('Email already in use');
            err.code = 'auth/email-already-in-use';
            throw err;
          }
          if (email === 'maria.santos@cit.edu') {
            return { user: { uid: 'authUidTeacherMaria' } };
          }
          return { user: { uid: 'authUidNewStudent01' } };
        },
      );

      const progressEvents = [];
      const summary = await importRosterToFirestore({
        campusId: 'cit-u',
        rows: [
          {
            email: 'maria.santos@cit.edu',
            displayName: 'Maria Santos',
            role: 'teacher',
            studentNo: '',
            sectionCode: 'BSIT-3A',
            password: 'Password123!',
          },
          {
            email: 'new.student@cit.edu',
            displayName: 'New Student',
            role: 'student',
            studentNo: '2024-00901',
            sectionCode: 'BSIT-3A',
            password: 'Password123!',
          },
          {
            email: 'existing.student@cit.edu',
            displayName: 'Existing Student Updated',
            role: 'student',
            studentNo: '2024-00902',
            sectionCode: 'BSIT-3A',
            password: 'Password123!',
          },
        ],
        onProgress: (ev) => progressEvents.push(ev),
      });

      // Secondary app created with roster-import-secondary-* prefix and deleted in finally
      expect(mockInitializeApp).toHaveBeenCalledTimes(1);
      expect(mockInitializeApp.mock.calls[0][0]).toEqual(mockFirebaseConfig);
      expect(mockInitializeApp.mock.calls[0][1]).toMatch(
        /^roster-import-secondary-\d+$/,
      );
      expect(mockGetAuth).toHaveBeenCalledTimes(1);
      expect(mockCreateUserWithEmailAndPassword).toHaveBeenCalledTimes(3);
      // signOut called on secondaryAuth after every attempt (3 users)
      expect(mockSignOut).toHaveBeenCalledTimes(3);
      expect(mockDeleteApp).toHaveBeenCalledTimes(1);

      expect(summary).toEqual({
        sectionsCount: 1,
        studentsCount: 2,
        teachersCount: 1,
        usersCount: 3,
        enrollmentsCount: 2,
        authCreatedCount: 2,
        existingLinkedCount: 1,
        errors: [],
      });
      expect(progressEvents.some((e) => e.stage === 'auth')).toBe(true);
      expect(progressEvents.at(-1)?.stage).toBe('done');

      // Teacher Auth UID linked on section and user doc (and NOT enrolled as student)
      const sectionWrite = batchSetCalls.find(
        (call) => call.ref.path === 'sections/cit-u__bsit-3a',
      );
      expect(sectionWrite?.data).toMatchObject({
        id: 'cit-u__bsit-3a',
        code: 'BSIT-3A',
        teacherUid: 'authUidTeacherMaria',
      });
      const teacherUserWrite = batchSetCalls.find(
        (call) => call.ref.path === 'users/authUidTeacherMaria',
      );
      expect(teacherUserWrite?.data).toMatchObject({
        uid: 'authUidTeacherMaria',
        role: 'teacher',
        email: 'maria.santos@cit.edu',
      });
      expect(
        batchSetCalls.find((c) =>
          c.ref.path.includes('enrollments/cit-u__bsit-3a__authUidTeacherMaria'),
        ),
      ).toBeUndefined();

      // New student uses returned Firebase Auth UID in both users and enrollments
      expect(
        batchSetCalls.find((c) => c.ref.path === 'users/authUidNewStudent01')
          ?.data,
      ).toMatchObject({
        uid: 'authUidNewStudent01',
        email: 'new.student@cit.edu',
        studentNo: '2024-00901',
      });
      expect(
        batchSetCalls.find(
          (c) =>
            c.ref.path === 'enrollments/cit-u__bsit-3a__authUidNewStudent01',
        )?.data,
      ).toMatchObject({
        studentUid: 'authUidNewStudent01',
        sectionId: 'cit-u__bsit-3a',
      });

      // Existing student with auth/email-already-in-use preserves realAuthUidExisting
      expect(
        batchSetCalls.find((c) => c.ref.path === 'users/realAuthUidExisting')
          ?.data,
      ).toMatchObject({
        uid: 'realAuthUidExisting',
        displayName: 'Existing Student Updated',
        email: 'existing.student@cit.edu',
      });
      expect(
        batchSetCalls.find(
          (c) =>
            c.ref.path === 'enrollments/cit-u__bsit-3a__realAuthUidExisting',
        )?.data,
      ).toMatchObject({
        studentUid: 'realAuthUidExisting',
        sectionId: 'cit-u__bsit-3a',
        sectionCode: 'BSIT-3A',
      });
    });

    it('applies file-level sectionCode, subjectCode, and scheduleCode to uniform 5-column rows and persists them onto sections and enrollments', async () => {
      const batchSetCalls = [];
      const mockCommit = vi.fn().mockResolvedValue(undefined);
      mockWriteBatch.mockReturnValue({
        set: vi.fn((ref, data, options) => {
          batchSetCalls.push({ ref, data, options });
        }),
        commit: mockCommit,
      });
      mockGetDocs.mockResolvedValue({ docs: [] });

      const uniformRows = [
        {
          email: 'maria.santos@cit.edu',
          displayName: 'Maria Santos',
          role: 'teacher',
          studentNo: '',
          sectionCode: '',
          password: '',
        },
        {
          email: 'ana.cruz@cit.edu',
          displayName: 'Ana Cruz',
          role: 'student',
          studentNo: '2024-00101',
          sectionCode: '',
          password: '',
        },
      ];

      // Supports positional (rows, options) calling convention as well as object params
      const summary = await importRosterToFirestore(uniformRows, {
        campusId: 'cit-u',
        sectionCode: 'CSIT342-BSIT-3A',
        subjectCode: 'CSIT342',
        scheduleCode: 'SCHED-3A',
      });

      expect(summary.sectionsCount).toBe(1);
      expect(summary.enrollmentsCount).toBe(1);

      const sectionWrite = batchSetCalls.find(
        (c) => c.ref.path === 'sections/cit-u__csit342-bsit-3a',
      );
      expect(sectionWrite?.data).toMatchObject({
        id: 'cit-u__csit342-bsit-3a',
        code: 'CSIT342-BSIT-3A',
        sectionCode: 'CSIT342-BSIT-3A',
        subjectCode: 'CSIT342',
        scheduleCode: 'SCHED-3A',
      });

      const enrollmentWrite = batchSetCalls.find((c) =>
        c.ref.path.startsWith('enrollments/cit-u__csit342-bsit-3a__'),
      );
      expect(enrollmentWrite?.data).toMatchObject({
        sectionId: 'cit-u__csit342-bsit-3a',
        sectionCode: 'CSIT342-BSIT-3A',
        subjectCode: 'CSIT342',
        scheduleCode: 'SCHED-3A',
      });

      // Throws if student rows have neither per-row nor file-level sectionCode
      await expect(
        importRosterToFirestore(uniformRows, { campusId: 'cit-u' }),
      ).rejects.toThrow(/sectionCode is required/i);
    });
  });

  describe('importSchedulesToFirestore', () => {
    it('resolves teacherEmail to the teacher real Firestore/Auth uid and links section + scheduleSlot', async () => {
      const batchSetCalls = [];
      const mockCommit = vi.fn().mockResolvedValue(undefined);
      mockWriteBatch.mockReturnValue({
        set: vi.fn((ref, data, options) => {
          batchSetCalls.push({ ref, data, options });
        }),
        commit: mockCommit,
      });

      mockGetDocs.mockImplementation(async (q) => {
        const filters = (q?.queryArgs || []).slice(1);
        const emailFilter = filters.find(
          (f) => f?.whereArgs?.[0] === 'email' && f?.whereArgs?.[1] === '==',
        );
        if (emailFilter?.whereArgs?.[2] === 'maria.santos@cit.edu') {
          return {
            docs: [
              {
                id: 'authUidTeacherMaria',
                data: () => ({
                  email: 'maria.santos@cit.edu',
                  role: 'teacher',
                  campusId: 'cit-u',
                }),
              },
            ],
          };
        }
        return { docs: [] };
      });

      const summary = await importSchedulesToFirestore({
        campusId: 'cit-u',
        rows: [
          {
            sectionCode: 'BSIT-3A',
            teacherEmail: 'maria.santos@cit.edu',
            roomId: 'NGE-301',
            dayOfWeek: 'Monday',
            startTime: '08:00',
            endTime: '10:00',
          },
          {
            sectionCode: 'BSIT-3B',
            teacherEmail: 'missing.teacher@cit.edu',
            roomId: 'NGE-302',
            dayOfWeek: 'Tue',
            startTime: '10:00',
            endTime: '12:00',
          },
        ],
      });

      expect(summary).toEqual({
        sectionsCount: 2,
        slotsCount: 2,
        teachersLinkedCount: 1,
        unresolvedTeacherEmails: ['missing.teacher@cit.edu'],
      });

      const secA = batchSetCalls.find(
        (c) => c.ref.path === 'sections/cit-u__bsit-3a',
      );
      expect(secA?.data).toMatchObject({
        id: 'cit-u__bsit-3a',
        code: 'BSIT-3A',
        teacherUid: 'authUidTeacherMaria',
      });

      const slotA = batchSetCalls.find(
        (c) =>
          c.ref.path === 'scheduleSlots/cit-u__bsit-3a__MON__0800__1000__nge-301',
      );
      expect(slotA?.data).toMatchObject({
        day: 'MON',
        dayOfWeek: 'MON',
        start: '08:00',
        startTime: '08:00',
        end: '10:00',
        endTime: '10:00',
        roomId: 'NGE-301',
        roomNodeId: 'NGE-301',
        teacherUid: 'authUidTeacherMaria',
        teacherEmail: 'maria.santos@cit.edu',
      });
    });

    it('persists optional subjectCode and scheduleCode onto sections and scheduleSlots', async () => {
      const batchSetCalls = [];
      mockWriteBatch.mockReturnValue({
        set: vi.fn((ref, data, options) => {
          batchSetCalls.push({ ref, data, options });
        }),
        commit: vi.fn().mockResolvedValue(undefined),
      });
      mockGetDocs.mockResolvedValue({ docs: [] });

      await importSchedulesToFirestore({
        campusId: 'cit-u',
        rows: [
          {
            sectionCode: 'CSIT342-BSIT-3A',
            teacherEmail: '',
            roomId: 'NGE-301',
            dayOfWeek: 'Mon',
            startTime: '08:00',
            endTime: '10:00',
            subjectCode: 'CSIT342',
            scheduleCode: 'SCHED-3A',
          },
        ],
      });

      const sec = batchSetCalls.find(
        (c) => c.ref.path === 'sections/cit-u__csit342-bsit-3a',
      );
      expect(sec?.data).toMatchObject({
        sectionCode: 'CSIT342-BSIT-3A',
        subjectCode: 'CSIT342',
        scheduleCode: 'SCHED-3A',
      });

      const slot = batchSetCalls.find(
        (c) =>
          c.ref.path ===
          'scheduleSlots/cit-u__csit342-bsit-3a__MON__0800__1000__nge-301',
      );
      expect(slot?.data).toMatchObject({
        sectionCode: 'CSIT342-BSIT-3A',
        subjectCode: 'CSIT342',
        scheduleCode: 'SCHED-3A',
      });
    });
  });

  describe('RosterCsvPanel and ScheduleCsvPanel UI', () => {
    it('renders 5-column helper text, class-assignment bar, preview metadata badge, and omits Section column for uniform sections', () => {
      const uniformHtml = renderToStaticMarkup(
        createElement(RosterCsvPanel, {
          fileName: 'CSIT342_BSIT-3A_SCHED-3A.csv',
          rows: [
            {
              studentNo: '2024-00101',
              displayName: 'Ana Cruz',
              email: 'ana.cruz@cit.edu',
              role: 'student',
              sectionCode: 'CSIT342-BSIT-3A',
              subjectCode: 'CSIT342',
              scheduleCode: 'SCHED-3A',
              password: 'Password123!',
            },
          ],
          errors: [],
          hasSectionColumn: false,
          subjectCode: 'CSIT342',
          sectionCode: 'CSIT342-BSIT-3A',
          scheduleCode: 'SCHED-3A',
          needsSectionCode: false,
          status: '',
          importError: '',
          isImporting: false,
          canImport: true,
          onFileChange: () => {},
          onImport: () => {},
        }),
      );

      expect(uniformHtml).toContain(
        'email, displayName, role, studentNo, password',
      );
      expect(uniformHtml).toContain('Subject Code');
      expect(uniformHtml).toContain('Section Code');
      expect(uniformHtml).toContain('Schedule Code');
      expect(uniformHtml).toContain(
        'Subject: CSIT342 • Section: CSIT342-BSIT-3A • Schedule: SCHED-3A',
      );
      expect(uniformHtml).not.toContain('>Section</th>');

      // Legacy multi-section CSV retains the Section column
      const multiSectionHtml = renderToStaticMarkup(
        createElement(RosterCsvPanel, {
          fileName: 'legacy-roster.csv',
          rows: [
            {
              studentNo: '2024-00101',
              displayName: 'Ana Cruz',
              email: 'ana.cruz@cit.edu',
              role: 'student',
              sectionCode: 'BSIT-3A',
              password: '',
            },
            {
              studentNo: '2024-00102',
              displayName: 'Ben Reyes',
              email: 'ben.reyes@cit.edu',
              role: 'student',
              sectionCode: 'BSIT-3B',
              password: '',
            },
          ],
          errors: [],
          hasSectionColumn: true,
          status: '',
          importError: '',
          isImporting: false,
          canImport: true,
          onFileChange: () => {},
          onImport: () => {},
        }),
      );
      expect(multiSectionHtml).toContain('>Section</th>');
    });

    it('renders optional Subject and Schedule preview columns in ScheduleCsvPanel when present', () => {
      const html = renderToStaticMarkup(
        createElement(ScheduleCsvPanel, {
          fileName: 'schedule.csv',
          rows: [
            {
              sectionCode: 'CSIT342-BSIT-3A',
              teacherEmail: 'maria.santos@cit.edu',
              roomId: 'NGE-301',
              dayOfWeek: 'MON',
              startTime: '08:00',
              endTime: '10:00',
              subjectCode: 'CSIT342',
              scheduleCode: 'SCHED-3A',
            },
          ],
          errors: [],
          status: '',
          importError: '',
          isImporting: false,
          canImport: true,
          onFileChange: () => {},
          onImport: () => {},
        }),
      );
      expect(html).toContain('subjectCode, scheduleCode');
      expect(html).toContain('>Subject</th>');
      expect(html).toContain('>Schedule</th>');
      expect(html).toContain('CSIT342');
      expect(html).toContain('SCHED-3A');
    });
  });
});
