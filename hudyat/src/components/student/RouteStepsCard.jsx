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
                  className={`flex w-full min-h-12 items-start gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800 ${
                    isActive
                      ? 'border-blue-700 bg-blue-50 ring-2 ring-blue-600/20'
                      : 'border-slate-200 bg-slate-50 hover:border-slate-400 hover:bg-white'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-white ${
                      step.nodeType === NODE_TYPES.ASSEMBLY
                        ? 'bg-emerald-700'
                        : step.stepNumber === 1
                          ? 'bg-blue-700'
                          : step.isStair
                            ? 'bg-amber-700'
                            : 'bg-[#0F172A]'
                    }`}
                  >
                    {step.stepNumber}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-slate-950">
                      {step.instruction}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-slate-600">
                      Floor {step.floor} · Node: {step.nodeId} ·{' '}
                      {step.nodeType.toUpperCase()}
                      {step.weight > 0 ? ` · Leg weight: ${step.weight}` : ''}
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
