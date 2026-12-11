import { NODE_TYPES } from '../../types/models.js';
import Card from '../ui/Card.jsx';

/**
 * Interactive turn-by-turn evacuation step list for RouteScreen.
 * Clicking any step focuses its floor and highlights its node on the map.
 */
export default function RouteStepsCard({
  route,
  activeStepNodeId = '',
  onSelectStep,
}) {
  return (
    <Card
      title="Step-by-Step Directions"
      subtitle={
        route && route.reachable
          ? 'Click any step to view its floor and highlight it on the map'
          : undefined
      }
      padding="compact"
      className="lg:col-span-5"
    >
      {route && route.reachable ? (
        <ol className="space-y-2.5">
          {route.steps.map((step) => {
            const isActive = Boolean(
              activeStepNodeId && activeStepNodeId === step.nodeId,
            );
            return (
              <li key={`${step.stepNumber}-${step.nodeId}`}>
                <button
                  type="button"
                  aria-current={isActive ? 'step' : undefined}
                  onClick={() => onSelectStep?.(step)}
                  className={`flex w-full min-h-12 items-start gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E7490] ${
                    isActive
                      ? 'border-[#0E7490] bg-[#F0F9FF] ring-2 ring-[#0E7490]/20'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#94A3B8] hover:bg-white'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold tabular-nums ${
                      step.nodeType === NODE_TYPES.ASSEMBLY
                        ? 'bg-[#15803D] text-white'
                        : step.stepNumber === 1
                          ? 'bg-[#0E7490] text-white'
                          : step.isStair
                            ? 'bg-[#F59E0B] text-[#111827]'
                            : 'bg-[#0B2545] text-white'
                    }`}
                  >
                    {step.stepNumber}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-base sm:text-sm font-bold text-[#0F172A]">
                      {step.instruction}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-[#475569] tabular-nums hudyat-tabular">
                      Floor {step.floor} · {step.nodeId} ·{' '}
                      {step.nodeType.toUpperCase()}
                      {step.weight > 0 ? ` · Distance ${step.weight}` : ''}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-sm font-medium text-slate-700">
          Select an unblocked starting node to view turn-by-turn evacuation
          steps.
        </p>
      )}
    </Card>
  );
}
