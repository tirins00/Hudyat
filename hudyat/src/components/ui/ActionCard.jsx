import { Link } from 'react-router-dom';

const TONE_STYLES = Object.freeze({
  default: {
    card: 'border-slate-200 bg-white hover:border-slate-400 text-slate-900',
    icon: 'text-signal',
    description: 'text-slate-600',
    arrow: 'text-slate-400 group-hover:text-navy',
  },
  primary: {
    card: 'border-navy bg-navy hover:bg-navy-soft text-white',
    icon: 'text-white',
    description: 'text-slate-300',
    arrow: 'text-white/70 group-hover:text-white',
  },
  danger: {
    card: 'border-[#B91C1C]/30 bg-[#FEF2F2] hover:border-[#B91C1C] text-[#7F1D1D]',
    icon: 'text-[#B91C1C]',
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
    'group flex min-h-20 w-full items-start justify-between gap-4 rounded-xl border px-5 py-4 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal cursor-pointer',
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
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center [&>svg]:h-6 [&>svg]:w-6 ${styles.icon}`}
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-semibold leading-snug">{title}</span>
            {badge}
          </div>
          {description && (
            <p
              className={`mt-0.5 text-sm leading-snug ${styles.description}`}
            >
              {description}
            </p>
          )}
        </div>
      </div>

      <span aria-hidden="true" className={`mt-0.5 shrink-0 transition-colors ${styles.arrow}`}>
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
