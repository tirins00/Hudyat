import HudyatIcon from './HudyatIcon.jsx';

const TONE_META = Object.freeze({
  info: {
    classes: 'border-[#0E7490]/35 bg-[#F0F9FF] text-[#0B2545]',
    iconColor: 'text-[#0E7490]',
    icon: 'shield',
  },
  warning: {
    classes: 'border-[#D97706]/50 bg-[#FFFBEB] text-[#111827]',
    iconColor: 'text-[#B45309]',
    icon: 'warning',
  },
  success: {
    classes: 'border-[#15803D]/35 bg-[#F0FDF4] text-[#14532D]',
    iconColor: 'text-[#15803D]',
    icon: 'check-circle',
  },
});

/**
 * Standardized `role="status"` informational, warning, or success banner with redundant icon encoding.
 */
export default function StatusBanner({
  tone = 'info',
  message,
  className = '',
  children,
}) {
  const content = children ?? message;
  if (!content) {
    return null;
  }

  const meta = TONE_META[tone] || TONE_META.info;
  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-base sm:text-sm font-semibold ${meta.classes} ${className}`.trim()}
    >
      <HudyatIcon
        name={meta.icon}
        className={`mt-0.5 h-5 w-5 shrink-0 ${meta.iconColor}`}
      />
      <div className="min-w-0 flex-1">{content}</div>
    </div>
  );
}
