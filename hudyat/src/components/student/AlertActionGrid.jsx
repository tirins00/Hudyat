import { DRILL_PHASES } from '../../types/models.js';
import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * Quiet secondary drill navigation bar placed below the single primary CTA
 * on AlertScreen so stressed users never have to hunt among competing actions.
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
      className="mx-auto w-full max-w-xl space-y-2.5"
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate(routePath)}
          className={`inline-flex min-h-12 min-w-12 w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${secondaryBtnClass}`}
        >
          <HudyatIcon name="pin" className="h-4 w-4 shrink-0" />
          <span>Evacuation Route</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(peerCheckInPath)}
          className={`inline-flex min-h-12 min-w-12 w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${secondaryBtnClass}`}
        >
          <HudyatIcon name="users" className="h-4 w-4 shrink-0" />
          <span>{isStudent ? 'Classmate Check-In' : 'Assisted Check-In'}</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(sosPath)}
          className={`inline-flex min-h-12 min-w-12 w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-extrabold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
            isStudent
              ? 'border-[#7F1D1D] bg-[#B91C1C] text-white hover:bg-[#991B1B] focus-visible:outline-white shadow-sm'
              : secondaryBtnClass
          }`}
        >
          <HudyatIcon
            name={isStudent ? 'sos-bell' : 'users'}
            className="h-4 w-4 shrink-0"
          />
          <span>{isStudent ? 'Emergency SOS' : 'Headcount Board'}</span>
        </button>
      </div>

      {!isStudent && (
        <button
          type="button"
          onClick={() => onNavigate(stepPath)}
          className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer ${secondaryBtnClass}`}
        >
          <HudyatIcon name="check-circle" className="h-4 w-4 shrink-0" />
          <span>Confirm Safety &amp; Assembly Check-In</span>
        </button>
      )}
    </section>
  );
}
