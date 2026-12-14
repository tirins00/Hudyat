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
      ? 'text-[#15803D]'
      : 'text-slate-400';

  return (
    <Card
      tone={tone}
      className={`text-center py-10 px-6 space-y-2 ${className}`.trim()}
    >
      <div
        aria-hidden="true"
        className={`mx-auto mb-1 flex h-10 w-10 items-center justify-center ${iconWrapClass}`}
      >
        <HudyatIcon name={iconName} className="h-8 w-8" />
      </div>
      {title && (
        <h2 className="text-xl font-bold text-navy">{title}</h2>
      )}
      {description && (
        <p className="text-[15px] sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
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
