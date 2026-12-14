import { useEffect, useState } from 'react';
import { DRILL_PHASES } from '../../types/models.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StartDrillForm from './StartDrillForm.jsx';

const COMMAND_STEPS = Object.freeze([
  { id: 'inactive', code: '00', label: 'Inactive', icon: 'inactive' },
  {
    id: DRILL_PHASES.DCH,
    code: '01',
    label: 'Drop, Cover & Hold',
    icon: 'shield',
  },
  { id: DRILL_PHASES.EVACUATE, code: '02', label: 'Evacuate', icon: 'running' },
  { id: 'all_clear', code: '03', label: 'All Clear', icon: 'check-circle' },
  { id: DRILL_PHASES.ENDED, code: '04', label: 'End Drill', icon: 'inactive' },
]);

function toEpochMs(value) {
  if (!value) return null;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value.toDate === 'function') return value.toDate().getTime();
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

function formatElapsedTimer(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${String(hrs).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
}

function resolveStepperIndex(phase) {
  if (!phase) return 0;
  if (phase === DRILL_PHASES.DCH) return 1;
  if (phase === DRILL_PHASES.EVACUATE) return 2;
  if (phase === DRILL_PHASES.ENDED) return 4;
  return 0;
}

function getActiveStepTone(stepId) {
  if (stepId === DRILL_PHASES.DCH) {
    return { bar: 'bg-[#F59E0B]', text: 'text-[#111827]', icon: 'text-[#B45309]' };
  }
  if (stepId === DRILL_PHASES.EVACUATE) {
    return { bar: 'bg-[#C2410C]', text: 'text-[#7C2D12]', icon: 'text-[#C2410C]' };
  }
  if (stepId === 'all_clear') {
    return { bar: 'bg-slate-400', text: 'text-[#14532D]', icon: 'text-[#15803D]' };
  }
  return { bar: 'bg-slate-500', text: 'text-slate-900', icon: 'text-slate-600' };
}

/**
 * Drill control panel:
 * - Status board (navy on standby, phase color while live) with a large
 *   condensed status word and a tabular elapsed clock
 * - Connected 5-stage phase track (bar + icon + label per stage)
 * - Two-step confirmation before advancing or ending a drill
 */
export default function DrillControlBar({
  drills,
  activeDrill,
  phaseLabels,
  onSelectDrill,
  isCoordinator,
  showCreate,
  onToggleCreate,
  nextPhase,
  busy,
  onAdvancePhase,
  onEndDrill,
  formProps,
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pendingAction, setPendingAction] = useState(null);

  const isLive =
    activeDrill?.phase === DRILL_PHASES.DCH ||
    activeDrill?.phase === DRILL_PHASES.EVACUATE;

  useEffect(() => {
    if (!isLive) return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isLive]);

  const startedMs =
    toEpochMs(activeDrill?.startedAt) ?? activeDrill?.startedAtMillis ?? null;
  const endedMs =
    toEpochMs(activeDrill?.endedAt) ?? activeDrill?.endedAtMillis ?? null;
  const elapsedSec =
    startedMs !== null
      ? Math.max(0, ((isLive ? nowMs : endedMs ?? nowMs) - startedMs) / 1000)
      : 0;

  const activeStepIdx = resolveStepperIndex(activeDrill?.phase);
  const board =
    activeDrill?.phase === DRILL_PHASES.DCH
      ? {
          surface: 'bg-[#F59E0B] text-[#111827]',
          muted: 'text-[#111827]/75',
          lamp: 'bg-[#111827] hudyat-alert-pulse',
          word: 'Drop, Cover, Hold',
        }
      : activeDrill?.phase === DRILL_PHASES.EVACUATE
        ? {
            surface: 'bg-[#C2410C] text-white',
            muted: 'text-white/80',
            lamp: 'bg-white hudyat-alert-pulse',
            word: 'Evacuate',
          }
        : {
            surface: 'bg-navy text-white',
            muted: 'text-slate-300',
            lamp: activeDrill ? 'bg-[#15803D]' : 'bg-slate-400',
            word: activeDrill?.phase === DRILL_PHASES.ENDED ? 'Ended' : 'Standby',
          };

  async function executeConfirmedAction() {
    const action = pendingAction;
    setPendingAction(null);
    if (action === 'advance') {
      await onAdvancePhase();
    } else if (action === 'end') {
      await onEndDrill();
    }
  }

  return (
    <Card padding="none" className="overflow-hidden">
      {/* Status board: navy on standby, phase color while live */}
      <div
        className={`px-5 py-5 sm:px-6 sm:py-6 flex flex-col md:flex-row md:items-end justify-between gap-5 ${board.surface}`}
      >
        <div className="min-w-0">
          <p className={`inline-flex items-center gap-2 text-[13px] font-medium ${board.muted}`}>
            <span
              aria-hidden="true"
              className={`inline-block h-2 w-2 rounded-full ${board.lamp}`}
            />
            {activeDrill ? activeDrill.title : 'No drill running'}
          </p>
          <h2 className="hudyat-board-word mt-2 text-[40px] sm:text-[52px] truncate">
            {board.word}
          </h2>
        </div>

        <div className="flex flex-wrap items-end gap-5 shrink-0">
          <div className="md:text-right">
            <span className={`block text-[13px] font-medium ${board.muted}`}>
              {isLive ? 'Elapsed' : activeDrill ? 'Duration' : 'Elapsed'}
            </span>
            <span className="hudyat-display block text-[44px] font-semibold leading-none tabular-nums hudyat-tabular">
              {startedMs !== null ? formatElapsedTimer(elapsedSec) : '00:00'}
            </span>
          </div>

          {isCoordinator && (
            <Button
              variant="secondary"
              onClick={onToggleCreate}
              className="border-white bg-white text-navy hover:bg-slate-100 hover:border-slate-100"
            >
              {showCreate ? 'Cancel' : 'Start New Drill'}
            </Button>
          )}
        </div>
      </div>

      {/* Connected phase track */}
      <div className="px-5 py-5 sm:px-6">
        <ol
          aria-label="Drill phase state stepper"
          className="grid grid-cols-5 gap-1"
        >
          {COMMAND_STEPS.map((step, idx) => {
            const isActive = idx === activeStepIdx;
            const isCompleted = idx < activeStepIdx;
            const tone = isActive
              ? getActiveStepTone(step.id)
              : isCompleted
                ? { bar: 'bg-[#15803D]/60', text: 'text-slate-700', icon: 'text-[#15803D]' }
                : { bar: 'bg-slate-200', text: 'text-slate-500', icon: 'text-slate-400' };

            return (
              <li
                key={step.id}
                aria-current={isActive ? 'step' : undefined}
                className="min-w-0"
              >
                <span
                  aria-hidden="true"
                  className={`block h-1.5 rounded-full ${tone.bar} ${
                    isActive && isLive ? 'hudyat-alert-pulse' : ''
                  }`}
                />
                <span
                  className={`mt-2 flex items-start gap-1.5 text-xs sm:text-[13px] leading-tight ${tone.text} ${
                    isActive ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  <HudyatIcon
                    name={isCompleted ? 'check-circle' : step.icon}
                    className={`hidden sm:block h-4 w-4 shrink-0 ${tone.icon}`}
                  />
                  <span className="min-w-0 break-words">{step.label}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="border-t border-slate-200 bg-slate-50/60 p-5 sm:p-6 space-y-4">
        <label className="block flex-1 min-w-0">
          <span className="block text-sm font-medium text-slate-700 mb-1.5">
            Drill
          </span>
          <select
            value={activeDrill?.id || ''}
            onChange={(e) => {
              setPendingAction(null);
              onSelectDrill(e.target.value);
            }}
            className="hudyat-input font-medium"
          >
            {drills.length === 0 && <option value="">No drills found</option>}
            {drills.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title} ({phaseLabels[d.phase] || d.phase})
              </option>
            ))}
          </select>
        </label>

        {showCreate && isCoordinator && (
          <StartDrillForm {...formProps} busy={busy} />
        )}

        {isCoordinator &&
          activeDrill &&
          activeDrill.phase !== DRILL_PHASES.ENDED && (
            <div className="space-y-3">
              {pendingAction ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#C2410C]/40 bg-[#FFF7ED] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <HudyatIcon name="warning" className="mt-0.5 h-5 w-5 shrink-0 text-[#C2410C]" />
                    <div>
                      <p className="text-base font-semibold text-slate-900">
                        {pendingAction === 'advance' && nextPhase
                          ? `Broadcast ${phaseLabels[nextPhase]} to everyone?`
                          : 'End the drill and broadcast All Clear?'}
                      </p>
                      <p className="text-sm text-slate-700 mt-0.5">
                        All connected student and teacher devices will switch
                        phases immediately.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Button
                      variant={
                        pendingAction === 'advance' &&
                        nextPhase === DRILL_PHASES.EVACUATE
                          ? 'evacuate'
                          : 'success'
                      }
                      disabled={busy}
                      onClick={() => void executeConfirmedAction()}
                    >
                      {busy
                        ? 'Broadcasting…'
                        : pendingAction === 'advance' && nextPhase
                          ? `Confirm: ${phaseLabels[nextPhase]}`
                          : 'Confirm End Drill'}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => setPendingAction(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row flex-wrap gap-3">
                  {nextPhase && (
                    <Button
                      variant={
                        nextPhase === DRILL_PHASES.EVACUATE
                          ? 'evacuate'
                          : 'success'
                      }
                      disabled={busy}
                      onClick={() => setPendingAction('advance')}
                    >
                      <HudyatIcon
                        name={
                          nextPhase === DRILL_PHASES.EVACUATE
                            ? 'running'
                            : 'check-circle'
                        }
                        className="h-4 w-4 shrink-0"
                      />
                      <span>Advance to {phaseLabels[nextPhase]}</span>
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setPendingAction('end')}
                  >
                    End Drill (All Clear)
                  </Button>
                </div>
              )}
            </div>
          )}
      </div>
    </Card>
  );
}
