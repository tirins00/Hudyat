import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import AppShell from '../components/AppShell.jsx';
import RouteControlsCard from '../components/student/RouteControlsCard.jsx';
import RouteMapCard from '../components/student/RouteMapCard.jsx';
import RouteStepsCard from '../components/student/RouteStepsCard.jsx';
import RouteSummaryBanner from '../components/student/RouteSummaryBanner.jsx';
import ErrorBanner from '../components/ui/ErrorBanner.jsx';
import LoadingCard from '../components/ui/LoadingCard.jsx';
import PageGrid from '../components/ui/PageGrid.jsx';
import PageStack from '../components/ui/PageStack.jsx';
import StatusBanner from '../components/ui/StatusBanner.jsx';
import { db } from '../firebase/config.js';
import { useAuth } from '../routes/authContext.js';
import { loadCampusBundle } from '../services/CampusRepository.js';
import { CIT_U_SEED_DATA } from '../services/CampusSeeder.js';
import { parseQrPayload } from '../services/QrCodeParser.js';
import { findEvacuationRoute } from '../services/RouteService.js';
import { DRILL_PHASES, NODE_TYPES } from '../types/models.js';
import {
  getBlockableNodesForBuilding,
  getFloorsForBuilding,
  getNodeBuildingId,
  normalizeBuildingId,
} from '../utils/campusMapFilters.js';

