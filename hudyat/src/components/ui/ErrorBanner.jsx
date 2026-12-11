import HudyatIcon from './HudyatIcon.jsx';

/**
 * Standardized `role="alert"` error banner combining red semantic tint + warning icon + text.
 */
export default function ErrorBanner({
  message,
  title,
  className = '',
  children,
}) {
  const content = children ?? message;
  if (!content && !title) {
    return null;
  }

  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-xl border border-[#B91C1C]/40 bg-[#FEF2F2] px-4 py-3 text-base sm:text-sm font-semibold text-[#991B1B] ${className}`.trim()}
    >
      <HudyatIcon
        name="warning"
        className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]"
      />
      <div className="min-w-0 flex-1">
        {title && <p className="font-bold text-[#7F1D1D] mb-0.5">{title}</p>}
        {content}
      </div>
    </div>
  );
}
