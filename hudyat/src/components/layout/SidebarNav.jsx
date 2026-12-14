import { Link, useLocation } from 'react-router-dom';
import HudyatLogo from '../ui/HudyatLogo.jsx';
import {
  ROLE_DISPLAY_NAMES,
  getRoleNavSections,
  isNavItemActive,
} from './NavConfig.js';
import NavIcon from './NavIcon.jsx';

/**
 * Desktop navigation rail (`lg:` and up).
 * Flat brand navy; the active route is marked with a teal edge bar and a
 * lifted surface, so "you are here" never relies on color alone.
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
  const roleName = ROLE_DISPLAY_NAMES[role] || String(role || 'User');
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const initial = (userEmail || roleName).trim().charAt(0).toUpperCase();

  return (
    <aside
      aria-label="Primary navigation"
      data-collapsed={collapsed ? 'true' : 'false'}
      className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 bg-navy text-white border-r-[3px] border-signal transition-[width] duration-200 print:hidden ${
        collapsed ? 'lg:w-20' : 'lg:w-64'
      }`}
    >
      {/* Brand + collapse */}
      <div
        className={`flex h-[72px] shrink-0 items-center ${
          collapsed ? 'justify-center px-2' : 'justify-between gap-2 pl-5 pr-3'
        }`}
      >
        <Link
          to={homePath}
          title={collapsed ? 'HUDYAT' : undefined}
          aria-label={collapsed ? 'HUDYAT Home' : undefined}
          className="inline-flex min-h-12 min-w-12 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <HudyatLogo className="h-8 w-8 shrink-0 text-white" />
          {!collapsed && (
            <span className="leading-none">
              <span className="hudyat-display block text-[22px] font-bold tracking-[0.08em] text-white">
                HUDYAT
              </span>
              <span className="mt-1 block text-[11px] font-medium text-slate-400">
                CIT-U drill coordination
              </span>
            </span>
          )}
        </Link>

        {!collapsed && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            title={toggleLabel}
            className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/8 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
          >
            <NavIcon name="chevron-left" className="h-5 w-5" />
          </button>
        )}
      </div>

      {collapsed && onToggleCollapse && (
        <div className="flex justify-center pb-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            title={toggleLabel}
            className="flex min-h-12 min-w-12 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/8 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
          >
            <NavIcon name="chevron-right" className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Navigation */}
      <nav
        aria-label="Role navigation"
        className={`flex-1 overflow-y-auto pb-4 pt-2 ${collapsed ? 'px-2' : 'px-3'}`}
      >
        {navSections.map((section, sectionIdx) => (
          <div
            key={section.key}
            className={
              sectionIdx > 0
                ? collapsed
                  ? 'mt-3 pt-3 border-t border-white/10'
                  : 'mt-6'
                : ''
            }
          >
            {section.label && !collapsed && (
              <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                {section.label}
              </p>
            )}

            <div className="space-y-0.5">
              {section.items.map((item) => {
                const active = isNavItemActive(item, pathname);
                const isDanger = item.tone === 'danger';

                const linkClasses = active
                  ? isDanger
                    ? 'bg-[#B91C1C] text-white'
                    : 'bg-white text-navy font-semibold'
                  : isDanger
                    ? 'text-red-200 hover:bg-[#B91C1C]/25 hover:text-white'
                    : 'text-slate-300 hover:bg-white/6 hover:text-white';

                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    title={collapsed ? item.label : undefined}
                    className={`relative flex min-h-12 items-center rounded-lg py-2.5 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      collapsed ? 'justify-center px-2 min-w-12' : 'gap-3 px-3'
                    } ${linkClasses}`}
                  >
                    <NavIcon
                      name={item.icon}
                      className={`h-5 w-5 shrink-0 ${
                        active && !isDanger ? 'text-signal' : ''
                      }`}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Account */}
      <div
        className={`border-t border-white/10 ${
          collapsed ? 'flex flex-col items-center gap-1 p-2' : 'flex items-center gap-3 p-3 pl-4'
        }`}
      >
        <span
          aria-hidden="true"
          title={collapsed ? userEmail || roleName : undefined}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold text-white"
        >
          {initial}
        </span>

        {!collapsed && (
          <div className="min-w-0 flex-1">
            {userEmail && (
              <p
                title={userEmail}
                className="truncate text-[13px] font-medium text-white"
              >
                {userEmail}
              </p>
            )}
            <p className="text-xs text-slate-400">{roleName}</p>
          </div>
        )}

        {canLogout && (
          <button
            type="button"
            data-logout-trigger="desktop-sidebar"
            onClick={onLogout}
            disabled={isLoggingOut}
            aria-label={isLoggingOut ? 'Logging out' : 'Log out'}
            title="Log out"
            className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/8 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50 cursor-pointer"
          >
            <NavIcon name="logout" className="h-5 w-5 shrink-0" />
          </button>
        )}
      </div>
    </aside>
  );
}
