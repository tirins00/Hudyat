import { useCallback, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePreferences } from '../context/preferencesStore.js';
import { useLogoutConfirm } from '../hooks/useLogoutConfirm.js';
import { AuthContext } from '../routes/authContext.js';
import { getRoleHomePath } from '../services/AuthService.js';
import { ROLES } from '../types/models.js';
import {
  ActiveDrillBannerContext,
  StudentLiveStateContext,
} from './layout/ActiveDrillContext.js';
import { ROLE_DISPLAY_NAMES } from './layout/NavConfig.js';
import MobileBottomNav from './layout/MobileBottomNav.jsx';
import SidebarNav from './layout/SidebarNav.jsx';
import HudyatIcon from './ui/HudyatIcon.jsx';
import HudyatLogo from './ui/HudyatLogo.jsx';
import LogoutConfirmModal from './ui/LogoutConfirmModal.jsx';

/**
 * Unified responsive architectural-signage layout shell shared across all roles.
 * - Desktop (`lg:` and up): Fixed left collapsible `SidebarNav` (HUDYAT Navy `#0B2545`).
 * - Mobile (`< lg` / Capacitor Android): Sticky Navy top header + fixed `MobileBottomNav`.
 * - Active drill alert banner stacks below the mobile header with strict phase colors.
 */
