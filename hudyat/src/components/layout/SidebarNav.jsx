import { Link, useLocation } from 'react-router-dom';
import {
  ROLE_LABELS,
  getRoleNavSections,
  isNavItemActive,
} from './NavConfig.js';
import NavIcon from './NavIcon.jsx';

/**
 * Desktop left navigation sidebar (`lg:` and up).
 * Collapsible between full width (`w-64`) with labels and a compact icon-only
 * rail (`w-20`), with grouped visual dividers for Admin navigation.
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
      className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 bg-[#0F172A] text-white border-r border-slate-800 transition-[width] duration-200 print:hidden ${
        collapsed ? 'lg:w-20' : 'lg:w-64'
      }`}
    >
      {/* Brand Header & Collapse Toggle */}
      <div
        className={`border-b border-slate-800 ${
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
            className="inline-flex min-h-12 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-sm font-black tracking-tight text-slate-950">
              H
            </span>
            {!collapsed && (
              <div>
                <span className="block text-lg font-extrabold tracking-widest leading-none text-white">
                  HUDYAT
                </span>
                <span className="mt-1 block text-[11px] font-semibold tracking-wide text-slate-300">
                  CIT-University Drill System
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
              className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 text-slate-200 transition-colors hover:bg-slate-700 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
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
            className="flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 text-slate-200 transition-colors hover:bg-slate-700 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
          >
            <NavIcon name="chevron-right" className="h-5 w-5" />
          </button>
        )}

        {!collapsed && (
          <div className="mt-3">
            <span className="inline-flex items-center rounded-full border border-slate-600 bg-slate-800 px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest text-slate-100">
              {roleBadge}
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
              sectionIdx > 0 ? 'mt-4 pt-4 border-t border-slate-800' : ''
            }
          >
            {section.label && !collapsed && (
              <p className="mb-1.5 px-3 text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                {section.label}
              </p>
            )}

            <div className="space-y-1">
              {section.items.map((item) => {
                const active = isNavItemActive(item, pathname);
                const isDanger = item.tone === 'danger';

                const linkClasses = active
                  ? isDanger
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'bg-white text-slate-950 shadow-xs'
                  : isDanger
                    ? 'text-red-200 hover:bg-red-950/80 hover:text-white'
                    : 'text-slate-200 hover:bg-slate-800 hover:text-white';

                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    title={collapsed ? item.label : undefined}
                    className={`flex min-h-12 items-center rounded-xl py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      collapsed
                        ? 'justify-center px-2 min-w-12'
                        : 'gap-3 px-3.5'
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
        className={`border-t border-slate-800 bg-slate-950/50 ${
          collapsed ? 'p-2 flex flex-col items-center' : 'p-4 space-y-3'
        }`}
      >
        {!collapsed && userEmail && (
          <div className="px-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Signed in as
            </p>
            <p
              title={userEmail}
              className="mt-0.5 truncate text-xs font-semibold text-slate-100"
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
            className={`flex min-h-12 items-center justify-center rounded-xl border border-slate-600 bg-slate-800 text-sm font-semibold text-white transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50 cursor-pointer ${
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
