import { useEffect, useMemo, useState } from 'react';
import AppShell from '../components/AppShell.jsx';
import CampusBuildingsTab from '../components/admin/CampusBuildingsTab.jsx';
import CampusGraphEditors from '../components/admin/CampusGraphEditors.jsx';
import CampusGraphInventory from '../components/admin/CampusGraphInventory.jsx';
import CampusGraphPreviewCard from '../components/admin/CampusGraphPreviewCard.jsx';
import CampusOverviewTab from '../components/admin/CampusOverviewTab.jsx';
import CampusSetupTabs from '../components/admin/CampusSetupTabs.jsx';
import ErrorBanner from '../components/ui/ErrorBanner.jsx';
import LoadingCard from '../components/ui/LoadingCard.jsx';
import PageStack from '../components/ui/PageStack.jsx';
import StatusBanner from '../components/ui/StatusBanner.jsx';
import { usePreferences } from '../context/preferencesStore.js';
import { useAuth } from '../routes/authContext.js';
import {
  deleteBuilding,
  deleteFloorPlan,
  deleteMapEdge,
  deleteMapNode,
  loadCampusBundle,
  saveBuilding,
  saveCampus,
  saveFloorPlan,
  saveMapEdge,
  saveMapNode,
  savePolicy,
  syncMissingFloorPlansForBuilding,
} from '../services/CampusRepository.js';
import {
  seedCitUCampusToFirestore,
  validateCampusSeed,
} from '../services/CampusSeeder.js';
import {
  auditCampusRoutes,
  findEvacuationRoute,
} from '../services/RouteService.js';
import { NODE_TYPES, ROLES } from '../types/models.js';
import {
  buildAutoEdgePayload,
  computeAutoNodePosition,
  findMatchingFloorPlan,
  getDefaultPreviewSelection,
  getFloorsForBuilding,
  getNextEdgeFormAfterNodeSave,
  normalizeBuildingId,
} from '../utils/campusMapFilters.js';

const TABS = Object.freeze({
  OVERVIEW: 'overview',
  BUILDINGS: 'buildings',
  GRAPH: 'graph',
});

const EMPTY_BUILDING = { code: '', name: '', floors: '1, 2, 3' };
const EMPTY_FLOOR_PLAN = {
  id: '',
  buildingId: '',
  floor: '1',
  name: '',
  imageUrl: '',
  width: '400',
  height: '520',
};
const EMPTY_NODE = {
  id: '',
  label: '',
  type: NODE_TYPES.ROOM,
  buildingId: '',
  floor: '1',
  x: '200',
  y: '200',
  accessible: true,
  capacity: '',
};
const EMPTY_EDGE = {
  id: '',
  fromNodeId: '',
  toNodeId: '',
  weight: '10',
  isLift: false,
  isStair: false,
  isAccessible: true,
  isBlocked: false,
  bidirectional: true,
};

