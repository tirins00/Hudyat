import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockUseLogoutConfirm } = vi.hoisted(() => ({
  mockUseLogoutConfirm: vi.fn(),
}));

vi.mock('../src/firebase/config.js', () => ({ auth: {}, db: {} }));
vi.mock('../src/hooks/useLogoutConfirm.js', () => ({
  useLogoutConfirm: (...args) => mockUseLogoutConfirm(...args),
}));

import AppShell from '../src/components/AppShell.jsx';
import LogoutConfirmModal from '../src/components/ui/LogoutConfirmModal.jsx';
import { PreferencesContext } from '../src/context/preferencesStore.js';
import SettingsPage from '../src/pages/SettingsPage.jsx';
import { AuthContext } from '../src/routes/authContext.js';
import { ROLES } from '../src/types/models.js';
import {
  createLogoutConfirmFlow,
  shouldDismissOnBackdropClick,
  shouldDismissOnEscape,
} from '../src/utils/logoutConfirm.js';

const DEFAULT_PREFS = Object.freeze({
  sidebarCollapsed: false,
  setSidebarCollapsed: () => {},
  toggleSidebarCollapsed: () => {},
  showDemoControls: false,
  setShowDemoControls: () => {},
});

function renderWithProviders(element, { user, logout, route = '/settings' }) {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [route] },
      createElement(
        PreferencesContext.Provider,
        { value: DEFAULT_PREFS },
        createElement(
          AuthContext.Provider,
          {
            value: {
              user,
              loading: false,
              logout,
            },
          },
          element,
        ),
      ),
    ),
  );
}

