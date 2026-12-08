import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockWriteBatch,
  mockDoc,
  mockCollection,
  mockQuery,
  mockWhere,
  mockGetDocs,
  mockServerTimestamp,
} = vi.hoisted(() => ({
  mockWriteBatch: vi.fn(),
  mockDoc: vi.fn((...args) => ({ path: args.slice(1).join('/') })),
  mockCollection: vi.fn((...args) => ({ path: args.slice(1).join('/') })),
  mockQuery: vi.fn((...args) => ({ queryArgs: args })),
  mockWhere: vi.fn((...args) => ({ whereArgs: args })),
  mockGetDocs: vi.fn(),
  mockServerTimestamp: vi.fn(() => 'SERVER_TIMESTAMP'),
}));

vi.mock('../src/firebase/config.js', () => ({ db: {} }));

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

import {
  SAMPLE_ROSTER_CSV,
  SAMPLE_SCHEDULE_CSV,
  importRosterToFirestore,
  parseRosterCsv,
  parseScheduleCsv,
} from '../src/services/RosterImporter.js';

describe('RosterImporter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  describe('parseRosterCsv', () => {
    it('parses a valid roster CSV with zero errors', () => {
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
          email: 'ana.cruz@cit.edu',
          sectionName: 'BSIT-3A',
        },
        {
          studentNo: '2024-00102',
          name: 'Ben Reyes',
          email: 'ben.reyes@cit.edu',
          sectionName: 'BSIT-3B',
        },
      ]);
    });

    it('reports missing required columns at row 1', () => {
      const csv = [
        'studentNo,name,email',
        '2024-00101,Ana Cruz,ana.cruz@cit.edu',
      ].join('\n');

      const { rows, errors } = parseRosterCsv(csv);

      expect(rows).toEqual([]);
      expect(errors).toHaveLength(1);
      expect(errors[0].rowNumber).toBe(1);
      expect(errors[0].message).toContain('sectionName');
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

    it('validates the built-in SAMPLE_ROSTER_CSV cleanly', () => {
      const { rows, errors } = parseRosterCsv(SAMPLE_ROSTER_CSV);
      expect(errors).toEqual([]);
      expect(rows.length).toBeGreaterThanOrEqual(6);
    });
  });

  describe('parseScheduleCsv', () => {
    it('parses a valid schedule CSV with zero errors', () => {
      const csv = [
        'sectionName,day,start,end,roomId',
        'BSIT-3A,MON,08:00,10:00,NGE-301',
        'BSIT-3B,sat,13:30,15:00,NGE-302',
      ].join('\n');

      const { rows, errors } = parseScheduleCsv(csv);

      expect(errors).toEqual([]);
      expect(rows).toEqual([
        {
          sectionName: 'BSIT-3A',
          day: 'MON',
          start: '08:00',
          end: '10:00',
          roomId: 'NGE-301',
        },
        {
          sectionName: 'BSIT-3B',
          day: 'SAT',
          start: '13:30',
          end: '15:00',
          roomId: 'NGE-302',
        },
      ]);
    });

    it('rejects invalid day values (e.g. SUN or MONDAY) with exact row numbers', () => {
      const csv = [
        'sectionName,day,start,end,roomId',
        'BSIT-3A,MON,08:00,10:00,NGE-301',
        'BSIT-3A,SUN,08:00,10:00,NGE-301',
        'BSIT-3B,MONDAY,09:00,11:00,NGE-302',
      ].join('\n');

      const { rows, errors } = parseScheduleCsv(csv);

      expect(rows).toHaveLength(1);
      expect(errors).toHaveLength(2);
      expect(errors[0].rowNumber).toBe(3);
      expect(errors[0].message).toContain('SUN');
      expect(errors[1].rowNumber).toBe(4);
      expect(errors[1].message).toContain('MONDAY');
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

    it('validates the built-in SAMPLE_SCHEDULE_CSV cleanly', () => {
      const { rows, errors } = parseScheduleCsv(SAMPLE_SCHEDULE_CSV);
      expect(errors).toEqual([]);
      expect(rows.length).toBeGreaterThanOrEqual(12);
    });
  });

  describe('importRosterToFirestore', () => {
    it('reuses existing Auth UID for email-matched users in both users and enrollments, and falls back to synthetic ID only when unmatched', async () => {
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

      expect(summary).toEqual({
        sectionsCount: 1,
        studentsCount: 2,
        enrollmentsCount: 2,
      });
      expect(mockCommit).toHaveBeenCalledTimes(1);

      // Verify campus + normalized lowercase email queries were issued
      expect(mockWhere).toHaveBeenCalledWith('campusId', '==', 'cit-u');
      expect(mockWhere).toHaveBeenCalledWith('email', '==', 'ana.cruz@cit.edu');
      expect(mockWhere).toHaveBeenCalledWith('email', '==', 'ben.reyes@cit.edu');

      // Existing email-matched user reuses real Auth UID in users/{existingUid}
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

      // Must NOT create a synthetic user doc for the email-matched student
      const syntheticAnaWrite = batchSetCalls.find(
        (call) => call.ref.path === 'users/student__cit-u__2024-00101',
      );
      expect(syntheticAnaWrite).toBeUndefined();

      // Existing email-matched user reuses real Auth UID in enrollments
      const existingEnrollmentWrite = batchSetCalls.find(
        (call) =>
          call.ref.path === 'enrollments/cit-u__bsit-3a__authUidAna123',
      );
      expect(existingEnrollmentWrite).toBeDefined();
      expect(existingEnrollmentWrite.options).toEqual({ merge: true });
      expect(existingEnrollmentWrite.data).toEqual({
        id: 'cit-u__bsit-3a__authUidAna123',
        campusId: 'cit-u',
        sectionId: 'cit-u__bsit-3a',
        studentUid: 'authUidAna123',
        enrolledAt: 'SERVER_TIMESTAMP',
      });

      // Unmatched email falls back to synthetic student ID in both users and enrollments
      const fallbackUserWrite = batchSetCalls.find(
        (call) => call.ref.path === 'users/student__cit-u__2024-00102',
      );
      expect(fallbackUserWrite).toBeDefined();
      expect(fallbackUserWrite.data).toMatchObject({
        uid: 'student__cit-u__2024-00102',
        email: 'ben.reyes@cit.edu',
        displayName: 'Ben Reyes',
        studentNo: '2024-00102',
        studentNumber: '2024-00102',
        role: 'student',
        active: true,
        campusId: 'cit-u',
      });

      const fallbackEnrollmentWrite = batchSetCalls.find(
        (call) =>
          call.ref.path ===
          'enrollments/cit-u__bsit-3a__student__cit-u__2024-00102',
      );
      expect(fallbackEnrollmentWrite).toBeDefined();
      expect(fallbackEnrollmentWrite.data).toMatchObject({
        id: 'cit-u__bsit-3a__student__cit-u__2024-00102',
        campusId: 'cit-u',
        sectionId: 'cit-u__bsit-3a',
        studentUid: 'student__cit-u__2024-00102',
      });
    });
  });
});
