import HudyatIcon from './HudyatIcon.jsx';

const BOARD_TONES = Object.freeze({
  standby: {
    board: 'bg-navy text-white',
    label: 'text-slate-300',
    body: 'text-slate-200',
    lamp: 'bg-slate-400',
    icon: 'inactive',
  },
  dch: {
    board: 'bg-[#F59E0B] text-[#111827]',
    label: 'text-[#111827]/75',
    body: 'text-[#111827]',
    lamp: 'bg-[#111827] hudyat-alert-pulse',
    icon: 'shield',
  },
  evacuate: {
    board: 'bg-[#C2410C] text-white',
    label: 'text-white/80',
    body: 'text-white',
    lamp: 'bg-white hudyat-alert-pulse',
    icon: 'running',
  },
  safe: {
    board: 'bg-[#15803D] text-white',
    label: 'text-white/80',
    body: 'text-white',
    lamp: 'bg-white',
    icon: 'check-circle',
  },
});

/**
 * Campus status board: a solid plate with one large condensed status word,
 * read the way you read a departure board. Standby uses brand navy; live
 * phases use their phase color so the board itself carries the alert state.
 */
export default function StatusBoard({
  tone = 'standby',
  label = 'Campus status',
  status,
  title,
  description,
  aside,
  children,
  className = '',
  ...rest
}) {
  const t = BOARD_TONES[tone] || BOARD_TONES.standby;

  return (
    <section
      className={`rounded-xl px-5 py-5 sm:px-7 sm:py-6 ${t.board} ${className}`.trim()}
      {...rest}
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className={`flex items-center gap-2 text-[13px] font-medium ${t.label}`}>
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${t.lamp}`} />
            {label}
          </p>
          <p className="hudyat-board-word mt-2 flex items-center gap-3 text-[44px] sm:text-[56px]">
            <HudyatIcon name={t.icon} className="h-9 w-9 sm:h-11 sm:w-11 shrink-0" />
            <span className="min-w-0 break-words">{status}</span>
          </p>
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>

      {(title || description) && (
        <div className={`mt-4 border-t border-current/20 pt-4 ${t.body}`}>
          {title && <h2 className="text-xl font-bold leading-tight">{title}</h2>}
          {description && (
            <p className="mt-1 max-w-2xl text-[15px] leading-relaxed opacity-90">
              {description}
            </p>
          )}
        </div>
      )}

      {children && <div className="mt-5">{children}</div>}
    </section>
  );
}
