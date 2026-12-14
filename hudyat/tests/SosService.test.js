import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { Timestamp } from 'firebase/firestore';
import { describe, expect, it, vi } from 'vitest';

const { mockUseHudyatSession } = vi.hoisted(() => ({
  mockUseHudyatSession: vi.fn(),
}));

vi.mock('../src/routes/useHudyatSession.js', () => ({
  useHudyatSession: () => mockUseHudyatSession(),
}));

import AppShell from '../src/components/AppShell.jsx';
import { StudentLiveStateContext } from '../src/components/layout/ActiveDrillContext.js';
import SosSheet from '../src/components/SosSheet.jsx';
import ActiveSosLockBanner from '../src/components/student/ActiveSosLockBanner.jsx';
import CheckInCameraCard from '../src/components/student/CheckInCameraCard.jsx';
import CheckInManualSimulator from '../src/components/student/CheckInManualSimulator.jsx';
import DchConfirmationCard from '../src/components/student/DchConfirmationCard.jsx';
import EvacuationCheckInCard from '../src/components/student/EvacuationCheckInCard.jsx';
import { PreferencesContext } from '../src/context/preferencesStore.js';
import SosPage from '../src/pages/SosPage.jsx';
import { AuthContext } from '../src/routes/authContext.js';
import {
  resolveHeadcountDrillSelection,
} from '../src/services/HeadcountService.js';
import {
  SOS_FALLBACK_ZONES,
  SOS_PRESETS,
  acknowledgeSos,
  buildSosZoneOptions,
  createMemorySosStore,
  findUnresolvedSos,
  hasUnresolvedSos,
  resolveSos,
  resolveSosDrillSelection,
  sendSos,
  sortSosAlerts,
  subscribeStudentActiveSos,
  subscribeToSosAlerts,
} from '../src/services/SosService.js';
import { DRILL_PHASES, NODE_TYPES, ROLES } from '../src/types/models.js';

