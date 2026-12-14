import { DRILL_PHASES } from '../../types/models.js';
import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * Compact 3-column secondary utility strip below the single primary CTA
 * on AlertScreen — stays on one crisp row on mobile without vertical clutter.
 */
export default function AlertActionGrid({
  isStudent,
  phase = DRILL_PHASES.DCH,
  stepPath,
  routePath,
  peerCheckInPath,
  sosPath,
  onNavigate,
}) {
  const isLightInk = phase !== DRILL_PHASES.DCH;
  const secondaryBtnClass = isLightInk
    ? 'border-white/30 bg-black/20 text-white hover:bg-black/30 focus-visible:outline-white'
    : 'border-[#111827]/25 bg-white/85 text-[#111827] hover:bg-white focus-visible:outline-[#111827]';

  return (
    <section
      aria-label="Next drill steps"
      className="mx-auto w-full max-w-xl space-y-2"
    >
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onNavigate(routePath)}
          className={`inline-flex min-h-12 min-w-12 w-full flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-lg border px-2 sm:px-3 py-2 text-[13px] sm:text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${secondaryBtnClass}`}
        >
          <HudyatIcon name="pin" className="h-4 w-4 shrink-0" />
          <span className="truncate">Route</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(peerCheckInPath)}
          className={`inline-flex min-h-12 min-w-12 w-full flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-lg border px-2 sm:px-3 py-2 text-[13px] sm:text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${secondaryBtnClass}`}
        >
          <HudyatIcon name="users" className="h-4 w-4 shrink-0" />
          <span className="truncate">{isStudent ? 'Classmate' : 'Assisted'}</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(sosPath)}
          className={`inline-flex min-h-12 min-w-12 w-full flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-lg border px-2 sm:px-3 py-2 text-[13px] sm:text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
            isStudent
              ? 'border-[#7F1D1D] bg-[#B91C1C] text-white hover:bg-[#991B1B] focus-visible:outline-white'
              : secondaryBtnClass
          }`}
        >
          <HudyatIcon
            name={isStudent ? 'sos-bell' : 'users'}
            className="h-4 w-4 shrink-0"
          />
          <span className="truncate">{isStudent ? 'SOS' : 'Board'}</span>
        </button>
      </div>

      {!isStudent && (
        <button
          type="button"
          onClick={() => onNavigate(stepPath)}
          className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${secondaryBtnClass}`}
        >
          <HudyatIcon name="check-circle" className="h-4 w-4 shrink-0" />
          <span>Confirm Safety &amp; Assembly Check-In</span>
        </button>
      )}
    </section>
  );
}
