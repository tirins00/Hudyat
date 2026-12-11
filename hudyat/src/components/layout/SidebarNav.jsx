import { Link, useLocation } from 'react-router-dom';
import HudyatLogo from '../ui/HudyatLogo.jsx';
import {
  ROLE_LABELS,
  getRoleNavSections,
  isNavItemActive,
} from './NavConfig.js';
import NavIcon from './NavIcon.jsx';

/**
 * Desktop left architectural wayfinding rail (`lg:` and up).
 * Uses HUDYAT Navy (#0B2545) signal grid with a vertical Teal beacon
 * active indicator and clean grouped dividers for Admin navigation.
 */
export default function SidebarNav({
  role,
  homePath,
  userEmail,
  canLogout,
  isLoggingOut,
  onLogout,
  collapsed = false,
  onToggleCollapse,
}) {
  const { pathname } = useLocation();
  const navSections = getRoleNavSections(role);
  const roleBadge = ROLE_LABELS[role] || String(role || 'USER').toUpperCase();
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';

  return (
    <aside
      aria-label="Primary navigation"
      data-collapsed={collapsed ? 'true' : 'false'}
      className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 hudyat-signal-grid text-white border-r-2 border-[#0E7490]/50 transition-[width] duration-200 print:hidden ${
        collapsed ? 'lg:w-20' : 'lg:w-64'
      }`}
    >
      {/* Brand Header & Collapse Toggle */}
      <div
        className={`border-b border-white/12 ${
          collapsed ? 'px-2 py-4 flex flex-col items-center gap-3' : 'px-4 py-5'
        }`}
      >
        <div
          className={`flex items-center ${
            collapsed ? 'justify-center' : 'justify-between gap-2'
          }`}
        >
          <Link
            to={homePath}
            title={collapsed ? 'HUDYAT' : undefined}
            aria-label={collapsed ? 'HUDYAT Home' : undefined}
            className="inline-flex min-h-12 items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#0B2545] shadow-xs">
              <HudyatLogo className="h-7 w-7" />
            </span>
            {!collapsed && (
              <div>
                <span className="hudyat-display block text-lg font-extrabold tracking-[0.16em] leading-none text-white">
                  HUDYAT
                </span>
                <span className="mt-1 block text-xs font-medium text-slate-300">
                  CIT-U Safety Signal
                </span>
              </div>
            )}
          </Link>

          {!collapsed && onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={toggleLabel}
              aria-expanded={!collapsed}
              title={toggleLabel}
              className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#071931] text-slate-200 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
            >
              <NavIcon name="chevron-left" className="h-5 w-5" />
            </button>
          )}
        </div>

        {collapsed && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            title={toggleLabel}
            className="flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-white/15 bg-[#071931] text-slate-200 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
          >
            <NavIcon name="chevron-right" className="h-5 w-5" />
          </button>
        )}

        {!collapsed && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-white/12 bg-[#071931] px-3 py-1.5">
            <span className="text-xs font-bold tracking-wide text-white">
              {roleBadge}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[#15803D]"
              />
              <span>CIT-U</span>
            </span>
          </div>
        )}
      </div>

      {/* Navigation Links (Grouped with Dividers for Admin) */}
      <nav
        aria-label="Role navigation"
        className={`flex-1 overflow-y-auto py-4 ${collapsed ? 'px-2' : 'px-3'}`}
      >
        {navSections.map((section, sectionIdx) => (
          <div
            key={section.key}
            className={
              sectionIdx > 0 ? 'mt-4 pt-4 border-t border-white/12' : ''
            }
          >
            {section.label && !collapsed && (
              <p className="mb-1.5 px-3 text-xs font-semibold text-slate-300/85">
                {section.label}
              </p>
            )}

            <div className="space-y-1">
              {section.items.map((item) => {
                const active = isNavItemActive(item, pathname);
                const isDanger = item.tone === 'danger';

                const linkClasses = active
                  ? isDanger
                    ? 'bg-[#B91C1C] text-white border-l-4 border-white shadow-xs'
                    : 'bg-[#0E7490] text-white border-l-4 border-[#38BDF8] shadow-xs'
                  : isDanger
                    ? 'text-red-200 hover:bg-[#B91C1C]/30 hover:text-white border-l-4 border-transparent'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white border-l-4 border-transparent';

                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    title={collapsed ? item.label : undefined}
                    className={`flex min-h-12 items-center rounded-xl py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      collapsed
                        ? 'justify-center px-2 min-w-12 border-l-0'
                        : 'gap-3 px-3'
                    } ${linkClasses}`}
                  >
                    <NavIcon name={item.icon} className="h-5 w-5 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Pinned User Footer */}
      <div
        className={`border-t border-white/12 bg-[#071931] ${
          collapsed ? 'p-2 flex flex-col items-center' : 'p-4 space-y-3'
        }`}
      >
        {!collapsed && userEmail && (
          <div className="px-1">
            <p className="text-xs font-medium text-slate-400">Signed in as</p>
            <p
              title={userEmail}
              className="mt-0.5 truncate text-xs font-semibold text-white"
            >
              {userEmail}
            </p>
          </div>
        )}

        {canLogout && (
          <button
            type="button"
            data-logout-trigger="desktop-sidebar"
            onClick={onLogout}
            disabled={isLoggingOut}
            aria-label={collapsed ? 'Log out' : undefined}
            title={collapsed ? 'Log out' : undefined}
            className={`flex min-h-12 items-center justify-center rounded-xl border border-white/20 bg-white/8 text-sm font-semibold text-white transition-colors hover:bg-white/18 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50 cursor-pointer ${
              collapsed ? 'min-w-12 px-2' : 'w-full gap-2 px-4 py-2'
            }`}
          >
            <NavIcon name="logout" className="h-4 w-4 shrink-0" />
            {!collapsed && (
              <span>{isLoggingOut ? 'Logging out…' : 'Log out'}</span>
            )}
          </button>
        )}
      </div>
    </aside>
  );
}
