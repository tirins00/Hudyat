import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Displays the active emergency alert phase banner, safety instructions,
 * and visual/haptic/audio cue controls with explicit Stop Alert / Silence.
 * Preserves < 3 Hz pulse invariant.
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
}) {
  return (
    <Card
      as="section"
      role="alertdialog"
      aria-live="assertive"
      aria-label={copy.title}
      tone={copy.cardTone}
      className="text-center space-y-5 p-6 sm:p-8"
    >
      <div className="flex items-center justify-center">
        <StatusBadge status={copy.badgeStatus} pulse={isLive}>
          {copy.badge}
        </StatusBadge>
      </div>

      <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
        {copy.title}
      </h2>

      {drill && (
        <p className="text-sm font-bold text-slate-800">
          {drill.title} • Campus: {drill.campusId} • Phase: {phase.toUpperCase()}
        </p>
      )}

      <Card as="div" padding="compact" className="mx-auto max-w-xl text-left">
        <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1">
          Immediate Safety Instructions
        </p>
        <p className="text-base font-semibold text-slate-950">
          {copy.instructions}
        </p>
      </Card>

      <Card
        as="div"
        padding="compact"
        className="mx-auto max-w-xl space-y-3 bg-white/95"
      >
        <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
          Alert Cues — Visual &amp; Haptic Always Active
        </p>

        {awaitingAudioUnlock && !soundMuted && audioSupported && alertActive && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border-2 border-amber-700 bg-amber-50 p-3 text-left"
          >
            <p className="text-sm font-bold text-slate-950">
              Browser blocked automatic sound. Visual and haptic alerts are still active.
            </p>
            <Button
              variant="primary"
              onClick={onEnableAudio || onStopOrReplayAlert}
              className="min-h-12 shrink-0"
            >
              Tap to enable alert sound
            </Button>
          </div>
        )}

        <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3">
          <Button
            variant={alertActive ? 'danger' : 'secondary'}
            onClick={onStopOrReplayAlert}
            disabled={
              !alertActive &&
              !vibrationSupported &&
              (!audioSupported || soundMuted)
            }
            className="min-h-12"
          >
            {alertActive ? 'Stop Alert / Silence' : 'Replay Alert Cues'}
          </Button>

          <Button
            variant={soundMuted ? 'primary' : 'secondary'}
            onClick={onToggleSoundMute}
            aria-pressed={soundMuted}
            className="min-h-12"
          >
            {soundMuted ? 'Unmute Sound' : 'Mute Sound'}
          </Button>
        </div>
      </Card>
    </Card>
  );
}
