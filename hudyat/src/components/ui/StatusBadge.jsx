import HudyatIcon from './HudyatIcon.jsx';

const STATUS_META = Object.freeze({
  dch: {
    badgeClass: 'hudyat-badge-dch',
    dotClass: 'bg-[#111827]',
    icon: 'shield',
  },
  evacuate: {
    badgeClass: 'hudyat-badge-evacuate',
    dotClass: 'bg-white',
    icon: 'running',
  },
  danger: {
    badgeClass: 'hudyat-badge-danger',
    dotClass: 'bg-white',
    icon: 'warning',
  },
  active: {
    badgeClass: 'hudyat-badge-danger',
    dotClass: 'bg-white',
    icon: 'sos-bell',
  },
  sos: {
    badgeClass: 'hudyat-badge-danger',
    dotClass: 'bg-white',
    icon: 'sos-bell',
  },
  ended: {
    badgeClass: 'hudyat-badge-ended',
    dotClass: 'bg-white',
    icon: 'inactive',
  },
  safe: {
    badgeClass: 'hudyat-badge-safe',
    dotClass: 'bg-white',
    icon: 'check-circle',
  },
  resolved: {
    badgeClass: 'hudyat-badge-safe',
    dotClass: 'bg-white',
    icon: 'check-circle',
  },
  idle: {
    badgeClass: 'hudyat-badge-idle',
    dotClass: 'bg-[#475569]',
    icon: 'inactive',
  },
  pending: {
    badgeClass: 'hudyat-badge-dch',
    dotClass: 'bg-[#111827]',
    icon: 'clock',
  },
  warning: {
    badgeClass: 'hudyat-badge-dch',
    dotClass: 'bg-[#111827]',
    icon: 'warning',
  },
  acknowledged: {
    badgeClass: 'hudyat-badge-dch',
    dotClass: 'bg-[#111827]',
    icon: 'warning',
  },
});

/**
 * Semantic 999px status pill combining color + filled icon + short text.
 * Optional pulse dot uses `.hudyat-alert-pulse` (1.4s cycle, strictly < 3 Hz).
 */
export default function StatusBadge({
  status = 'idle',
  pulse = false,
  icon,
  className = '',
  children,
}) {
  const normalized = String(status || 'idle').toLowerCase();
  const meta = STATUS_META[normalized] || STATUS_META.idle;
  const iconName = icon || meta.icon;

  return (
    <span className={`hudyat-badge ${meta.badgeClass} ${className}`.trim()}>
      {pulse ? (
        <span
          aria-hidden="true"
          className={`hudyat-alert-pulse inline-block h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`}
        />
      ) : null}
      <HudyatIcon name={iconName} className="h-3.5 w-3.5 shrink-0" />
      <span>{children}</span>
    </span>
  );
}
