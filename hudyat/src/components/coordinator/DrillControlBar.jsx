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

function getActiveStepClasses(stepId) {
  if (stepId === DRILL_PHASES.DCH) {
    return 'border-[#B45309] bg-[#F59E0B] text-[#111827] shadow-xs';
  }
  if (stepId === DRILL_PHASES.EVACUATE) {
    return 'border-[#7C2D12] bg-[#C2410C] text-white shadow-xs';
  }
  if (stepId === 'all_clear') {
    return 'border-[#14532D] bg-[#15803D] text-white shadow-xs';
  }
  return 'border-[#4B5563] bg-[#6B7280] text-white shadow-xs';
}

/**
 * Civil-Defense Drill Phase Command Console:
 * - Monolithic Navy signal header with recessed tabular elapsed clock bezel
 * - Connected 5-stage horizontal state stepper
 * - Two-key safety interlock confirmation before advancing or ending a drill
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
  const clockDotClass =
    activeDrill?.phase === DRILL_PHASES.EVACUATE
      ? 'bg-[#C2410C] hudyat-alert-pulse'
      : activeDrill?.phase === DRILL_PHASES.DCH
        ? 'bg-[#F59E0B] hudyat-alert-pulse'
        : 'bg-[#15803D]';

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
    <Card padding="none" className="overflow-hidden border-2 border-[#0B2545]">
      {/* Monolithic Navy Signal Console Header + Recessed Elapsed Clock Bezel */}
      <div className="relative overflow-hidden hudyat-signal-grid px-4 py-4 sm:px-5 sm:py-5 text-white flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-4">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300">
            <span
              aria-hidden="true"
              className={`inline-block h-2.5 w-2.5 rounded-full ${clockDotClass}`}
            />
            <span>Drill Phase Command Console</span>
          </div>
          <h2 className="text-xl font-extrabold text-white truncate">
            {activeDrill ? activeDrill.title : 'Standby — No Active Drill'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Recessed Broadcast Elapsed Clock Bezel */}
          <div className="inline-flex items-center gap-3 rounded-xl border border-white/15 bg-[#071931] px-4 py-2.5">
            <HudyatIcon name="clock" className="h-5 w-5 text-[#38BDF8]" />
            <div>
              <span className="block text-[11px] font-semibold text-slate-300 leading-none">
                {isLive ? 'Live Elapsed' : activeDrill ? 'Duration' : 'Standby'}
              </span>
              <span className="hudyat-display mt-0.5 block text-2xl font-extrabold text-white tabular-nums hudyat-tabular leading-none">
                {startedMs !== null ? formatElapsedTimer(elapsedSec) : '00:00'}
              </span>
            </div>
          </div>

          {isCoordinator && (
            <Button
              variant={showCreate ? 'secondary' : 'accent'}
              onClick={onToggleCreate}
            >
              {showCreate ? 'Cancel' : '+ Start New Drill'}
            </Button>
          )}
        </div>
      </div>

      {/* Connected 5-Stage Horizontal Command Stepper (single-row rail on mobile) */}
      <div className="border-b border-[#CBD5E1] bg-[#F1F5F9] px-3.5 py-2.5 sm:px-5 sm:py-3.5">
        <ol
          aria-label="Drill phase state stepper"
          className="flex overflow-x-auto gap-2 pb-0.5 sm:pb-0 sm:grid sm:grid-cols-5"
        >
          {COMMAND_STEPS.map((step, idx) => {
            const isActive = idx === activeStepIdx;
            const isCompleted = idx < activeStepIdx;
            const stepClasses = isActive
              ? getActiveStepClasses(step.id)
              : isCompleted
                ? 'border-[#15803D]/45 bg-[#F0FDF4] text-[#14532D]'
                : 'border-[#CBD5E1] bg-white text-[#64748B]';

            return (
              <li
                key={step.id}
                aria-current={isActive ? 'step' : undefined}
                className={`flex shrink-0 sm:shrink items-center gap-2 rounded-xl border-2 px-3 py-1.5 sm:py-2 text-xs font-bold ${stepClasses}`}
              >
                <HudyatIcon
                  name={isCompleted ? 'check-circle' : step.icon}
                  className="h-4 w-4 shrink-0"
                />
                <div className="min-w-0 leading-tight">
                  <span className="block text-[10px] opacity-75 tabular-nums hudyat-tabular">
                    {step.code}
                  </span>
                  <span className="block truncate hudyat-display">
                    {step.label}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="p-4 sm:p-5 space-y-3.5 sm:space-y-4 bg-white">
        <label className="block flex-1 min-w-0">
          <span className="block text-xs font-bold text-[#475569] mb-1.5">
            Active / Selected Drill
          </span>
          <select
            value={activeDrill?.id || ''}
            onChange={(e) => {
              setPendingAction(null);
              onSelectDrill(e.target.value);
            }}
            className="hudyat-input font-semibold"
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
            <div className="pt-3 border-t border-[#E2E8F0] space-y-3">
              {pendingAction ? (
                <div
                  role="alert"
                  className="rounded-xl border-2 border-[#0B2545] bg-[#F8FAFC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#C2410C] text-white">
                      <HudyatIcon name="warning" className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="hudyat-display text-sm font-extrabold text-[#0B2545]">
                        {pendingAction === 'advance' && nextPhase
                          ? `Safety Interlock — Broadcast ${phaseLabels[nextPhase]}?`
                          : 'Safety Interlock — End Drill & Broadcast All Clear?'}
                      </p>
                      <p className="text-xs font-medium text-[#475569] mt-0.5">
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
