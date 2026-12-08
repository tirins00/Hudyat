import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Timestamp } from 'firebase/firestore';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockCollection,
  mockOrderBy,
  mockQuery,
  mockOnSnapshot,
} = vi.hoisted(() => ({
  mockCollection: vi.fn((...args) => ({ path: args.slice(1).join('/') })),
  mockOrderBy: vi.fn((...args) => ({ orderByArgs: args })),
  mockQuery: vi.fn((...args) => ({ queryArgs: args })),
  mockOnSnapshot: vi.fn(),
}));

vi.mock('../src/firebase/config.js', () => ({ db: {} }));

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    collection: (...args) => mockCollection(...args),
    orderBy: (...args) => mockOrderBy(...args),
    query: (...args) => mockQuery(...args),
    onSnapshot: (...args) => mockOnSnapshot(...args),
  };
});

import HeadcountGroupTable from '../src/components/teacher/HeadcountGroupTable.jsx';
import HeadcountRosterTable from '../src/components/teacher/HeadcountRosterTable.jsx';
import HeadcountSummaryCards from '../src/components/teacher/HeadcountSummaryCards.jsx';
import {
  createDrillService,
  createFirestoreDrillStore,
  createInMemoryDrillStore,
} from '../src/services/DrillService.js';
import {
  HEADCOUNT_SCOPES,
  HeadcountService,
  NOT_IN_CLASS_GROUP,
  ROSTER_STATUSES,
  filterExpectedEntriesByTeacherScope,
  isAssemblyDeadlinePassed,
  resolveHeadcountDrillSelection,
  subscribeActiveHeadcountDrill,
} from '../src/services/HeadcountService.js';
import { DRILL_PHASES } from '../src/types/models.js';