function CampusSetupPage() {
  const { user } = useAuth();
  const { showDemoControls } = usePreferences();
  const campusId = user?.campusId || 'cit-u';
  const isAdmin =
    user?.role === ROLES.ADMIN || user?.role === ROLES.COORDINATOR;

  const [activeTab, setActiveTab] = useState(TABS.OVERVIEW);
  const [refreshToken, setRefreshToken] = useState(0);
  const [fetchState, setFetchState] = useState({
    campusId: '',
    token: -1,
    bundle: null,
    error: '',
  });
  const [statusMsg, setStatusMsg] = useState('');
  const [mutationError, setMutationError] = useState('');
  const [busyAction, setBusyAction] = useState('');

  const [campusForm, setCampusForm] = useState({
    name: '',
    code: '',
    address: '',
  });
  const [policyForm, setPolicyForm] = useState({
    dchDurationSec: '60',
    maxFlashHz: '2',
    allowPeerCheckIn: true,
    requireQrCheckIn: false,
    defaultAssemblyNodeId: '',
  });

  const [buildingForm, setBuildingForm] = useState(EMPTY_BUILDING);
  const [floorPlanForm, setFloorPlanForm] = useState(EMPTY_FLOOR_PLAN);

  const [nodeForm, setNodeForm] = useState(EMPTY_NODE);
  const [hasCustomNodeCoords, setHasCustomNodeCoords] = useState(false);
  const [isEditingExistingNode, setIsEditingExistingNode] = useState(false);
  const [edgeForm, setEdgeForm] = useState(EMPTY_EDGE);
  const [pickCoordsOnMap, setPickCoordsOnMap] = useState(false);
  const [connectMode, setConnectMode] = useState(false);
  const [connectSourceNodeId, setConnectSourceNodeId] = useState('');
  const [testStartNodeId, setTestStartNodeId] = useState('');
  const [testBlockedIds, setTestBlockedIds] = useState([]);
  const [selectedBuilding, setSelectedBuilding] = useState('');
  const [selectedFloor, setSelectedFloor] = useState('1');
  const [selectedNodeId, setSelectedNodeId] = useState('');
  const [nodeTypeFilter, setNodeTypeFilter] = useState('all');

  useEffect(() => {
    let cancelled = false;

    loadCampusBundle(campusId)
      .then((data) => {
        if (cancelled) return;
        setFetchState({
          campusId,
          token: refreshToken,
          bundle: data,
          error: '',
        });
        setCampusForm({
          name: data.campus?.name || '',
          code: data.campus?.code || '',
          address: data.campus?.address || '',
        });
        setPolicyForm({
          dchDurationSec: String(data.policy?.dchDurationSec ?? 60),
          maxFlashHz: String(data.policy?.maxFlashHz ?? 2),
          allowPeerCheckIn: Boolean(data.policy?.allowPeerCheckIn ?? true),
          requireQrCheckIn: Boolean(data.policy?.requireQrCheckIn ?? false),
          defaultAssemblyNodeId: data.policy?.defaultAssemblyNodeId || '',
        });
        const firstRoom =
          data.mapNodes.find((n) => n.type === NODE_TYPES.ROOM)?.id ||
          data.mapNodes[0]?.id ||
          '';
        setTestStartNodeId((curr) =>
          curr && data.mapNodes.some((n) => n.id === curr) ? curr : firstRoom,
        );

        const defaultPreview = getDefaultPreviewSelection({
          buildings: data.buildings,
          mapNodes: data.mapNodes,
          floorPlans: data.floorPlans,
        });
        setSelectedBuilding((curr) => {
          if (
            curr &&
            data.buildings.some(
              (b) =>
                normalizeBuildingId(b.id || b.code) ===
                normalizeBuildingId(curr),
            )
          ) {
            return curr;
          }
          return defaultPreview.buildingId;
        });
        setSelectedFloor((curr) =>
          curr && curr !== 'all' ? curr : defaultPreview.floor,
        );

        const defaultBldg = data.buildings[0] || null;
        if (defaultBldg) {
          const defaultFloor = Array.isArray(defaultBldg.floors) && defaultBldg.floors.length > 0
            ? defaultBldg.floors[0]
            : 1;
          setFloorPlanForm((curr) => {
            if (curr.buildingId) return curr;
            const existingFp = data.floorPlans.find(
              (fp) =>
                normalizeBuildingId(fp.buildingId) ===
                  normalizeBuildingId(defaultBldg.id) &&
                Number(fp.floor) === Number(defaultFloor),
            );
            if (existingFp) {
              return {
                id: existingFp.id,
                buildingId: existingFp.buildingId,
                floor: String(existingFp.floor),
                name: existingFp.name || `${defaultBldg.code || defaultBldg.id} Floor ${defaultFloor}`,
                imageUrl: existingFp.imageUrl || '',
                width: String(existingFp.width || 400),
                height: String(existingFp.height || 520),
              };
            }
            return {
              id: `${String(defaultBldg.id).toLowerCase()}-f${defaultFloor}`,
              buildingId: defaultBldg.id,
              floor: String(defaultFloor),
              name: `${defaultBldg.code || defaultBldg.id} Floor ${defaultFloor}`,
              imageUrl: '',
              width: '400',
              height: '520',
            };
          });
        }

        setNodeForm((curr) => {
          if (curr.id || curr.label) return curr;
          const bldgId = curr.buildingId || defaultBldg?.id || '';
          const floorNum = Number(curr.floor || 1);
          const matchingFp = findMatchingFloorPlan(data.floorPlans, {
            buildingId: bldgId || 'all',
            floor: floorNum,
          });
          const pos = computeAutoNodePosition({
            mapNodes: data.mapNodes,
            buildingId: bldgId,
            floor: floorNum,
            type: curr.type || NODE_TYPES.ROOM,
            floorPlan: matchingFp,
          });
          return {
            ...curr,
            buildingId: bldgId,
            x: String(pos.x),
            y: String(pos.y),
          };
        });
      })
      .catch((error) => {
        console.error('Failed to load campus setup bundle:', error);
        if (!cancelled) {
          setFetchState({
            campusId,
            token: refreshToken,
            bundle: null,
            error:
              error instanceof Error
                ? error.message
                : 'Failed to load campus configuration from Firestore.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [campusId, refreshToken]);

  const loading =
    fetchState.campusId !== campusId || fetchState.token !== refreshToken;
  const bundle = !loading ? fetchState.bundle : null;
  const errorMsg = mutationError || (!loading ? fetchState.error : '');

  const mapNodes = useMemo(() => bundle?.mapNodes || [], [bundle]);
  const mapEdges = useMemo(() => bundle?.mapEdges || [], [bundle]);
  const buildings = useMemo(() => bundle?.buildings || [], [bundle]);
  const floorPlans = useMemo(() => bundle?.floorPlans || [], [bundle]);

  const assemblyNodes = useMemo(
    () => mapNodes.filter((n) => n.type === NODE_TYPES.ASSEMBLY),
    [mapNodes],
  );

  const floors = useMemo(
    () =>
      getFloorsForBuilding({
        mapNodes,
        buildings,
        floorPlans,
        buildingId: selectedBuilding,
      }),
    [mapNodes, buildings, floorPlans, selectedBuilding],
  );

  const graphAudit = useMemo(() => {
    if (mapNodes.length === 0) return null;
    const seedValidation = validateCampusSeed({
      campus: bundle?.campus || {
        id: campusId,
        name: campusForm.name || campusId,
      },
      policy: bundle?.policy,
      buildings,
      mapNodes,
      mapEdges,
    });
    const routeAudit = auditCampusRoutes({ mapNodes, mapEdges });
    return { seedValidation, routeAudit };
  }, [bundle, campusId, campusForm.name, buildings, mapNodes, mapEdges]);

  const previewRoute = useMemo(() => {
    if (!testStartNodeId || mapNodes.length === 0) return null;
    return findEvacuationRoute({
      mapNodes,
      mapEdges,
      startNodeId: testStartNodeId,
      blockedNodeIds: testBlockedIds,
    });
  }, [mapNodes, mapEdges, testStartNodeId, testBlockedIds]);

  async function runAdminMutation(label, fn) {
    if (!isAdmin) return;
    setBusyAction(label);
    setStatusMsg('');
    setMutationError('');
    try {
      const message = await fn();
      setStatusMsg(message);
      setRefreshToken((t) => t + 1);
    } catch (error) {
      console.error(`${label} failed:`, error);
      setMutationError(
        error instanceof Error ? error.message : `${label} failed.`,
      );
    } finally {
      setBusyAction('');
    }
  }

  function handleSeedCitU() {
    if (!showDemoControls) return;
    runAdminMutation('seed', async () => {
      const summary = await seedCitUCampusToFirestore();
      return `Seeded campus "${summary.campusId}": ${summary.nodesSeeded} map nodes and ${summary.edgesSeeded} map edges saved.`;
    });
  }

  function handleSaveCampus(event) {
    event.preventDefault();
    runAdminMutation('campus', async () => {
      await saveCampus(campusId, campusForm);
      return `Saved campus profile for "${campusId}".`;
    });
  }

  function handleSavePolicy(event) {
    event.preventDefault();
    runAdminMutation('policy', async () => {
      const saved = await savePolicy(campusId, policyForm, user?.uid);
      return `Saved safety policy (DCH: ${saved.dchDurationSec}s, maxFlashHz: ${saved.maxFlashHz} Hz).`;
    });
  }

  function handleSaveBuilding(event) {
    event.preventDefault();
    runAdminMutation('building', async () => {
      const saved = await saveBuilding(campusId, buildingForm);
      const createdPlans = await syncMissingFloorPlansForBuilding(
        campusId,
        saved,
        floorPlans,
      );
      setBuildingForm(EMPTY_BUILDING);
      const autoMsg =
        createdPlans.length > 0
          ? ` Auto-generated ${createdPlans.length} floor plan(s).`
          : '';
      return `Saved building "${saved.name}" (${saved.code}).${autoMsg}`;
    });
  }

  function loadFloorPlanIntoForm(targetBuildingId, targetFloor) {
    const normBldg = normalizeBuildingId(targetBuildingId);
    const floorNum = Number(targetFloor);
    const bldgObj = buildings.find(
      (b) => normalizeBuildingId(b.id || b.code) === normBldg,
    );
    const displayCode = bldgObj?.code || bldgObj?.id || normBldg;
    const existing = floorPlans.find(
      (fp) =>
        normalizeBuildingId(fp.buildingId) === normBldg &&
        Number(fp.floor) === floorNum,
    );
    if (existing) {
      setFloorPlanForm({
        id: existing.id,
        buildingId: existing.buildingId,
        floor: String(existing.floor),
        name: existing.name || `${displayCode} Floor ${floorNum}`,
        imageUrl: existing.imageUrl || '',
        width: String(existing.width || 400),
        height: String(existing.height || 520),
      });
      return;
    }
    setFloorPlanForm({
      id: normBldg ? `${normBldg.toLowerCase()}-f${floorNum}` : '',
      buildingId: bldgObj?.id || normBldg,
      floor: Number.isFinite(floorNum) ? String(floorNum) : '1',
      name: normBldg ? `${displayCode} Floor ${floorNum}` : '',
      imageUrl: '',
      width: '400',
      height: '520',
    });
  }

  function handleSelectFloorPlanBuilding(nextBuildingId) {
    if (!nextBuildingId) {
      setFloorPlanForm(EMPTY_FLOOR_PLAN);
      return;
    }
    const bldgObj = buildings.find(
      (b) =>
        normalizeBuildingId(b.id || b.code) ===
        normalizeBuildingId(nextBuildingId),
    );
    const firstFloor =
      Array.isArray(bldgObj?.floors) && bldgObj.floors.length > 0
        ? bldgObj.floors[0]
        : 1;
    loadFloorPlanIntoForm(nextBuildingId, firstFloor);
  }

  function handleSelectFloorPlanFloor(nextFloor) {
    loadFloorPlanIntoForm(floorPlanForm.buildingId, nextFloor);
  }

  function handleEditFloorPlan(fp) {
    setFloorPlanForm({
      id: fp.id,
      buildingId: fp.buildingId || '',
      floor: String(fp.floor ?? 1),
      name: fp.name || '',
      imageUrl: fp.imageUrl || '',
      width: String(fp.width || 400),
      height: String(fp.height || 520),
    });
  }

  function handleSaveFloorPlan(event) {
    event.preventDefault();
    runAdminMutation('floorPlan', async () => {
      const saved = await saveFloorPlan(campusId, floorPlanForm);
      return `Saved floor plan "${saved.name}" (${saved.buildingId} · Floor ${saved.floor}).`;
    });
  }

  function handleNodeFormChange(nextForm) {
    const coordsEditedManually =
      nextForm.x !== nodeForm.x || nextForm.y !== nodeForm.y;
    const contextChanged =
      nextForm.buildingId !== nodeForm.buildingId ||
      nextForm.floor !== nodeForm.floor ||
      nextForm.type !== nodeForm.type;

    if (coordsEditedManually) {
      setHasCustomNodeCoords(true);
      setNodeForm(nextForm);
      return;
    }

    if (contextChanged && !isEditingExistingNode && !hasCustomNodeCoords) {
      const matchingFp = findMatchingFloorPlan(floorPlans, {
        buildingId: nextForm.buildingId || 'all',
        floor: nextForm.floor,
      });
      const pos = computeAutoNodePosition({
        mapNodes,
        buildingId: nextForm.buildingId,
        floor: Number(nextForm.floor || 1),
        type: nextForm.type,
        floorPlan: matchingFp,
      });
      setNodeForm({
        ...nextForm,
        x: String(pos.x),
        y: String(pos.y),
      });
      return;
    }

    setNodeForm(nextForm);
  }

  function handleSaveNode(event) {
    event.preventDefault();
    runAdminMutation('node', async () => {
      const saved = await saveMapNode(campusId, nodeForm);
      const updatedNodes = [
        ...mapNodes.filter((n) => n.id !== saved.id),
        saved,
      ];
      const nextFloor = Number(saved.floor ?? 1);
      const matchingFp = findMatchingFloorPlan(floorPlans, {
        buildingId: saved.buildingId || 'all',
        floor: nextFloor,
      });
      const nextPos = computeAutoNodePosition({
        mapNodes: updatedNodes,
        buildingId: saved.buildingId || '',
        floor: nextFloor,
        type: NODE_TYPES.ROOM,
        floorPlan: matchingFp,
      });
      setNodeForm({
        ...EMPTY_NODE,
        buildingId: saved.buildingId || '',
        floor: String(nextFloor),
        x: String(nextPos.x),
        y: String(nextPos.y),
      });
      setHasCustomNodeCoords(false);
      setIsEditingExistingNode(false);
      setEdgeForm((prev) => getNextEdgeFormAfterNodeSave(prev, saved.id));
      setPickCoordsOnMap(false);
      return `Saved map node "${saved.label}" (${saved.id}) with QR ${saved.qrCode}. Pre-filled From Node in Add / Update Map Edge.`;
    });
  }

  function handleSelectedBuildingChange(nextBuilding) {
    setSelectedBuilding(nextBuilding);
    setConnectSourceNodeId('');
    setSelectedNodeId('');
    const nextBldgObj = buildings.find(
      (b) =>
        normalizeBuildingId(b.id || b.code) ===
        normalizeBuildingId(nextBuilding),
    );
    const nextFloors = getFloorsForBuilding({
      mapNodes,
      buildings,
      floorPlans,
      buildingId: nextBuilding,
    });
    const firstFloor =
      Array.isArray(nextBldgObj?.floors) && nextBldgObj.floors.length > 0
        ? nextBldgObj.floors[0]
        : nextFloors.length > 0
          ? Math.min(...nextFloors)
          : 1;
    setSelectedFloor(String(firstFloor));
    if (!isEditingExistingNode) {
      setNodeForm((curr) => ({
        ...curr,
        buildingId: nextBuilding,
        floor: String(firstFloor),
      }));
    }
  }

  function handleSelectedFloorChange(nextFloor) {
    setSelectedFloor(nextFloor);
    setConnectSourceNodeId('');
    if (!isEditingExistingNode) {
      setNodeForm((curr) => ({
        ...curr,
        floor: String(nextFloor),
      }));
    }
  }

  function handleSelectGraphNode(node) {
    if (!node?.id) return;
    setSelectedNodeId(node.id);
    if (isAdmin) {
      handleEditNode(node);
    } else if (
      node.type === NODE_TYPES.STAIR ||
      node.type === NODE_TYPES.EXIT
    ) {
      setTestBlockedIds((prev) =>
        prev.includes(node.id)
          ? prev.filter((item) => item !== node.id)
          : [...prev, node.id],
      );
    } else if (node.type !== NODE_TYPES.LIFT) {
      setTestStartNodeId(node.id);
    }
  }

  function handleResetNodeForm() {
    setSelectedNodeId('');
    setIsEditingExistingNode(false);
    setHasCustomNodeCoords(false);
    const floorNum = Number(selectedFloor || 1);
    const matchingFp = findMatchingFloorPlan(floorPlans, {
      buildingId: selectedBuilding || 'all',
      floor: floorNum,
    });
    const pos = computeAutoNodePosition({
      mapNodes,
      buildingId: selectedBuilding || '',
      floor: floorNum,
      type: NODE_TYPES.ROOM,
      floorPlan: matchingFp,
    });
    setNodeForm({
      ...EMPTY_NODE,
      buildingId: selectedBuilding || '',
      floor: String(floorNum),
      x: String(pos.x),
      y: String(pos.y),
    });
  }

  function handleToggleConnectMode() {
    setConnectMode((prev) => {
      const next = !prev;
      if (next) {
        setPickCoordsOnMap(false);
      }
      setConnectSourceNodeId('');
      return next;
    });
  }

  function handleTogglePickCoords() {
    setPickCoordsOnMap((prev) => {
      const next = !prev;
      if (next) {
        setConnectMode(false);
        setConnectSourceNodeId('');
      }
      return next;
    });
  }

  async function handleConnectNodeClick(node) {
    if (!isAdmin || !node?.id) {
      return;
    }

    if (!connectSourceNodeId) {
      setConnectSourceNodeId(node.id);
      return;
    }

    if (connectSourceNodeId === node.id) {
      setConnectSourceNodeId('');
      return;
    }

    const sourceNode = mapNodes.find((n) => n.id === connectSourceNodeId);
    if (!sourceNode) {
      setConnectSourceNodeId(node.id);
      return;
    }

    const payload = buildAutoEdgePayload(sourceNode, node);
    if (!payload) {
      return;
    }

    setBusyAction('connect-edge');
    setMutationError('');
    try {
      const validIds = new Set(mapNodes.map((n) => n.id));
      const saved = await saveMapEdge(campusId, payload, validIds);
      setFetchState((prev) => {
        if (!prev.bundle) {
          return prev;
        }
        const existingEdges = prev.bundle.mapEdges.filter(
          (e) => e.id !== saved.id,
        );
        return {
          ...prev,
          bundle: {
            ...prev.bundle,
            mapEdges: [...existingEdges, saved],
          },
        };
      });
      setConnectSourceNodeId('');
      setStatusMsg(
        `Connected ${saved.fromNodeId} <-> ${saved.toNodeId} (weight ${saved.weight})`,
      );
    } catch (error) {
      console.error('connect-edge failed:', error);
      setMutationError(
        error instanceof Error
          ? error.message
          : `Failed to connect ${sourceNode.id} and ${node.id}.`,
      );
    } finally {
      setBusyAction('');
    }
  }

  async function handleCommitNodePosition(node, { x, y }) {
    if (!isAdmin || !node?.id) {
      return;
    }
    const previousNode = node;
    const updatedNode = {
      ...node,
      x: Math.round(x),
      y: Math.round(y),
    };

    // Optimistically update local mapNodes so the map keeps zoom/pan state
    // smoothly without unmounting while Firestore confirms the write.
    setFetchState((prev) => {
      if (!prev.bundle) {
        return prev;
      }
      return {
        ...prev,
        bundle: {
          ...prev.bundle,
          mapNodes: prev.bundle.mapNodes.map((n) =>
            n.id === node.id ? updatedNode : n,
          ),
        },
      };
    });

    // Keep Add / Update Map Node form X/Y synced if this node is loaded there
    setNodeForm((curr) =>
      curr.id === node.id
        ? { ...curr, x: String(updatedNode.x), y: String(updatedNode.y) }
        : curr,
    );

    setBusyAction('move-node');
    setMutationError('');
    try {
      const saved = await saveMapNode(campusId, updatedNode);
      setStatusMsg(`Moved ${saved.id} to (${saved.x}, ${saved.y})`);
    } catch (error) {
      console.error('move-node failed:', error);
      // Revert optimistic position if Firestore write fails
      setFetchState((prev) => {
        if (!prev.bundle) {
          return prev;
        }
        return {
          ...prev,
          bundle: {
            ...prev.bundle,
            mapNodes: prev.bundle.mapNodes.map((n) =>
              n.id === previousNode.id ? previousNode : n,
            ),
          },
        };
      });
      setNodeForm((curr) =>
        curr.id === previousNode.id
          ? {
              ...curr,
              x: String(previousNode.x ?? 0),
              y: String(previousNode.y ?? 0),
            }
          : curr,
      );
      setMutationError(
        error instanceof Error
          ? error.message
          : `Failed to move node "${node.id}".`,
      );
    } finally {
      setBusyAction('');
    }
  }

  function handleSaveEdge(event) {
    event.preventDefault();
    runAdminMutation('edge', async () => {
      const validIds = new Set(mapNodes.map((n) => n.id));
      const saved = await saveMapEdge(campusId, edgeForm, validIds);
      setEdgeForm(EMPTY_EDGE);
      return `Saved map edge "${saved.id}" (${saved.fromNodeId} → ${saved.toNodeId}, weight ${saved.weight}).`;
    });
  }

  function handleEditBuilding(b) {
    setBuildingForm({
      code: String(b.code || b.id || '').toUpperCase(),
      name: b.name || '',
      floors: Array.isArray(b.floors) ? b.floors.join(', ') : '1',
    });
  }

  function handleDeleteBuilding(buildingId) {
    runAdminMutation('delete-building', async () => {
      await deleteBuilding(campusId, buildingId);
      return `Deleted building "${buildingId}".`;
    });
  }

  function handleDeleteFloorPlan(floorPlanId) {
    runAdminMutation('delete-fp', async () => {
      await deleteFloorPlan(campusId, floorPlanId);
      return `Deleted floor plan "${floorPlanId}".`;
    });
  }

  function handleEditNode(n) {
    setSelectedNodeId(n.id);
    setIsEditingExistingNode(true);
    setHasCustomNodeCoords(true);
    setNodeForm({
      id: n.id,
      label: n.label || '',
      type: n.type || NODE_TYPES.ROOM,
      buildingId: n.buildingId || '',
      floor: String(n.floor ?? 1),
      x: String(n.x ?? 0),
      y: String(n.y ?? 0),
      accessible: Boolean(n.accessible),
      capacity: n.capacity !== undefined ? String(n.capacity) : '',
    });
  }

  function handleDeleteNode(nodeId) {
    runAdminMutation('delete-node', async () => {
      await deleteMapNode(campusId, nodeId);
      if (selectedNodeId === nodeId) {
        setSelectedNodeId('');
      }
      return `Deleted map node "${nodeId}".`;
    });
  }

  function handleEditEdge(edge) {
    setEdgeForm({
      id: edge.id,
      fromNodeId: edge.fromNodeId,
      toNodeId: edge.toNodeId,
      weight: String(edge.weight),
      isLift: Boolean(edge.isLift),
      isStair: Boolean(edge.isStair),
      isAccessible: Boolean(edge.isAccessible),
      isBlocked: Boolean(edge.isBlocked),
      bidirectional: edge.bidirectional !== false,
    });
  }

  function handleDeleteEdge(edgeId) {
    runAdminMutation('delete-edge', async () => {
      await deleteMapEdge(campusId, edgeId);
      return `Deleted map edge "${edgeId}".`;
    });
  }

  return (
    <AppShell
      title="Campus Setup & Map Graph"
      subtitle="Manage campus buildings, floor plans, indoor navigation graph (mapNodes & mapEdges), and safety policy."
    >
      <PageStack gap="lg">
        {!isAdmin && (
          <StatusBanner
            tone="info"
            message="Read-only view. Campus edits are restricted to Administrators and Coordinators by Firestore Security Rules — you can inspect the map, test evacuation routes, and print Assembly QR sheets."
          />
        )}

        <StatusBanner tone="success" message={statusMsg} />
        <ErrorBanner message={errorMsg} />

        <CampusSetupTabs
          tabs={TABS}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          buildingsCount={buildings.length}
          floorPlansCount={floorPlans.length}
          nodesCount={mapNodes.length}
          edgesCount={mapEdges.length}
        />

        {loading ? (
          <LoadingCard message="Loading campus configuration…" />
        ) : activeTab === TABS.OVERVIEW ? (
          <CampusOverviewTab
            campusId={campusId}
            isAdmin={isAdmin}
            showDemoControls={showDemoControls}
            busyAction={busyAction}
            graphAudit={graphAudit}
            campusForm={campusForm}
            onCampusFormChange={setCampusForm}
            policyForm={policyForm}
            onPolicyFormChange={setPolicyForm}
            assemblyNodes={assemblyNodes}
            onSeedCitU={handleSeedCitU}
            onSaveCampus={handleSaveCampus}
            onSavePolicy={handleSavePolicy}
          />
        ) : activeTab === TABS.BUILDINGS ? (
          <CampusBuildingsTab
            isAdmin={isAdmin}
            busyAction={busyAction}
            buildings={buildings}
            floorPlans={floorPlans}
            buildingForm={buildingForm}
            onBuildingFormChange={setBuildingForm}
            onSaveBuilding={handleSaveBuilding}
            onEditBuilding={handleEditBuilding}
            onDeleteBuilding={handleDeleteBuilding}
            floorPlanForm={floorPlanForm}
            onFloorPlanFormChange={setFloorPlanForm}
            onSelectFloorPlanBuilding={handleSelectFloorPlanBuilding}
            onSelectFloorPlanFloor={handleSelectFloorPlanFloor}
            onEditFloorPlan={handleEditFloorPlan}
            onSaveFloorPlan={handleSaveFloorPlan}
            onDeleteFloorPlan={handleDeleteFloorPlan}
          />
        ) : (
          <PageStack gap="lg">
            <CampusGraphPreviewCard
              isAdmin={isAdmin}
              buildings={buildings}
              mapNodes={mapNodes}
              mapEdges={mapEdges}
              floorPlans={floorPlans}
              selectedBuilding={selectedBuilding}
              onSelectedBuildingChange={handleSelectedBuildingChange}
              floors={floors}
              selectedFloor={selectedFloor}
              onSelectedFloorChange={handleSelectedFloorChange}
              activeNodeTypeFilter={nodeTypeFilter}
              onNodeTypeFilterChange={setNodeTypeFilter}
              selectedNodeId={selectedNodeId}
              onSelectNode={handleSelectGraphNode}
              onClearSelectedNode={() => setSelectedNodeId('')}
              testStartNodeId={testStartNodeId}
              onTestStartNodeChange={setTestStartNodeId}
              testBlockedIds={testBlockedIds}
              onToggleTestBlocked={(id) =>
                setTestBlockedIds((prev) =>
                  prev.includes(id)
                    ? prev.filter((item) => item !== id)
                    : [...prev, id],
                )
              }
              onClearTestBlocked={() => setTestBlockedIds([])}
              pickCoordsOnMap={pickCoordsOnMap}
              onTogglePickCoords={handleTogglePickCoords}
              onCanvasPickCoords={({ x, y }) => {
                setHasCustomNodeCoords(true);
                setNodeForm((f) => ({
                  ...f,
                  x: String(x),
                  y: String(y),
                  buildingId: f.buildingId || selectedBuilding || '',
                  floor:
                    selectedFloor && selectedFloor !== 'all'
                      ? String(selectedFloor)
                      : f.floor,
                }));
                setPickCoordsOnMap(false);
              }}
              connectMode={connectMode}
              connectSourceNodeId={connectSourceNodeId}
              onToggleConnectMode={handleToggleConnectMode}
              onConnectNodeClick={handleConnectNodeClick}
              onNodePositionCommit={handleCommitNodePosition}
              previewRoute={previewRoute}
            />

            {isAdmin && (
              <CampusGraphEditors
                buildings={buildings}
                selectedBuilding={selectedBuilding}
                mapNodes={mapNodes}
                nodeForm={nodeForm}
                onNodeFormChange={handleNodeFormChange}
                onSaveNode={handleSaveNode}
                isEditingNode={isEditingExistingNode}
                onResetNodeForm={handleResetNodeForm}
                edgeForm={edgeForm}
                onEdgeFormChange={setEdgeForm}
                onSaveEdge={handleSaveEdge}
                busyAction={busyAction}
              />
            )}

            <CampusGraphInventory
              isAdmin={isAdmin}
              mapNodes={mapNodes}
              mapEdges={mapEdges}
              selectedBuilding={selectedBuilding}
              selectedFloor={selectedFloor}
              selectedNodeId={selectedNodeId}
              activeNodeTypeFilter={nodeTypeFilter}
              onNodeTypeFilterChange={setNodeTypeFilter}
              onEditNode={handleEditNode}
              onDeleteNode={handleDeleteNode}
              onEditEdge={handleEditEdge}
              onDeleteEdge={handleDeleteEdge}
            />
          </PageStack>
        )}
      </PageStack>
    </AppShell>
  );
}

export default CampusSetupPage;
