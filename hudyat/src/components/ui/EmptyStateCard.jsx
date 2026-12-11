import Button from './Button.jsx';
import Card from './Card.jsx';
import HudyatIcon from './HudyatIcon.jsx';

/**
 * Standardized empty / standby state card with clear direction and optional CTA.
 */
export default function EmptyStateCard({
  title,
  description,
  tone = 'default',
  icon,
  actionLabel,
  onAction,
  actionVariant = 'primary',
  action,
  className = '',
}) {
  const iconName =
    icon || (tone === 'success' ? 'check-circle' : 'shield');
  const iconWrapClass =
    tone === 'success'
      ? 'bg-[#15803D] text-white'
      : 'bg-[#0B2545]/10 text-[#0B2545]';

  return (
    <Card
      tone={tone}
      className={`text-center py-8 px-6 space-y-3 ${className}`.trim()}
    >
      <div
        aria-hidden="true"
        className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${iconWrapClass}`}
      >
        <HudyatIcon name={iconName} className="h-6 w-6" />
      </div>
      {title && (
        <h2 className="text-lg font-bold text-[#0F172A]">{title}</h2>
      )}
      {description && (
        <p className="text-base sm:text-sm font-normal text-[#475569] max-w-md mx-auto">
          {description}
        </p>
      )}
      {action ? (
        <div className="pt-2 flex justify-center">{action}</div>
      ) : actionLabel && onAction ? (
        <div className="pt-2 flex justify-center">
          <Button variant={actionVariant} onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