describe('LogoutConfirmModal accessibility, dismissal, and unified wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseLogoutConfirm.mockReturnValue({
      isOpen: false,
      isLoggingOut: false,
      requestLogout: vi.fn(),
      cancelLogout: vi.fn(),
      confirmLogout: vi.fn(),
    });
  });

  it('renders nothing when closed and renders an accessible dialog with >=48px touch targets when open', () => {
    const closedHtml = renderToStaticMarkup(
      createElement(LogoutConfirmModal, {
        open: false,
        onCancel: () => {},
        onConfirm: () => {},
      }),
    );
    expect(closedHtml).toBe('');

    const openHtml = renderToStaticMarkup(
      createElement(LogoutConfirmModal, {
        open: true,
        onCancel: () => {},
        onConfirm: () => {},
        userEmail: 'teacher@cit.edu',
      }),
    );
    expect(openHtml).toContain('role="dialog"');
    expect(openHtml).toContain('aria-modal="true"');
    expect(openHtml).toContain('Confirm Log Out');
    expect(openHtml).toContain('teacher@cit.edu');
    expect(openHtml).toContain('Cancel');
    expect(openHtml).toContain('Log Out');
    expect(openHtml).toContain('min-h-12');
    expect(openHtml).toContain('data-testid="logout-confirm-backdrop"');
  });

  it('supports Escape key and backdrop dismissal while blocking dismissal during logout or inside clicks', () => {
    expect(shouldDismissOnEscape({ key: 'Escape' }, false)).toBe(true);
    expect(shouldDismissOnEscape({ key: 'Enter' }, false)).toBe(false);
    expect(shouldDismissOnEscape({ key: 'Escape' }, true)).toBe(false);

    const backdropNode = { id: 'backdrop' };
    const dialogNode = { id: 'dialog' };
    expect(
      shouldDismissOnBackdropClick(
        { target: backdropNode, currentTarget: backdropNode },
        false,
      ),
    ).toBe(true);
    expect(
      shouldDismissOnBackdropClick(
        { target: dialogNode, currentTarget: backdropNode },
        false,
      ),
    ).toBe(false);
    expect(
      shouldDismissOnBackdropClick(
        { target: backdropNode, currentTarget: backdropNode },
        true,
      ),
    ).toBe(false);
  });

  it('handles cancel, Escape, backdrop click without signing out, and executes logout() only on confirm', async () => {
    const logoutSpy = vi.fn().mockResolvedValue(undefined);
    const onLoggedOut = vi.fn();
    const flow = createLogoutConfirmFlow({
      logout: logoutSpy,
      onLoggedOut,
    });

    // Requesting logout opens modal without signing out
    expect(flow.requestLogout()).toBe(true);
    expect(flow.getState().isOpen).toBe(true);
    expect(logoutSpy).not.toHaveBeenCalled();

    // Pressing Cancel closes modal without signing out
    expect(flow.cancelLogout()).toBe(true);
    expect(flow.getState().isOpen).toBe(false);
    expect(logoutSpy).not.toHaveBeenCalled();

    // Pressing Escape closes modal without signing out
    flow.requestLogout();
    expect(flow.handleKeyDown({ key: 'Escape' })).toBe(true);
    expect(flow.getState().isOpen).toBe(false);
    expect(logoutSpy).not.toHaveBeenCalled();

    // Clicking backdrop closes modal without signing out
    const backdrop = {};
    flow.requestLogout();
    expect(
      flow.handleBackdropClick({ target: backdrop, currentTarget: backdrop }),
    ).toBe(true);
    expect(flow.getState().isOpen).toBe(false);
    expect(logoutSpy).not.toHaveBeenCalled();

    // Confirming "Log Out" executes logout() and triggers redirect callback
    flow.requestLogout();
    expect(await flow.confirmLogout()).toBe(true);
    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(onLoggedOut).toHaveBeenCalledTimes(1);
    expect(flow.getState().isOpen).toBe(false);
    expect(flow.getState().isLoggingOut).toBe(false);
  });

  it('triggers LogoutConfirmModal from desktop sidebar in AppShell and omits Log out from the mobile top header bar', () => {
    const logoutSpy = vi.fn().mockResolvedValue(undefined);
    const user = {
      uid: 'teacher-1',
      displayName: 'Prof. Reyes',
      email: 'reyes@cit.edu',
      role: ROLES.TEACHER,
      campusId: 'cit-u',
    };

    const closedShellHtml = renderWithProviders(
      createElement(AppShell, { title: 'Headcount Board' }, 'Content'),
      { user, logout: logoutSpy, route: '/teacher/headcount' },
    );

    expect(closedShellHtml).toContain('data-logout-trigger="desktop-sidebar"');
    expect(closedShellHtml).not.toContain('data-logout-trigger="mobile-header"');
    const mobileHeaderMatch = closedShellHtml.match(/<header[\s\S]*?<\/header>/);
    expect(mobileHeaderMatch).not.toBeNull();
    expect(mobileHeaderMatch[0]).not.toContain('Log out');
    expect(closedShellHtml).not.toContain('role="dialog"');
    expect(logoutSpy).not.toHaveBeenCalled();

    // When modal state is open in AppShell, LogoutConfirmModal renders inside AppShell
    mockUseLogoutConfirm.mockReturnValue({
      isOpen: true,
      isLoggingOut: false,
      requestLogout: vi.fn(),
      cancelLogout: vi.fn(),
      confirmLogout: vi.fn(),
    });

    const openShellHtml = renderWithProviders(
      createElement(AppShell, { title: 'Headcount Board' }, 'Content'),
      { user, logout: logoutSpy, route: '/teacher/headcount' },
    );

    expect(openShellHtml).toContain('role="dialog"');
    expect(openShellHtml).toContain('aria-modal="true"');
    expect(openShellHtml).toContain('Confirm Log Out');
    expect(openShellHtml).toContain('Cancel');
    expect(openShellHtml).toContain('Log Out');
    expect(logoutSpy).not.toHaveBeenCalled();
  });

  it('scopes SettingsPage Account Log out to mobile/tablet (lg:hidden) and still opens LogoutConfirmModal', () => {
    const logoutSpy = vi.fn().mockResolvedValue(undefined);
    const user = {
      uid: 'admin-1',
      displayName: 'Campus Admin',
      email: 'admin@cit.edu',
      role: ROLES.ADMIN,
      campusId: 'cit-u',
    };

    // First call is SettingsPage, second call is AppShell inside SettingsPage
    mockUseLogoutConfirm
      .mockReturnValueOnce({
        isOpen: false,
        isLoggingOut: false,
        requestLogout: vi.fn(),
        cancelLogout: vi.fn(),
        confirmLogout: vi.fn(),
      })
      .mockReturnValueOnce({
        isOpen: false,
        isLoggingOut: false,
        requestLogout: vi.fn(),
        cancelLogout: vi.fn(),
        confirmLogout: vi.fn(),
      });

    const closedSettingsHtml = renderWithProviders(
      createElement(SettingsPage),
      { user, logout: logoutSpy, route: '/settings' },
    );

    expect(closedSettingsHtml).toContain('data-logout-trigger="settings-account"');
    expect(closedSettingsHtml).toMatch(
      /class="shrink-0 lg:hidden"[^>]*><button[^>]*data-logout-trigger="settings-account"/,
    );
    expect(closedSettingsHtml).toContain('data-logout-trigger="desktop-sidebar"');
    expect(closedSettingsHtml).not.toContain('data-logout-trigger="mobile-header"');
    expect(closedSettingsHtml).not.toContain('role="dialog"');
    expect(logoutSpy).not.toHaveBeenCalled();

    // Opening confirmation from SettingsPage renders LogoutConfirmModal
    mockUseLogoutConfirm
      .mockReturnValueOnce({
        isOpen: true,
        isLoggingOut: false,
        requestLogout: vi.fn(),
        cancelLogout: vi.fn(),
        confirmLogout: vi.fn(),
      })
      .mockReturnValueOnce({
        isOpen: false,
        isLoggingOut: false,
        requestLogout: vi.fn(),
        cancelLogout: vi.fn(),
        confirmLogout: vi.fn(),
      });

    const openSettingsHtml = renderWithProviders(
      createElement(SettingsPage),
      { user, logout: logoutSpy, route: '/settings' },
    );

    expect(openSettingsHtml).toContain('role="dialog"');
    expect(openSettingsHtml).toContain('aria-modal="true"');
    expect(openSettingsHtml).toContain('Confirm Log Out');
    expect(openSettingsHtml).toContain('admin@cit.edu');
    expect(logoutSpy).not.toHaveBeenCalled();
  });
});
