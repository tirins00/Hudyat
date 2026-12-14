import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { Timestamp } from 'firebase/firestore';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockCollection,
  mockOrderBy,
  mockQuery,
  mockOnSnapshot,
  mockUseHudyatSession,
} = vi.hoisted(() => ({
  mockCollection: vi.fn((...args) => ({ path: args.slice(1).join('/') })),
  mockOrderBy: vi.fn((...args) => ({ orderByArgs: args })),
  mockQuery: vi.fn((...args) => ({ queryArgs: args })),
  mockOnSnapshot: vi.fn(),
  mockUseHudyatSession: vi.fn(),
}));

vi.mock('../src/firebase/config.js', () => ({ auth: {}, db: {} }));
vi.mock('../src/routes/useHudyatSession.js', () => ({
  useHudyatSession: () => mockUseHudyatSession(),
}));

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

import DrillMetricsSummary from '../src/components/coordinator/DrillMetricsSummary.jsx';
import HeadcountGroupTable from '../src/components/teacher/HeadcountGroupTable.jsx';
import HeadcountMissingTable from '../src/components/teacher/HeadcountMissingTable.jsx';
import HeadcountRosterTable from '../src/components/teacher/HeadcountRosterTable.jsx';
import HeadcountSosAlertList from '../src/components/teacher/HeadcountSosAlertList.jsx';
import HeadcountSummaryCards from '../src/components/teacher/HeadcountSummaryCards.jsx';
import { PreferencesContext } from '../src/context/preferencesStore.js';
import HeadcountBoard from '../src/pages/HeadcountBoard.jsx';
import RosterImportPage from '../src/pages/RosterImportPage.jsx';
import { AuthContext } from '../src/routes/authContext.js';
import {
  canViewTotalStudents,
  countRegisteredStudents,
} from '../src/services/CampusRepository.js';
import {
  buildVerifiedDrillConfirmations,
  createDrillService,
  createFirestoreDrillStore,
  createInMemoryDrillStore,
} from '../src/services/DrillService.js';
import {
  HEADCOUNT_SCOPES,
  HeadcountService,
  NOT_IN_CLASS_GROUP,
  ROSTER_STATUSES,
  buildTeacherStandbyRoster,
  detectIncomingCheckInNotification,
  filterExpectedEntriesByTeacherScope,
  isAssemblyDeadlinePassed,
  isDrillActive,
  resolveHeadcountDrillSelection,
  subscribeActiveHeadcountDrill,
} from '../src/services/HeadcountService.js';
import { DRILL_PHASES, ROLES } from '../src/types/models.js';
import {
  SOS_PRESETS,
  acknowledgeSos,
  createMemorySosStore,
  resolveSos,
  sendSos,
} from '../src/services/SosService.js';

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

function renderHeadcountPage({
  user,
  firebaseReady = true,
  activeDrillId = null,
  route = '/headcount',
}) {
  mockUseHudyatSession.mockReturnValue({
    authUser: user,
    activeDrillId,
    firebaseReady,
  });

  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [route] },
      createElement(
        PreferencesContext.Provider,
        {
          value: {
            sidebarCollapsed: false,
            setSidebarCollapsed: () => {},
            toggleSidebarCollapsed: () => {},
            showDemoControls: false,
            setShowDemoControls: () => {},
          },
        },
        createElement(
          AuthContext.Provider,
          {
            value: {
              user,
              loading: false,
              logout: () => Promise.resolve(),
            },
          },
          createElement(HeadcountBoard),
        ),
      ),
    ),
  );
}

