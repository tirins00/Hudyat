const TONE_CLASSES = Object.freeze({
  default: 'border-slate-200 bg-white',
  danger: 'border-[#B91C1C]/35 bg-[#FEF2F2]',
  evacuate: 'border-[#C2410C]/35 bg-[#FFF7ED]',
  warning: 'border-[#D97706]/40 bg-[#FFFBEB]',
  success: 'border-[#15803D]/30 bg-[#F0FDF4]',
  info: 'border-signal/25 bg-signal-wash',
});

const PADDING_CLASSES = Object.freeze({
  default: 'p-5 sm:p-6',
  compact: 'p-4 sm:p-5',
  none: 'p-0',
});

/**
 * Flat surface panel: hairline border, no shadow. Titled cards get a heading
 * row; tones are semantic tints only.
 */
export default function Card({
  as = 'section',
  tone = 'default',
  padding = 'default',
  title,
  subtitle,
  headerAction,
  className = '',
  children,
  ...rest
}) {
  const Component = as;
  const toneClass = TONE_CLASSES[tone] || TONE_CLASSES.default;
  const paddingClass = PADDING_CLASSES[padding] || PADDING_CLASSES.default;
  const classes = ['hudyat-card', toneClass, paddingClass, className]
    .filter(Boolean)
    .join(' ');

  return (
    <Component className={classes} {...rest}>
      {(title || subtitle || headerAction) && (
        <div className="mb-4 sm:mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h2 className="text-xl font-bold leading-tight text-navy">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-1 text-sm text-slate-600">
                {subtitle}
              </p>
            )}
          </div>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </div>
      )}
      {children}
    </Component>
  );
}
