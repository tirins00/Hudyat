import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/firebase/config.js', () => ({ auth: {}, db: {} }));

import DrillPhaseTracker from '../src/components/coordinator/DrillPhaseTracker.jsx';
import { StudentLiveStateContext } from '../src/components/layout/ActiveDrillContext.js';
import AlertPhaseCard from '../src/components/student/AlertPhaseCard.jsx';
import CheckInArrivalBanner from '../src/components/student/CheckInArrivalBanner.jsx';
import DchConfirmationCard from '../src/components/student/DchConfirmationCard.jsx';
import EvacuationCheckInCard from '../src/components/student/EvacuationCheckInCard.jsx';
import StepSavedBanner from '../src/components/student/StepSavedBanner.jsx';
import { PreferencesContext } from '../src/context/preferencesStore.js';
import AlertScreen from '../src/pages/AlertScreen.jsx';
import StepScreen from '../src/pages/StepScreen.jsx';
import { AuthContext } from '../src/routes/authContext.js';
import { resolveStudentDrillDisplayState } from '../src/services/AlertCoordinator.js';
import { DRILL_PHASE_ORDER } from '../src/services/DrillService.js';
import { DRILL_PHASES, RESPONSE_STATUSES, ROLES } from '../src/types/models.js';

const PHASE_LABELS = Object.freeze({
  [DRILL_PHASES.DCH]: 'Drop, Cover & Hold',
  [DRILL_PHASES.EVACUATE]: 'Evacuate',
  [DRILL_PHASES.ENDED]: 'Ended',
});

