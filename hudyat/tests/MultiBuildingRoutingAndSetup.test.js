import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import CampusMapSvg from '../src/components/CampusMapSvg.jsx';
import CampusBuildingsTab from '../src/components/admin/CampusBuildingsTab.jsx';
import CampusGraphEditors from '../src/components/admin/CampusGraphEditors.jsx';
import CampusGraphInventory from '../src/components/admin/CampusGraphInventory.jsx';
import CampusGraphPreviewCard from '../src/components/admin/CampusGraphPreviewCard.jsx';
import CampusOverviewTab from '../src/components/admin/CampusOverviewTab.jsx';
import CampusSetupTabs from '../src/components/admin/CampusSetupTabs.jsx';
import RouteControlsCard from '../src/components/student/RouteControlsCard.jsx';
import RouteMapCard from '../src/components/student/RouteMapCard.jsx';
import RouteStepsCard from '../src/components/student/RouteStepsCard.jsx';
import { PreferencesProvider } from '../src/context/PreferencesProvider.jsx';
import CampusSetupPage from '../src/pages/CampusSetupPage.jsx';
import { AuthContext } from '../src/routes/authContext.js';
import { findEvacuationRoute } from '../src/services/RouteService.js';
import { NODE_TYPES, ROLES } from '../src/types/models.js';
import {
  buildAutoEdgePayload,
  computeAutoEdgeWeight,
  computeAutoNodePosition,
  filterInventoryMapEdges,
  filterInventoryMapNodes,
  filterVisibleMapNodes,
  findMatchingFloorPlan,
  getBlockableNodesForBuilding,
  getCrossFloorLinksForVisibleNodes,
  getDefaultPreviewSelection,
  getEdgeEditorNodesForBuilding,
  getFloorsForBuilding,
  getNextEdgeFormAfterNodeSave,
} from '../src/utils/campusMapFilters.js';
import { computeScaledDimensions } from '../src/utils/floorPlanImage.js';

const MULTI_BUILDING_DATA = {
  buildings: [
    { id: 'NGE', code: 'NGE', name: 'New Graduate & Engineering', floors: [1, 2, 3] },
    { id: 'GLE', code: 'GLE', name: 'Gregorio L. Escario Building', floors: [1, 2] },
    { id: 'SAL', code: 'SAL', name: 'Science & Arts Lab', floors: [1] },
  ],
  floorPlans: [
    {
      id: 'fp-nge-2',
      buildingId: 'NGE',
      floor: 2,
      name: 'NGE 2nd Floor',
      imageUrl: 'https://example.com/nge-f2.png',
      width: 500,
      height: 400,
    },
    {
      id: 'fp-gle-2',
      buildingId: 'GLE',
      floor: 2,
      name: 'GLE 2nd Floor',
      imageUrl: 'https://example.com/gle-f2.png',
      width: 600,
      height: 450,
    },
    {
      id: 'fp-gle-1',
      buildingId: 'GLE',
      floor: 1,
      name: 'GLE Ground Floor',
      imageUrl: 'https://example.com/gle-f1.png',
      width: 600,
      height: 450,
    },
  ],
  mapNodes: [
    // NGE building
    { id: 'NGE-201', buildingId: 'NGE', floor: 2, label: 'NGE 201', type: NODE_TYPES.ROOM, x: 100, y: 100, accessible: true },
    { id: 'NGE-COR-2', buildingId: 'NGE', floor: 2, label: 'NGE 2F Corridor', type: NODE_TYPES.CORRIDOR, x: 200, y: 100, accessible: true },
    { id: 'NGE-STAIR-1', buildingId: 'NGE', floor: 2, label: 'NGE North Stair', type: NODE_TYPES.STAIR, x: 300, y: 150, accessible: false },
    { id: 'NGE-EXIT-1', buildingId: 'NGE', floor: 1, label: 'NGE Main Exit', type: NODE_TYPES.EXIT, x: 300, y: 300, accessible: true },
    // GLE building
    { id: 'GLE-201', buildingId: 'GLE', floor: 2, label: 'GLE 201', type: NODE_TYPES.ROOM, x: 120, y: 120, accessible: true },
    { id: 'GLE-COR-2', buildingId: 'GLE', floor: 2, label: 'GLE 2F Hallway', type: NODE_TYPES.CORRIDOR, x: 240, y: 120, accessible: true },
    { id: 'GLE-STAIR-A', buildingId: 'GLE', floor: 2, label: 'GLE West Stair', type: NODE_TYPES.STAIR, x: 360, y: 160, accessible: false },
    { id: 'GLE-EXIT-1', buildingId: 'GLE', floor: 1, label: 'GLE South Exit', type: NODE_TYPES.EXIT, x: 360, y: 320, accessible: true },
    // SAL building (room only, no blockable exits yet)
    { id: 'SAL-101', buildingId: 'SAL', floor: 1, label: 'SAL 101', type: NODE_TYPES.ROOM, x: 150, y: 150, accessible: true },
    // Outdoor assembly area
    { id: 'ASM-QUAD', buildingId: null, floor: 1, label: 'Main Quadrangle', type: NODE_TYPES.ASSEMBLY, x: 420, y: 420, accessible: true },
  ],
  mapEdges: [
    { id: 'e1', fromNodeId: 'GLE-201', toNodeId: 'GLE-COR-2', weight: 8, isLift: false, isStair: false, isAccessible: true, isBlocked: false, bidirectional: true },
    { id: 'e2', fromNodeId: 'GLE-COR-2', toNodeId: 'GLE-STAIR-A', weight: 10, isLift: false, isStair: false, isAccessible: true, isBlocked: false, bidirectional: true },
    { id: 'e3', fromNodeId: 'GLE-STAIR-A', toNodeId: 'GLE-EXIT-1', weight: 15, isLift: false, isStair: true, isAccessible: false, isBlocked: false, bidirectional: true },
    { id: 'e4', fromNodeId: 'GLE-EXIT-1', toNodeId: 'ASM-QUAD', weight: 12, isLift: false, isStair: false, isAccessible: true, isBlocked: false, bidirectional: true },
  ],
};

