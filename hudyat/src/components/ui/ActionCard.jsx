import { Link } from 'react-router-dom';

const TONE_STYLES = Object.freeze({
  default: {
    card: 'border-[#E2E8F0] bg-white hover:border-[#0E7490] text-[#0F172A]',
    icon: 'bg-[#F1F5F9] text-[#0B2545]',
    description: 'text-[#475569]',
    arrow: 'text-[#0E7490]',
  },
  primary: {
    card: 'border-[#0B2545] bg-[#0B2545] hover:bg-[#133663] text-white',
    icon: 'bg-white/15 text-white',
    description: 'text-slate-200',
    arrow: 'text-white',
  },
  danger: {
    card: 'border-[#B91C1C]/40 bg-[#FEF2F2] hover:border-[#B91C1C] text-[#7F1D1D]',
    icon: 'bg-[#B91C1C] text-white',
    description: 'text-[#991B1B]',
    arrow: 'text-[#B91C1C]',
  },
});

/**
 * High-contrast clickable action tile for role dashboards and quick-action grids.
 */
export default function ActionCard({
  to,
  onClick,
  title,
  description,
  icon,
  badge,
  tone = 'default',
  className = '',
}) {
  const styles = TONE_STYLES[tone] || TONE_STYLES.default;
  const baseClasses = [
    'group flex min-h-24 w-full items-start justify-between gap-4 rounded-xl border p-5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E7490] cursor-pointer',
    styles.card,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <div className="flex min-w-0 items-start gap-3.5">
        {icon && (
          <span
            aria-hidden="true"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${styles.icon}`}
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-bold leading-snug">{title}</span>
            {badge}
          </div>
          {description && (
            <p
              className={`mt-1 text-base sm:text-sm font-normal leading-relaxed ${styles.description}`}
            >
              {description}
            </p>
          )}
        </div>
      </div>

      <span aria-hidden="true" className={`mt-1 shrink-0 ${styles.arrow}`}>
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
          <path d="M8.6 7.4 10 6l6 6-6 6-1.4-1.4L13.2 12 8.6 7.4Z" />
        </svg>
      </span>
    </>
  );

  if (to) {
    return (
      <Link to={to} className={baseClasses}>
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={baseClasses}>
      {content}
    </button>
  );
}
