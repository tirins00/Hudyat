import {
  NODE_VISUAL_CONFIG,
  normalizeVisualNodeType,
} from '../mapNodeStyles.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Inventory tables for Map Nodes and Map Edges on CampusSetupPage.
 */
export default function CampusGraphInventory({
  isAdmin,
  mapNodes,
  mapEdges,
  selectedNodeId = '',
  activeNodeTypeFilter = 'all',
  onEditNode,
  onDeleteNode,
  onEditEdge,
  onDeleteEdge,
}) {
  const filteredNodes =
    activeNodeTypeFilter === 'all'
      ? mapNodes
      : mapNodes.filter(
          (n) => normalizeVisualNodeType(n.type) === activeNodeTypeFilter,
        );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-900">
            Map Nodes (
            {activeNodeTypeFilter === 'all'
              ? mapNodes.length
              : `${filteredNodes.length} of ${mapNodes.length}`}
            )
          </h3>
        </div>
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70">
                <th className="px-3 py-2.5 text-xs font-semibold text-slate-600">
                  Node
                </th>
                <th className="px-3 py-2.5 text-xs font-semibold text-slate-600">
                  Type
                </th>
                <th className="px-3 py-2.5 text-xs font-semibold text-slate-600">
                  Pos
                </th>
                {isAdmin && (
                  <th className="px-3 py-2.5 text-right text-xs font-semibold text-slate-600">
                    Actions
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredNodes.map((n) => {
                const visualConfig =
                  NODE_VISUAL_CONFIG[normalizeVisualNodeType(n.type)] ||
                  NODE_VISUAL_CONFIG.hallway;
                const isSelected = Boolean(
                  selectedNodeId && n.id === selectedNodeId,
                );
                return (
                  <tr
                    key={n.id}
                    className={isSelected ? 'bg-signal-wash/60' : undefined}
                  >
                    <td className="px-3 py-2">
                      <p className="font-semibold text-slate-950">{n.id}</p>
                      <p className="text-xs text-slate-600">{n.label}</p>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-xs text-slate-700">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: visualConfig.fill }}
                        />
                        <span>
                          {visualConfig.label} · F{n.floor}
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs font-mono">
                      ({n.x}, {n.y})
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => onEditNode(n)}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => onDeleteNode(n.id)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h3 className="text-base font-semibold text-slate-900">
            Map Edges ({mapEdges.length})
          </h3>
        </div>
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70">
                <th className="px-3 py-2.5 text-xs font-semibold text-slate-600">
                  Connection
                </th>
                <th className="px-3 py-2.5 text-xs font-semibold text-slate-600">
                  Weight
                </th>
                <th className="px-3 py-2.5 text-xs font-semibold text-slate-600">
                  Flags
                </th>
                {isAdmin && (
                  <th className="px-3 py-2.5 text-right text-xs font-semibold text-slate-600">
                    Actions
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {mapEdges.map((edge) => {
                const isIncident = Boolean(
                  selectedNodeId &&
                    (edge.fromNodeId === selectedNodeId ||
                      edge.toNodeId === selectedNodeId),
                );
                return (
                  <tr
                    key={edge.id}
                    className={isIncident ? 'bg-signal-wash/60' : undefined}
                  >
                    <td className="px-3 py-2">
                      <p className="font-semibold text-slate-950">
                        {edge.fromNodeId}{' '}
                        {edge.bidirectional === false ? '→' : '↔'}{' '}
                        {edge.toNodeId}
                      </p>
                      <p className="text-xs font-mono text-slate-600">
                        {edge.id}
                      </p>
                    </td>
                    <td className="px-3 py-2 font-semibold tabular-nums">
                      {edge.weight}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        {edge.isLift && (
                          <StatusBadge status="danger">LIFT</StatusBadge>
                        )}
                        {edge.isStair && (
                          <StatusBadge status="warning">STAIR</StatusBadge>
                        )}
                        {edge.isBlocked && (
                          <StatusBadge status="danger">BLOCKED</StatusBadge>
                        )}
                        {!edge.isLift && !edge.isStair && !edge.isBlocked && (
                          <span className="text-xs font-semibold text-slate-600">
                            Normal
                          </span>
                        )}
                      </div>
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => onEditEdge(edge)}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => onDeleteEdge(edge.id)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
