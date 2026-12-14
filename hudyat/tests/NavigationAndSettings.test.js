import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/firebase/config.js', () => ({ auth: {}, db: {} }));

import CampusOverviewTab from '../src/components/admin/CampusOverviewTab.jsx';
import RosterCsvPanel from '../src/components/coordinator/RosterCsvPanel.jsx';
import ReportIncidentsGrid from '../src/components/coordinator/ReportIncidentsGrid.jsx';
import ScheduleCsvPanel from '../src/components/coordinator/ScheduleCsvPanel.jsx';
import {
  getMobileNavItems,
  getRoleNavItems,
  getRoleNavSections,
} from '../src/components/layout/NavConfig.js';
import SidebarNav from '../src/components/layout/SidebarNav.jsx';
import CheckInHeaderActions from '../src/components/student/CheckInHeaderActions.jsx';
import SosHeaderActions from '../src/components/student/SosHeaderActions.jsx';
import AssistedHeaderActions from '../src/components/teacher/AssistedHeaderActions.jsx';
import HeadcountHeaderActions from '../src/components/teacher/HeadcountHeaderActions.jsx';
import HeadcountSosAlertList from '../src/components/teacher/HeadcountSosAlertList.jsx';
import {
  PREFERENCES_STORAGE_KEYS,
  PreferencesContext,
  readShowDemoControls,
  readSidebarCollapsed,
  writeShowDemoControls,
  writeSidebarCollapsed,
} from '../src/context/preferencesStore.js';
import CampusSetupPage from '../src/pages/CampusSetupPage.jsx';
import SettingsPage from '../src/pages/SettingsPage.jsx';
import { AuthContext } from '../src/routes/authContext.js';
import RoleRouter from '../src/routes/RoleRouter.jsx';
import { ROLE_HOME_PATHS, getRoleHomePath } from '../src/services/AuthService.js';
import { ROLES, SOS_STATUSES } from '../src/types/models.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      store.set(key, String(value));
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('Role-based landing redirects', () => {
  it('maps each role directly to its primary operational screen', () => {
    expect(ROLE_HOME_PATHS).toEqual({
      [ROLES.STUDENT]: '/student/step',
      [ROLES.TEACHER]: '/teacher/headcount',
      [ROLES.COORDINATOR]: '/coordinator/drills',
      [ROLES.ADMIN]: '/coordinator/drills',
    });

    expect(getRoleHomePath(ROLES.STUDENT)).toBe('/student/step');
    expect(getRoleHomePath(ROLES.TEACHER)).toBe('/teacher/headcount');
    expect(getRoleHomePath(ROLES.COORDINATOR)).toBe('/coordinator/drills');
    expect(getRoleHomePath(ROLES.ADMIN)).toBe('/coordinator/drills');
    expect(getRoleHomePath('unknown')).toBe('/login');
  });
});