describe('UI polish fixes', () => {
  describe('DrillPhaseTracker ended phase state', () => {
    it('marks step 3 (Ended) as concluded/Done rather than Active when drill.phase is ended', () => {
      const endedIdx = DRILL_PHASE_ORDER.indexOf(DRILL_PHASES.ENDED);
      const html = renderToStaticMarkup(
        createElement(DrillPhaseTracker, {
          phaseOrder: DRILL_PHASE_ORDER,
          currentIdx: endedIdx,
          phaseLabels: PHASE_LABELS,
        }),
      );

      expect(html).toContain('Drill Concluded');
      expect(html).toContain('Completed');
      expect(html).toContain('Done');
      expect(html).not.toContain('Current Phase');
      expect(html).not.toContain('>Active<');
      expect(html).not.toContain('hudyat-alert-pulse');
      // All 3 phases have completed/safe badge styling
      expect(html.match(/hudyat-badge-safe/g)).toHaveLength(3);
    });

    it('keeps live phases (dch / evacuate) marked as Current Phase and Active', () => {
      const evacIdx = DRILL_PHASE_ORDER.indexOf(DRILL_PHASES.EVACUATE);
      const html = renderToStaticMarkup(
        createElement(DrillPhaseTracker, {
          phaseOrder: DRILL_PHASE_ORDER,
          currentIdx: evacIdx,
          phaseLabels: PHASE_LABELS,
        }),
      );

      expect(html).toContain('Current Phase');
      expect(html).toContain('>Active<');
      expect(html).toContain('Completed');
      expect(html).toContain('Pending');
      expect(html).not.toContain('Drill Concluded');
    });
  });

  describe('EvacuationCheckInCard numbered safety steps without checkboxes', () => {
    it('renders numbered safety instructions (1, 2, 3) with zero checkbox inputs and enabled arrival confirmation once scanned', () => {
      const html = renderToStaticMarkup(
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
            confirmSectionRef: null,
            assistedCheckInPath: '/student/assisted-check-in',
            onSubmit: () => {},
          }),
        ),
      );

      expect(html).toContain('2. Evacuation Safety Steps');
      expect(html).toContain('<ol');
      expect(html).toContain('Completed Drop, Cover, and Hold On during shaking');
      expect(html).toContain('Evacuated using stairs only (no elevators)');
      expect(html).toContain(
        'Arrived at designated Assembly Area and verified code',
      );
      expect(html).not.toContain('type="checkbox"');
      expect(html).toContain('Confirm Safe Arrival at Assembly');
      // Submit button is not disabled when verifiedScan is present
      expect(html).not.toMatch(
        /<button[^>]*type="submit"[^>]*disabled[^>]*>Confirm Safe Arrival at Assembly<\/button>/,
      );
    });
  });

  describe('AlertPhaseCard uncluttered alert cues card', () => {
    it('keeps Stop Alert / Silence, Mute Sound, and inline audio unlock prompt without technical status subtext', () => {
      const html = renderToStaticMarkup(
        createElement(AlertPhaseCard, {
          drill: { id: 'd-clean', title: 'Campus Drill', campusId: 'cit-u' },
          phase: DRILL_PHASES.DCH,
          isLive: true,
          copy: {
            badge: 'DROP • COVER • HOLD ON',
            badgeStatus: 'dch',
            cardTone: 'warning',
            title: 'EARTHQUAKE DRILL ALERT',
            instructions: 'Drop, cover, and hold on.',
          },
          soundMuted: false,
          alertActive: true,
          awaitingAudioUnlock: true,
          audioSupported: true,
          vibrationSupported: false,
          onToggleSoundMute: () => {},
          onStopOrReplayAlert: () => {},
          onEnableAudio: () => {},
        }),
      );

      expect(html).toContain('Stop Alert / Silence');
      expect(html).toContain('Mute Sound');
      expect(html).toContain('Tap to enable alert sound');
      expect(html).not.toContain('Repeating pulse-pause alert active');
      expect(html).not.toContain('Haptic / Vibration:');
      expect(html).not.toContain('Not supported on this device');
      expect(html).not.toContain('Sound:');
    });
  });

  describe('Step 1 & Step 2 high-contrast green Success Confirmation states (Bug #8)', () => {
    it('renders green Success Confirmation cards & banners with checkmark, timestamp, and zone/method for both Step 1 and Step 2', () => {
      const confirmedAt = new Date('2026-12-14T09:15:30+08:00');

      const step1Saved = {
        phase: DRILL_PHASES.DCH,
        status: RESPONSE_STATUSES.DCH_ACKNOWLEDGED,
        method: 'one_tap',
        note: 'Under desk in NGE-301',
        updatedAt: confirmedAt,
      };
      const dchConfirmedHtml = renderToStaticMarkup(
        createElement(DchConfirmationCard, {
          note: '',
          onNoteChange: () => {},
          submitting: false,
          saved: step1Saved,
          onConfirm: () => {},
        }),
      );
      expect(dchConfirmedHtml).toContain('bg-[#F0FDF4]');
      expect(dchConfirmedHtml).toContain('Drop, Cover &amp; Hold Confirmed');
      expect(dchConfirmedHtml).toContain('Step 1 Confirmed');
      expect(dchConfirmedHtml).toContain('Confirmed at');
      expect(dchConfirmedHtml).toContain('1-Tap Confirmation');
      expect(dchConfirmedHtml).toContain('Under desk in NGE-301');
      expect(dchConfirmedHtml).not.toContain('1-Tap Safety Confirmation');

      const step1BannerHtml = renderToStaticMarkup(
        createElement(StepSavedBanner, { saved: step1Saved }),
      );
      expect(step1BannerHtml).toContain('Step 1 Confirmed — Drop, Cover &amp; Hold');
      expect(step1BannerHtml).toContain('STEP 1 CONFIRMED');
      expect(step1BannerHtml).toContain('1-Tap Confirmation');

      const step2Saved = {
        phase: DRILL_PHASES.EVACUATE,
        status: RESPONSE_STATUSES.ARRIVED,
        nodeId: 'ASM-QUAD',
        qrCode: 'HUDYAT|cit-u|assembly|ASM-QUAD',
        verifiedQr: true,
        method: 'qr',
        updatedAt: confirmedAt,
      };
      const evacConfirmedHtml = renderToStaticMarkup(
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
            verifiedScan: null,
            onResetScan: () => {},
            scanError: '',
            note: '',
            onNoteChange: () => {},
            submitting: false,
            saved: step2Saved,
            confirmSectionRef: null,
            assistedCheckInPath: '/student/assisted-check-in',
            onSubmit: () => {},
          }),
        ),
      );
      expect(evacConfirmedHtml).toContain('bg-[#F0FDF4]');
      expect(evacConfirmedHtml).toContain('Safe Arrival Confirmed');
      expect(evacConfirmedHtml).toContain('ASM-QUAD');
      expect(evacConfirmedHtml).toContain('Assembly QR Scan');
      expect(evacConfirmedHtml).toContain('Confirmed at');
      expect(evacConfirmedHtml).not.toContain('1. Scan Official Assembly Area QR Code');

      const arrivalBannerHtml = renderToStaticMarkup(
        createElement(CheckInArrivalBanner, {
          nodeLabel: 'Quadrangle Assembly',
          arrivalTime: '09:16',
          method: 'qr',
        }),
      );
      expect(arrivalBannerHtml).toContain('ARRIVED - Quadrangle Assembly - 09:16');
      expect(arrivalBannerHtml).toContain('Assembly QR Scan');
    });
  });

  describe('Neutral Standby vs. live All Clear transition (Bug #9)', () => {
    it('separates historical ended drills (standby) from a drill that just ended during the active session (just_ended)', () => {
      const historicalEnded = [
        { id: 'drill-old', campusId: 'cit-u', phase: DRILL_PHASES.ENDED, title: 'Last Week Drill' },
      ];

      // Opening app with only past ended drills -> Standby (NOT Drill Ended)
      expect(
        resolveStudentDrillDisplayState({
          drills: historicalEnded,
          campusId: 'cit-u',
          hadActiveDrillIdInSession: null,
        }),
      ).toEqual({
        mode: 'standby',
        drill: null,
        phase: null,
      });

      // Active drill running -> active
      const liveDrills = [
        { id: 'drill-live', campusId: 'cit-u', phase: DRILL_PHASES.EVACUATE, title: 'Live Drill' },
      ];
      expect(
        resolveStudentDrillDisplayState({
          drills: liveDrills,
          campusId: 'cit-u',
          hadActiveDrillIdInSession: 'drill-live',
        }),
      ).toEqual({
        mode: 'active',
        drill: liveDrills[0],
        phase: DRILL_PHASES.EVACUATE,
      });

      // Same session's active drill transitions to ENDED -> just_ended (All Clear)
      const transitionedDrills = [
        { id: 'drill-live', campusId: 'cit-u', phase: DRILL_PHASES.ENDED, title: 'Live Drill' },
      ];
      expect(
        resolveStudentDrillDisplayState({
          drills: transitionedDrills,
          campusId: 'cit-u',
          hadActiveDrillIdInSession: 'drill-live',
        }),
      ).toEqual({
        mode: 'just_ended',
        drill: transitionedDrills[0],
        phase: DRILL_PHASES.ENDED,
      });
    });

    it('renders calm neutral Standby on StepScreen & AlertScreen when no drill is active, and All Clear when a session drill just ended', () => {
      const student = {
        uid: 'stu-1',
        displayName: 'Ana Cruz',
        email: 'ana@cit.edu',
        role: ROLES.STUDENT,
        campusId: 'cit-u',
      };
      const prefs = {
        sidebarCollapsed: false,
        showDemoControls: false,
        toggleSidebarCollapsed: () => {},
        setSidebarCollapsed: () => {},
        setShowDemoControls: () => {},
      };
      const stubDrillService = {
        subscribeToDrills: () => () => {},
        getUserResponse: async () => null,
      };

      const renderStudentPage = (route, liveState, element) =>
        renderToStaticMarkup(
          createElement(
            MemoryRouter,
            { initialEntries: [route] },
            createElement(
              PreferencesContext.Provider,
              { value: prefs },
              createElement(
                AuthContext.Provider,
                { value: { user: student, loading: false, logout: async () => {} } },
                createElement(
                  StudentLiveStateContext.Provider,
                  { value: liveState },
                  element,
                ),
              ),
            ),
          ),
        );

      // Neutral Standby on StepScreen
      const standbyStepHtml = renderStudentPage(
        '/student/step',
        { activeDrill: null, justEndedDrill: null, activeSos: null, dismissJustEnded: () => {} },
        createElement(StepScreen, { drillService: stubDrillService }),
      );
      expect(standbyStepHtml).toContain('Campus Status: Normal — No Active Drill');
      expect(standbyStepHtml).toContain('Evacuation Route');
      expect(standbyStepHtml).toContain('Assisted Check-In (Standby)');
      expect(standbyStepHtml).toContain('Settings');
      expect(standbyStepHtml).not.toContain('Drill Ended');

      // Neutral Standby on AlertScreen
      const standbyAlertHtml = renderStudentPage(
        '/student/alert',
        { activeDrill: null, justEndedDrill: null, activeSos: null, dismissJustEnded: () => {} },
        createElement(AlertScreen, { drillService: stubDrillService }),
      );
      expect(standbyAlertHtml).toContain('Campus Status: Normal — No Active Drill');
      expect(standbyAlertHtml).not.toContain('DROP. COVER. HOLD.');

      // Live session drill just ended -> All Clear / Drill Ended on StepScreen
      const justEndedStepHtml = renderStudentPage(
        '/student/step',
        {
          activeDrill: null,
          justEndedDrill: { id: 'drill-live', campusId: 'cit-u', phase: DRILL_PHASES.ENDED, title: 'Morning Drill' },
          activeSos: null,
          dismissJustEnded: () => {},
        },
        createElement(StepScreen, { drillService: stubDrillService }),
      );
      expect(justEndedStepHtml).toContain('All Clear');
      expect(justEndedStepHtml).toContain('Drill Ended');
      expect(justEndedStepHtml).toContain('Return to Standby');
    });
  });
});
