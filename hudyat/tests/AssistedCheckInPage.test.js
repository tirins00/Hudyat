import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockUseHudyatSession } = vi.hoisted(() => ({
  mockUseHudyatSession: vi.fn(),
}));

vi.mock('../src/firebase/config.js', () => ({ auth: {}, db: {} }));
vi.mock('../src/routes/useHudyatSession.js', () => ({
  useHudyatSession: () => mockUseHudyatSession(),
}));

import AssistedRosterTable from '../src/components/teacher/AssistedRosterTable.jsx';
import { PreferencesContext } from '../src/context/preferencesStore.js';
import AssistedCheckInPage from '../src/pages/AssistedCheckInPage.jsx';
import { AuthContext } from '../src/routes/authContext.js';
import { ROLES } from '../src/types/models.js';

function renderAssistedPage({
  user,
  firebaseReady = true,
  showDemoControls = false,
  activeDrillId = 'drill-live-1',
}) {
  mockUseHudyatSession.mockReturnValue({
    authUser: user,
    activeDrillId,
    firebaseReady,
  });

  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: ['/teacher/assisted-check-in'] },
      createElement(
        PreferencesContext.Provider,
        {
          value: {
            sidebarCollapsed: false,
            setSidebarCollapsed: () => {},
            toggleSidebarCollapsed: () => {},
            showDemoControls,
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
          createElement(AssistedCheckInPage),
        ),
      ),
    ),
  );
}

describe('AssistedCheckInPage cleanup (no duplicate modal, search-first, pagination & hidden debug fields)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('removes the redundant "Check in a classmate" button/modal and starts in a search-first empty state', () => {
    const teacher = {
      uid: 'teacher-1',
      displayName: 'Prof. Reyes',
      email: 'reyes@cit.edu',
      role: ROLES.TEACHER,
      campusId: 'cit-u',
    };

    // Even in Demo Mode (where demo roster has Cy Tan, Di Uy, Ana Cruz, etc.),
    // empty search input must NOT render the full student list.
    const html = renderAssistedPage({
      user: teacher,
      firebaseReady: false,
      showDemoControls: false,
    });

    expect(html).not.toContain('Check in a classmate');
    expect(html).not.toContain('peer-modal-title');
    expect(html).toContain(
      'Search by student name or student number to check in a student',
    );
    expect(html).not.toContain('<table');
    expect(html).not.toContain('Mark present');
    expect(html).not.toContain('Di Uy');
    expect(html).not.toContain('Ana Cruz');
    expect(html).not.toContain('Ben Lim');
    expect(html).not.toContain('Eva Go');
  });

  it('hides Campus ID, Drill ID, and Actor UID debug inputs when showDemoControls is false and shows them when true', () => {
    const teacher = {
      uid: 'teacher-1',
      displayName: 'Prof. Reyes',
      email: 'reyes@cit.edu',
      role: ROLES.TEACHER,
      campusId: 'cit-u',
    };

    const hiddenDebugHtml = renderAssistedPage({
      user: teacher,
      firebaseReady: true,
      showDemoControls: false,
    });
    expect(hiddenDebugHtml).not.toContain('Campus ID');
    expect(hiddenDebugHtml).not.toContain('Drill ID');
    expect(hiddenDebugHtml).not.toContain('Actor UID');
    expect(hiddenDebugHtml).not.toContain('Check in a classmate');

    const visibleDebugHtml = renderAssistedPage({
      user: teacher,
      firebaseReady: true,
      showDemoControls: true,
    });
    expect(visibleDebugHtml).toContain('Campus ID');
    expect(visibleDebugHtml).toContain('Drill ID');
    expect(visibleDebugHtml).toContain('Actor UID');
  });

  it('paginates matching search results to max 15 rows per page', () => {
    const students = Array.from({ length: 20 }, (_, i) => ({
      uid: `stu-${i + 1}`,
      displayName: `Student ${String(i + 1).padStart(2, '0')}`,
      studentNumber: `2024-${String(i + 1).padStart(4, '0')}`,
    }));

    const page1Html = renderToStaticMarkup(
      createElement(AssistedRosterTable, {
        students,
        hasSearchQuery: true,
        page: 1,
        checkInByStudent: new Map(),
        canVerifyOrMarkPresent: true,
        onMarkPresent: () => {},
        onSubmitPeerCheckIn: () => {},
        onConfirmPeer: () => {},
        onRejectPeer: () => {},
      }),
    );

    expect(page1Html).toContain('Student 01');
    expect(page1Html).toContain('Student 15');
    expect(page1Html).not.toContain('Student 16');
    expect(page1Html).toContain('Showing 1–15 of 20 matching students');
    expect(page1Html).toContain('Page 1 of 2');

    const page2Html = renderToStaticMarkup(
      createElement(AssistedRosterTable, {
        students,
        hasSearchQuery: true,
        page: 2,
        checkInByStudent: new Map(),
        canVerifyOrMarkPresent: true,
        onMarkPresent: () => {},
        onSubmitPeerCheckIn: () => {},
        onConfirmPeer: () => {},
        onRejectPeer: () => {},
      }),
    );

    expect(page2Html).not.toContain('Student 15');
    expect(page2Html).toContain('Student 16');
    expect(page2Html).toContain('Student 20');
    expect(page2Html).toContain('Page 2 of 2');
  });

  it('shows inline disabled notice and disables Assisted Check-In actions when no active drill exists (Bug #3)', () => {
    const teacher = {
      uid: 'teacher-1',
      displayName: 'Prof. Reyes',
      email: 'reyes@cit.edu',
      role: ROLES.TEACHER,
      campusId: 'cit-u',
    };

    const noDrillHtml = renderAssistedPage({
      user: teacher,
      firebaseReady: true,
      showDemoControls: false,
      activeDrillId: null,
    });
    expect(noDrillHtml).toContain(
      'No active drill — headcount actions are disabled.',
    );

    const disabledTableHtml = renderToStaticMarkup(
      createElement(AssistedRosterTable, {
        students: [
          {
            uid: 'stu-1',
            displayName: 'Ana Cruz',
            studentNumber: '2024-00101',
          },
        ],
        hasSearchQuery: true,
        checkInByStudent: new Map(),
        canVerifyOrMarkPresent: true,
        actionsDisabled: true,
        onMarkPresent: () => {},
        onSubmitPeerCheckIn: () => {},
        onConfirmPeer: () => {},
        onRejectPeer: () => {},
      }),
    );
    expect(disabledTableHtml).toContain('Mark present');
    expect(disabledTableHtml).toMatch(/<button[^>]*disabled=""[^>]*>.*Mark present/);
  });
});
