import { DRILL_PHASES } from '../../types/models.js';
import HudyatIcon from '../ui/HudyatIcon.jsx';

const PHASE_SURFACE_STYLES = Object.freeze({
  [DRILL_PHASES.DCH]: {
    container: 'bg-[#F59E0B] text-[#111827]',
    arcColor: 'text-[#111827]/12',
    pill: 'bg-[#111827] text-[#F59E0B]',
    dot: 'bg-[#F59E0B]',
    iconWrap: 'bg-[#111827] text-[#F59E0B] border-[#111827]',
    plaque: 'bg-white text-[#0F172A] border-2 border-[#111827]',
    plaqueHeader: 'bg-[#111827] text-[#F59E0B]',
    stepBadge: 'bg-[#111827] text-[#F59E0B]',
    primaryBtn:
      'bg-[#111827] text-white hover:bg-[#1F2937] border-[#111827] focus-visible:outline-[#111827]',
    cueBar: 'bg-[#111827]/12 border-[#111827]/25',
    cueBtn:
      'bg-white text-[#111827] border-[#111827]/30 hover:bg-slate-100',
    cueActiveBtn:
      'bg-[#B91C1C] text-white border-[#7F1D1D] hover:bg-[#991B1B]',
    metaText: 'text-[#111827]/85',
  },
  [DRILL_PHASES.EVACUATE]: {
    container: 'bg-[#C2410C] text-white',
    arcColor: 'text-white/14',
    pill: 'bg-white text-[#9A3412]',
    dot: 'bg-[#C2410C]',
    iconWrap: 'bg-white text-[#C2410C] border-white',
    plaque: 'bg-white text-[#0F172A] border-2 border-white',
    plaqueHeader: 'bg-[#7C2D12] text-white',
    stepBadge: 'bg-[#C2410C] text-white',
    primaryBtn:
      'bg-white text-[#9A3412] hover:bg-orange-50 border-white focus-visible:outline-white',
    cueBar: 'bg-black/22 border-white/25',
    cueBtn:
      'bg-white/15 text-white border-white/35 hover:bg-white/25',
    cueActiveBtn:
      'bg-[#0B2545] text-white border-white/40 hover:bg-[#133663]',
    metaText: 'text-orange-100',
  },
  [DRILL_PHASES.ENDED]: {
    container: 'bg-[#15803D] text-white',
    arcColor: 'text-white/14',
    pill: 'bg-white text-[#14532D]',
    dot: 'bg-[#15803D]',
    iconWrap: 'bg-white text-[#15803D] border-white',
    plaque: 'bg-white text-[#0F172A] border-2 border-white',
    plaqueHeader: 'bg-[#14532D] text-white',
    stepBadge: 'bg-[#15803D] text-white',
    primaryBtn:
      'bg-white text-[#14532D] hover:bg-emerald-50 border-white focus-visible:outline-white',
    cueBar: 'bg-black/20 border-white/25',
    cueBtn:
      'bg-white/15 text-white border-white/35 hover:bg-white/25',
    cueActiveBtn:
      'bg-[#0B2545] text-white border-white/40 hover:bg-[#133663]',
    metaText: 'text-emerald-100',
  },
});