describe('Role-scoped navigation (desktop sidebar & mobile bottom nav)', () => {
  it('scopes Student nav to exactly 3 items (Drill & Check-In, Evacuation Route, Settings)', () => {
    const items = getRoleNavItems(ROLES.STUDENT);
    expect(items.map((i) => i.label)).toEqual([
      'Drill & Check-In',
      'Evacuation Route',
      'Settings',
    ]);
    expect(items.map((i) => i.to)).toEqual([
      '/student/step',
      '/student/route',
      '/settings',
    ]);
    expect(getMobileNavItems(ROLES.STUDENT)).toHaveLength(3);
  });

  it('scopes Teacher nav to exactly 4 items without My Sections or Emergency Alert', () => {
    const items = getRoleNavItems(ROLES.TEACHER);
    expect(items.map((i) => i.label)).toEqual([
      'Headcount Board',
      'Assisted Check-In',
      'Evacuation Route',
      'Settings',
    ]);
    expect(items.some((i) => i.label === 'My Sections')).toBe(false);
    expect(items.some((i) => i.label === 'Emergency Alert')).toBe(false);
    expect(getMobileNavItems(ROLES.TEACHER)).toHaveLength(4);
  });

  it('grants Coordinator Campus Setup, Roster Import, and QR Sheets while removing redundant Headcount Board', () => {
    const sections = getRoleNavSections(ROLES.COORDINATOR);
    expect(sections.map((s) => s.label)).toEqual([
      'Live Ops',
      'Campus Admin',
      'Shared',
    ]);
    expect(sections[0].items.map((i) => i.label)).toEqual([
      'Drill Dashboard',
      'Drill Reports',
    ]);
    expect(sections[1].items.map((i) => i.label)).toEqual([
      'Campus Setup',
      'Roster Import',
      'QR Sheets',
    ]);
    expect(sections[2].items.map((i) => i.label)).toEqual([
      'Evacuation Route',
      'Settings',
    ]);

    const allCoordinatorItems = getRoleNavItems(ROLES.COORDINATOR);
    expect(allCoordinatorItems.some((i) => i.label === 'Headcount Board')).toBe(
      false,
    );
    expect(allCoordinatorItems.some((i) => i.label === 'Campus Setup')).toBe(
      true,
    );
    expect(allCoordinatorItems.some((i) => i.label === 'Roster Import')).toBe(
      true,
    );

    const mobileCoordinatorItems = getMobileNavItems(ROLES.COORDINATOR);
    expect(mobileCoordinatorItems.length).toBeLessThanOrEqual(5);
    expect(mobileCoordinatorItems.map((i) => i.label)).toEqual([
      'Drill Dashboard',
      'Drill Reports',
      'Evacuation Route',
      'Settings',
    ]);

    // Teacher Headcount Board remains intact at /teacher/headcount
    const teacherItems = getRoleNavItems(ROLES.TEACHER);
    expect(teacherItems[0]).toMatchObject({
      label: 'Headcount Board',
      to: '/teacher/headcount',
    });
  });

  it('groups Admin nav into Live Ops, Campus Admin, and Shared without Admin Home, and keeps mobile nav <= 5 items', () => {
    const sections = getRoleNavSections(ROLES.ADMIN);
    expect(sections.map((s) => s.label)).toEqual([
      'Live Ops',
      'Campus Admin',
      'Shared',
    ]);
    expect(sections[0].items.map((i) => i.label)).toEqual([
      'Drill Dashboard',
      'Headcount Board',
      'Drill Reports',
    ]);
    expect(sections[1].items.map((i) => i.label)).toEqual([
      'Campus Setup',
      'Roster Import',
      'QR Sheets',
    ]);
    expect(sections[2].items.map((i) => i.label)).toEqual([
      'Evacuation Route',
      'Settings',
    ]);

    const allAdminItems = getRoleNavItems(ROLES.ADMIN);
    expect(allAdminItems.some((i) => i.label === 'Admin Home')).toBe(false);

    const mobileAdminItems = getMobileNavItems(ROLES.ADMIN);
    expect(mobileAdminItems.length).toBeLessThanOrEqual(5);
    expect(mobileAdminItems.map((i) => i.label)).toEqual([
      'Drill Dashboard',
      'Headcount Board',
      'Drill Reports',
      'Evacuation Route',
      'Settings',
    ]);
  });
});

