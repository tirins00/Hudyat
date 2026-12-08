import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import DrillPhaseTracker from '../src/components/coordinator/DrillPhaseTracker.jsx';
import AlertPhaseCard from '../src/components/student/AlertPhaseCard.jsx';
import EvacuationCheckInCard from '../src/components/student/EvacuationCheckInCard.jsx';
import { DRILL_PHASE_ORDER } from '../src/services/DrillService.js';
import { DRILL_PHASES } from '../src/types/models.js';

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
});