describe('Role-focused Headcount Board & table pagination', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('locks Teacher Headcount Board to assigned sections without scope toggle and shows "No active drill" standby copy', () => {
    const teacher = {
      uid: 'teacher-1',
      displayName: 'Ms. Reyes',
      email: 'reyes@cit.edu',
      role: ROLES.TEACHER,
      campusId: 'cit-u',
    };

    // Standby (Live mode, no active drill)
    const standbyHtml = renderHeadcountPage({
      user: teacher,
      firebaseReady: true,
      activeDrillId: null,
      route: '/teacher/headcount',
    });

    expect(standbyHtml).not.toContain('All Campus');
    expect(standbyHtml).not.toContain('Switch between My Sections and All Campus');
    expect(standbyHtml).not.toContain(
      'No expected entries found in your assigned sections for this drill',
    );
    expect(standbyHtml).toContain('No active drill');
    expect(standbyHtml).toContain('Assigned Section Roster');

    // Active drill (Demo mode) still locks teacher to assigned sections without scope toggle
    const activeTeacherHtml = renderHeadcountPage({
      user: teacher,
      firebaseReady: false,
      activeDrillId: null,
      route: '/teacher/headcount',
    });

    expect(activeTeacherHtml).not.toContain('All Campus');
    expect(activeTeacherHtml).not.toContain(
      'Switch between My Sections and All Campus',
    );
    expect(activeTeacherHtml).toContain('IT332-G2');
    expect(activeTeacherHtml).not.toContain('IT332-G1');
    expect(activeTeacherHtml).toContain('Student Roster');
    expect(activeTeacherHtml).toContain('aria-label="Search student roster"');
  });

  it('builds a Teacher standby section roster strictly from sections assigned to teacherUid', () => {
    const standby = buildTeacherStandbyRoster({
      teacherUid: 'teacher-1',
      sections: [
        { id: 'sec-a', code: 'BSIT-3A', teacherUid: 'teacher-1' },
        { id: 'sec-b', code: 'BSIT-3B', teacherUid: 'teacher-2' },
      ],
      enrollments: [
        { id: 'e1', sectionId: 'sec-a', studentUid: 'stu-1' },
        { id: 'e2', sectionId: 'sec-a', studentUid: 'stu-2' },
        { id: 'e3', sectionId: 'sec-b', studentUid: 'stu-3' },
      ],
      users: [
        { uid: 'stu-1', displayName: 'Ana Cruz', studentNo: '2024-0001', role: 'student', active: true },
        { uid: 'stu-2', displayName: 'Ben Lim', studentNo: '2024-0002', role: 'student', active: true },
        { uid: 'stu-3', displayName: 'Cara Tan', studentNo: '2024-0003', role: 'student', active: true },
      ],
    });

    expect(standby.assignedSections).toHaveLength(1);
    expect(standby.groupCounts.map((g) => g.group)).toEqual(['BSIT-3A']);
    expect(standby.rosterRows.map((r) => r.displayName)).toEqual([
      'Ana Cruz',
      'Ben Lim',
    ]);
    expect(standby.rosterRows.every((r) => r.status === ROSTER_STATUSES.STANDBY)).toBe(true);
  });

  it('omits the full Student Roster table and per-class filter tabs on Admin and Coordinator Headcount views', () => {
    for (const role of [ROLES.ADMIN, ROLES.COORDINATOR]) {
      const html = renderHeadcountPage({
        user: {
          uid: `${role}-1`,
          displayName: `${role} user`,
          email: `${role}@cit.edu`,
          role,
          campusId: 'cit-u',
        },
        firebaseReady: false,
        route: '/headcount',
      });

      // Keeps KPI summary cards, GROUP summary table, and Missing exception table
      expect(html).toContain('aria-label="Headcount summary"');
      expect(html).toContain('aria-label="Headcount by group"');
      expect(html).toContain('aria-label="Missing students list"');
      expect(html).toContain('IT332-G1');
      expect(html).toContain('IT332-G2');

      // Removes full Student Roster table & per-class filter tabs
      expect(html).not.toContain('aria-label="Live student roster"');
      expect(html).not.toContain('Student Roster');
      expect(html).not.toContain('Filter student roster by section');
      expect(html).not.toContain('Switch between My Sections and All Campus');
    }
  });

  it('paginates HeadcountRosterTable, HeadcountMissingTable, and HeadcountSosAlertList at 15 rows per page and supports quick search', () => {
    const manyRosterRows = Array.from({ length: 18 }, (_, i) => ({
      studentUid: `stu-${i + 1}`,
      displayName: `Roster Student ${String(i + 1).padStart(2, '0')}`,
      studentNo: `2024-${String(i + 1).padStart(4, '0')}`,
      groupKey: 'sec-a',
      group: 'BSIT-3A',
      displayLabel: 'BSIT-3A',
      status: ROSTER_STATUSES.UNACCOUNTED,
      late: false,
    }));

    const rosterPage1 = renderToStaticMarkup(
      createElement(HeadcountRosterTable, {
        rosterRows: manyRosterRows,
        page: 1,
      }),
    );
    expect(rosterPage1).toContain('aria-label="Search student roster"');
    expect(rosterPage1).toContain('Roster Student 01');
    expect(rosterPage1).toContain('Roster Student 15');
    expect(rosterPage1).not.toContain('Roster Student 16');
    expect(rosterPage1).toContain('Page 1 of 2');

    const rosterFiltered = renderToStaticMarkup(
      createElement(HeadcountRosterTable, {
        rosterRows: manyRosterRows,
        searchQuery: 'Roster Student 18',
      }),
    );
    expect(rosterFiltered).toContain('Roster Student 18');
    expect(rosterFiltered).not.toContain('Roster Student 01');

    const manyMissingRows = Array.from({ length: 18 }, (_, i) => ({
      studentUid: `miss-${i + 1}`,
      studentName: `Missing Student ${String(i + 1).padStart(2, '0')}`,
      expectedRoomLabel: 'ENG 401',
      lastZoneLabel: 'Stairway A',
      alertedName: '—',
      pendingPeerCheckIn: false,
    }));

    const missingPage1 = renderToStaticMarkup(
      createElement(HeadcountMissingTable, {
        isDeadlinePassed: true,
        deadlineMs: 1_700_000_000_000,
        missingRows: manyMissingRows,
        onAlertNearest: () => {},
        page: 1,
      }),
    );
    expect(missingPage1).toContain('Missing Student 01');
    expect(missingPage1).toContain('Missing Student 15');
    expect(missingPage1).not.toContain('Missing Student 16');
    expect(missingPage1).toContain('Showing 1–15 of 18 missing students');

    const manySosAlerts = Array.from({ length: 18 }, (_, i) => ({
      id: `sos-${i + 1}`,
      uid: `stu-${i + 1}`,
      status: 'active',
      message: `Emergency Alert ${String(i + 1).padStart(2, '0')}`,
      zoneLabel: 'Stairway A',
      createdAt: Timestamp.fromMillis(1_700_000_000_000 + i * 1000),
    }));

    const sosPage1 = renderToStaticMarkup(
      createElement(HeadcountSosAlertList, {
        incomingSosAlerts: manySosAlerts,
        resolvedSosCount: 0,
        activeUsersList: [],
        activeNodesList: [],
        activeResponsesList: [],
        onAcknowledgeSos: () => {},
        onResolveSos: () => {},
        page: 1,
      }),
    );
    expect(sosPage1).toContain('Emergency Alert 01');
    expect(sosPage1).toContain('Emergency Alert 15');
    expect(sosPage1).not.toContain('Emergency Alert 16');
    expect(sosPage1).toContain('Showing 1–15 of 18 SOS alerts');
  });

  it('displays live SOS alerts during both DCH (no deadlineAt) and EVACUATE phases and supports Acknowledge/Resolve cleanly', async () => {
    const drillId = 'drill-1796749394074';
    const store = createMemorySosStore();
    const t0 = Timestamp.fromMillis(1_796_749_400_000);

    // Student sends SOS during Phase 1 (DCH) before any evacuation deadlineAt exists
    await sendSos(
      {
        drillId,
        uid: 'stu-dch-1',
        nodeId: 'NGE-301',
        zoneLabel: 'NGE 301',
        message: SOS_PRESETS[1].label,
        note: 'Door jammed during shaking',
      },
      { store, now: () => t0, generateId: () => 'sos-dch-1' },
    );

    const dchDrill = {
      id: drillId,
      campusId: 'cit-u',
      title: 'Live Campus Drill',
      phase: DRILL_PHASES.DCH,
      deadlineAt: null,
    };
    const expectedEntries = [
      {
        id: 'stu-dch-1',
        studentUid: 'stu-dch-1',
        sectionId: 'sec-1',
        group: 'CS-3A',
      },
    ];
    const users = [
      { uid: 'stu-dch-1', displayName: 'Carlo Reyes', role: ROLES.STUDENT },
    ];
    const dchAlerts = store.getAll(drillId);

    // During DCH (no deadlineAt), HeadcountService flags student as SOS and HeadcountSosAlertList renders alert + Acknowledge/Resolve
    const dchService = new HeadcountService({
      drill: dchDrill,
      expectedEntries,
      checkIns: [],
      responses: [],
      alerts: [],
      users,
      sections: [{ id: 'sec-1', code: 'CS-3A', teacherUid: 't-1' }],
      mapNodes: [{ id: 'NGE-301', label: 'NGE 301' }],
    });
    expect(dchService.roster(t0.toDate(), { sosAlerts: dchAlerts })[0].status).toBe(
      ROSTER_STATUSES.SOS,
    );

    const dchHtml = renderToStaticMarkup(
      createElement(HeadcountSosAlertList, {
        incomingSosAlerts: dchAlerts.filter((a) => a.status !== 'resolved'),
        resolvedSosCount: 0,
        activeUsersList: users,
        activeNodesList: [{ id: 'NGE-301', label: 'NGE 301' }],
        activeResponsesList: [],
        onAcknowledgeSos: () => {},
        onResolveSos: () => {},
      }),
    );
    expect(dchHtml).toContain('Carlo Reyes');
    expect(dchHtml).toContain('Trapped / Cannot exit');
    expect(dchHtml).toContain('Door jammed during shaking');
    expect(dchHtml).toContain('NGE 301');
    expect(dchHtml).toContain('Acknowledge');
    expect(dchHtml).toContain('Resolve');

    // Coordinator acknowledges during EVACUATE phase (before deadline) -> updates status cleanly
    await acknowledgeSos(drillId, 'sos-dch-1', 'coord-1', { store });
    const evacDrill = {
      ...dchDrill,
      phase: DRILL_PHASES.EVACUATE,
      deadlineAt: Timestamp.fromMillis(1_796_749_900_000),
    };
    const ackedAlerts = store.getAll(drillId);
    const evacService = new HeadcountService({
      drill: evacDrill,
      expectedEntries,
      checkIns: [],
      responses: [],
      alerts: [],
      users,
      sections: [{ id: 'sec-1', code: 'CS-3A', teacherUid: 't-1' }],
      mapNodes: [{ id: 'NGE-301', label: 'NGE 301' }],
    });
    expect(
      evacService.roster(t0.toDate(), { sosAlerts: ackedAlerts })[0].status,
    ).toBe(ROSTER_STATUSES.SOS);

    const evacHtml = renderToStaticMarkup(
      createElement(HeadcountSosAlertList, {
        incomingSosAlerts: ackedAlerts.filter((a) => a.status !== 'resolved'),
        resolvedSosCount: 0,
        activeUsersList: users,
        activeNodesList: [{ id: 'NGE-301', label: 'NGE 301' }],
        activeResponsesList: [],
        onAcknowledgeSos: () => {},
        onResolveSos: () => {},
      }),
    );
    expect(evacHtml).toContain('Acknowledged');
    expect(evacHtml).toContain('Resolve');
    expect(evacHtml).not.toContain('>Acknowledge<');

    // Resolving clears active incoming alert and shows resolved summary
    await resolveSos(drillId, 'sos-dch-1', 'coord-1', { store });
    const resolvedAlerts = store.getAll(drillId);
    const resolvedHtml = renderToStaticMarkup(
      createElement(HeadcountSosAlertList, {
        incomingSosAlerts: resolvedAlerts.filter((a) => a.status !== 'resolved'),
        resolvedSosCount: resolvedAlerts.filter((a) => a.status === 'resolved').length,
        activeUsersList: users,
        activeNodesList: [],
        activeResponsesList: [],
        onAcknowledgeSos: () => {},
        onResolveSos: () => {},
      }),
    );
    expect(resolvedHtml).toContain('All SOS alerts resolved (1 resolved).');

    // Defensive check: pending/null createdAt never crashes rendering
    const pendingTsHtml = renderToStaticMarkup(
      createElement(HeadcountSosAlertList, {
        incomingSosAlerts: [
          {
            id: 'sos-pending-ts',
            uid: 'stu-dch-1',
            status: 'active',
            message: 'Need assistance',
            zoneLabel: 'NGE 301',
            createdAt: null,
          },
        ],
        resolvedSosCount: 0,
        activeUsersList: users,
        activeNodesList: [],
        activeResponsesList: [],
        onAcknowledgeSos: () => {},
        onResolveSos: () => {},
      }),
    );
    expect(pendingTsHtml).toContain('Just now');
  });

  it('displays Total Students metric on Admin/Coordinator views and strictly omits it on Teacher Headcount Board', () => {
    expect(canViewTotalStudents(ROLES.ADMIN)).toBe(true);
    expect(canViewTotalStudents(ROLES.COORDINATOR)).toBe(true);
    expect(canViewTotalStudents(ROLES.TEACHER)).toBe(false);
    expect(canViewTotalStudents(ROLES.STUDENT)).toBe(false);

    const sampleUsers = [
      { uid: 's1', role: ROLES.STUDENT, campusId: 'cit-u', active: true },
      { uid: 's2', role: ROLES.STUDENT, campusId: 'cit-u', active: true },
      { uid: 's3', role: ROLES.STUDENT, campusId: 'cit-u', active: false },
      { uid: 's4', role: ROLES.STUDENT, campusId: 'other-campus', active: true },
      { uid: 't1', role: ROLES.TEACHER, campusId: 'cit-u', active: true },
      { uid: 'c1', role: ROLES.COORDINATOR, campusId: 'cit-u', active: true },
    ];
    expect(countRegisteredStudents(sampleUsers, 'cit-u')).toBe(2);

    const prefValue = {
      sidebarCollapsed: false,
      showDemoControls: false,
      toggleSidebarCollapsed: () => {},
      setSidebarCollapsed: () => {},
      setShowDemoControls: () => {},
    };

    // 1. Coordinator HeadcountBoard renders Total Students metric
    const coordUser = {
      uid: 'coord-1',
      role: ROLES.COORDINATOR,
      campusId: 'cit-u',
      email: 'coord@cit.edu',
    };
    mockUseHudyatSession.mockReturnValue({
      authUser: coordUser,
      activeDrillId: null,
      firebaseReady: false,
    });
    const coordHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/coordinator/headcount'] },
        createElement(
          PreferencesContext.Provider,
          { value: prefValue },
          createElement(
            AuthContext.Provider,
            { value: { user: coordUser, loading: false, logout: async () => {} } },
            createElement(HeadcountBoard),
          ),
        ),
      ),
    );
    expect(coordHtml).toContain('Total Students');
    expect(coordHtml).toContain('Registered campus students');

    // 2. Teacher HeadcountBoard MUST NOT render campus-wide Total Students
    const teacherUser = {
      uid: 'teacher-1',
      role: ROLES.TEACHER,
      campusId: 'cit-u',
      email: 'teacher@cit.edu',
    };
    mockUseHudyatSession.mockReturnValue({
      authUser: teacherUser,
      activeDrillId: null,
      firebaseReady: false,
    });
    const teacherHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/teacher/headcount'] },
        createElement(
          PreferencesContext.Provider,
          { value: prefValue },
          createElement(
            AuthContext.Provider,
            { value: { user: teacherUser, loading: false, logout: async () => {} } },
            createElement(HeadcountBoard),
          ),
        ),
      ),
    );
    expect(teacherHtml).not.toContain('Total Students');
    expect(teacherHtml).not.toContain('Registered campus students');

    // 3. DrillMetricsSummary displays Total Students alongside Expected & Responses
    const drillMetricsHtml = renderToStaticMarkup(
      createElement(DrillMetricsSummary, {
        totalStudentsCount: 420,
        expectedCount: 380,
        countedResponses: [{ uid: 's1', displayName: 'Student 1', status: 'dch_ack' }],
        requiresQrVerification: false,
      }),
    );
    expect(drillMetricsHtml).toContain('Total Students');
    expect(drillMetricsHtml).toContain('420');
    expect(drillMetricsHtml).toContain('Expected');
    expect(drillMetricsHtml).toContain('380');

    // 4. RosterImportPage renders Total Students card for Admin/Coordinator
    const adminUser = {
      uid: 'admin-1',
      role: ROLES.ADMIN,
      campusId: 'cit-u',
      email: 'admin@cit.edu',
    };
    const rosterHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/admin/roster-import'] },
        createElement(
          PreferencesContext.Provider,
          { value: prefValue },
          createElement(
            AuthContext.Provider,
            { value: { user: adminUser, loading: false, logout: async () => {} } },
            createElement(RosterImportPage),
          ),
        ),
      ),
    );
    expect(rosterHtml).toContain('Total Students');
    expect(rosterHtml).toContain('Registered in Firestore');
  });

  it('flags students who missed Step 1 (DCH) but confirmed Step 2 (Evacuate) with a Late badge alongside ACCOUNTED (Bug #2)', () => {
    const deadlineMs = 1_700_000_600_000;
    const beforeDeadline = new Date(deadlineMs - 120_000);
    const evacDrill = {
      id: 'drill-step-check',
      campusId: 'cit-u',
      title: 'Step 1/2 Tracking Drill',
      phase: DRILL_PHASES.EVACUATE,
      deadlineAt: Timestamp.fromMillis(deadlineMs),
    };
    const entries = [
      { id: 'stu-on-time', studentUid: 'stu-on-time', displayName: 'Ana Cruz', sectionId: 'sec-1' },
      { id: 'stu-missed-dch', studentUid: 'stu-missed-dch', displayName: 'Ben Reyes', sectionId: 'sec-1' },
    ];
    const checkIns = [
      {
        studentUid: 'stu-on-time',
        drillId: evacDrill.id,
        method: 'qr',
        assemblyNodeId: 'ASM-QUAD',
        checkedInBy: 'stu-on-time',
        checkedInAt: Timestamp.fromMillis(deadlineMs - 180_000),
      },
      {
        studentUid: 'stu-missed-dch',
        drillId: evacDrill.id,
        method: 'qr',
        assemblyNodeId: 'ASM-QUAD',
        checkedInBy: 'stu-missed-dch',
        checkedInAt: Timestamp.fromMillis(deadlineMs - 150_000),
      },
    ];
    // Only stu-on-time confirmed Step 1 (DCH); stu-missed-dch skipped Step 1 and went straight to Step 2
    const responses = [
      {
        id: 'stu-on-time',
        uid: 'stu-on-time',
        phase: DRILL_PHASES.EVACUATE,
        status: 'arrived',
        dchConfirmed: true,
        updatedAt: Timestamp.fromMillis(deadlineMs - 180_000),
      },
      {
        id: 'stu-missed-dch',
        uid: 'stu-missed-dch',
        phase: DRILL_PHASES.EVACUATE,
        status: 'arrived',
        updatedAt: Timestamp.fromMillis(deadlineMs - 150_000),
      },
    ];

    const service = new HeadcountService({
      drill: evacDrill,
      expectedEntries: entries,
      checkIns,
      responses,
      sections: [{ id: 'sec-1', code: 'BSIT-3A', teacherUid: 'teacher-1' }],
      users: [
        { uid: 'stu-on-time', displayName: 'Ana Cruz', role: 'student' },
        { uid: 'stu-missed-dch', displayName: 'Ben Reyes', role: 'student' },
      ],
    });

    const rows = service.roster(beforeDeadline);
    const onTimeRow = rows.find((r) => r.studentUid === 'stu-on-time');
    const missedDchRow = rows.find((r) => r.studentUid === 'stu-missed-dch');

    expect(onTimeRow).toMatchObject({
      status: ROSTER_STATUSES.ACCOUNTED,
      late: false,
      missedStep1: false,
    });
    expect(missedDchRow).toMatchObject({
      status: ROSTER_STATUSES.ACCOUNTED,
      late: true,
      missedStep1: true,
    });
    expect(service.totals(beforeDeadline).late).toBe(1);

    const html = renderToStaticMarkup(
      createElement(HeadcountRosterTable, {
        rosterRows: rows,
        groupCounts: service.counts(beforeDeadline),
      }),
    );
    expect(html).toContain('ACCOUNTED');
    expect(html).toContain('Late');
    expect(html).toContain('Missed Step 1');
  });

  it('disables Mark Present and shows inline notice when no drill is active or drill is ended (Bug #3)', () => {
    expect(isDrillActive(null)).toBe(false);
    expect(isDrillActive({ id: 'active-drill', phase: DRILL_PHASES.EVACUATE })).toBe(false);
    expect(isDrillActive({ id: 'd-1', phase: DRILL_PHASES.ENDED })).toBe(false);
    expect(isDrillActive({ id: 'd-1', status: 'ended' })).toBe(false);
    expect(isDrillActive({ id: 'd-1', phase: DRILL_PHASES.DCH })).toBe(true);

    const teacher = {
      uid: 'teacher-1',
      displayName: 'Ms. Reyes',
      email: 'reyes@cit.edu',
      role: ROLES.TEACHER,
      campusId: 'cit-u',
    };

    const standbyHtml = renderHeadcountPage({
      user: teacher,
      firebaseReady: true,
      activeDrillId: null,
      route: '/teacher/headcount',
    });
    expect(standbyHtml).toContain('No active drill — headcount actions are disabled.');

    const disabledRosterHtml = renderToStaticMarkup(
      createElement(HeadcountRosterTable, {
        rosterRows: [
          {
            rowKey: 'sec-1::stu-1',
            studentUid: 'stu-1',
            displayName: 'Ana Cruz',
            studentNo: '2024-00101',
            groupKey: 'sec-1',
            displayLabel: 'BSIT-3A',
            status: ROSTER_STATUSES.STANDBY,
            late: false,
          },
        ],
        onMarkPresent: () => {},
        actionsDisabled: true,
      }),
    );
    expect(disabledRosterHtml).toContain('Mark Present');
    expect(disabledRosterHtml).toMatch(/<button[^>]*disabled=""[^>]*>.*Mark Present/);
  });

  it('detects live incoming Assisted Check-Ins and renders Approve/Reject actions for pending peer check-ins (Bug #4)', () => {
    const usersById = new Map([
      ['stu-1', { uid: 'stu-1', displayName: 'Ana Cruz' }],
      ['stu-2', { uid: 'stu-2', displayName: 'Ben Reyes' }],
      ['stu-other', { uid: 'stu-other', displayName: 'Other Section Student' }],
    ]);
    const scopedStudentUids = new Set(['stu-1', 'stu-2']);

    // Incoming unverified peer check-in in teacher's section
    const peerNotice = detectIncomingCheckInNotification({
      previousCheckIns: [],
      nextCheckIns: [
        { studentUid: 'stu-1', method: 'peer', verifiedBy: null },
      ],
      scopedStudentUids,
      usersById,
    });
    expect(peerNotice).toMatchObject({
      tone: 'warning',
      studentUid: 'stu-1',
      method: 'peer',
    });
    expect(peerNotice?.message).toContain('Ana Cruz');
    expect(peerNotice?.message).toContain('Pending');

    // Incoming teacher assisted check-in in teacher's section
    const teacherNotice = detectIncomingCheckInNotification({
      previousCheckIns: [],
      nextCheckIns: [
        { studentUid: 'stu-2', method: 'teacher', verifiedBy: 'teacher-1' },
      ],
      scopedStudentUids,
      usersById,
    });
    expect(teacherNotice).toMatchObject({
      tone: 'success',
      studentUid: 'stu-2',
      method: 'teacher',
    });
    expect(teacherNotice?.message).toContain('Ben Reyes');

    // Out-of-scope student does not trigger noise for teacher
    const ignoredNotice = detectIncomingCheckInNotification({
      previousCheckIns: [],
      nextCheckIns: [
        { studentUid: 'stu-other', method: 'peer', verifiedBy: null },
      ],
      scopedStudentUids,
      usersById,
    });
    expect(ignoredNotice).toBeNull();

    // Pending peer row shows Approve & Reject actions on Teacher HeadcountRosterTable
    const pendingHtml = renderToStaticMarkup(
      createElement(HeadcountRosterTable, {
        rosterRows: [
          {
            rowKey: 'sec-1::stu-1',
            studentUid: 'stu-1',
            displayName: 'Ana Cruz',
            studentNo: '2024-00101',
            groupKey: 'sec-1',
            displayLabel: 'BSIT-3A',
            status: ROSTER_STATUSES.PENDING,
            late: false,
          },
        ],
        onMarkPresent: () => {},
        onVerifyPeer: () => {},
        onRejectPeer: () => {},
      }),
    );
    expect(pendingHtml).toContain('PENDING');
    expect(pendingHtml).toContain('Approve');
    expect(pendingHtml).toContain('Reject');
  });

  it('syncs Drill Dashboard Verified count across QR, Teacher, and Assisted check-ins and caps recent list to 5 most recent with +N more (Bug #6)', () => {
    const baseMs = 1_700_000_000_000;
    const expectedEntries = Array.from({ length: 10 }, (_, i) => ({
      studentUid: `stu-${i + 1}`,
      displayName: `Student ${String(i + 1).padStart(2, '0')}`,
    }));

    const checkIns = [
      {
        studentUid: 'stu-1',
        method: 'qr',
        assemblyNodeId: 'ASM-QUAD',
        checkedInAt: Timestamp.fromMillis(baseMs + 1000),
      },
      {
        studentUid: 'stu-2',
        method: 'teacher',
        assemblyNodeId: 'ASM-QUAD',
        verifiedBy: 'teacher-1',
        checkedInAt: Timestamp.fromMillis(baseMs + 2000),
      },
      {
        studentUid: 'stu-3',
        method: 'peer',
        assemblyNodeId: 'ASM-QUAD',
        verifiedBy: 'teacher-1',
        checkedInAt: Timestamp.fromMillis(baseMs + 3000),
      },
      // Unverified peer check-in must NOT count toward Verified
      {
        studentUid: 'stu-4',
        method: 'peer',
        assemblyNodeId: 'ASM-QUAD',
        verifiedBy: null,
        checkedInAt: Timestamp.fromMillis(baseMs + 4000),
      },
      {
        studentUid: 'stu-5',
        method: 'qr',
        assemblyNodeId: 'ASM-QUAD',
        checkedInAt: Timestamp.fromMillis(baseMs + 5000),
      },
      {
        studentUid: 'stu-6',
        method: 'teacher',
        assemblyNodeId: 'ASM-QUAD',
        verifiedBy: 'teacher-1',
        checkedInAt: Timestamp.fromMillis(baseMs + 6000),
      },
      {
        studentUid: 'stu-7',
        method: 'qr',
        assemblyNodeId: 'ASM-QUAD',
        checkedInAt: Timestamp.fromMillis(baseMs + 7000),
      },
      {
        studentUid: 'stu-8',
        method: 'peer',
        assemblyNodeId: 'ASM-QUAD',
        verifiedBy: 'teacher-1',
        checkedInAt: Timestamp.fromMillis(baseMs + 8000),
      },
    ];

    const confirmed = buildVerifiedDrillConfirmations({
      checkIns,
      responses: [],
      expectedEntries,
      campusId: 'cit-u',
      requiresQrVerification: true,
    });

    // 7 verified total (excludes unverified peer stu-4), sorted most recent first
    expect(confirmed).toHaveLength(7);
    expect(confirmed.map((c) => c.uid)).toEqual([
      'stu-8',
      'stu-7',
      'stu-6',
      'stu-5',
      'stu-3',
      'stu-2',
      'stu-1',
    ]);
    expect(confirmed[0].verificationLabel).toBe('ASSISTED');
    expect(confirmed[1].verificationLabel).toBe('QR VERIFIED');
    expect(confirmed[2].verificationLabel).toBe('TEACHER VERIFIED');

    const metricsHtml = renderToStaticMarkup(
      createElement(DrillMetricsSummary, {
        expectedCount: 10,
        countedResponses: confirmed,
        requiresQrVerification: true,
      }),
    );

    // Rate = 7 / 10 = 70%, Verified = 7
    expect(metricsHtml).toContain('70%');
    expect(metricsHtml).toContain('ASSISTED');
    expect(metricsHtml).toContain('QR VERIFIED');
    expect(metricsHtml).toContain('TEACHER VERIFIED');

    // Capped to 5 most recent (stu-8, stu-7, stu-6, stu-5, stu-3); stu-2 & stu-1 omitted
    expect(metricsHtml).toContain('Student 08');
    expect(metricsHtml).toContain('Student 07');
    expect(metricsHtml).toContain('Student 06');
    expect(metricsHtml).toContain('Student 05');
    expect(metricsHtml).toContain('Student 03');
    expect(metricsHtml).not.toContain('Student 02');
    expect(metricsHtml).not.toContain('Student 01');
    expect(metricsHtml).toContain('+2 more');
  });
});