describe('Desktop sidebar collapse persistence & accessibility', () => {
  it('defaults sidebarCollapsed to false and persists changes to localStorage', () => {
    const storage = createMemoryStorage();
    expect(readSidebarCollapsed(storage)).toBe(false);

    writeSidebarCollapsed(true, storage);
    expect(storage.getItem(PREFERENCES_STORAGE_KEYS.SIDEBAR_COLLAPSED)).toBe(
      'true',
    );
    expect(readSidebarCollapsed(storage)).toBe(true);

    writeSidebarCollapsed(false, storage);
    expect(readSidebarCollapsed(storage)).toBe(false);
  });

  it('renders expanded vs collapsed SidebarNav with accessible labels, tooltips, and Admin dividers', () => {
    const expandedHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/coordinator/drills'] },
        createElement(SidebarNav, {
          role: ROLES.ADMIN,
          homePath: '/coordinator/drills',
          userEmail: 'admin@cit.edu',
          canLogout: true,
          isLoggingOut: false,
          onLogout: () => {},
          collapsed: false,
          onToggleCollapse: () => {},
        }),
      ),
    );
    expect(expandedHtml).toContain('lg:w-64');
    expect(expandedHtml).toContain('aria-label="Collapse sidebar"');
    expect(expandedHtml).toContain('Live Ops');
    expect(expandedHtml).toContain('Campus Admin');
    expect(expandedHtml).toContain('Shared');

    const collapsedHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/coordinator/drills'] },
        createElement(SidebarNav, {
          role: ROLES.ADMIN,
          homePath: '/coordinator/drills',
          userEmail: 'admin@cit.edu',
          canLogout: true,
          isLoggingOut: false,
          onLogout: () => {},
          collapsed: true,
          onToggleCollapse: () => {},
        }),
      ),
    );
    expect(collapsedHtml).toContain('lg:w-20');
    expect(collapsedHtml).toContain('data-collapsed="true"');
    expect(collapsedHtml).toContain('aria-label="Expand sidebar"');
    expect(collapsedHtml).toContain('title="Drill Dashboard"');
    expect(collapsedHtml).toContain('title="Settings"');
    expect(collapsedHtml).toContain('min-h-12');
  });
});