function AppShell({
  title,
  subtitle,
  actions,
  maxWidth = 'max-w-5xl',
  fullBleedClassName = '',
  hidePageHeader = false,
  children,
}) {
  const authCtx = useContext(AuthContext);
  const activeDrillBanner = useContext(ActiveDrillBannerContext);
  const studentLiveState = useContext(StudentLiveStateContext);
  const { sidebarCollapsed, toggleSidebarCollapsed } = usePreferences();
  const user = authCtx?.user ?? null;
  const logout = authCtx?.logout ?? null;

  const navigate = useNavigate();
  const handleLoggedOut = useCallback(() => {
    navigate('/login', { replace: true });
  }, [navigate]);

  const {
    isOpen: isLogoutModalOpen,
    isLoggingOut,
    requestLogout: handleRequestLogout,
    cancelLogout: handleCancelLogout,
    confirmLogout: handleConfirmLogout,
  } = useLogoutConfirm({
    logout,
    onLoggedOut: handleLoggedOut,
  });

  const role = user?.role || ROLES.STUDENT;
  const roleName = ROLE_DISPLAY_NAMES[role] || String(role);
  const homePath = user ? getRoleHomePath(role) : '/';
  const userEmail = user?.email || user?.displayName || null;
  const isFullBleed = Boolean(fullBleedClassName);
  const acknowledgedSos =
    role === ROLES.STUDENT &&
    studentLiveState?.activeSos &&
    String(studentLiveState.activeSos.status || '').toLowerCase() ===
      'acknowledged'
      ? studentLiveState.activeSos
      : null;

  return (
    <div
      className={`min-h-dvh ${
        isFullBleed
          ? fullBleedClassName
          : 'bg-slate-50 text-slate-900'
      } print:block print:bg-white`}
    >
      <SidebarNav
        role={role}
        homePath={homePath}
        userEmail={userEmail}
        canLogout={Boolean(user && logout)}
        isLoggingOut={isLoggingOut}
        onLogout={handleRequestLogout}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
      />

      <div
        className={`flex min-h-dvh flex-col transition-[padding] duration-200 print:pl-0 ${
          sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        {/* Mobile top bar (< lg): flat navy, safe-area padded */}
        <header className="sticky top-0 z-40 border-b-[3px] border-signal bg-navy pt-[var(--hudyat-sat)] pl-[var(--hudyat-sal)] pr-[var(--hudyat-sar)] text-white lg:hidden print:hidden">
          <div className="flex h-14 items-center justify-between gap-2 pl-2 pr-4">
            <Link
              to={homePath}
              className="inline-flex min-h-12 items-center gap-2 rounded-lg px-2 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <HudyatLogo className="h-7 w-7 shrink-0" />
              <span className="hudyat-display text-xl font-bold tracking-[0.08em]">
                HUDYAT
              </span>
            </Link>

            {user && (
              <span className="text-xs font-medium text-slate-300">
                {roleName}
              </span>
            )}
          </div>
        </header>

        {/* Active Drill Persistent Broadcast Strip — Clears top safe area on mobile */}
        {activeDrillBanner && (
          <div
            role="status"
            aria-live="assertive"
            className={`sticky top-[calc(3.5rem+3px+var(--hudyat-sat))] lg:top-0 z-30 border-b print:hidden ${
              activeDrillBanner.isEvacuate
                ? 'border-[#7C2D12] bg-[#C2410C] text-white'
                : 'border-[#B45309] bg-[#F59E0B] text-[#111827]'
            }`}
          >
            <div
              className={`mx-auto flex ${maxWidth} flex-wrap items-center justify-between gap-2 py-2 pl-[max(0.875rem,var(--hudyat-sal))] pr-[max(0.875rem,var(--hudyat-sar))] sm:px-6`}
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`hudyat-alert-pulse inline-block h-2 w-2 shrink-0 rounded-full ${
                    activeDrillBanner.isEvacuate ? 'bg-white' : 'bg-[#111827]'
                  }`}
                />
                <HudyatIcon
                  name={activeDrillBanner.isEvacuate ? 'running' : 'shield'}
                  className="h-4 w-4 shrink-0"
                />
                <span className="hudyat-display text-base sm:text-lg font-bold leading-none">
                  Active drill · {activeDrillBanner.phaseLabel}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {activeDrillBanner.alertActive &&
                  activeDrillBanner.awaitingAudioUnlock &&
                  activeDrillBanner.onEnableAudio && (
                    <button
                      type="button"
                      onClick={activeDrillBanner.onEnableAudio}
                      className="inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-lg border border-[#111827] bg-white px-3 py-1.5 text-sm font-semibold text-[#111827] transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy cursor-pointer"
                    >
                      <HudyatIcon name="sound" className="h-4 w-4 shrink-0" />
                      <span>Tap to enable alert sound</span>
                    </button>
                  )}

                {activeDrillBanner.alertActive && activeDrillBanner.onStopAlert && (
                  <button
                    type="button"
                    onClick={activeDrillBanner.onStopAlert}
                    className="inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-lg border border-[#111827]/20 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy cursor-pointer"
                  >
                    <HudyatIcon name="mute" className="h-4 w-4 shrink-0" />
                    <span>Stop Alert / Silence</span>
                  </button>
                )}

                <Link
                  to="/student/alert"
                  className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-lg border border-navy bg-navy px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-navy-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  Return to Alert
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Persistent Student SOS Acknowledged Strip — visible immediately on every tab */}
        {acknowledgedSos && (
          <div
            role="alert"
            aria-live="assertive"
            className="sticky top-[calc(3.5rem+3px+var(--hudyat-sat))] lg:top-0 z-30 border-b-2 border-[#0E7490] bg-[#0B2545] text-white print:hidden"
          >
            <div
              className={`mx-auto flex ${maxWidth} flex-wrap items-center justify-between gap-2 py-2.5 pl-[max(0.875rem,var(--hudyat-sal))] pr-[max(0.875rem,var(--hudyat-sar))] sm:px-6`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0E7490] text-white"
                >
                  <HudyatIcon name="check-circle" className="h-4 w-4" />
                </span>
                <span className="text-sm font-semibold leading-snug">
                  Help is on the way — Your SOS has been acknowledged by a
                  coordinator/marshal.
                  {acknowledgedSos.zoneLabel
                    ? ` (${acknowledgedSos.zoneLabel})`
                    : ''}
                </span>
              </div>
              <Link
                to="/student/sos"
                className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-lg border border-white/25 bg-[#0E7490] px-3 py-1.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#0891B2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white shrink-0"
              >
                View SOS Status
              </Link>
            </div>
          </div>
        )}

        {/* Main Content Area (pb-20 clears mobile bottom tab bar cleanly) */}
        <main
          className={
            isFullBleed
              ? 'flex-1 w-full pb-[calc(5.5rem+var(--hudyat-sab))] pl-[var(--hudyat-sal)] pr-[var(--hudyat-sar)] lg:p-0 lg:pb-10 print:p-0'
              : `mx-auto flex-1 w-full ${maxWidth} pt-5 pb-[calc(5.5rem+var(--hudyat-sab))] pl-[max(1rem,var(--hudyat-sal))] pr-[max(1rem,var(--hudyat-sar))] sm:pt-8 sm:pl-[max(1.5rem,var(--hudyat-sal))] sm:pr-[max(1.5rem,var(--hudyat-sar))] lg:px-10 lg:pt-10 lg:pb-12 print:max-w-none print:p-0`
          }
        >
          {!hidePageHeader && (title || subtitle || actions) && (
            <div className="mb-5 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-end sm:justify-between print:mb-4">
              <div className="min-w-0">
                {title && (
                  <h1 className="text-[26px] sm:text-[34px] font-bold leading-[1.05] text-navy">
                    {title}
                  </h1>
                )}
                {subtitle && (
                  <p className="mt-1.5 text-[15px] leading-snug text-slate-600 max-w-2xl line-clamp-2 sm:line-clamp-none">
                    {subtitle}
                  </p>
                )}
              </div>
              {actions && (
                <div className="flex flex-row flex-wrap items-stretch gap-2 sm:items-center print:hidden [&>*]:flex-1 [&>*]:px-2.5 [&>*]:text-sm sm:[&>*]:flex-none sm:[&>*]:px-5 sm:[&>*]:text-[15px]">
                  {actions}
                </div>
              )}
            </div>
          )}

          {children}
        </main>
      </div>

      <MobileBottomNav role={role} />

      <LogoutConfirmModal
        open={isLogoutModalOpen}
        onCancel={handleCancelLogout}
        onConfirm={handleConfirmLogout}
        isLoggingOut={isLoggingOut}
        userEmail={userEmail}
      />
    </div>
  );
}

export default AppShell;