describe('Multi-building Evacuation Route & Campus Setup refactor', () => {
  describe('Dynamic building-scoped blocked exit toggles & optional QR input', () => {
    it('filters blocked exit toggles strictly to the selected start node building (NGE vs GLE vs empty building)', () => {
      const ngeHazards = getBlockableNodesForBuilding(
        MULTI_BUILDING_DATA.mapNodes,
        'NGE',
      );
      expect(ngeHazards.map((n) => n.id)).toEqual([
        'NGE-COR-2',
        'NGE-STAIR-1',
        'NGE-EXIT-1',
      ]);

      const gleHazards = getBlockableNodesForBuilding(
        MULTI_BUILDING_DATA.mapNodes,
        'GLE',
      );
      expect(gleHazards.map((n) => n.id)).toEqual([
        'GLE-COR-2',
        'GLE-STAIR-A',
        'GLE-EXIT-1',
      ]);

      // Render RouteControlsCard for GLE -> must show only GLE hazards and NO NGE hazards
      const gleControlsHtml = renderToStaticMarkup(
        createElement(RouteControlsCard, {
          campusId: 'cit-u',
          mapNodes: MULTI_BUILDING_DATA.mapNodes,
          assemblyNodes: MULTI_BUILDING_DATA.mapNodes.filter(
            (n) => n.type === NODE_TYPES.ASSEMBLY,
          ),
          activeBuildingLabel: 'GLE',
          blockableNodes: gleHazards,
          startNodeId: 'GLE-201',
          onStartNodeChange: () => {},
          targetNodeId: '',
          onTargetNodeChange: () => {},
          qrInput: '',
          onQrInputChange: () => {},
          onApplyQrLocation: () => {},
          qrFeedback: { type: '', text: '' },
          accessibleOnly: false,
          onAccessibleOnlyChange: () => {},
          blockedNodeIds: [],
          onToggleBlockedNode: () => {},
          onClearBlockedNodes: () => {},
        }),
      );

      expect(gleControlsHtml).toContain('Block GLE 2F Hallway');
      expect(gleControlsHtml).toContain('Block GLE West Stair');
      expect(gleControlsHtml).toContain('Block GLE South Exit');
      expect(gleControlsHtml).not.toContain('Block NGE 2F Corridor');
      expect(gleControlsHtml).not.toContain('Block NGE Main Exit');

      // QR input is collapsed behind the optional "Scan Room QR" button by default
      expect(gleControlsHtml).toContain('Scan Room QR');
      expect(gleControlsHtml).not.toContain('route-qr-input');

      // When expanded, QR input is rendered cleanly
      const expandedQrHtml = renderToStaticMarkup(
        createElement(RouteControlsCard, {
          campusId: 'cit-u',
          mapNodes: MULTI_BUILDING_DATA.mapNodes,
          assemblyNodes: [],
          activeBuildingLabel: 'SAL',
          blockableNodes: getBlockableNodesForBuilding(
            MULTI_BUILDING_DATA.mapNodes,
            'SAL',
          ),
          startNodeId: 'SAL-101',
          onStartNodeChange: () => {},
          targetNodeId: '',
          onTargetNodeChange: () => {},
          qrInput: '',
          onQrInputChange: () => {},
          onApplyQrLocation: () => {},
          qrFeedback: { type: '', text: '' },
          accessibleOnly: false,
          onAccessibleOnlyChange: () => {},
          blockedNodeIds: [],
          onToggleBlockedNode: () => {},
          onClearBlockedNodes: () => {},
          initialShowQrPanel: true,
        }),
      );

      expect(expandedQrHtml).toContain('route-qr-input');
      expect(expandedQrHtml).toContain('Set via QR');
      // Building with no corridors/stairs/exits shows clean empty message
      expect(expandedQrHtml).toContain(
        'No corridors, stairs, or exits configured for SAL yet.',
      );
    });
  });

  describe('Floor-specific map filtering, floor plan image overlay, and clickable steps', () => {
    it('filters visible nodes to the active building & floor and renders the matching floor plan image behind SVG nodes', () => {
      const gleF2Nodes = filterVisibleMapNodes(MULTI_BUILDING_DATA.mapNodes, {
        selectedBuilding: 'GLE',
        selectedFloor: '2',
      });
      expect(gleF2Nodes.map((n) => n.id)).toEqual([
        'GLE-201',
        'GLE-COR-2',
        'GLE-STAIR-A',
      ]);

      const gleF1Nodes = filterVisibleMapNodes(MULTI_BUILDING_DATA.mapNodes, {
        selectedBuilding: 'GLE',
        selectedFloor: '1',
      });
      expect(gleF1Nodes.map((n) => n.id)).toEqual(['GLE-EXIT-1', 'ASM-QUAD']);

      // Floor plan matching is strictly scoped to building + floor
      expect(
        findMatchingFloorPlan(MULTI_BUILDING_DATA.floorPlans, {
          buildingId: 'GLE',
          floor: '2',
        })?.imageUrl,
      ).toBe('https://example.com/gle-f2.png');

      expect(
        findMatchingFloorPlan(MULTI_BUILDING_DATA.floorPlans, {
          buildingId: 'SAL',
          floor: '2',
        }),
      ).toBeNull();

      const route = findEvacuationRoute({
        mapNodes: MULTI_BUILDING_DATA.mapNodes,
        mapEdges: MULTI_BUILDING_DATA.mapEdges,
        startNodeId: 'GLE-201',
      });
      expect(route.reachable).toBe(true);

      const floors = getFloorsForBuilding({
        mapNodes: MULTI_BUILDING_DATA.mapNodes,
        buildings: MULTI_BUILDING_DATA.buildings,
        floorPlans: MULTI_BUILDING_DATA.floorPlans,
        buildingId: 'GLE',
        route,
      });
      expect(floors).toEqual([2, 1]);

      const mapCardHtml = renderToStaticMarkup(
        createElement(RouteMapCard, {
          mapNodes: MULTI_BUILDING_DATA.mapNodes,
          mapEdges: MULTI_BUILDING_DATA.mapEdges,
          floorPlans: MULTI_BUILDING_DATA.floorPlans,
          floors,
          selectedBuilding: 'GLE',
          buildingLabel: 'GLE',
          selectedFloor: '2',
          onSelectedFloorChange: () => {},
          route,
          startNodeId: 'GLE-201',
          selectedNodeId: 'GLE-201',
          blockedNodeIds: [],
          blockedEdgeIds: [],
          onSelectStartNode: () => {},
        }),
      );

      // Floor-switcher pills rendered above the map with Route Overview (no All Floors dump)
      expect(mapCardHtml).toContain('Map floor switcher');
      expect(mapCardHtml).toContain('Floor 2');
      expect(mapCardHtml).toContain('Floor 1');
      expect(mapCardHtml).toContain('Route Overview');
      expect(mapCardHtml).not.toContain('All Floors');
      // GLE Floor 2 image rendered behind SVG nodes; NGE Floor 2 image & GLE F1 nodes excluded
      expect(mapCardHtml).toContain('https://example.com/gle-f2.png');
      expect(mapCardHtml).not.toContain('https://example.com/nge-f2.png');
      expect(mapCardHtml).toContain('GLE 201');
      expect(mapCardHtml).not.toContain('NGE 201');
      expect(mapCardHtml).not.toContain('GLE South Exit');
    });

    it('renders clickable Step-by-Step Directions with active state and switches floor when a step on another floor is clicked', () => {
      const route = findEvacuationRoute({
        mapNodes: MULTI_BUILDING_DATA.mapNodes,
        mapEdges: MULTI_BUILDING_DATA.mapEdges,
        startNodeId: 'GLE-201',
      });
      expect(route.reachable).toBe(true);

      let currentFloor = '2';
      let highlightedNodeId = 'GLE-201';
      const handleSelectStep = vi.fn((step) => {
        currentFloor = String(step.floor);
        highlightedNodeId = step.nodeId;
      });

      const floor1ExitStep = route.steps.find((s) => s.nodeId === 'GLE-EXIT-1');
      expect(floor1ExitStep?.floor).toBe(1);

      // Simulate clicking a step on Floor 1
      handleSelectStep(floor1ExitStep);
      expect(currentFloor).toBe('1');
      expect(highlightedNodeId).toBe('GLE-EXIT-1');

      const stepsHtml = renderToStaticMarkup(
        createElement(RouteStepsCard, {
          route,
          activeStepNodeId: highlightedNodeId,
          onSelectStep: handleSelectStep,
        }),
      );

      expect(stepsHtml).toContain('aria-current="step"');
      expect(stepsHtml).toContain('Floor 1');
      expect(stepsHtml).toContain('Floor 2');
      expect(stepsHtml).toContain('<button');

      // Map rendered for the switched floor displays Floor 1 floor plan and GLE South Exit
      const floor1MapHtml = renderToStaticMarkup(
        createElement(CampusMapSvg, {
          mapNodes: MULTI_BUILDING_DATA.mapNodes,
          mapEdges: MULTI_BUILDING_DATA.mapEdges,
          floorPlans: MULTI_BUILDING_DATA.floorPlans,
          selectedBuilding: 'GLE',
          selectedFloor: currentFloor,
          route,
          startNodeId: 'GLE-201',
          selectedNodeId: highlightedNodeId,
        }),
      );
      expect(floor1MapHtml).toContain('https://example.com/gle-f1.png');
      expect(floor1MapHtml).toContain('GLE South Exit');
      expect(floor1MapHtml).not.toContain('GLE 201');
    });
  });

  describe('Campus Setup streamlining', () => {
    it('removes redundant Assembly QR Sheets and Open Full Route Screen buttons from CampusSetupPage header', () => {
      const html = renderToStaticMarkup(
        createElement(
          MemoryRouter,
          { initialEntries: ['/admin/campus-setup'] },
          createElement(
            PreferencesProvider,
            null,
            createElement(
              AuthContext.Provider,
              {
                value: {
                  user: {
                    uid: 'admin-1',
                    email: 'admin@cit.edu',
                    role: ROLES.ADMIN,
                    campusId: 'cit-u',
                  },
                  loading: false,
                  logout: async () => {},
                },
              },
              createElement(CampusSetupPage),
            ),
          ),
        ),
      );

      expect(html).toContain('Campus Setup &amp; Map Graph');
      expect(html).not.toContain('Assembly QR Sheets');
      expect(html).not.toContain('Open Full Route Screen');

      const tabsHtml = renderToStaticMarkup(
        createElement(CampusSetupTabs, {
          tabs: { OVERVIEW: 'overview', BUILDINGS: 'buildings', GRAPH: 'graph' },
          activeTab: 'overview',
          onSelectTab: () => {},
          buildingsCount: 3,
          floorPlansCount: 5,
          nodesCount: 12,
          edgesCount: 18,
        }),
      );
      expect(tabsHtml).toContain('role="tablist"');
      expect(tabsHtml).toContain('bg-navy font-semibold text-white shadow-sm');
      expect(tabsHtml).toContain('border-slate-300 bg-white font-semibold text-slate-700');
      expect(tabsHtml).toContain('focus-visible:ring-2');
      expect(tabsHtml).toContain('1.');
      expect(tabsHtml).toContain('Campus, Policy &amp; Audit');
      expect(tabsHtml).toContain('2.');
      expect(tabsHtml).toContain('Buildings (3) &amp; Floor Plans (5)');
      expect(tabsHtml).toContain('3.');
      expect(tabsHtml).toContain('Map Graph (12 Nodes / 18 Edges)');
    });

    it('hides Seed CIT-U Sample Campus by default when Demo Mode Controls are off and reveals it when enabled while keeping Campus Graph Readiness metrics intact', () => {
      const mockGraphAudit = {
        routeAudit: {
          reachableRooms: 8,
          totalRooms: 8,
          unreachableRoomIds: [],
          excludedLiftEdgeCount: 2,
        },
        seedValidation: {
          valid: true,
          errors: [],
        },
      };
      const baseProps = {
        campusId: 'cit-u',
        isAdmin: true,
        busyAction: '',
        graphAudit: mockGraphAudit,
        campusForm: {
          name: 'CIT-University',
          code: 'CIT-U',
          address: 'N. Bacalso Avenue, Cebu City',
        },
        onCampusFormChange: () => {},
        policyForm: {
          dchDurationSec: '60',
          maxFlashHz: '2',
          allowPeerCheckIn: true,
          requireQrCheckIn: false,
          defaultAssemblyNodeId: 'ASM-QUAD',
        },
        onPolicyFormChange: () => {},
        assemblyNodes: [
          { id: 'ASM-QUAD', label: 'Main Quadrangle' },
        ],
        onSeedCitU: vi.fn(),
        onSaveCampus: () => {},
        onSavePolicy: () => {},
      };

      // Default (showDemoControls omitted / false): Seed button is hidden, readiness & forms remain visible
      const hiddenHtml = renderToStaticMarkup(
        createElement(CampusOverviewTab, baseProps),
      );
      expect(hiddenHtml).not.toContain('Seed CIT-U Sample Campus');
      expect(hiddenHtml).toContain('Campus Graph Readiness (cit-u)');
      expect(hiddenHtml).toContain('Room Reachability');
      expect(hiddenHtml).toContain('8 / 8');
      expect(hiddenHtml).toContain('Lift Exclusion Guard');
      expect(hiddenHtml).toContain('Schema &amp; QR Validation');
      expect(hiddenHtml).toContain('Save Campus Details');
      expect(hiddenHtml).toContain('Save Policy');

      // Empty-graph state with Demo Mode Controls off omits the Seed instruction
      const emptyHiddenHtml = renderToStaticMarkup(
        createElement(CampusOverviewTab, {
          ...baseProps,
          graphAudit: null,
          showDemoControls: false,
        }),
      );
      expect(emptyHiddenHtml).not.toContain('Seed CIT-U Sample Campus');
      expect(emptyHiddenHtml).toContain('Buildings &amp; Map Graph tabs');

      // Enabled (showDemoControls: true) for Admin/Coordinator: Seed button is revealed and wired
      const shownHtml = renderToStaticMarkup(
        createElement(CampusOverviewTab, {
          ...baseProps,
          showDemoControls: true,
        }),
      );
      expect(shownHtml).toContain('Seed CIT-U Sample Campus');
      expect(shownHtml).toContain('Room Reachability');
      expect(shownHtml).toContain('Lift Exclusion Guard');
      expect(shownHtml).toContain('Schema &amp; QR Validation');

      // Non-admin never sees Seed button even when Demo Mode Controls are enabled
      const nonAdminHtml = renderToStaticMarkup(
        createElement(CampusOverviewTab, {
          ...baseProps,
          isAdmin: false,
          showDemoControls: true,
        }),
      );
      expect(nonAdminHtml).not.toContain('Seed CIT-U Sample Campus');
    });

    it('populates Bldg as a select from configured buildings, renders floor plan in preview, and pre-fills FROM NODE after saving a new node', () => {
      const nextEdge = getNextEdgeFormAfterNodeSave(
        {
          id: 'old-edge',
          fromNodeId: 'GLE-201',
          toNodeId: 'GLE-202',
          weight: '10',
          isLift: false,
          isStair: false,
          isAccessible: true,
          isBlocked: false,
          bidirectional: true,
        },
        'GLE-202',
      );
      expect(nextEdge.id).toBe('');
      expect(nextEdge.fromNodeId).toBe('GLE-202');
      expect(nextEdge.toNodeId).toBe('');

      const editorsHtml = renderToStaticMarkup(
        createElement(CampusGraphEditors, {
          buildings: MULTI_BUILDING_DATA.buildings,
          mapNodes: MULTI_BUILDING_DATA.mapNodes,
          nodeForm: {
            id: '',
            label: '',
            type: NODE_TYPES.ROOM,
            buildingId: 'GLE',
            floor: '2',
            x: '200',
            y: '200',
            accessible: true,
            capacity: '',
          },
          onNodeFormChange: () => {},
          onSaveNode: () => {},
          edgeForm: nextEdge,
          onEdgeFormChange: () => {},
          onSaveEdge: () => {},
          busyAction: '',
        }),
      );

      // Bldg is a <select id="node-bldg"> populated from Buildings tab, not a free-text input
      expect(editorsHtml).toContain('<select id="node-bldg"');
      expect(editorsHtml).not.toContain('<input id="node-bldg"');
      expect(editorsHtml).toContain('<option value="NGE">NGE</option>');
      expect(editorsHtml).toContain(
        '<option value="GLE" selected="">GLE</option>',
      );
      // Newly saved node ID is pre-filled and selected in FROM NODE
      expect(editorsHtml).toContain('<select id="edge-from"');
      expect(editorsHtml).toContain(
        '<option value="GLE-202" selected="">GLE-202</option>',
      );

      // Fallback option when no buildings exist yet
      const noBuildingsHtml = renderToStaticMarkup(
        createElement(CampusGraphEditors, {
          buildings: [],
          mapNodes: [],
          nodeForm: {
            id: '',
            label: '',
            type: NODE_TYPES.ROOM,
            buildingId: '',
            floor: '1',
            x: '200',
            y: '200',
            accessible: true,
            capacity: '',
          },
          onNodeFormChange: () => {},
          onSaveNode: () => {},
          edgeForm: {
            id: '',
            fromNodeId: '',
            toNodeId: '',
            weight: '10',
            isLift: false,
            isStair: false,
            isAccessible: true,
            isBlocked: false,
            bidirectional: true,
          },
          onEdgeFormChange: () => {},
          onSaveEdge: () => {},
          busyAction: '',
        }),
      );
      expect(noBuildingsHtml).toContain('None (Add buildings in Tab 2)');

      // Map preview filters by building + floor and renders uploaded floor plan behind preview
      const previewHtml = renderToStaticMarkup(
        createElement(CampusGraphPreviewCard, {
          isAdmin: true,
          buildings: MULTI_BUILDING_DATA.buildings,
          mapNodes: MULTI_BUILDING_DATA.mapNodes,
          mapEdges: MULTI_BUILDING_DATA.mapEdges,
          floorPlans: MULTI_BUILDING_DATA.floorPlans,
          selectedBuilding: 'GLE',
          onSelectedBuildingChange: () => {},
          floors: [2, 1],
          selectedFloor: '2',
          onSelectedFloorChange: () => {},
          testStartNodeId: 'GLE-201',
          onTestStartNodeChange: () => {},
          testBlockedIds: [],
          onToggleTestBlocked: () => {},
          onClearTestBlocked: () => {},
          pickCoordsOnMap: true,
          onTogglePickCoords: () => {},
          onCanvasPickCoords: () => {},
          previewRoute: null,
        }),
      );

      expect(previewHtml).toContain('aria-label="Map building filter"');
      const previewSvgMatch = previewHtml.match(/<svg[\s\S]*<\/svg>/);
      expect(previewSvgMatch).not.toBeNull();
      const previewSvg = previewSvgMatch[0];
      expect(previewSvg).toContain('https://example.com/gle-f2.png');
      expect(previewSvg).toContain('GLE 201');
      expect(previewSvg).not.toContain('NGE 201');
    });

    it('renders single Building Code field, synced Floor Plans dropdowns, direct image upload with preview, and aspect-ratio scaling', () => {
      const scaled = computeScaledDimensions(2400, 1600, { maxWidth: 1200 });
      expect(scaled).toEqual({ width: 1200, height: 800 });

      const tabHtml = renderToStaticMarkup(
        createElement(CampusBuildingsTab, {
          isAdmin: true,
          busyAction: '',
          buildings: MULTI_BUILDING_DATA.buildings,
          floorPlans: MULTI_BUILDING_DATA.floorPlans,
          buildingForm: { code: 'RTL', name: 'RTL Building', floors: '1, 2, 3, 4' },
          onBuildingFormChange: () => {},
          onSaveBuilding: () => {},
          onEditBuilding: () => {},
          onDeleteBuilding: () => {},
          floorPlanForm: {
            id: 'gle-f2',
            buildingId: 'GLE',
            floor: '2',
            name: 'GLE Floor 2',
            imageUrl: 'data:image/webp;base64,MOCK_THUMB',
            width: '1200',
            height: '800',
          },
          onFloorPlanFormChange: () => {},
          onSelectFloorPlanBuilding: () => {},
          onSelectFloorPlanFloor: () => {},
          onEditFloorPlan: () => {},
          onSaveFloorPlan: () => {},
          onDeleteFloorPlan: () => {},
        }),
      );

      // Single Building Code field (no separate Building ID input)
      expect(tabHtml).toContain('Building Code');
      expect(tabHtml).toContain('id="bldg-code"');
      expect(tabHtml).not.toContain('id="bldg-id"');

      // Floor Plans panel uses synced dropdowns + direct image upload + thumbnail + Remove Image
      expect(tabHtml).toContain('<select id="fp-building"');
      expect(tabHtml).toContain('<select id="fp-floor"');
      expect(tabHtml).toContain('id="fp-file"');
      expect(tabHtml).toContain('accept="image/png,image/jpeg,image/webp,image/svg+xml"');
      expect(tabHtml).toContain('data:image/webp;base64,MOCK_THUMB');
      expect(tabHtml).toContain('Remove Image');
    });

    it('computes non-overlapping (x, y) coordinates grouped by node type for new nodes on the same floor', () => {
      const placed = [];
      const floorPlan = { width: 600, height: 500 };

      // Place 4 rooms, 2 corridors, 2 stairs, and 2 exits consecutively on RTL Floor 1
      const typesToPlace = [
        NODE_TYPES.ROOM,
        NODE_TYPES.ROOM,
        NODE_TYPES.ROOM,
        NODE_TYPES.ROOM,
        NODE_TYPES.CORRIDOR,
        NODE_TYPES.CORRIDOR,
        NODE_TYPES.STAIR,
        NODE_TYPES.STAIR,
        NODE_TYPES.EXIT,
        NODE_TYPES.EXIT,
      ];

      typesToPlace.forEach((type, idx) => {
        const pos = computeAutoNodePosition({
          mapNodes: placed,
          buildingId: 'RTL',
          floor: 1,
          type,
          floorPlan,
        });

        // Must not overlap any previously placed node on RTL Floor 1
        for (const existing of placed) {
          const dist = Math.hypot(pos.x - existing.x, pos.y - existing.y);
          expect(dist).toBeGreaterThanOrEqual(64);
        }

        placed.push({
          id: `RTL-1-${idx}`,
          buildingId: 'RTL',
          floor: 1,
          type,
          x: pos.x,
          y: pos.y,
        });
      });

      const firstRoom = placed[0];
      const firstCorridor = placed[4];
      const firstExit = placed[8];
      // Rooms sit above corridors, and corridors sit above exits
      expect(firstRoom.y).toBeLessThan(firstCorridor.y);
      expect(firstCorridor.y).toBeLessThan(firstExit.y);
    });

    it('supports Connect Nodes auto-weight & automatic stair/cross-floor flagging and removes EDGE ID from Edge Editor', () => {
      const room = { id: 'NGE-301', type: NODE_TYPES.ROOM, floor: 3, x: 120, y: 100 };
      const corr = { id: 'NGE-3F-CORR', type: NODE_TYPES.CORRIDOR, floor: 3, x: 260, y: 100 };
      const closeRoom = { id: 'NGE-302', type: NODE_TYPES.ROOM, floor: 3, x: 130, y: 100 };
      const stair3 = { id: 'NGE-STAIR-3F', type: NODE_TYPES.STAIR, floor: 3, x: 80, y: 180 };
      const exit1 = { id: 'NGE-EXIT-1', type: NODE_TYPES.EXIT, floor: 1, x: 80, y: 180 };

      // Same-floor room -> corridor: 140px / 10 = weight 14, accessible, not stair
      expect(computeAutoEdgeWeight(room, corr)).toBe(14);
      const flatPayload = buildAutoEdgePayload(room, corr);
      expect(flatPayload).toEqual({
        id: '',
        fromNodeId: 'NGE-301',
        toNodeId: 'NGE-3F-CORR',
        weight: 14,
        isLift: false,
        isStair: false,
        isAccessible: true,
        isBlocked: false,
        bidirectional: true,
      });

      // Very close nodes clamp to minimum weight 5
      expect(computeAutoEdgeWeight(room, closeRoom)).toBe(5);

      // Connecting a stairwell or cross-floor nodes automatically sets isStair: true & isAccessible: false
      const stairPayload = buildAutoEdgePayload(corr, stair3);
      expect(stairPayload.isStair).toBe(true);
      expect(stairPayload.isAccessible).toBe(false);

      const crossFloorPayload = buildAutoEdgePayload(stair3, exit1);
      expect(crossFloorPayload.isStair).toBe(true);
      expect(crossFloorPayload.isAccessible).toBe(false);
      expect(crossFloorPayload.weight).toBeGreaterThanOrEqual(5);

      // CampusGraphPreviewCard in Connect Nodes mode shows prompt and disables drag cursors
      const connectPreviewHtml = renderToStaticMarkup(
        createElement(CampusGraphPreviewCard, {
          isAdmin: true,
          buildings: MULTI_BUILDING_DATA.buildings,
          mapNodes: MULTI_BUILDING_DATA.mapNodes,
          mapEdges: MULTI_BUILDING_DATA.mapEdges,
          floorPlans: MULTI_BUILDING_DATA.floorPlans,
          selectedBuilding: 'GLE',
          onSelectedBuildingChange: () => {},
          floors: [2, 1],
          selectedFloor: '2',
          onSelectedFloorChange: () => {},
          testStartNodeId: '',
          onTestStartNodeChange: () => {},
          testBlockedIds: [],
          onToggleTestBlocked: () => {},
          onClearTestBlocked: () => {},
          pickCoordsOnMap: false,
          onTogglePickCoords: () => {},
          onCanvasPickCoords: () => {},
          connectMode: true,
          connectSourceNodeId: 'GLE-201',
          onToggleConnectMode: () => {},
          onConnectNodeClick: () => {},
          previewRoute: null,
        }),
      );

      expect(connectPreviewHtml).toContain('Exit Connect Nodes');
      expect(connectPreviewHtml).toContain(
        'Connecting from GLE-201 — click a target node to create an edge',
      );
      expect(connectPreviewHtml).not.toContain('All Buildings');
      expect(connectPreviewHtml).not.toContain('All Floors');
      expect(connectPreviewHtml).not.toMatch(
        /data-node-id="GLE-201"[^>]*class="cursor-grab"/,
      );

      // CampusGraphEditors removes EDGE ID input and lists all-floor building nodes with (F#)
      const gleEdgeOptions = getEdgeEditorNodesForBuilding(
        MULTI_BUILDING_DATA.mapNodes,
        'GLE',
      );
      expect(gleEdgeOptions.map((n) => n.id)).toContain('GLE-201');
      expect(gleEdgeOptions.map((n) => n.id)).toContain('GLE-EXIT-1');
      expect(gleEdgeOptions.map((n) => n.id)).not.toContain('NGE-201');

      const editorsHtml = renderToStaticMarkup(
        createElement(CampusGraphEditors, {
          buildings: MULTI_BUILDING_DATA.buildings,
          selectedBuilding: 'GLE',
          mapNodes: MULTI_BUILDING_DATA.mapNodes,
          nodeForm: {
            id: '',
            label: '',
            type: NODE_TYPES.ROOM,
            buildingId: 'GLE',
            floor: '2',
            x: '200',
            y: '200',
            accessible: true,
            capacity: '',
          },
          onNodeFormChange: () => {},
          onSaveNode: () => {},
          edgeForm: {
            id: '',
            fromNodeId: 'GLE-STAIR-A',
            toNodeId: 'GLE-EXIT-1',
            weight: '15',
            isLift: false,
            isStair: true,
            isAccessible: false,
            isBlocked: false,
            bidirectional: true,
          },
          onEdgeFormChange: () => {},
          onSaveEdge: () => {},
          busyAction: '',
        }),
      );
      expect(editorsHtml).not.toContain('id="edge-id"');
      expect(editorsHtml).toContain('GLE-STAIR-A (F2)');
      expect(editorsHtml).toContain('GLE-EXIT-1 (F1)');
    });

    it('defaults Campus Setup preview to single building + single floor and shows cross-floor stairwell badges', () => {
      const def = getDefaultPreviewSelection({
        buildings: MULTI_BUILDING_DATA.buildings,
        mapNodes: MULTI_BUILDING_DATA.mapNodes,
        floorPlans: MULTI_BUILDING_DATA.floorPlans,
      });
      expect(def).toEqual({ buildingId: 'NGE', floor: '1' });

      // On GLE Floor 2, GLE-STAIR-A connects via e3 to GLE-EXIT-1 (Floor 1) -> shows "→ F1" badge
      const gleF2Nodes = filterVisibleMapNodes(MULTI_BUILDING_DATA.mapNodes, {
        selectedBuilding: 'GLE',
        selectedFloor: '2',
      });
      const links = getCrossFloorLinksForVisibleNodes(
        gleF2Nodes,
        MULTI_BUILDING_DATA.mapNodes,
        MULTI_BUILDING_DATA.mapEdges,
      );
      expect(links.get('GLE-STAIR-A')).toEqual([1]);

      const svgHtml = renderToStaticMarkup(
        createElement(CampusMapSvg, {
          mapNodes: MULTI_BUILDING_DATA.mapNodes,
          mapEdges: MULTI_BUILDING_DATA.mapEdges,
          floorPlans: MULTI_BUILDING_DATA.floorPlans,
          selectedBuilding: 'GLE',
          selectedFloor: '2',
        }),
      );
      expect(svgHtml).toContain('data-cross-floor-badge="GLE-STAIR-A"');
      expect(svgHtml).toContain('→ F1');
    });

    it('filters Evacuation Route "Route Overview" SVG to render ONLY active path nodes and hides unrelated rooms across floors', () => {
      const crowdedNodes = [
        ...MULTI_BUILDING_DATA.mapNodes,
        { id: 'GLE-202', buildingId: 'GLE', floor: 2, label: 'GLE 202 Unrelated', type: NODE_TYPES.ROOM, x: 180, y: 120, accessible: true },
        { id: 'GLE-105', buildingId: 'GLE', floor: 1, label: 'GLE 105 Unrelated', type: NODE_TYPES.ROOM, x: 200, y: 300, accessible: true },
      ];
      const route = findEvacuationRoute({
        mapNodes: crowdedNodes,
        mapEdges: MULTI_BUILDING_DATA.mapEdges,
        startNodeId: 'GLE-201',
      });
      expect(route.reachable).toBe(true);
      expect(route.nodeIds).toEqual([
        'GLE-201',
        'GLE-COR-2',
        'GLE-STAIR-A',
        'GLE-EXIT-1',
        'ASM-QUAD',
      ]);

      const overviewNodes = filterVisibleMapNodes(crowdedNodes, {
        selectedBuilding: 'GLE',
        selectedFloor: 'route',
        route,
      });
      expect(overviewNodes.map((n) => n.id)).toEqual([
        'GLE-201',
        'GLE-COR-2',
        'GLE-STAIR-A',
        'GLE-EXIT-1',
        'ASM-QUAD',
      ]);

      const overviewHtml = renderToStaticMarkup(
        createElement(RouteMapCard, {
          mapNodes: crowdedNodes,
          mapEdges: MULTI_BUILDING_DATA.mapEdges,
          floorPlans: MULTI_BUILDING_DATA.floorPlans,
          floors: [2, 1],
          selectedBuilding: 'GLE',
          buildingLabel: 'GLE',
          selectedFloor: 'route',
          onSelectedFloorChange: () => {},
          route,
          startNodeId: 'GLE-201',
          selectedNodeId: 'GLE-201',
          blockedNodeIds: [],
          blockedEdgeIds: [],
          onSelectStartNode: () => {},
        }),
      );

      expect(overviewHtml).toContain('Route Overview');
      expect(overviewHtml).toContain('GLE 201');
      expect(overviewHtml).toContain('GLE South Exit');
      expect(overviewHtml).toContain('Main Quadrangle');
      // Unrelated rooms from Floor 2, Floor 1, and other buildings are completely hidden
      expect(overviewHtml).not.toContain('GLE 202 Unrelated');
      expect(overviewHtml).not.toContain('GLE 105 Unrelated');
      expect(overviewHtml).not.toContain('NGE 201');
    });

    it('renders node-type filter pills, highlights selected node incident edges + weights, and filters Map Nodes inventory by type', () => {
      const previewHtml = renderToStaticMarkup(
        createElement(CampusGraphPreviewCard, {
          isAdmin: true,
          buildings: MULTI_BUILDING_DATA.buildings,
          mapNodes: MULTI_BUILDING_DATA.mapNodes,
          mapEdges: MULTI_BUILDING_DATA.mapEdges,
          floorPlans: MULTI_BUILDING_DATA.floorPlans,
          selectedBuilding: 'GLE',
          onSelectedBuildingChange: () => {},
          floors: [2, 1],
          selectedFloor: '2',
          onSelectedFloorChange: () => {},
          activeNodeTypeFilter: 'room',
          onNodeTypeFilterChange: () => {},
          selectedNodeId: 'GLE-201',
          onSelectNode: () => {},
          onClearSelectedNode: () => {},
          testStartNodeId: '',
          onTestStartNodeChange: () => {},
          testBlockedIds: [],
          onToggleTestBlocked: () => {},
          onClearTestBlocked: () => {},
          pickCoordsOnMap: false,
          onTogglePickCoords: () => {},
          onCanvasPickCoords: () => {},
          previewRoute: null,
        }),
      );

      // Node type filter pills
      expect(previewHtml).toContain('aria-label="Filter map nodes by type"');
      expect(previewHtml).toContain('All Types');
      expect(previewHtml).toContain('Hallway');
      expect(previewHtml).toContain('Stairs');
      expect(previewHtml).toContain('Lift');

      // Selected node inspector & incident edge highlight with weight
      expect(previewHtml).toContain('aria-label="Selected map node details"');
      expect(previewHtml).toContain('Incident Edges (1):');
      expect(previewHtml).toContain('GLE-COR-2');
      expect(previewHtml).toContain('w:8');
      expect(previewHtml).toContain('data-incident-edge="true"');

      // Inventory table filters by node type and shows color-coded type badges
      const invHtml = renderToStaticMarkup(
        createElement(CampusGraphInventory, {
          isAdmin: true,
          mapNodes: MULTI_BUILDING_DATA.mapNodes,
          mapEdges: MULTI_BUILDING_DATA.mapEdges,
          selectedNodeId: 'GLE-201',
          activeNodeTypeFilter: 'stairs',
          onEditNode: () => {},
          onDeleteNode: () => {},
          onEditEdge: () => {},
          onDeleteEdge: () => {},
        }),
      );
      expect(invHtml).toContain('Map Nodes (2 of 10)');
      expect(invHtml).toContain('GLE-STAIR-A');
      expect(invHtml).toContain('NGE-STAIR-1');
      expect(invHtml).not.toContain('GLE-201</p>');
    });

    it('hides off-floor, off-route corridors by default in Blocked Exits / Hazard Rerouting and reveals them via Show all checkpoints', () => {
      const extendedNodes = [
        ...MULTI_BUILDING_DATA.mapNodes,
        { id: 'GLE-3F-CORR', buildingId: 'GLE', floor: 3, label: 'GLE 3F North Corridor', type: NODE_TYPES.CORRIDOR, x: 180, y: 80, accessible: true },
        { id: 'GLE-3F-STAIR-B', buildingId: 'GLE', floor: 3, label: 'GLE 3F Back Stair', type: NODE_TYPES.STAIR, x: 300, y: 80, accessible: false },
      ];
      const route = findEvacuationRoute({
        mapNodes: extendedNodes,
        mapEdges: MULTI_BUILDING_DATA.mapEdges,
        startNodeId: 'GLE-201',
      });
      const gleBlockables = getBlockableNodesForBuilding(extendedNodes, 'GLE');
      const commonProps = {
        campusId: 'cit-u',
        mapNodes: extendedNodes,
        assemblyNodes: extendedNodes.filter((n) => n.type === NODE_TYPES.ASSEMBLY),
        activeBuildingLabel: 'GLE',
        blockableNodes: gleBlockables,
        route,
        selectedFloor: '2',
        startNodeId: 'GLE-201',
        onStartNodeChange: () => {},
        targetNodeId: '',
        onTargetNodeChange: () => {},
        qrInput: '',
        onQrInputChange: () => {},
        onApplyQrLocation: () => {},
        qrFeedback: { type: '', text: '' },
        accessibleOnly: false,
        onAccessibleOnlyChange: () => {},
        blockedNodeIds: [],
        onToggleBlockedNode: () => {},
        onClearBlockedNodes: () => {},
      };

      // Default view: relevant checkpoints shown, off-floor off-route corridors hidden behind toggle
      const defaultHtml = renderToStaticMarkup(
        createElement(RouteControlsCard, commonProps),
      );
      expect(defaultHtml).toContain('Block GLE 2F Hallway');
      expect(defaultHtml).toContain('Block GLE West Stair');
      expect(defaultHtml).toContain('Block GLE South Exit');
      expect(defaultHtml).not.toContain('Block GLE 3F North Corridor');
      expect(defaultHtml).not.toContain('Block GLE 3F Back Stair');
      expect(defaultHtml).toContain('Show all checkpoints (+2)');
      expect(defaultHtml).toContain('min-h-12');

      // Expanded view: reveals off-floor checkpoints and updates toggle label
      const expandedHtml = renderToStaticMarkup(
        createElement(RouteControlsCard, {
          ...commonProps,
          initialShowAllCheckpoints: true,
        }),
      );
      expect(expandedHtml).toContain('Block GLE 3F North Corridor');
      expect(expandedHtml).toContain('Block GLE 3F Back Stair');
      expect(expandedHtml).toContain('Show relevant only');

      // Actively blocked off-floor corridor remains visible even when collapsed, with Clear blocked (1)
      const blockedOffFloorHtml = renderToStaticMarkup(
        createElement(RouteControlsCard, {
          ...commonProps,
          blockedNodeIds: ['GLE-3F-CORR'],
        }),
      );
      expect(blockedOffFloorHtml).toContain('BLOCKED: GLE 3F North Corridor');
      expect(blockedOffFloorHtml).toContain('Clear blocked (1)');
      expect(blockedOffFloorHtml).toContain('Show all checkpoints (+1)');
    });

    it('scopes Map Nodes & Map Edges inventory to Current Floor vs All Floors, filters by search and pills, and pins selected node & incident edges to top', () => {
      const richNodes = [
        ...MULTI_BUILDING_DATA.mapNodes,
        { id: 'GLE-LIFT-1', buildingId: 'GLE', floor: 2, label: 'GLE Main Lift', type: NODE_TYPES.LIFT, x: 260, y: 180, accessible: true },
      ];
      const richEdges = [
        ...MULTI_BUILDING_DATA.mapEdges,
        { id: 'e-gle-blocked', fromNodeId: 'GLE-201', toNodeId: 'GLE-STAIR-A', weight: 18, isLift: false, isStair: false, isAccessible: true, isBlocked: true, bidirectional: true },
        { id: 'e-gle-lift', fromNodeId: 'GLE-COR-2', toNodeId: 'GLE-LIFT-1', weight: 4, isLift: true, isStair: false, isAccessible: true, isBlocked: false, bidirectional: true },
      ];

      // Pure helpers: Current Floor (GLE F2) includes F2 nodes + edges touching F2 (including cross-floor e3), excludes F1-only e4
      const floor2Nodes = filterInventoryMapNodes(richNodes, {
        selectedBuilding: 'GLE',
        selectedFloor: '2',
        scope: 'floor',
        selectedNodeId: 'GLE-STAIR-A',
      });
      expect(floor2Nodes.filteredNodes[0].id).toBe('GLE-STAIR-A');
      expect(floor2Nodes.filteredNodes.map((n) => n.id)).not.toContain('GLE-EXIT-1');
      expect(floor2Nodes.filteredNodes.map((n) => n.id)).not.toContain('NGE-201');

      const floor2Edges = filterInventoryMapEdges(richEdges, richNodes, {
        selectedBuilding: 'GLE',
        selectedFloor: '2',
        scope: 'floor',
        selectedNodeId: 'GLE-STAIR-A',
      });
      // Incident edges of GLE-STAIR-A (e2, e3, e-gle-blocked) float to the top; F1-only e4 excluded
      expect(floor2Edges.filteredEdges.map((e) => e.id)).not.toContain('e4');
      expect(floor2Edges.filteredEdges.map((e) => e.id)).toContain('e3');
      expect(
        floor2Edges.filteredEdges
          .slice(0, 3)
          .every((e) => e.fromNodeId === 'GLE-STAIR-A' || e.toNodeId === 'GLE-STAIR-A'),
      ).toBe(true);

      // Edge status filters: cross-floor, blocked, lift
      expect(
        filterInventoryMapEdges(richEdges, richNodes, {
          selectedBuilding: 'GLE',
          selectedFloor: '2',
          scope: 'floor',
          edgeFilter: 'cross-floor',
        }).filteredEdges.map((e) => e.id),
      ).toEqual(['e3']);
      expect(
        filterInventoryMapEdges(richEdges, richNodes, {
          selectedBuilding: 'GLE',
          selectedFloor: '2',
          scope: 'floor',
          edgeFilter: 'blocked',
        }).filteredEdges.map((e) => e.id),
      ).toEqual(['e-gle-blocked']);
      expect(
        filterInventoryMapEdges(richEdges, richNodes, {
          selectedBuilding: 'GLE',
          selectedFloor: '2',
          scope: 'floor',
          edgeFilter: 'lift',
        }).filteredEdges.map((e) => e.id),
      ).toEqual(['e-gle-lift']);

      // Component render: Current Floor default scope, search inputs, min-h-12 pills, and pinned selected node
      const floorHtml = renderToStaticMarkup(
        createElement(CampusGraphInventory, {
          isAdmin: true,
          mapNodes: richNodes,
          mapEdges: richEdges,
          selectedBuilding: 'GLE',
          selectedFloor: '2',
          selectedNodeId: 'GLE-STAIR-A',
          onEditNode: () => {},
          onDeleteNode: () => {},
          onEditEdge: () => {},
          onDeleteEdge: () => {},
        }),
      );

      expect(floorHtml).toContain('grid-cols-1 xl:grid-cols-2');
      expect(floorHtml).not.toContain('<table');
      expect(floorHtml).not.toContain('overflow-x-auto');
      expect(floorHtml).toContain('min-h-12 px-3');
      expect(floorHtml).toContain('Current Floor (F2)');
      expect(floorHtml).toContain('All Floors');
      expect(floorHtml).toContain('id="inventory-node-search"');
      expect(floorHtml).toContain('id="inventory-edge-search"');
      expect(floorHtml).toContain('Cross-Floor');
      expect(floorHtml).toContain('Blocked');
      expect(floorHtml).toContain('Lift');
      expect(floorHtml).toContain('Pinned: GLE-STAIR-A');
      expect(floorHtml).toContain('CROSS-FLOOR');
      expect(floorHtml).toContain('GLE-STAIR-A');
      expect(floorHtml).not.toContain('data-inventory-node-id="GLE-EXIT-1"');
      expect(floorHtml).not.toContain('data-inventory-edge-id="e4"');
      // Selected node appears before other nodes in rendered DOM order
      expect(floorHtml.indexOf('data-inventory-node-id="GLE-STAIR-A"')).toBeLessThan(
        floorHtml.indexOf('data-inventory-node-id="GLE-201"'),
      );

      // Component render: All Floors + search queries
      const allFloorsSearchHtml = renderToStaticMarkup(
        createElement(CampusGraphInventory, {
          isAdmin: true,
          mapNodes: richNodes,
          mapEdges: richEdges,
          selectedBuilding: 'GLE',
          selectedFloor: '2',
          initialScope: 'all',
          initialNodeSearch: 'South Exit',
          initialEdgeSearch: 'ASM-QUAD',
          onEditNode: () => {},
          onDeleteNode: () => {},
          onEditEdge: () => {},
          onDeleteEdge: () => {},
        }),
      );
      expect(allFloorsSearchHtml).toContain('data-inventory-node-id="GLE-EXIT-1"');
      expect(allFloorsSearchHtml).not.toContain('data-inventory-node-id="GLE-201"');
      expect(allFloorsSearchHtml).toContain('data-inventory-edge-id="e4"');
      expect(allFloorsSearchHtml).not.toContain('data-inventory-edge-id="e1"');
    });
  });
});