describe('Settings page, Demo Mode controls gating, and Admin CSV templates', () => {
  it('defaults showDemoControls to false and persists updates to localStorage', () => {
    const storage = createMemoryStorage();
    expect(readShowDemoControls(storage)).toBe(false);

    writeShowDemoControls(true, storage);
    expect(storage.getItem(PREFERENCES_STORAGE_KEYS.SHOW_DEMO_CONTROLS)).toBe(
      'true',
    );
    expect(readShowDemoControls(storage)).toBe(true);
  });

  it('hides Demo Mode toggle buttons when showDemoControls is false and shows them when true', () => {
    const hiddenHeadcount = renderToStaticMarkup(
      createElement(HeadcountHeaderActions, {
        useDemoMode: false,
        showDemoControls: false,
        drillIdValue: 'test2',
        onDrillIdChange: () => {},
        onToggleMode: () => {},
      }),
    );
    expect(hiddenHeadcount).toContain('test2');
    expect(hiddenHeadcount).not.toContain('Switch to Demo');

    const visibleHeadcount = renderToStaticMarkup(
      createElement(HeadcountHeaderActions, {
        useDemoMode: false,
        showDemoControls: true,
        drillIdValue: 'test2',
        onDrillIdChange: () => {},
        onToggleMode: () => {},
      }),
    );
    expect(visibleHeadcount).toContain('Mode: Live Firestore (Switch to Demo)');

    expect(
      renderToStaticMarkup(
        createElement(AssistedHeaderActions, {
          useDemoMode: false,
          showDemoControls: false,
          onToggleMode: () => {},
        }),
      ),
    ).toBe('');
    expect(
      renderToStaticMarkup(
        createElement(AssistedHeaderActions, {
          useDemoMode: false,
          showDemoControls: true,
          onToggleMode: () => {},
        }),
      ),
    ).toContain('Switch to Demo');

    const hiddenCheckIn = renderToStaticMarkup(
      createElement(CheckInHeaderActions, {
        useDemoMode: false,
        showDemoControls: false,
        onOpenSos: () => {},
        onToggleMode: () => {},
      }),
    );
    expect(hiddenCheckIn).toContain('SOS');
    expect(hiddenCheckIn).not.toContain('Switch to Demo');

    expect(
      renderToStaticMarkup(
        createElement(SosHeaderActions, {
          useDemoMode: false,
          showDemoControls: false,
          onToggleMode: () => {},
        }),
      ),
    ).toBe('');

    const campusOverviewBaseProps = {
      campusId: 'cit-u',
      isAdmin: true,
      busyAction: '',
      graphAudit: {
        routeAudit: {
          reachableRooms: 4,
          totalRooms: 4,
          unreachableRoomIds: [],
          excludedLiftEdgeCount: 1,
        },
        seedValidation: { valid: true, errors: [] },
      },
      campusForm: { name: 'CIT-U', code: 'CIT-U', address: 'Cebu City' },
      onCampusFormChange: () => {},
      policyForm: {
        dchDurationSec: '60',
        maxFlashHz: '2',
        allowPeerCheckIn: true,
        requireQrCheckIn: false,
        defaultAssemblyNodeId: '',
      },
      onPolicyFormChange: () => {},
      assemblyNodes: [],
      onSeedCitU: () => {},
      onSaveCampus: () => {},
      onSavePolicy: () => {},
    };

    const hiddenSeedOverview = renderToStaticMarkup(
      createElement(CampusOverviewTab, {
        ...campusOverviewBaseProps,
        showDemoControls: false,
      }),
    );
    expect(hiddenSeedOverview).not.toContain('Seed CIT-U Sample Campus');
    expect(hiddenSeedOverview).toContain('Room Reachability');

    const visibleSeedOverview = renderToStaticMarkup(
      createElement(CampusOverviewTab, {
        ...campusOverviewBaseProps,
        showDemoControls: true,
      }),
    );
    expect(visibleSeedOverview).toContain('Seed CIT-U Sample Campus');
  });

  it('renders Admin-only Templates & Utilities and Campus Admin links inside SettingsPage, and omits Download Sample CSV from Roster Import panels', () => {
    const prefsValue = {
      sidebarCollapsed: false,
      setSidebarCollapsed: () => {},
      toggleSidebarCollapsed: () => {},
      showDemoControls: false,
      setShowDemoControls: () => {},
    };

    const adminSettingsHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/settings'] },
        createElement(
          PreferencesContext.Provider,
          { value: prefsValue },
          createElement(
            AuthContext.Provider,
            {
              value: {
                user: {
                  uid: 'admin-1',
                  displayName: 'Campus Admin',
                  email: 'admin@cit.edu',
                  role: ROLES.ADMIN,
                  campusId: 'cit-u',
                },
                loading: false,
                logout: () => Promise.resolve(),
              },
            },
            createElement(SettingsPage),
          ),
        ),
      ),
    );

    expect(adminSettingsHtml).toContain('Show Demo Mode Controls');
    expect(adminSettingsHtml).not.toContain('Compact Desktop Sidebar');
    expect(adminSettingsHtml).not.toContain('pref-sidebar-label');
    expect(adminSettingsHtml).toContain('Templates &amp; Utilities');
    expect(adminSettingsHtml).toContain('Download Sample Roster CSV');
    expect(adminSettingsHtml).toContain('Download Sample Schedule CSV');
    expect(adminSettingsHtml).toMatch(
      /<section[^>]*lg:hidden[^>]*aria-label="Campus Admin links"/,
    );
    expect(adminSettingsHtml).toMatch(
      /class="shrink-0 lg:hidden"[^>]*><button[^>]*data-logout-trigger="settings-account"/,
    );
    expect(adminSettingsHtml).toContain('Campus Setup');
    expect(adminSettingsHtml).toContain('Roster Import');
    expect(adminSettingsHtml).toContain('QR Sheets');

    const teacherSettingsHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/settings'] },
        createElement(
          PreferencesContext.Provider,
          { value: prefsValue },
          createElement(
            AuthContext.Provider,
            {
              value: {
                user: {
                  uid: 'teacher-1',
                  displayName: 'Prof. Reyes',
                  email: 'reyes@cit.edu',
                  role: ROLES.TEACHER,
                  campusId: 'cit-u',
                },
                loading: false,
                logout: () => Promise.resolve(),
              },
            },
            createElement(SettingsPage),
          ),
        ),
      ),
    );

    expect(teacherSettingsHtml).toContain('Show Demo Mode Controls');
    expect(teacherSettingsHtml).not.toContain('Compact Desktop Sidebar');
    expect(teacherSettingsHtml).not.toContain('Download Sample Roster CSV');
    expect(teacherSettingsHtml).not.toContain('Download Sample Schedule CSV');
    expect(teacherSettingsHtml).not.toContain('Campus Admin links');

    const rosterPanelHtml = renderToStaticMarkup(
      createElement(RosterCsvPanel, {
        fileName: '',
        rows: [],
        errors: [],
        status: '',
        importError: '',
        isImporting: false,
        canImport: false,
        onFileChange: () => {},
        onImport: () => {},
      }),
    );
    expect(rosterPanelHtml).not.toContain('Download Sample');

    const schedulePanelHtml = renderToStaticMarkup(
      createElement(ScheduleCsvPanel, {
        fileName: '',
        rows: [],
        errors: [],
        status: '',
        importError: '',
        isImporting: false,
        canImport: false,
        onFileChange: () => {},
        onImport: () => {},
      }),
    );
    expect(schedulePanelHtml).not.toContain('Download Sample');
  });

  it('caps RosterCsvPanel and ScheduleCsvPanel preview tables at 15 rows with a "Showing X of Y rows" label', () => {
    const manyRosterRows = Array.from({ length: 25 }, (_, i) => ({
      studentNo: `2024-${String(i + 1).padStart(4, '0')}`,
      name: `CSV Student ${String(i + 1).padStart(2, '0')}`,
      email: `student${i + 1}@cit.edu`,
      sectionName: 'BSIT-3A',
    }));

    const rosterPreviewHtml = renderToStaticMarkup(
      createElement(RosterCsvPanel, {
        fileName: 'roster.csv',
        rows: manyRosterRows,
        errors: [],
        status: '',
        importError: '',
        isImporting: false,
        canImport: true,
        onFileChange: () => {},
        onImport: () => {},
      }),
    );
    expect(rosterPreviewHtml).toContain('Showing 15 of 25 rows');
    expect(rosterPreviewHtml).toContain('CSV Student 01');
    expect(rosterPreviewHtml).toContain('CSV Student 15');
    expect(rosterPreviewHtml).not.toContain('CSV Student 16');

    const manyScheduleRows = Array.from({ length: 22 }, (_, i) => ({
      sectionName: `SEC-${String(i + 1).padStart(2, '0')}`,
      day: 'MON',
      start: '08:00',
      end: '10:00',
      roomId: `NGE-${100 + i + 1}`,
    }));

    const schedulePreviewHtml = renderToStaticMarkup(
      createElement(ScheduleCsvPanel, {
        fileName: 'schedules.csv',
        rows: manyScheduleRows,
        errors: [],
        status: '',
        importError: '',
        isImporting: false,
        canImport: true,
        onFileChange: () => {},
        onImport: () => {},
      }),
    );
    expect(schedulePreviewHtml).toContain('Showing 15 of 22 rows');
    expect(schedulePreviewHtml).toContain('SEC-01');
    expect(schedulePreviewHtml).toContain('SEC-15');
    expect(schedulePreviewHtml).not.toContain('SEC-16');
  });

  it('grants Coordinator full Campus Setup & Roster Import access in RoleRouter, CampusSetupPage, and SettingsPage, and keeps live SOS controls accessible', () => {
    const prefsValue = {
      sidebarCollapsed: false,
      setSidebarCollapsed: () => {},
      toggleSidebarCollapsed: () => {},
      showDemoControls: false,
      setShowDemoControls: () => {},
    };
    const coordinatorUser = {
      uid: 'coord-1',
      displayName: 'DRRM Coordinator',
      email: 'coord@cit.edu',
      role: ROLES.COORDINATOR,
      campusId: 'cit-u',
    };

    const renderWithCoordinator = (route, element) =>
      renderToStaticMarkup(
        createElement(
          MemoryRouter,
          { initialEntries: [route] },
          createElement(
            PreferencesContext.Provider,
            { value: prefsValue },
            createElement(
              AuthContext.Provider,
              {
                value: {
                  user: coordinatorUser,
                  loading: false,
                  logout: () => Promise.resolve(),
                },
              },
              element,
            ),
          ),
        ),
      );

    // Coordinator SettingsPage shows Campus Admin setup links & CSV template utilities
    const coordSettingsHtml = renderWithCoordinator(
      '/settings',
      createElement(SettingsPage),
    );
    expect(coordSettingsHtml).toContain('Campus Setup');
    expect(coordSettingsHtml).toContain('Roster Import');
    expect(coordSettingsHtml).toContain('QR Sheets');
    expect(coordSettingsHtml).toContain('Download Sample Roster CSV');
    expect(coordSettingsHtml).toContain('Download Sample Schedule CSV');

    // Coordinator CampusSetupPage has full write access (no Read-only banner)
    const coordCampusHtml = renderWithCoordinator(
      '/coordinator/campus-setup',
      createElement(CampusSetupPage),
    );
    expect(coordCampusHtml).toContain('Campus Setup &amp; Map Graph');
    expect(coordCampusHtml).not.toContain('Read-only view');

    // RoleRouter grants Coordinator access to /admin/campus-setup and /admin/roster-import
    const adminCampusViaCoordinator = renderWithCoordinator(
      '/admin/campus-setup',
      createElement(RoleRouter),
    );
    expect(adminCampusViaCoordinator).toContain('Campus Setup &amp; Map Graph');

    const adminRosterViaCoordinator = renderWithCoordinator(
      '/admin/roster-import',
      createElement(RoleRouter),
    );
    expect(adminRosterViaCoordinator).toContain('Roster &amp; Schedule Import');

    // Live SOS Acknowledge & Resolve controls remain accessible on Drill Reports and Drill Dashboard
    const reportSosHtml = renderToStaticMarkup(
      createElement(ReportIncidentsGrid, {
        unaccountedStudents: [],
        sosIncidents: [
          {
            id: 'sos-live-1',
            uid: 'stu-1',
            nodeId: 'NGE-301',
            nodeLabel: 'NGE 301',
            floor: 3,
            message: 'Injured / Need medical help',
            status: SOS_STATUSES.ACTIVE,
            responseTimeSec: null,
            resolutionTimeSec: null,
          },
        ],
        onAcknowledgeSos: () => {},
        onResolveSos: () => {},
      }),
    );
    expect(reportSosHtml).toContain('Acknowledge');
    expect(reportSosHtml).toContain('Resolve');

    const dashboardSosHtml = renderToStaticMarkup(
      createElement(HeadcountSosAlertList, {
        incomingSosAlerts: [
          {
            id: 'sos-live-2',
            uid: 'stu-2',
            nodeId: 'NGE-302',
            zoneLabel: 'NGE 302',
            message: 'Trapped / Cannot exit',
            status: 'active',
          },
        ],
        resolvedSosCount: 0,
        activeUsersList: [{ uid: 'stu-2', displayName: 'Ben Reyes' }],
        onAcknowledgeSos: () => {},
        onResolveSos: () => {},
      }),
    );
    expect(dashboardSosHtml).toContain('Ben Reyes');
    expect(dashboardSosHtml).toContain('Acknowledge');
    expect(dashboardSosHtml).toContain('Resolve');
  });
});