describe('SosService', () => {
  it('creates an SOS alert with valid preset and optional note data', async () => {
    const store = createMemorySosStore();
    const t0 = Timestamp.fromMillis(1_700_000_100_000);

    const sos = await sendSos(
      {
        drillId: 'drill-1',
        uid: 'stu-ben-lim',
        nodeId: 'stair-a',
        zoneLabel: 'Stairway A',
        message: SOS_PRESETS[0].label,
        note: 'Need wheelchair assistance',
      },
      {
        store,
        now: () => t0,
        generateId: () => 'sos-1',
      },
    );

    expect(sos).toMatchObject({
      id: 'sos-1',
      drillId: 'drill-1',
      uid: 'stu-ben-lim',
      nodeId: 'stair-a',
      zoneLabel: 'Stairway A',
      message: SOS_PRESETS[0].label,
      note: 'Need wheelchair assistance',
      status: 'active',
      createdAt: t0,
    });
    expect(store.getAll('drill-1')).toHaveLength(1);
  });

  it('rejects empty or whitespace-only SOS messages', async () => {
    const store = createMemorySosStore();

    await expect(
      sendSos(
        {
          drillId: 'drill-1',
          uid: 'stu-ben-lim',
          nodeId: 'stair-a',
          message: '   ',
        },
        { store },
      ),
    ).rejects.toThrow(/message/i);

    expect(store.getAll('drill-1')).toHaveLength(0);
  });

  it('acknowledges an SOS alert and records responder UID and timestamp', async () => {
    const store = createMemorySosStore();
    const createdTs = Timestamp.fromMillis(1_700_000_100_000);
    const ackTs = Timestamp.fromMillis(1_700_000_120_000);

    await sendSos(
      {
        drillId: 'drill-1',
        uid: 'stu-eva-go',
        nodeId: 'canteen',
        message: SOS_PRESETS[1].label,
      },
      {
        store,
        now: () => createdTs,
        generateId: () => 'sos-ack-1',
      },
    );

    await acknowledgeSos('drill-1', 'sos-ack-1', 'coord-1', {
      store,
      now: () => ackTs,
    });

    const [updated] = store.getAll('drill-1');
    expect(updated).toMatchObject({
      id: 'sos-ack-1',
      status: 'acknowledged',
      acknowledgedBy: 'coord-1',
      acknowledgedAt: ackTs,
    });
  });

  it('resolves an SOS alert and records resolver UID and timestamp', async () => {
    const store = createMemorySosStore();
    const createdTs = Timestamp.fromMillis(1_700_000_100_000);
    const resolvedTs = Timestamp.fromMillis(1_700_000_200_000);

    await sendSos(
      {
        drillId: 'drill-1',
        uid: 'stu-di-uy',
        nodeId: 'eng-402',
        message: SOS_PRESETS[2].label,
      },
      {
        store,
        now: () => createdTs,
        generateId: () => 'sos-res-1',
      },
    );

    await resolveSos('drill-1', 'sos-res-1', 'teacher-1', {
      store,
      now: () => resolvedTs,
    });

    const [updated] = store.getAll('drill-1');
    expect(updated).toMatchObject({
      id: 'sos-res-1',
      status: 'resolved',
      resolvedBy: 'teacher-1',
      resolvedAt: resolvedTs,
    });
  });

  it('orders active alerts before acknowledged and resolved alerts', async () => {
    const store = createMemorySosStore();
    const t1 = Timestamp.fromMillis(1_700_000_100_000);
    const t2 = Timestamp.fromMillis(1_700_000_150_000);
    const t3 = Timestamp.fromMillis(1_700_000_200_000);

    await sendSos(
      {
        drillId: 'drill-1',
        uid: 's1',
        nodeId: 'canteen',
        message: SOS_PRESETS[0].label,
      },
      { store, now: () => t1, generateId: () => 'sos-resolved' },
    );
    await resolveSos('drill-1', 'sos-resolved', 'coord-1', { store });

    await sendSos(
      {
        drillId: 'drill-1',
        uid: 's2',
        nodeId: 'stair-a',
        message: SOS_PRESETS[1].label,
      },
      { store, now: () => t2, generateId: () => 'sos-ack' },
    );
    await acknowledgeSos('drill-1', 'sos-ack', 'coord-1', { store });

    await sendSos(
      {
        drillId: 'drill-1',
        uid: 's3',
        nodeId: 'eng-401',
        message: SOS_PRESETS[2].label,
      },
      { store, now: () => t3, generateId: () => 'sos-active' },
    );

    let received = [];
    const unsub = subscribeToSosAlerts(
      'drill-1',
      (alerts) => {
        received = alerts;
      },
      { store },
    );

    expect(received.map((a) => a.id)).toEqual([
      'sos-active',
      'sos-ack',
      'sos-resolved',
    ]);
    expect(sortSosAlerts(received).map((a) => a.status)).toEqual([
      'active',
      'acknowledged',
      'resolved',
    ]);

    unsub();
  });

  it('auto-resolves the real active drill ID matching HeadcountBoard, honors ?drillId=, and never falls back to "active-drill"', async () => {
    const liveDrill = {
      id: 'drill-1796749394074',
      campusId: 'cit-u',
      phase: DRILL_PHASES.DCH,
      title: 'Live Campus Earthquake Drill',
    };

    // 1. Live active drill discovered -> SosPage and HeadcountBoard resolve the exact same ID
    const sosSelection = resolveSosDrillSelection({
      activeDrill: liveDrill,
      campusActiveDrillId: null,
      useDemoMode: false,
    });
    const headcountSelection = resolveHeadcountDrillSelection({
      activeDrill: liveDrill,
      campusActiveDrillId: null,
    });
    expect(sosSelection.effectiveDrillId).toBe('drill-1796749394074');
    expect(sosSelection.effectiveDrillId).toBe(headcountSelection.effectiveDrillId);
    expect(sosSelection.effectiveDrillId).not.toBe('active-drill');
    expect(sosSelection.hasActiveDrill).toBe(true);

    // 2. Explicit ?drillId= query param takes priority over auto-discovered drill
    const querySelection = resolveSosDrillSelection({
      queryDrillId: 'drill-explicit-99',
      activeDrill: liveDrill,
      useDemoMode: false,
    });
    expect(querySelection.effectiveDrillId).toBe('drill-explicit-99');
    expect(querySelection.source).toBe('query');

    // 3. When no active drill exists, never falls back to 'active-drill'
    const noDrillSelection = resolveSosDrillSelection({
      activeDrill: null,
      campusActiveDrillId: null,
      useDemoMode: false,
    });
    expect(noDrillSelection.effectiveDrillId).toBe('');
    expect(noDrillSelection.hasActiveDrill).toBe(false);

    // 4. SOS written under resolved real drill ID is received immediately by HeadcountBoard subscriber
    const store = createMemorySosStore();
    const headcountReceived = [];
    const unsub = subscribeToSosAlerts(
      headcountSelection.effectiveDrillId,
      (alerts) => headcountReceived.push(alerts),
      { store },
    );

    await sendSos(
      {
        drillId: sosSelection.effectiveDrillId,
        uid: 'stu-real-1',
        nodeId: 'NGE-301',
        zoneLabel: 'NGE 301',
        message: SOS_PRESETS[0].label,
      },
      { store, generateId: () => 'sos-sync-1' },
    );

    expect(headcountReceived.at(-1)).toHaveLength(1);
    expect(headcountReceived.at(-1)[0].drillId).toBe('drill-1796749394074');
    expect(store.getAll('active-drill')).toHaveLength(0);
    unsub();
  });

  it('hides raw Drill ID and Student UID inputs in normal student view and shows No Active Drill notice when no drill is active', () => {
    const studentUser = {
      uid: 'stu-live-01',
      displayName: 'Maria Santos',
      email: 'maria@cit.edu',
      role: ROLES.STUDENT,
      campusId: 'cit-u',
    };

    mockUseHudyatSession.mockReturnValue({
      authUser: studentUser,
      activeDrillId: null,
      firebaseReady: true,
    });

    const noDrillHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/student/sos'] },
        createElement(
          PreferencesContext.Provider,
          {
            value: {
              sidebarCollapsed: false,
              showDemoControls: false,
              toggleSidebarCollapsed: () => {},
              setSidebarCollapsed: () => {},
              setShowDemoControls: () => {},
            },
          },
          createElement(
            AuthContext.Provider,
            { value: { user: studentUser, loading: false, logout: async () => {} } },
            createElement(SosPage),
          ),
        ),
      ),
    );

    expect(noDrillHtml).toContain('No Active Drill');
    expect(noDrillHtml).not.toContain('SEND SOS');
    expect(noDrillHtml).not.toContain('Live Firestore context');
    expect(noDrillHtml).not.toContain('placeholder="active-drill"');
    expect(noDrillHtml).not.toContain('<span>Student UID</span>');

    // When campus has an active drill ID, SosSheet renders cleanly without raw ID inputs
    mockUseHudyatSession.mockReturnValue({
      authUser: studentUser,
      activeDrillId: 'drill-1796749394074',
      firebaseReady: true,
    });

    const activeDrillHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/student/sos'] },
        createElement(
          PreferencesContext.Provider,
          {
            value: {
              sidebarCollapsed: false,
              showDemoControls: false,
              toggleSidebarCollapsed: () => {},
              setSidebarCollapsed: () => {},
              setShowDemoControls: () => {},
            },
          },
          createElement(
            AuthContext.Provider,
            { value: { user: studentUser, loading: false, logout: async () => {} } },
            createElement(SosPage),
          ),
        ),
      ),
    );

    expect(activeDrillHtml).toContain('SEND SOS');
    expect(activeDrillHtml).toContain('Sending as: Maria Santos');
    expect(activeDrillHtml).not.toContain('Live Firestore context');
    expect(activeDrillHtml).not.toContain('<span>Drill ID</span>');
    expect(activeDrillHtml).not.toContain('<span>Student UID</span>');
  });

  it('builds dynamic SOS zone options from campus mapNodes (excluding assembly/lifts) with deduplicated general fallbacks', () => {
    const campusNodes = [
      { id: 'ASM-QUAD', buildingId: null, floor: 1, label: 'Main Quadrangle', type: NODE_TYPES.ASSEMBLY },
      { id: 'NGE-LIFT-1', buildingId: 'NGE', floor: 2, label: 'NGE Elevator', type: NODE_TYPES.LIFT },
      { id: 'NGE-STAIR-A', buildingId: 'NGE', floor: 3, label: 'NGE North Stair', type: NODE_TYPES.STAIR },
      { id: 'NGE-COR-3', buildingId: 'NGE', floor: 3, label: 'NGE 3F Corridor', type: NODE_TYPES.CORRIDOR },
      { id: 'NGE-301', buildingId: 'NGE', floor: 3, label: 'NGE 301', type: NODE_TYPES.ROOM },
      { id: 'RTL-402', buildingId: 'RTL', floor: 4, label: 'RTL 402', type: NODE_TYPES.ROOM },
      { id: 'GLE-LIB', buildingId: 'GLE', floor: 1, label: 'Library', type: NODE_TYPES.COMMON },
    ];

    const options = buildSosZoneOptions(campusNodes);

    // Excludes assembly & lift nodes
    expect(options.some((z) => z.nodeId === 'ASM-QUAD')).toBe(false);
    expect(options.some((z) => z.nodeId === 'NGE-LIFT-1')).toBe(false);

    // Rooms sorted first with building & floor labels, followed by corridor, stair, common
    expect(options.slice(0, 5)).toEqual([
      { nodeId: 'NGE-301', label: 'NGE 301 (NGE · F3)' },
      { nodeId: 'RTL-402', label: 'RTL 402 (RTL · F4)' },
      { nodeId: 'NGE-COR-3', label: 'NGE 3F Corridor (NGE · F3)' },
      { nodeId: 'NGE-STAIR-A', label: 'NGE North Stair (NGE · F3)' },
      { nodeId: 'GLE-LIB', label: 'Library (GLE · F1)' },
    ]);

    // General fallbacks appended at bottom, deduplicating Library already in mapNodes
    const tail = options.slice(5);
    expect(tail).toEqual([
      SOS_FALLBACK_ZONES[0], // Restroom
      SOS_FALLBACK_ZONES[1], // Canteen
      SOS_FALLBACK_ZONES[3], // Hallway / Other
    ]);

    // SosSheet renders the dynamic zone dropdown cleanly without legacy hardcoded ENG 401
    const sheetHtml = renderToStaticMarkup(
      createElement(SosSheet, {
        drillId: 'drill-1796749394074',
        studentUid: 'stu-1',
        studentName: 'Maria Santos',
        zoneOptions: options,
      }),
    );
    expect(sheetHtml).toContain('NGE 301 (NGE · F3)');
    expect(sheetHtml).toContain('RTL 402 (RTL · F4)');
    expect(sheetHtml).toContain('Hallway / Other');
    expect(sheetHtml).not.toContain('ENG 401 (Room)');
  });

  it('locks StepScreen and CheckInScreen safety confirmation while an open/active or acknowledged SOS exists and unlocks live on resolve', async () => {
    expect(hasUnresolvedSos([])).toBe(false);
    expect(hasUnresolvedSos([{ id: 's1', status: 'open' }])).toBe(true);
    expect(hasUnresolvedSos([{ id: 's1', status: 'active' }])).toBe(true);
    expect(hasUnresolvedSos([{ id: 's1', status: 'acknowledged' }])).toBe(true);
    expect(hasUnresolvedSos([{ id: 's1', status: 'resolved' }])).toBe(false);
    expect(
      findUnresolvedSos([
        { id: 's-res', status: 'resolved' },
        { id: 's-ack', status: 'acknowledged' },
      ])?.id,
    ).toBe('s-ack');

    const store = createMemorySosStore();
    const states = [];
    const unsub = subscribeStudentActiveSos(
      'drill-1796749394074',
      'stu-locked-1',
      (next) => states.push(next),
      { store },
    );

    // Initially no unresolved SOS
    expect(states.at(-1).hasUnresolved).toBe(false);
    expect(states.at(-1).activeSos).toBeNull();

    // Another student's SOS must NOT lock this student
    await sendSos(
      {
        drillId: 'drill-1796749394074',
        uid: 'stu-other',
        nodeId: 'NGE-302',
        zoneLabel: 'NGE 302',
        message: SOS_PRESETS[0].label,
      },
      { store, generateId: () => 'sos-other' },
    );
    expect(states.at(-1).hasUnresolved).toBe(false);

    // Current student sends SOS -> immediately locked (open/active)
    await sendSos(
      {
        drillId: 'drill-1796749394074',
        uid: 'stu-locked-1',
        nodeId: 'NGE-301',
        zoneLabel: 'NGE 301',
        message: SOS_PRESETS[1].label,
      },
      { store, generateId: () => 'sos-student-1' },
    );
    expect(states.at(-1).hasUnresolved).toBe(true);
    expect(states.at(-1).activeSos?.id).toBe('sos-student-1');

    // Banner & disabled confirmation controls while active/open
    const openBannerHtml = renderToStaticMarkup(
      createElement(ActiveSosLockBanner, { activeSos: states.at(-1).activeSos }),
    );
    expect(openBannerHtml).toContain(
      'Active SOS Pending — Safety confirmation is paused until a coordinator or marshal resolves your SOS alert.',
    );
    expect(openBannerHtml).toContain('SOS: Open');
    expect(openBannerHtml).toContain('Trapped / Cannot exit');

    const lockedDchHtml = renderToStaticMarkup(
      createElement(DchConfirmationCard, {
        note: '',
        onNoteChange: () => {},
        submitting: false,
        saved: null,
        sosLocked: states.at(-1).hasUnresolved,
        onConfirm: () => {},
      }),
    );
    expect(lockedDchHtml).toContain('disabled=""');
    expect(lockedDchHtml).toContain('Confirmation Paused (Active SOS Pending)');

    const lockedEvacHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(EvacuationCheckInCard, {
          expectedCampusId: 'cit-u',
          hintCode: 'ASM-QUAD',
          showManualFallback: false,
          onToggleManualFallback: () => {},
          manualCodeInput: '',
          onManualCodeChange: () => {},
          onQrDecoded: () => {},
          onVerifyManualCode: () => {},
          verifiedScan: {
            nodeId: 'ASM-QUAD',
            campusId: 'cit-u',
            qrCode: 'HUDYAT|cit-u|assembly|ASM-QUAD',
            method: 'qr',
          },
          onResetScan: () => {},
          scanError: '',
          note: '',
          onNoteChange: () => {},
          submitting: false,
          sosLocked: states.at(-1).hasUnresolved,
          confirmSectionRef: null,
          assistedCheckInPath: '/student/assisted-check-in',
          onSubmit: () => {},
        }),
      ),
    );
    expect(lockedEvacHtml).toMatch(
      /<button[^>]*type="submit"[^>]*disabled=""[^>]*>Check-In Paused \(Active SOS Pending\)<\/button>/,
    );

    const lockedCameraHtml = renderToStaticMarkup(
      createElement(CheckInCameraCard, {
        readerElementId: 'qr-reader',
        isScanning: false,
        cameraError: null,
        disabled: states.at(-1).hasUnresolved,
        onStartCamera: () => {},
        onStopCamera: () => {},
      }),
    );
    expect(lockedCameraHtml).toContain('disabled=""');
    expect(lockedCameraHtml).toContain('Check-In Paused (Active SOS)');

    const lockedManualHtml = renderToStaticMarkup(
      createElement(CheckInManualSimulator, {
        manualQrInput: '',
        onManualQrChange: () => {},
        onSubmitQr: () => {},
        disabled: states.at(-1).hasUnresolved,
        useDemoMode: false,
        onSimulateQr: () => {},
        onResetDemo: () => {},
      }),
    );
    expect(lockedManualHtml).toMatch(
      /<button[^>]*type="submit"[^>]*disabled=""[^>]*>Submit QR<\/button>/,
    );

    // Coordinator acknowledges SOS -> STILL locked until resolved
    await acknowledgeSos('drill-1796749394074', 'sos-student-1', 'coord-1', {
      store,
    });
    expect(states.at(-1).hasUnresolved).toBe(true);
    expect(states.at(-1).activeSos?.status).toBe('acknowledged');
    const ackBannerHtml = renderToStaticMarkup(
      createElement(ActiveSosLockBanner, { activeSos: states.at(-1).activeSos }),
    );
    expect(ackBannerHtml).toContain('SOS: Acknowledged');
    expect(ackBannerHtml).toContain(
      'Help is on the way — Your SOS has been acknowledged by a coordinator/marshal.',
    );

    // Persistent top-of-shell banner in AppShell immediately shows SOS acknowledgement on any student tab
    const studentUser = {
      uid: 'stu-locked-1',
      displayName: 'Maria Santos',
      email: 'maria@cit.edu',
      role: ROLES.STUDENT,
      campusId: 'cit-u',
    };
    const shellAckHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/student/route'] },
        createElement(
          PreferencesContext.Provider,
          {
            value: {
              sidebarCollapsed: false,
              showDemoControls: false,
              toggleSidebarCollapsed: () => {},
              setSidebarCollapsed: () => {},
              setShowDemoControls: () => {},
            },
          },
          createElement(
            AuthContext.Provider,
            { value: { user: studentUser, loading: false, logout: async () => {} } },
            createElement(
              StudentLiveStateContext.Provider,
              {
                value: {
                  activeDrill: { id: 'drill-1796749394074', phase: DRILL_PHASES.EVACUATE },
                  justEndedDrill: null,
                  activeSos: states.at(-1).activeSos,
                  dismissJustEnded: () => {},
                },
              },
              createElement(AppShell, { title: 'Evacuation Route' }, 'Map Content'),
            ),
          ),
        ),
      ),
    );
    expect(shellAckHtml).toContain(
      'Help is on the way — Your SOS has been acknowledged by a coordinator/marshal.',
    );
    expect(shellAckHtml).toContain('View SOS Status');

    // Coordinator resolves SOS -> lock lifts automatically without page reload
    await resolveSos('drill-1796749394074', 'sos-student-1', 'coord-1', {
      store,
    });
    expect(states.at(-1).hasUnresolved).toBe(false);
    expect(states.at(-1).activeSos).toBeNull();

    expect(
      renderToStaticMarkup(
        createElement(ActiveSosLockBanner, { activeSos: states.at(-1).activeSos }),
      ),
    ).toBe('');

    const unlockedDchHtml = renderToStaticMarkup(
      createElement(DchConfirmationCard, {
        note: '',
        onNoteChange: () => {},
        submitting: false,
        saved: null,
        sosLocked: states.at(-1).hasUnresolved,
        onConfirm: () => {},
      }),
    );
    expect(unlockedDchHtml).not.toContain('disabled=""');
    expect(unlockedDchHtml).toContain('Confirm Drop, Cover &amp; Hold');

    const unlockedEvacHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(EvacuationCheckInCard, {
          expectedCampusId: 'cit-u',
          hintCode: 'ASM-QUAD',
          showManualFallback: false,
          onToggleManualFallback: () => {},
          manualCodeInput: '',
          onManualCodeChange: () => {},
          onQrDecoded: () => {},
          onVerifyManualCode: () => {},
          verifiedScan: {
            nodeId: 'ASM-QUAD',
            campusId: 'cit-u',
            qrCode: 'HUDYAT|cit-u|assembly|ASM-QUAD',
            method: 'qr',
          },
          onResetScan: () => {},
          scanError: '',
          note: '',
          onNoteChange: () => {},
          submitting: false,
          sosLocked: states.at(-1).hasUnresolved,
          confirmSectionRef: null,
          assistedCheckInPath: '/student/assisted-check-in',
          onSubmit: () => {},
        }),
      ),
    );
    expect(unlockedEvacHtml).toContain('Confirm Safe Arrival at Assembly');
    expect(unlockedEvacHtml).not.toMatch(
      /<button[^>]*type="submit"[^>]*disabled[^>]*>Confirm Safe Arrival at Assembly<\/button>/,
    );

    unsub();
  });
});
