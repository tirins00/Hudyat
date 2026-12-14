import { ALLOWED_NODE_TYPES } from '../../services/QrCodeParser.js';
import { NODE_TYPES } from '../../types/models.js';
import {
  computeAutoEdgeWeight,
  getEdgeEditorNodesForBuilding,
} from '../../utils/campusMapFilters.js';
import { NODE_EDITOR_TYPE_LABELS } from '../mapNodeStyles.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';

/**
 * Admin forms for adding or updating Map Nodes and Map Edges.
 */
export default function CampusGraphEditors({
  buildings = [],
  selectedBuilding = '',
  mapNodes = [],
  nodeForm,
  onNodeFormChange,
  onSaveNode,
  isEditingNode = false,
  onResetNodeForm,
  edgeForm,
  onEdgeFormChange,
  onSaveEdge,
  busyAction,
}) {
  const hasCurrentBuildingInList =
    !nodeForm.buildingId ||
    buildings.some((b) => b.id === nodeForm.buildingId);

  const edgeNodeOptions = getEdgeEditorNodesForBuilding(
    mapNodes,
    selectedBuilding,
  );
  const hasFromNodeInList =
    !edgeForm.fromNodeId ||
    edgeNodeOptions.some((n) => n.id === edgeForm.fromNodeId);
  const hasToNodeInList =
    !edgeForm.toNodeId ||
    edgeNodeOptions.some((n) => n.id === edgeForm.toNodeId);

  function handleEdgeEndpointChange(field, nextNodeId) {
    const nextForm = {
      ...edgeForm,
      [field]: nextNodeId,
    };

    // Auto-calculate weight and stair/accessibility defaults for new edges
    // whenever both endpoints are chosen (admin can still manually edit).
    if (!nextForm.id && nextForm.fromNodeId && nextForm.toNodeId) {
      const fromNode = mapNodes.find((n) => n.id === nextForm.fromNodeId);
      const toNode = mapNodes.find((n) => n.id === nextForm.toNodeId);
      if (fromNode && toNode && fromNode.id !== toNode.id) {
        const isLift =
          fromNode.type === NODE_TYPES.LIFT || toNode.type === NODE_TYPES.LIFT;
        const crossFloor = Number(fromNode.floor) !== Number(toNode.floor);
        const isStair =
          !isLift &&
          (fromNode.type === NODE_TYPES.STAIR ||
            toNode.type === NODE_TYPES.STAIR ||
            crossFloor);

        nextForm.weight = String(computeAutoEdgeWeight(fromNode, toNode));
        nextForm.isLift = isLift;
        nextForm.isStair = isStair;
        nextForm.isAccessible = !(isStair || isLift);
      }
    }

    onEdgeFormChange(nextForm);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card
        as="form"
        onSubmit={onSaveNode}
        title="Add / Update Map Node"
        className="space-y-3"
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="node-id"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Node ID
            </label>
            <input
              id="node-id"
              type="text"
              required
              value={nodeForm.id}
              onChange={(e) =>
                onNodeFormChange({ ...nodeForm, id: e.target.value })
              }
              placeholder="NGE-303"
              className="w-full min-h-12 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
            />
          </div>
          <div>
            <label
              htmlFor="node-type"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Type
            </label>
            <select
              id="node-type"
              value={nodeForm.type}
              onChange={(e) =>
                onNodeFormChange({ ...nodeForm, type: e.target.value })
              }
              className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
            >
              {ALLOWED_NODE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {NODE_EDITOR_TYPE_LABELS[t] || t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="node-label"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Label
          </label>
          <input
            id="node-label"
            type="text"
            required
            value={nodeForm.label}
            onChange={(e) =>
              onNodeFormChange({ ...nodeForm, label: e.target.value })
            }
            placeholder="NGE 303"
            className="w-full min-h-12 rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium"
          />
        </div>

        <div className="grid grid-cols-4 gap-2">
          <div>
            <label
              htmlFor="node-bldg"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Bldg
            </label>
            <select
              id="node-bldg"
              value={nodeForm.buildingId}
              onChange={(e) =>
                onNodeFormChange({ ...nodeForm, buildingId: e.target.value })
              }
              className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold"
            >
              <option value="">
                {buildings.length === 0
                  ? 'None (Add buildings in Tab 2)'
                  : 'Outdoor / None'}
              </option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code || b.id}
                </option>
              ))}
              {!hasCurrentBuildingInList && (
                <option value={nodeForm.buildingId}>{nodeForm.buildingId}</option>
              )}
            </select>
          </div>
          <div>
            <label
              htmlFor="node-floor"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Floor
            </label>
            <input
              id="node-floor"
              type="number"
              required
              value={nodeForm.floor}
              onChange={(e) =>
                onNodeFormChange({ ...nodeForm, floor: e.target.value })
              }
              className="w-full min-h-12 rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-semibold"
            />
          </div>
          <div>
            <label
              htmlFor="node-x"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              X
            </label>
            <input
              id="node-x"
              type="number"
              required
              value={nodeForm.x}
              onChange={(e) =>
                onNodeFormChange({ ...nodeForm, x: e.target.value })
              }
              className="w-full min-h-12 rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-semibold"
            />
          </div>
          <div>
            <label
              htmlFor="node-y"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Y
            </label>
            <input
              id="node-y"
              type="number"
              required
              value={nodeForm.y}
              onChange={(e) =>
                onNodeFormChange({ ...nodeForm, y: e.target.value })
              }
              className="w-full min-h-12 rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-semibold"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="w-full text-xs font-medium text-slate-600">
            Coordinates auto-place without overlap for new nodes — click Pick
            (x, y) from Map or edit X/Y manually to adjust.
          </p>
          <label className="inline-flex min-h-12 items-center gap-2 text-sm font-semibold text-slate-950">
            <input
              type="checkbox"
              checked={nodeForm.accessible}
              onChange={(e) =>
                onNodeFormChange({ ...nodeForm, accessible: e.target.checked })
              }
              className="h-5 w-5 rounded border-slate-900 accent-slate-950"
            />
            Step-free accessible
          </label>

          <div className="flex flex-wrap items-center gap-2">
            {isEditingNode && onResetNodeForm && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onResetNodeForm}
                disabled={Boolean(busyAction)}
              >
                New Node
              </Button>
            )}
            <Button
              type="submit"
              variant="primary"
              disabled={Boolean(busyAction)}
            >
              {isEditingNode ? 'Update Map Node' : 'Save Map Node'}
            </Button>
          </div>
        </div>
      </Card>

      <Card
        as="form"
        onSubmit={onSaveEdge}
        title="Add / Update Map Edge"
        className="space-y-3"
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="edge-from"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              From Node
            </label>
            <select
              id="edge-from"
              required
              value={edgeForm.fromNodeId}
              onChange={(e) =>
                handleEdgeEndpointChange('fromNodeId', e.target.value)
              }
              className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold"
            >
              <option value="">Select node…</option>
              {!hasFromNodeInList && (
                <option value={edgeForm.fromNodeId}>
                  {edgeForm.fromNodeId}
                </option>
              )}
              {edgeNodeOptions.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.id} (F{n.floor})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="edge-to"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              To Node
            </label>
            <select
              id="edge-to"
              required
              value={edgeForm.toNodeId}
              onChange={(e) =>
                handleEdgeEndpointChange('toNodeId', e.target.value)
              }
              className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold"
            >
              <option value="">Select node…</option>
              {!hasToNodeInList && (
                <option value={edgeForm.toNodeId}>{edgeForm.toNodeId}</option>
              )}
              {edgeNodeOptions.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.id} (F{n.floor})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="edge-weight"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Weight (auto-calculated from distance, editable)
          </label>
          <input
            id="edge-weight"
            type="number"
            min={1}
            step="1"
            required
            value={edgeForm.weight}
            onChange={(e) =>
              onEdgeFormChange({ ...edgeForm, weight: e.target.value })
            }
            className="w-full min-h-12 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
          <label className="inline-flex min-h-12 items-center gap-2 text-xs font-semibold text-red-900">
            <input
              type="checkbox"
              checked={edgeForm.isLift}
              onChange={(e) =>
                onEdgeFormChange({ ...edgeForm, isLift: e.target.checked })
              }
              className="h-5 w-5 rounded accent-red-700"
            />
            Lift (always excluded)
          </label>
          <label className="inline-flex min-h-12 items-center gap-2 text-xs font-semibold text-slate-950">
            <input
              type="checkbox"
              checked={edgeForm.isStair}
              onChange={(e) =>
                onEdgeFormChange({ ...edgeForm, isStair: e.target.checked })
              }
              className="h-5 w-5 rounded accent-slate-950"
            />
            Stairs
          </label>
          <label className="inline-flex min-h-12 items-center gap-2 text-xs font-semibold text-slate-950">
            <input
              type="checkbox"
              checked={edgeForm.bidirectional}
              onChange={(e) =>
                onEdgeFormChange({
                  ...edgeForm,
                  bidirectional: e.target.checked,
                })
              }
              className="h-5 w-5 rounded accent-slate-950"
            />
            Bidirectional
          </label>
          <label className="inline-flex min-h-12 items-center gap-2 text-xs font-semibold text-slate-950">
            <input
              type="checkbox"
              checked={edgeForm.isAccessible}
              onChange={(e) =>
                onEdgeFormChange({
                  ...edgeForm,
                  isAccessible: e.target.checked,
                })
              }
              className="h-5 w-5 rounded accent-slate-950"
            />
            Accessible
          </label>
          <label className="inline-flex min-h-12 items-center gap-2 text-xs font-semibold text-slate-950">
            <input
              type="checkbox"
              checked={edgeForm.isBlocked}
              onChange={(e) =>
                onEdgeFormChange({ ...edgeForm, isBlocked: e.target.checked })
              }
              className="h-5 w-5 rounded accent-slate-950"
            />
            Blocked
          </label>
        </div>

        <Button type="submit" variant="primary" disabled={Boolean(busyAction)}>
          Save Map Edge
        </Button>
      </Card>
    </div>
  );
}
