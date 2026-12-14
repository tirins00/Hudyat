import { DRILL_PHASES } from '../../types/models.js';
import HudyatIcon from '../ui/HudyatIcon.jsx';

const PHASE_SURFACE_STYLES = Object.freeze({
  [DRILL_PHASES.DCH]: {
    container: 'bg-[#F59E0B] text-[#111827]',
    pill: 'bg-[#111827] text-[#F59E0B]',
    dot: 'bg-[#F59E0B]',
    plaque: 'bg-white text-slate-900',
    plaqueHeader: 'text-[#92400E]',
    stepBadge: 'bg-[#111827] text-[#F59E0B]',
    primaryBtn:
      'bg-[#111827] text-white hover:bg-[#1F2937] border-[#111827] focus-visible:outline-[#111827]',
    cueBtn:
      'bg-white text-[#111827] border-[#111827]/30 hover:bg-slate-100',
    cueActiveBtn:
      'bg-[#B91C1C] text-white border-[#7F1D1D] hover:bg-[#991B1B]',
    metaText: 'text-[#111827]/85',
  },
  [DRILL_PHASES.EVACUATE]: {
    container: 'bg-[#C2410C] text-white',
    pill: 'bg-white text-[#9A3412]',
    dot: 'bg-[#C2410C]',
    plaque: 'bg-white text-slate-900',
    plaqueHeader: 'text-[#9A3412]',
    stepBadge: 'bg-[#C2410C] text-white',
    primaryBtn:
      'bg-white text-[#9A3412] hover:bg-orange-50 border-white focus-visible:outline-white',
    cueBtn:
      'bg-white/15 text-white border-white/35 hover:bg-white/25',
    cueActiveBtn:
      'bg-navy text-white border-white/40 hover:bg-navy-soft',
    metaText: 'text-orange-100',
  },
  [DRILL_PHASES.ENDED]: {
    container: 'bg-[#15803D] text-white',
    pill: 'bg-white text-[#14532D]',
    dot: 'bg-[#15803D]',
    plaque: 'bg-white text-slate-900',
    plaqueHeader: 'text-[#166534]',
    stepBadge: 'bg-[#15803D] text-white',
    primaryBtn:
      'bg-white text-[#14532D] hover:bg-emerald-50 border-white focus-visible:outline-white',
    cueBtn:
      'bg-white/15 text-white border-white/35 hover:bg-white/25',
    cueActiveBtn:
      'bg-navy text-white border-white/40 hover:bg-navy-soft',
    metaText: 'text-emerald-100',
  },
});

/**
 * Full-screen emergency alert takeover in the phase color.
 * Reads top to bottom like a posted sign: phase tag, one huge command,
 * numbered actions on a white plate, cue controls, and one dominant CTA.
 * Live pulse stays < 3 Hz and is disabled under reduced motion.
 */