/**
 * Full-screen physical-placard emergency alert takeover.
 * Anchored by concentric HUDYAT broadcast signal arcs behind the phase emblem,
 * 36–40px bold command headline, architectural 3-step safety placard,
 * uncluttered cue bar (< 3 Hz pulse), and one dominant bottom CTA.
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
      className={`relative overflow-hidden rounded-xl px-3.5 py-4 sm:p-8 text-center space-y-4 sm:space-y-6 ${theme.container}`}
    >
      {/* Concentric HUDYAT broadcast signal arcs radiating behind emblem */}
      <svg
        aria-hidden="true"
        viewBox="0 0 360 220"
        className={`pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[360px] h-[220px] ${theme.arcColor}`}
        fill="none"
      >
        <circle cx="180" cy="116" r="56" stroke="currentColor" strokeWidth="6" />
        <circle cx="180" cy="116" r="96" stroke="currentColor" strokeWidth="6" />
        <circle cx="180" cy="116" r="136" stroke="currentColor" strokeWidth="6" />
      </svg>

      {/* Status Pill + Giant Emblem + 32–42px Command Headline */}
      <div className="relative flex flex-col items-center gap-2 sm:gap-3.5">
        <span
          className={`hudyat-display inline-flex items-center gap-1.5 sm:gap-2 rounded-full px-3.5 py-1 sm:px-4 sm:py-1.5 text-[11px] sm:text-xs font-extrabold tracking-wider shadow-xs ${theme.pill}`}
        >
          {isLive && (
            <span
              aria-hidden="true"
              className={`hudyat-alert-pulse inline-block h-2 w-2 sm:h-2.5 sm:w-2.5 shrink-0 rounded-full ${theme.dot}`}
            />
          )}
          <HudyatIcon name={iconName} className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
          <span>{copy.badge}</span>
        </span>

        <div
          aria-hidden="true"
          className={`flex h-14 w-14 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border-2 shadow-md ${theme.iconWrap}`}
        >
          <HudyatIcon name={iconName} className="h-8 w-8 sm:h-12 sm:w-12" />
        </div>

        <h1 className="hudyat-display text-[32px] sm:text-[42px] font-extrabold leading-[1.04] tracking-tight">
          {copy.title}
        </h1>

        {drill && (
          <p className={`text-xs sm:text-sm font-bold ${theme.metaText}`}>
            {drill.title} ({drill.campusId})
          </p>
        )}
      </div>

      {/* Physical Wall-Mounted 3-Step Safety Placard */}
      <div
        className={`relative mx-auto max-w-xl overflow-hidden rounded-xl text-left shadow-md ${theme.plaque}`}
      >
        <div
          className={`px-3.5 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-extrabold tracking-wider flex items-center justify-between ${theme.plaqueHeader}`}
        >
          <span className="hudyat-display">IMMEDIATE ACTION</span>
          <span className="tabular-nums hudyat-tabular">3 STEPS</span>
        </div>

        <ol className="divide-y divide-[#E2E8F0]">
          {steps.map((stepText, idx) => (
            <li key={idx} className="flex items-center gap-3 px-3.5 py-2.5 sm:px-4 sm:py-3.5">
              <span
                aria-hidden="true"
                className={`hudyat-display inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg text-sm sm:text-base font-extrabold tabular-nums ${theme.stepBadge}`}
              >
                {idx + 1}
              </span>
              <span className="text-[15px] sm:text-base font-bold leading-snug text-[#0F172A]">
                {stepText}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {/* Compact Alert Cue Controls (Side-by-side even on mobile) */}
      <div
        className={`relative mx-auto max-w-xl rounded-xl border p-2.5 sm:p-3.5 space-y-2.5 sm:space-y-3 ${theme.cueBar}`}
      >
        {awaitingAudioUnlock && !soundMuted && audioSupported && alertActive && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col sm:flex-row items-center justify-between gap-2.5 rounded-xl border-2 border-[#0B2545] bg-white p-2.5 sm:p-3 text-left text-[#0F172A]"
          >
            <p className="text-xs sm:text-sm font-bold">
              Browser blocked automatic sound. Visual and haptic alerts are still active.
            </p>
            <button
              type="button"
              onClick={onEnableAudio || onStopOrReplayAlert}
              className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0B2545] px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#133663] cursor-pointer w-full sm:w-auto"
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
            className={`hudyat-display inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-xl border-2 px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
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
            className={`hudyat-display inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-xl border-2 px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${theme.cueBtn}`}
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
            className={`hudyat-display inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border-2 px-5 py-3.5 text-base sm:text-lg font-extrabold shadow-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${theme.primaryBtn}`}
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
