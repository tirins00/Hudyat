import HudyatIcon from './HudyatIcon.jsx';

const TONE_META = Object.freeze({
  info: {
    classes: 'border-signal/25 bg-signal-wash text-navy',
    iconColor: 'text-signal',
    icon: 'shield',
  },
  warning: {
    classes: 'border-[#D97706]/40 bg-[#FFFBEB] text-[#111827]',
    iconColor: 'text-[#B45309]',
    icon: 'warning',
  },
  success: {
    classes: 'border-[#15803D]/30 bg-[#F0FDF4] text-[#14532D]',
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
      className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-[15px] sm:text-sm font-medium ${meta.classes} ${className}`.trim()}
    >
      <HudyatIcon
        name={meta.icon}
        className={`mt-0.5 h-5 w-5 shrink-0 ${meta.iconColor}`}
      />
      <div className="min-w-0 flex-1">{content}</div>
    </div>
  );
}