function RouteScreen() {
  const { user } = useAuth();
  const campusId = user?.campusId || 'cit-u';

  const [bundle, setBundle] = useState(null);
  const [isUsingSample, setIsUsingSample] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [startNodeId, setStartNodeId] = useState('');
  const [targetNodeId, setTargetNodeId] = useState('');
  const [selectedBuilding, setSelectedBuilding] = useState('all');
  const [selectedFloor, setSelectedFloor] = useState('all');
  const [activeStepNodeId, setActiveStepNodeId] = useState('');
  const [accessibleOnly, setAccessibleOnly] = useState(
    Boolean(user?.mobilityNeeds),
  );
  const [blockedNodeIds, setBlockedNodeIds] = useState([]);
  const [blockedEdgeIds, setBlockedEdgeIds] = useState([]);
  const [activeDrillTitle, setActiveDrillTitle] = useState('');

  const [qrInput, setQrInput] = useState('');
  const [qrFeedback, setQrFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const [campusBundle, drillsSnap] = await Promise.all([
          loadCampusBundle(campusId),
          getDocs(
            query(
              collection(db, 'drills'),
              where('campusId', '==', campusId),
            ),
          ).catch(() => null),
        ]);

        if (cancelled) return;

        const hasNodes = campusBundle.mapNodes.length > 0;
        const effectiveBundle = hasNodes
          ? campusBundle
          : {
              campus: CIT_U_SEED_DATA.campus,
              policy: CIT_U_SEED_DATA.policy,
              buildings: CIT_U_SEED_DATA.buildings,
              mapNodes: CIT_U_SEED_DATA.mapNodes,
              mapEdges: CIT_U_SEED_DATA.mapEdges,
              floorPlans: [],
            };

        setBundle(effectiveBundle);
        setIsUsingSample(!hasNodes);

        const defaultStartNode =
          effectiveBundle.mapNodes.find((n) => n.type === NODE_TYPES.ROOM) ||
          effectiveBundle.mapNodes[0] ||
          null;
        const defaultStartId = defaultStartNode?.id || '';
        setStartNodeId((current) => current || defaultStartId);
        if (defaultStartNode) {
          setSelectedBuilding(getNodeBuildingId(defaultStartNode) || 'all');
          setSelectedFloor(
            typeof defaultStartNode.floor === 'number'
              ? String(defaultStartNode.floor)
              : 'all',
          );
          setActiveStepNodeId(defaultStartId);
        }

        if (drillsSnap && !drillsSnap.empty) {
          const activeDrill = drillsSnap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .find((d) => d.phase && d.phase !== DRILL_PHASES.ENDED);

          if (activeDrill) {
            setActiveDrillTitle(activeDrill.title || 'Active Drill');
            setBlockedNodeIds(
              Array.isArray(activeDrill.blockedNodeIds)
                ? activeDrill.blockedNodeIds
                : [],
            );
            setBlockedEdgeIds(
              Array.isArray(activeDrill.blockedEdgeIds)
                ? activeDrill.blockedEdgeIds
                : [],
            );
          }
        }
      } catch (error) {
        console.error('Failed to load campus map for routing:', error);
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : 'Could not load campus map from Firestore. Showing CIT-U sample graph.',
          );
          const fallbackStart =
            CIT_U_SEED_DATA.mapNodes.find((n) => n.id === 'NGE-301') ||
            CIT_U_SEED_DATA.mapNodes[0];
          setBundle({
            campus: CIT_U_SEED_DATA.campus,
            policy: CIT_U_SEED_DATA.policy,
            buildings: CIT_U_SEED_DATA.buildings,
            mapNodes: CIT_U_SEED_DATA.mapNodes,
            mapEdges: CIT_U_SEED_DATA.mapEdges,
            floorPlans: [],
          });
          setIsUsingSample(true);
          if (fallbackStart) {
            setStartNodeId(fallbackStart.id);
            setSelectedBuilding(getNodeBuildingId(fallbackStart) || 'all');
            setSelectedFloor(String(fallbackStart.floor));
            setActiveStepNodeId(fallbackStart.id);
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [campusId]);

  const mapNodes = useMemo(() => bundle?.mapNodes || [], [bundle]);
  const mapEdges = useMemo(() => bundle?.mapEdges || [], [bundle]);
  const buildings = useMemo(() => bundle?.buildings || [], [bundle]);
  const floorPlans = useMemo(() => bundle?.floorPlans || [], [bundle]);

  const startNode = useMemo(
    () => mapNodes.find((n) => n.id === startNodeId) || null,
    [mapNodes, startNodeId],
  );

  const activeBuildingId = useMemo(
    () => getNodeBuildingId(startNode),
    [startNode],
  );

  const activeBuildingLabel = useMemo(() => {
    const key =
      selectedBuilding !== 'all'
        ? normalizeBuildingId(selectedBuilding)
        : activeBuildingId;
    if (!key) {
      return '';
    }
    const found = buildings.find(
      (b) =>
        normalizeBuildingId(b.id) === key ||
        normalizeBuildingId(b.code) === key,
    );
    return found ? found.code || found.id : key;
  }, [buildings, selectedBuilding, activeBuildingId]);

  const assemblyNodes = useMemo(
    () => mapNodes.filter((node) => node.type === NODE_TYPES.ASSEMBLY),
    [mapNodes],
  );

  const blockableNodes = useMemo(
    () => getBlockableNodesForBuilding(mapNodes, activeBuildingId),
    [mapNodes, activeBuildingId],
  );

  const route = useMemo(() => {
    if (!startNodeId || mapNodes.length === 0) {
      return null;
    }
    return findEvacuationRoute({
      mapNodes,
      mapEdges,
      startNodeId,
      targetNodeId: targetNodeId || undefined,
      blockedNodeIds,
      blockedEdgeIds,
      accessibleOnly,
    });
  }, [
    mapNodes,
    mapEdges,
    startNodeId,
    targetNodeId,
    blockedNodeIds,
    blockedEdgeIds,
    accessibleOnly,
  ]);

  const floors = useMemo(
    () =>
      getFloorsForBuilding({
        mapNodes,
        buildings,
        floorPlans,
        buildingId: selectedBuilding,
        route,
      }),
    [mapNodes, buildings, floorPlans, selectedBuilding, route],
  );

  function handleSelectStartNode(nextNodeId) {
    setStartNodeId(nextNodeId);
    const node = mapNodes.find((n) => n.id === nextNodeId);
    if (node) {
      const nodeBuilding = getNodeBuildingId(node);
      setSelectedBuilding(nodeBuilding || 'all');
      setSelectedFloor(
        typeof node.floor === 'number' ? String(node.floor) : 'all',
      );
      setActiveStepNodeId(node.id);
    }
  }

  function handleSelectStep(step) {
    if (!step) {
      return;
    }
    setActiveStepNodeId(step.nodeId);
    if (typeof step.floor === 'number') {
      setSelectedFloor(String(step.floor));
    }
    const stepBuilding = getNodeBuildingId(step);
    if (stepBuilding) {
      setSelectedBuilding(stepBuilding);
    }
  }

  function toggleBlockedNode(nodeId) {
    setBlockedNodeIds((prev) =>
      prev.includes(nodeId)
        ? prev.filter((id) => id !== nodeId)
        : [...prev, nodeId],
    );
  }

  function handleApplyQrLocation(event) {
    event.preventDefault();
    const parsed = parseQrPayload(qrInput, {
      expectedCampusId: bundle?.campus?.id || campusId,
    });
    if (!parsed.valid) {
      setQrFeedback({ type: 'error', text: parsed.error });
      return;
    }
    const matchingNode = mapNodes.find((n) => n.id === parsed.nodeId);
    if (!matchingNode) {
      setQrFeedback({
        type: 'error',
        text: `QR location "${parsed.nodeId}" does not exist on this campus map.`,
      });
      return;
    }
    handleSelectStartNode(matchingNode.id);
    setQrFeedback({
      type: 'success',
      text: `Current location set to ${matchingNode.label} (${matchingNode.id}).`,
    });
  }

  return (
    <AppShell
      title="Evacuation Route"
      subtitle="Shortest stair-only path to your nearest assembly area. Elevators are always excluded."
    >
      <PageStack gap="lg">
        {isUsingSample && (
          <StatusBanner
            tone="warning"
            message="Showing built-in CIT-U sample campus graph (no nodes seeded in Firestore yet). Admins can seed the campus in Campus Setup."
          />
        )}

        {activeDrillTitle && (
          <StatusBanner
            tone="info"
            message={`Active Drill: ${activeDrillTitle} — live blocked exits/nodes are automatically applied to your route.`}
          />
        )}

        <ErrorBanner message={loadError} />

        {loading ? (
          <LoadingCard message="Loading campus map and computing evacuation route…" />
        ) : (
          <PageStack gap="lg">
            <RouteControlsCard
              campusId={bundle?.campus?.id || campusId}
              mapNodes={mapNodes}
              assemblyNodes={assemblyNodes}
              activeBuildingLabel={activeBuildingLabel}
              blockableNodes={blockableNodes}
              route={route}
              selectedFloor={selectedFloor}
              startNodeId={startNodeId}
              onStartNodeChange={handleSelectStartNode}
              targetNodeId={targetNodeId}
              onTargetNodeChange={setTargetNodeId}
              qrInput={qrInput}
              onQrInputChange={setQrInput}
              onApplyQrLocation={handleApplyQrLocation}
              qrFeedback={qrFeedback}
              accessibleOnly={accessibleOnly}
              onAccessibleOnlyChange={setAccessibleOnly}
              blockedNodeIds={blockedNodeIds}
              onToggleBlockedNode={toggleBlockedNode}
              onClearBlockedNodes={() => setBlockedNodeIds([])}
            />

            <RouteSummaryBanner
              route={route}
              blockedCount={blockedNodeIds.length}
              checkInPath={
                !user?.role || user.role === 'student'
                  ? '/student/step'
                  : '/steps'
              }
            />

            <PageGrid cols={12}>
              <RouteMapCard
                mapNodes={mapNodes}
                mapEdges={mapEdges}
                floorPlans={floorPlans}
                floors={floors}
                selectedBuilding={selectedBuilding}
                buildingLabel={activeBuildingLabel}
                selectedFloor={selectedFloor}
                onSelectedFloorChange={setSelectedFloor}
                route={route}
                startNodeId={startNodeId}
                selectedNodeId={activeStepNodeId}
                blockedNodeIds={blockedNodeIds}
                blockedEdgeIds={blockedEdgeIds}
                onSelectStartNode={handleSelectStartNode}
              />
              <RouteStepsCard
                route={route}
                activeStepNodeId={activeStepNodeId}
                onSelectStep={handleSelectStep}
              />
            </PageGrid>
          </PageStack>
        )}
      </PageStack>
    </AppShell>
  );
}

export default RouteScreen;
