const STAT_TONES = Object.freeze({
  default: {
    container: 'border-x-slate-200 border-b-slate-200 border-t-navy bg-white',
    label: 'text-slate-600',
    value: 'text-navy',
    helper: 'text-slate-600',
  },
  success: {
    container: 'border-x-slate-200 border-b-slate-200 border-t-[#15803D] bg-white',
    label: 'text-[#166534]',
    value: 'text-[#15803D]',
    helper: 'text-[#166534]',
  },
  warning: {
    container: 'border-x-slate-200 border-b-slate-200 border-t-[#F59E0B] bg-white',
    label: 'text-[#92400E]',
    value: 'text-[#111827]',
    helper: 'text-[#92400E]',
  },
  danger: {
    container: 'border-x-[#B91C1C]/25 border-b-[#B91C1C]/25 border-t-[#B91C1C] bg-[#FEF2F2]',
    label: 'text-[#B91C1C]',
    value: 'text-[#B91C1C]',
    helper: 'text-[#7F1D1D]',
  },
});

/**
 * KPI counter set like a report figure: a 3px rule on top carries the tone,
 * then a quiet label and a large condensed tabular number.
 */
export default function StatCard({
  label,
  value,
  helper,
  tone = 'default',
  className = '',
}) {
  const styles = STAT_TONES[tone] || STAT_TONES.default;

  return (
    <div
      className={`hudyat-stat-card min-h-[88px] sm:min-h-[108px] p-4 sm:p-5 ${styles.container} ${className}`.trim()}
    >
      <span className={`text-xs sm:text-[13px] font-medium leading-snug ${styles.label}`}>
        {label}
      </span>
      <span
        className={`hudyat-display mt-2 text-[32px] sm:text-[44px] font-semibold tabular-nums hudyat-tabular leading-none ${styles.value}`}
      >
        {value}
      </span>
      {helper && (
        <span className={`mt-1.5 text-xs leading-snug ${styles.helper}`}>
          {helper}
        </span>
      )}
    </div>
  );
}
