import { useCallback, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePreferences } from '../context/preferencesStore.js';
import { useLogoutConfirm } from '../hooks/useLogoutConfirm.js';
import { AuthContext } from '../routes/authContext.js';
import { getRoleHomePath } from '../services/AuthService.js';
import { ROLES } from '../types/models.js';
import { ActiveDrillBannerContext } from './layout/ActiveDrillContext.js';
import { ROLE_LABELS } from './layout/NavConfig.js';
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
  const roleBadge = ROLE_LABELS[role] || String(role).toUpperCase();
  const homePath = user ? getRoleHomePath(role) : '/';
  const userEmail = user?.email || user?.displayName || null;
  const isFullBleed = Boolean(fullBleedClassName);

  return (
    <div
      className={`min-h-screen ${
        isFullBleed
          ? fullBleedClassName
          : 'hudyat-blueprint-canvas text-[#0F172A]'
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
        className={`flex min-h-screen flex-col transition-[padding] duration-200 print:pl-0 ${
          sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        {/* Mobile Sticky Top Header (< lg) — Official HUDYAT Navy Signage Bar */}
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-2 border-b-2 border-[#0E7490] bg-[#0B2545] px-4 text-white shadow-sm lg:hidden print:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              to={homePath}
              className="inline-flex min-h-12 items-center gap-2.5 rounded-xl pr-1 text-base font-extrabold tracking-[0.14em] text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#0B2545]">
                <HudyatLogo className="h-6 w-6" />
              </span>
              <span className="hudyat-display">HUDYAT</span>
            </Link>

            {title && (
              <>
                <span aria-hidden="true" className="text-white/35 font-semibold">
                  /
                </span>
                <span className="truncate text-sm font-semibold text-slate-200">
                  {title}
                </span>
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {user && (
              <span className="hidden sm:inline-flex items-center rounded-full border border-white/20 bg-[#071931] px-3 py-0.5 text-xs font-bold tracking-wide text-white">
                {roleBadge}
              </span>
            )}
          </div>
        </header>

        {/* Active Drill Persistent Broadcast Strip */}
        {activeDrillBanner && (
          <div
            role="status"
            aria-live="assertive"
            className={`sticky top-16 lg:top-0 z-30 border-b-2 shadow-sm print:hidden ${
              activeDrillBanner.isEvacuate
                ? 'border-[#7C2D12] bg-[#C2410C] text-white'
                : 'border-[#B45309] bg-[#F59E0B] text-[#111827]'
            }`}
          >
            <div
              className={`mx-auto flex ${maxWidth} flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6`}
            >
              <div className="flex items-center gap-2.5 text-sm font-extrabold">
                <span
                  aria-hidden="true"
                  className={`hudyat-alert-pulse inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
                    activeDrillBanner.isEvacuate ? 'bg-white' : 'bg-[#111827]'
                  }`}
                />
                <HudyatIcon
                  name={activeDrillBanner.isEvacuate ? 'running' : 'shield'}
                  className="h-5 w-5 shrink-0"
                />
                <span className="hudyat-display tracking-wide">
                  ACTIVE DRILL: {activeDrillBanner.phaseLabel}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeDrillBanner.alertActive &&
                  activeDrillBanner.awaitingAudioUnlock &&
                  activeDrillBanner.onEnableAudio && (
                    <button
                      type="button"
                      onClick={activeDrillBanner.onEnableAudio}
                      className="inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-xl border-2 border-[#111827] bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#111827] transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B2545] cursor-pointer"
                    >
                      <HudyatIcon name="sound" className="h-4 w-4 shrink-0" />
                      <span>Tap to enable alert sound</span>
                    </button>
                  )}

                {activeDrillBanner.alertActive && activeDrillBanner.onStopAlert && (
                  <button
                    type="button"
                    onClick={activeDrillBanner.onStopAlert}
                    className="inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-xl border-2 border-[#111827]/25 bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#0F172A] transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B2545] cursor-pointer"
                  >
                    <HudyatIcon name="mute" className="h-4 w-4 shrink-0" />
                    <span>Stop Alert / Silence</span>
                  </button>
                )}

                <Link
                  to="/student/alert"
                  className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border-2 border-white/25 bg-[#0B2545] px-4 py-2 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-[#133663] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  ACTIVE DRILL — Return to Alert
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area (pb-24 clears mobile bottom tab bar) */}
        <main
          className={
            isFullBleed
              ? 'flex-1 w-full pb-24 lg:pb-10 print:p-0'
              : `mx-auto flex-1 w-full ${maxWidth} px-4 pt-6 pb-24 sm:px-6 sm:pt-8 lg:pb-10 print:max-w-none print:p-0`
          }
        >
          {!hidePageHeader && (title || subtitle || actions) && (
            <div className="mb-6 pb-5 border-b border-[#CBD5E1] flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between print:mb-4">
              <div className="min-w-0 border-l-4 border-[#0E7490] pl-4">
                {title && (
                  <h1 className="text-2xl sm:text-[30px] font-extrabold tracking-tight text-[#0B2545] leading-tight">
                    {title}
                  </h1>
                )}
                {subtitle && (
                  <p className="mt-1 text-base sm:text-sm font-normal text-[#475569] max-w-2xl">
                    {subtitle}
                  </p>
                )}
              </div>
              {actions && (
                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 print:hidden">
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
