import { Link, useLocation } from 'react-router-dom';
import { getMobileNavItems, isNavItemActive } from './NavConfig.js';
import NavIcon from './NavIcon.jsx';

/**
 * Fixed mobile / Capacitor Android bottom tab bar (`< lg`).
 * Applies safe-area bottom inset padding and >= 48x48px touch targets.
 * The active tab gets a teal rule across its top edge, a teal icon and a
 * heavier label (position + color + weight).
 */
export default function MobileBottomNav({ role }) {
  const { pathname } = useLocation();
  const items = getMobileNavItems(role);

  return (
    <nav
      aria-label="Mobile navigation"
      className="hudyat-mobile-nav fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[var(--hudyat-sab)] pl-[var(--hudyat-sal)] pr-[var(--hudyat-sar)] lg:hidden print:hidden"
    >
      <div
        className="mx-auto grid min-h-16 max-w-xl"
        style={{
          gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
        }}
      >
        {items.map((item) => {
          const active = isNavItemActive(item, pathname);
          const isDanger = item.tone === 'danger';

          const labelClasses = active
            ? isDanger
              ? 'text-[#B91C1C] font-semibold'
              : 'text-navy font-semibold'
            : isDanger
              ? 'text-[#B91C1C] font-medium'
              : 'text-slate-600 font-medium';

          const ruleClass = isDanger ? 'bg-[#B91C1C]' : 'bg-signal';

          return (
            <Link
              key={item.id}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-16 min-w-12 flex-col items-center justify-center gap-1 px-1 pb-1.5 pt-2 text-[11px] leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-signal ${labelClasses}`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-[3px] ${ruleClass}`}
                />
              )}
              <NavIcon
                name={item.icon}
                className={`h-[22px] w-[22px] shrink-0 ${
                  active && !isDanger ? 'text-signal' : ''
                }`}
              />
              <span className="truncate max-w-full">
                {item.shortLabel || item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