describe('HeadcountBoard active drill auto-selection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('auto-selects active (dch/evacuate) drill for the user campus and clears when ended', async () => {
    const store = createInMemoryDrillStore({
      drills: [
        {
          id: 'other-campus-drill',
          campusId: 'other-campus',
          title: 'Other Campus Active Drill',
          phase: DRILL_PHASES.DCH,
          startedAtMillis: 3_000,
        },
        {
          id: 'test1',
          campusId: 'cit-u',
          title: 'Previous Ended Drill',
          phase: DRILL_PHASES.ENDED,
          startedAtMillis: 2_000,
        },
        {
          id: 'test2',
          campusId: 'cit-u',
          title: 'Active CIT-U Drill',
          phase: DRILL_PHASES.DCH,
          startedAtMillis: 2_500,
        },
      ],
    });
    const drillService = createDrillService(store);

    const observed = [];
    const unsubscribe = subscribeActiveHeadcountDrill({
      campusId: 'cit-u',
      drillService,
      onActiveDrill: (drill) => observed.push(drill),
    });

    await vi.waitFor(() => {
      expect(observed.length).toBeGreaterThanOrEqual(1);
    });

    // Picks active DCH drill `test2` in `cit-u`, ignoring `other-campus` and `ended`
    expect(observed.at(-1)?.id).toBe('test2');
    expect(observed.at(-1)?.phase).toBe(DRILL_PHASES.DCH);

    // Advances to EVACUATE -> still auto-selected
    await drillService.advanceDrillPhase('test2');
    await vi.waitFor(() => {
      expect(observed.at(-1)?.phase).toBe(DRILL_PHASES.EVACUATE);
    });
    expect(observed.at(-1)?.id).toBe('test2');

    // Ends drill -> clears auto-selected active drill
    await drillService.endDrill('test2');
    await vi.waitFor(() => {
      expect(observed.at(-1)).toBeNull();
    });

    // Starting a new drill in `cit-u` auto-selects it immediately
    await drillService.startDrill({
      id: 'test3',
      campusId: 'cit-u',
      title: 'Follow-up Drill',
    });
    await vi.waitFor(() => {
      expect(observed.at(-1)?.id).toBe('test3');
    });

    unsubscribe();
  });

  it('uses the same Firestore drills query as DrillDashboard to auto-select an active drill', () => {
    const unsubSpy = vi.fn();
    mockOnSnapshot.mockImplementation((_q, onNext) => {
      onNext({
        docs: [
          {
            id: 'other-live',
            data: () => ({
              campusId: 'cebu-north',
              title: 'Other Campus Drill',
              phase: DRILL_PHASES.EVACUATE,
            }),
          },
          {
            id: 'test2',
            data: () => ({
              campusId: 'cit-u',
              title: 'CIT-U Test 2',
              phase: DRILL_PHASES.EVACUATE,
            }),
          },
          {
            id: 'test1',
            data: () => ({
              campusId: 'cit-u',
              title: 'CIT-U Test 1',
              phase: DRILL_PHASES.ENDED,
            }),
          },
        ],
      });
      return unsubSpy;
    });

    const drillService = createDrillService(createFirestoreDrillStore({}));
    let selectedDrill = null;

    const unsubscribe = subscribeActiveHeadcountDrill({
      campusId: 'cit-u',
      drillService,
      onActiveDrill: (drill) => {
        selectedDrill = drill;
      },
    });

    expect(mockCollection).toHaveBeenCalledWith({}, 'drills');
    expect(mockOrderBy).toHaveBeenCalledWith('startedAt', 'desc');
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockOnSnapshot).toHaveBeenCalledTimes(1);
    expect(selectedDrill).toMatchObject({
      id: 'test2',
      campusId: 'cit-u',
      phase: DRILL_PHASES.EVACUATE,
    });

    unsubscribe();
    expect(unsubSpy).toHaveBeenCalledTimes(1);
  });

  it('auto-populates active drillId unless the user manually types another ID', () => {
    const activeDrill = { id: 'test2', campusId: 'cit-u', phase: DRILL_PHASES.DCH };

    // No manual input and no campuses/{campusId}.activeDrillId -> auto-populates `test2`
    expect(
      resolveHeadcountDrillSelection({
        manualDrillId: '',
        activeDrill,
        campusActiveDrillId: null,
      }),
    ).toEqual({
      autoDrillId: 'test2',
      effectiveDrillId: 'test2',
      drillIdInputValue: 'test2',
    });

    // User manually types another drill ID -> preserves manual override
    expect(
      resolveHeadcountDrillSelection({
        manualDrillId: 'test1',
        activeDrill,
        campusActiveDrillId: null,
      }),
    ).toEqual({
      autoDrillId: 'test2',
      effectiveDrillId: 'test1',
      drillIdInputValue: 'test1',
    });

    // No active drill and no manual input -> stays empty (no bogus `active-drill`)
    expect(
      resolveHeadcountDrillSelection({
        manualDrillId: '',
        activeDrill: null,
        campusActiveDrillId: null,
      }),
    ).toEqual({
      autoDrillId: '',
      effectiveDrillId: '',
      drillIdInputValue: '',
    });
  });
});

