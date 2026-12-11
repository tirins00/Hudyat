const TONE_CLASSES = Object.freeze({
  default: 'border-[#CBD5E1] bg-white',
  danger: 'border-[#B91C1C]/60 bg-[#FEF2F2]',
  evacuate: 'border-[#C2410C]/60 bg-[#FFF7ED]',
  warning: 'border-[#D97706]/70 bg-[#FFFBEB]',
  success: 'border-[#15803D]/50 bg-[#F0FDF4]',
  info: 'border-[#0E7490]/50 bg-[#F0F9FF]',
});

const PADDING_CLASSES = Object.freeze({
  default: 'p-4 sm:p-6',
  compact: 'p-3.5 sm:p-5',
  none: 'p-0',
});

/**
 * Architectural signage panel card (12px border radius, crisp structural border,
 * and sectioned header divider when titled).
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
        <div className="mb-3 sm:mb-4 pb-2.5 sm:pb-3.5 border-b border-[#E2E8F0] flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0">
            {title && (
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[#0B2545]">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs sm:text-sm font-normal text-[#475569]">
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
