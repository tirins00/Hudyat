const STAT_TONES = Object.freeze({
  default: {
    container: 'border-[#CBD5E1] bg-white',
    notch: 'bg-[#0B2545]',
    label: 'text-[#475569]',
    value: 'text-[#0B2545]',
    helper: 'text-[#475569]',
  },
  success: {
    container: 'border-[#15803D]/40 bg-white',
    notch: 'bg-[#15803D]',
    label: 'text-[#15803D]',
    value: 'text-[#15803D]',
    helper: 'text-[#166534]',
  },
  warning: {
    container: 'border-[#D97706]/55 bg-[#FFFBEB]/60',
    notch: 'bg-[#F59E0B]',
    label: 'text-[#92400E]',
    value: 'text-[#111827]',
    helper: 'text-[#92400E]',
  },
  danger: {
    container: 'border-[#B91C1C]/55 bg-[#FEF2F2]',
    notch: 'bg-[#B91C1C]',
    label: 'text-[#B91C1C]',
    value: 'text-[#B91C1C]',
    helper: 'text-[#7F1D1D]',
  },
});

/**
 * Transit/signage-inspired KPI counter module with left semantic notch
 * and oversized Plus Jakarta Sans tabular-nums figures.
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
      className={`hudyat-stat-card relative overflow-hidden min-h-[82px] sm:min-h-[104px] p-3.5 pl-4 sm:p-5 sm:pl-5 ${styles.container} ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1.5 ${styles.notch}`}
      />
      <span className={`text-[11px] sm:text-xs font-bold tracking-wide ${styles.label}`}>
        {label}
      </span>
      <span
        className={`hudyat-display mt-1 sm:mt-2 text-2xl sm:text-[34px] font-extrabold tabular-nums hudyat-tabular leading-none tracking-tight ${styles.value}`}
      >
        {value}
      </span>
      {helper && (
        <span className={`mt-1 sm:mt-2 text-[11px] sm:text-xs font-medium leading-snug ${styles.helper}`}>
          {helper}
        </span>
      )}
    </div>
  );
}