describe('HeadcountBoard deadline-gated missing counts, teacher scoping, and live roster', () => {
  const deadlineMs = 1_700_000_300_000;
  const beforeDeadline = new Date(deadlineMs - 60_000);
  const afterDeadline = new Date(deadlineMs + 60_000);

  const sections = [
    {
      id: 'cit-u__sec-it342-hc',
      campusId: 'cit-u',
      code: 'SEC-IT342-HC',
      name: 'SEC-IT342-HC',
      teacherUid: 'teacher-hc-1',
    },
    {
      id: 'cit-u__bsit-3b',
      campusId: 'cit-u',
      code: 'BSIT-3B',
      name: 'BSIT-3B',
      teacherUid: 'teacher-other',
    },
  ];

  const users = [
    {
      uid: 'stu-1',
      displayName: 'Ana Cruz',
      studentNo: '2024-00101',
      role: 'student',
      campusId: 'cit-u',
    },
    {
      uid: 'stu-2',
      displayName: 'Ben Reyes',
      studentNo: '2024-00102',
      role: 'student',
      campusId: 'cit-u',
    },
    {
      uid: 'stu-3',
      displayName: 'Cara Lim',
      studentNo: '2024-00103',
      role: 'student',
      campusId: 'cit-u',
    },
    {
      uid: 'stu-4',
      displayName: 'Dan Santos',
      studentNo: '2024-00104',
      role: 'student',
      campusId: 'cit-u',
    },
    {
      uid: 'stu-5',
      displayName: 'Eva Tan',
      studentNo: '2024-00105',
      role: 'student',
      campusId: 'cit-u',
    },
    {
      uid: 'stu-other-sec',
      displayName: 'Faye Gomez',
      studentNo: '2024-00201',
      role: 'student',
      campusId: 'cit-u',
    },
    {
      uid: 'stu-nic',
      displayName: 'Gino Uy',
      studentNo: '2024-00301',
      role: 'student',
      campusId: 'cit-u',
    },
  ];

  const expectedEntries = [
    ...['stu-1', 'stu-2', 'stu-3', 'stu-4', 'stu-5'].map((uid) => ({
      id: uid,
      drillId: 'test2',
      studentUid: uid,
      sectionId: 'cit-u__sec-it342-hc',
      teacherUid: 'teacher-hc-1',
      roomNodeId: 'NGE-301',
    })),
    {
      id: 'stu-other-sec',
      drillId: 'test2',
      studentUid: 'stu-other-sec',
      sectionId: 'cit-u__bsit-3b',
      teacherUid: 'teacher-other',
      roomNodeId: 'NGE-302',
    },
    {
      id: 'stu-nic',
      drillId: 'test2',
      studentUid: 'stu-nic',
      group: NOT_IN_CLASS_GROUP,
      sectionId: '',
      teacherUid: '',
      roomNodeId: '',
    },
  ];

  it('keeps missing = 0 during DCH and Evacuate pre-deadline, then flips unaccounted into missing post-deadline', () => {
    const checkIns = [
      {
        studentUid: 'stu-1',
        drillId: 'test2',
        method: 'qr',
        assemblyNodeId: 'ASM-QUAD',
        checkedInBy: 'stu-1',
        checkedInAt: Timestamp.fromMillis(deadlineMs - 120_000),
      },
    ];

    const classEntries = expectedEntries.slice(0, 5);

    // Phase 1: DCH -> missing MUST be 0 (even if a deadline timestamp exists)
    const dchDrill = {
      id: 'test2',
      campusId: 'cit-u',
      title: 'Test 2',
      phase: DRILL_PHASES.DCH,
      deadlineAt: null,
    };
    const dchService = new HeadcountService({
      drill: dchDrill,
      expectedEntries: classEntries,
      checkIns,
      users,
      sections,
    });
    expect(isAssemblyDeadlinePassed(dchDrill, afterDeadline)).toBe(false);
    expect(dchService.totals(afterDeadline)).toEqual({
      expected: 5,
      accounted: 1,
      pending: 0,
      unaccounted: 4,
      missing: 0,
      late: 0,
    });
    expect(dchService.counts(afterDeadline)[0].missing).toBe(0);
    expect(dchService.counts(afterDeadline)[0].unaccounted).toBe(4);
    expect(dchService.missing(afterDeadline)).toEqual([]);

    // Phase 2: Evacuate BEFORE deadline -> missing MUST remain 0
    const evacuateDrill = {
      id: 'test2',
      campusId: 'cit-u',
      title: 'Test 2',
      phase: DRILL_PHASES.EVACUATE,
      deadlineAt: Timestamp.fromMillis(deadlineMs),
    };
    const evacService = new HeadcountService({
      drill: evacuateDrill,
      expectedEntries: classEntries,
      checkIns,
      users,
      sections,
    });
    expect(isAssemblyDeadlinePassed(evacuateDrill, beforeDeadline)).toBe(false);
    expect(evacService.totals(beforeDeadline)).toEqual({
      expected: 5,
      accounted: 1,
      pending: 0,
      unaccounted: 4,
      missing: 0,
      late: 0,
    });
    expect(evacService.counts(beforeDeadline)[0].missing).toBe(0);
    expect(evacService.missing(beforeDeadline)).toEqual([]);

    // Pre-deadline UI cards & group table display 0 Missing with unaccounted helper
    const preDeadlineCardsHtml = renderToStaticMarkup(
      createElement(HeadcountSummaryCards, {
        totals: evacService.totals(beforeDeadline),
        isDeadlinePassed: false,
      }),
    );
    expect(preDeadlineCardsHtml).toContain('4 unaccounted before deadline');

    const preDeadlineGroupHtml = renderToStaticMarkup(
      createElement(HeadcountGroupTable, {
        groupCounts: evacService.counts(beforeDeadline),
        isDeadlinePassed: false,
      }),
    );
    expect(preDeadlineGroupHtml).toContain('(4 unaccounted)');

    // Phase 2: Evacuate AFTER deadline -> remaining 4 unaccounted become missing
    expect(isAssemblyDeadlinePassed(evacuateDrill, afterDeadline)).toBe(true);
    expect(evacService.totals(afterDeadline)).toEqual({
      expected: 5,
      accounted: 1,
      pending: 0,
      unaccounted: 4,
      missing: 4,
      late: 0,
    });
    expect(evacService.counts(afterDeadline)[0].missing).toBe(4);
    expect(evacService.missing(afterDeadline)).toHaveLength(4);
  });

  it('scopes teacher Headcount Board to assigned sections by default and supports All Campus toggle', () => {
    const teacherScoped = filterExpectedEntriesByTeacherScope({
      expectedEntries,
      sections,
      teacherUid: 'teacher-hc-1',
      scope: HEADCOUNT_SCOPES.MY_SECTIONS,
    });

    expect(teacherScoped).toHaveLength(5);
    expect(
      teacherScoped.every((e) => e.sectionId === 'cit-u__sec-it342-hc'),
    ).toBe(true);

    const drill = {
      id: 'test2',
      campusId: 'cit-u',
      title: 'Test 2',
      phase: DRILL_PHASES.DCH,
      deadlineAt: null,
    };

    const teacherService = new HeadcountService({
      drill,
      expectedEntries: teacherScoped,
      checkIns: [],
      users,
      sections,
    });
    expect(teacherService.totals(beforeDeadline).expected).toBe(5);
    expect(teacherService.counts(beforeDeadline)).toHaveLength(1);
    expect(teacherService.counts(beforeDeadline)[0].group).toBe('SEC-IT342-HC');

    // Switching to All Campus includes other sections + Not in class (7 total)
    const campusScoped = filterExpectedEntriesByTeacherScope({
      expectedEntries,
      sections,
      teacherUid: 'teacher-hc-1',
      scope: HEADCOUNT_SCOPES.ALL_CAMPUS,
    });
    const campusService = new HeadcountService({
      drill,
      expectedEntries: campusScoped,
      checkIns: [],
      users,
      sections,
    });
    expect(campusService.totals(beforeDeadline).expected).toBe(7);
    expect(campusService.counts(beforeDeadline).map((g) => g.group)).toEqual([
      'BSIT-3B',
      'SEC-IT342-HC',
      NOT_IN_CLASS_GROUP,
    ]);
  });

  it('computes and renders a live Student Roster with ACCOUNTED, PENDING, UNACCOUNTED, MISSING, and SOS statuses', () => {
    const evacuateDrill = {
      id: 'test2',
      campusId: 'cit-u',
      title: 'Test 2',
      phase: DRILL_PHASES.EVACUATE,
      deadlineAt: Timestamp.fromMillis(deadlineMs),
    };

    const classEntries = expectedEntries.slice(0, 5);
    const checkIns = [
      {
        studentUid: 'stu-1',
        drillId: 'test2',
        method: 'qr',
        assemblyNodeId: 'ASM-QUAD',
        checkedInBy: 'stu-1',
        checkedInAt: Timestamp.fromMillis(deadlineMs - 100_000),
      },
      {
        studentUid: 'stu-2',
        drillId: 'test2',
        method: 'peer',
        assemblyNodeId: 'ASM-QUAD',
        checkedInBy: 'stu-1',
        verifiedBy: null,
        checkedInAt: Timestamp.fromMillis(deadlineMs - 90_000),
      },
    ];
    const sosAlerts = [
      {
        id: 'sos-stu-5',
        uid: 'stu-5',
        status: 'active',
        message: 'Injured ankle',
      },
    ];

    const service = new HeadcountService({
      drill: evacuateDrill,
      expectedEntries: classEntries,
      checkIns,
      users,
      sections,
    });

    // Pre-deadline roster: SOS, PENDING, UNACCOUNTED (x2), ACCOUNTED
    const preRows = service.roster(beforeDeadline, { sosAlerts });
    const preStatusByUid = Object.fromEntries(
      preRows.map((r) => [r.studentUid, r.status]),
    );
    expect(preStatusByUid).toEqual({
      'stu-1': ROSTER_STATUSES.ACCOUNTED,
      'stu-2': ROSTER_STATUSES.PENDING,
      'stu-3': ROSTER_STATUSES.UNACCOUNTED,
      'stu-4': ROSTER_STATUSES.UNACCOUNTED,
      'stu-5': ROSTER_STATUSES.SOS,
    });

    const preRosterHtml = renderToStaticMarkup(
      createElement(HeadcountRosterTable, {
        rosterRows: preRows,
        groupCounts: service.counts(beforeDeadline),
      }),
    );
    expect(preRosterHtml).toContain('Student Roster');
    expect(preRosterHtml).toContain('Ana Cruz');
    expect(preRosterHtml).toContain('2024-00101');
    expect(preRosterHtml).toContain('ACCOUNTED');
    expect(preRosterHtml).toContain('PENDING');
    expect(preRosterHtml).toContain('UNACCOUNTED');
    expect(preRosterHtml).toContain('SOS');
    expect(preRosterHtml).toContain('Injured ankle');
    expect(preRosterHtml).not.toContain('MISSING');

    // Post-deadline roster: UNACCOUNTED flips to MISSING, and new check-in flips stu-3 to ACCOUNTED
    const updatedService = new HeadcountService({
      drill: evacuateDrill,
      expectedEntries: classEntries,
      checkIns: [
        ...checkIns,
        {
          studentUid: 'stu-3',
          drillId: 'test2',
          method: 'teacher',
          assemblyNodeId: 'ASM-QUAD',
          checkedInBy: 'teacher-hc-1',
          checkedInAt: Timestamp.fromMillis(deadlineMs + 10_000),
        },
      ],
      users,
      sections,
    });

    const postRows = updatedService.roster(afterDeadline, { sosAlerts });
    const postStatusByUid = Object.fromEntries(
      postRows.map((r) => [r.studentUid, r.status]),
    );
    expect(postStatusByUid).toEqual({
      'stu-1': ROSTER_STATUSES.ACCOUNTED,
      'stu-2': ROSTER_STATUSES.PENDING,
      'stu-3': ROSTER_STATUSES.ACCOUNTED,
      'stu-4': ROSTER_STATUSES.MISSING,
      'stu-5': ROSTER_STATUSES.SOS,
    });

    const postRosterHtml = renderToStaticMarkup(
      createElement(HeadcountRosterTable, {
        rosterRows: postRows,
        groupCounts: updatedService.counts(afterDeadline),
      }),
    );
    expect(postRosterHtml).toContain('Dan Santos');
    expect(postRosterHtml).toContain('2024-00104');
    expect(postRosterHtml).toContain('MISSING');
    expect(postRosterHtml).toContain('Late');
  });
});