export default function AlertPhaseCard({
  drill,
  phase,
  isLive,
  copy,
  soundMuted,
  alertActive = false,
  awaitingAudioUnlock = false,
  audioSupported,
  vibrationSupported,
  onToggleSoundMute,
  onStopOrReplayAlert,
  onEnableAudio,
  primaryCtaLabel,
  onPrimaryAction,
}) {
  const theme =
    PHASE_SURFACE_STYLES[phase] || PHASE_SURFACE_STYLES[DRILL_PHASES.DCH];
  const iconName =
    copy.icon ||
    (phase === DRILL_PHASES.EVACUATE
      ? 'running'
      : phase === DRILL_PHASES.ENDED
        ? 'check-circle'
        : 'shield');
  const steps =
    Array.isArray(copy.steps) && copy.steps.length > 0
      ? copy.steps
      : [copy.instructions];

  return (
    <section
      role="alertdialog"
      aria-live="assertive"
      aria-label={copy.title}
      className={`relative rounded-xl px-4 py-5 sm:p-8 space-y-5 sm:space-y-6 ${theme.container}`}
    >
      {/* Phase tag + command headline */}
      <div className="mx-auto max-w-xl">
        <span
          className={`inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-xs sm:text-[13px] font-semibold ${theme.pill}`}
        >
          {isLive && (
            <span
              aria-hidden="true"
              className={`hudyat-alert-pulse inline-block h-2 w-2 shrink-0 rounded-full ${theme.dot}`}
            />
          )}
          <HudyatIcon name={iconName} className="h-4 w-4 shrink-0" />
          <span>{copy.badge}</span>
        </span>

        <h1 className="hudyat-display mt-3 text-[44px] sm:text-[64px] font-bold uppercase leading-[0.92]">
          {copy.title}
        </h1>

        {drill && (
          <p className={`mt-2 text-sm font-medium ${theme.metaText}`}>
            {drill.title} · {drill.campusId}
          </p>
        )}
      </div>

      {/* Numbered actions on a white plate */}
      <div
        className={`relative mx-auto max-w-xl overflow-hidden rounded-xl text-left ${theme.plaque}`}
      >
        <p
          className={`px-4 pt-3.5 text-[13px] font-semibold ${theme.plaqueHeader}`}
        >
          Do this now
        </p>

        <ol className="divide-y divide-slate-200 pb-1">
          {steps.map((stepText, idx) => (
            <li key={idx} className="flex items-start gap-3.5 px-4 py-3">
              <span
                aria-hidden="true"
                className={`hudyat-display inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-lg font-bold tabular-nums ${theme.stepBadge}`}
              >
                {idx + 1}
              </span>
              <span className="pt-1 text-base sm:text-[17px] font-semibold leading-snug text-slate-900">
                {stepText}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {/* Compact Alert Cue Controls (Side-by-side even on mobile) */}
      <div
        className="relative mx-auto max-w-xl space-y-2.5"
      >
        {awaitingAudioUnlock && !soundMuted && audioSupported && alertActive && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col sm:flex-row items-center justify-between gap-2.5 rounded-xl bg-white p-3 text-left text-slate-900"
          >
            <p className="text-sm font-medium">
              Browser blocked automatic sound. Visual and haptic alerts are still active.
            </p>
            <button
              type="button"
              onClick={onEnableAudio || onStopOrReplayAlert}
              className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-navy px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy-soft cursor-pointer w-full sm:w-auto"
            >
              <HudyatIcon name="sound" className="h-4 w-4 shrink-0" />
              <span>Tap to enable alert sound</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onStopOrReplayAlert}
            disabled={
              !alertActive &&
              !vibrationSupported &&
              (!audioSupported || soundMuted)
            }
            className={`inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-lg border px-2.5 sm:px-4 py-2 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              alertActive ? theme.cueActiveBtn : theme.cueBtn
            }`}
          >
            <HudyatIcon
              name={alertActive ? 'mute' : 'sos-bell'}
              className="h-4 w-4 shrink-0"
            />
            <span className="truncate">
              {alertActive ? 'Stop Alert / Silence' : 'Replay Alert Cues'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleSoundMute}
            aria-pressed={soundMuted}
            className={`inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-lg border px-2.5 sm:px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${theme.cueBtn}`}
          >
            <HudyatIcon
              name={soundMuted ? 'sound' : 'mute'}
              className="h-4 w-4 shrink-0"
            />
            <span className="truncate">
              {soundMuted ? 'Unmute Sound' : 'Mute Sound'}
            </span>
          </button>
        </div>
      </div>

      {/* Single Unmistakable Thumb-Friendly Primary CTA */}
      {onPrimaryAction && (
        <div className="relative mx-auto max-w-xl">
          <button
            type="button"
            onClick={onPrimaryAction}
            className={`inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border px-5 py-3.5 text-base sm:text-lg font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${theme.primaryBtn}`}
          >
            <HudyatIcon
              name={phase === DRILL_PHASES.EVACUATE ? 'qr' : 'check-circle'}
              className="h-5 w-5 sm:h-6 sm:w-6 shrink-0"
            />
            <span>{primaryCtaLabel || 'Confirm Safety & Assembly Check-In'}</span>
          </button>
        </div>
      )}
    </section>
  );
}
