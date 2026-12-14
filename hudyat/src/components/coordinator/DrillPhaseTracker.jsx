import { DRILL_PHASES } from '../../types/models.js';
import Card from '../ui/Card.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Displays the ordered earthquake drill lifecycle phases with completion state.
 */
export default function DrillPhaseTracker({
  phaseOrder,
  currentIdx,
  phaseLabels,
}) {
  return (
    <Card title="Drill Lifecycle Phases">
      <ol className="space-y-2.5">
        {phaseOrder.map((phase, idx) => {
          const isEndedPhase = phase === DRILL_PHASES.ENDED;
          const isConcluded = idx === currentIdx && isEndedPhase;
          const isDone = idx < currentIdx || isConcluded;
          const isCurrent = idx === currentIdx && !isEndedPhase;
          const activeBorder =
            phase === DRILL_PHASES.EVACUATE
              ? 'border-[#C2410C] bg-[#FFF7ED]'
              : 'border-[#F59E0B] bg-[#FFFBEB]';
          const activeCircle =
            phase === DRILL_PHASES.EVACUATE
              ? 'bg-[#C2410C] text-white'
              : 'bg-[#F59E0B] text-[#111827]';

          return (
            <li
              key={phase}
              className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${
                isCurrent
                  ? activeBorder
                  : isDone
                    ? 'border-[#15803D]/35 bg-[#F0FDF4]'
                    : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                    isDone
                      ? 'bg-[#15803D] text-white'
                      : isCurrent
                        ? activeCircle
                        : 'bg-slate-300 text-slate-700'
                  }`}
                >
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {phaseLabels[phase] || phase}
                  </div>
                  <div className="text-xs font-medium text-slate-600">
                    {isConcluded
                      ? 'Drill Concluded'
                      : isDone
                        ? 'Completed'
                        : isCurrent
                          ? 'Current Phase'
                          : 'Pending'}
                  </div>
                </div>
              </div>

              <StatusBadge
                status={isDone ? 'safe' : isCurrent ? phase : 'idle'}
                pulse={isCurrent}
              >
                {isDone ? 'Done' : isCurrent ? 'Active' : 'Pending'}
              </StatusBadge>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
