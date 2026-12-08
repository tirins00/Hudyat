import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AlertPhaseCard from '../src/components/student/AlertPhaseCard.jsx';
import {
  ALERT_PAUSE_DURATION_MS,
  ALERT_PULSE_DURATION_MS,
  ALERT_REPEAT_CYCLE_MS,
  DrillAlertLoopImpl,
} from '../src/services/AlertLoopService.js';
import { SoundServiceImpl } from '../src/services/SoundService.js';
import {
  ALERT_PULSE_VIBRATION_PATTERNS,
  VibrationServiceImpl,
} from '../src/services/VibrationService.js';
import { DRILL_PHASES } from '../src/types/models.js';

function createMockAudioContextClass({ blockAutoplay = false } = {}) {
  const instances = [];

  class MockAudioContext {
    constructor() {
      this.state = blockAutoplay ? 'suspended' : 'running';
      this.currentTime = 1.0;
      this.destination = { kind: 'destination' };
      this.oscillators = [];
      this.gains = [];
      this._autoplayBlocked = blockAutoplay;

      this.resume = vi.fn(() => {
        if (this._autoplayBlocked) {
          return Promise.reject(new Error('NotAllowedError'));
        }
        this.state = 'running';
        return Promise.resolve();
      });

      this.createBuffer = vi.fn(() => ({ length: 1 }));
      this.createBufferSource = vi.fn(() => ({
        buffer: null,
        connect: vi.fn(),
        start: vi.fn(),
      }));

      this.createGain = vi.fn(() => {
        const gainNode = {
          gain: {
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
          disconnect: vi.fn(),
        };
        this.gains.push(gainNode);
        return gainNode;
      });

      this.createOscillator = vi.fn(() => {
        const osc = {
          type: 'sine',
          frequency: {
            value: 440,
            setValueAtTime: vi.fn((freq) => {
              osc.frequency.value = freq;
            }),
          },
          onended: null,
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
        this.oscillators.push(osc);
        return osc;
      });

      instances.push(this);
    }
  }

  return { MockAudioContext, instances };
}

function createMockWindowTarget() {
  const listeners = new Map();
  return {
    addEventListener: vi.fn((type, fn) => {
      if (!listeners.has(type)) {
        listeners.set(type, new Set());
      }
      listeners.get(type).add(fn);
    }),
    removeEventListener: vi.fn((type, fn) => {
      listeners.get(type)?.delete(fn);
    }),
    dispatch(type) {
      for (const fn of Array.from(listeners.get(type) ?? [])) {
        fn();
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

describe('Repeating pulse-pause-repeat drill alert sound & vibration', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('repeats pulse (~1.8s) -> pause (~2.7s) -> repeat cycle for both Web Audio and navigator.vibrate', async () => {
    const { MockAudioContext, instances } = createMockAudioContextClass();
    const vibrateMock = vi.fn(() => true);
    const soundService = new SoundServiceImpl(MockAudioContext);
    const vibrationService = new VibrationServiceImpl(
      { vibrate: vibrateMock },
      null,
    );
    const loop = new DrillAlertLoopImpl({
      soundService,
      vibrationService,
      targetWindow: createMockWindowTarget(),
    });

    expect(ALERT_PULSE_DURATION_MS).toBe(1800);
    expect(ALERT_PAUSE_DURATION_MS).toBe(2700);
    expect(ALERT_REPEAT_CYCLE_MS).toBe(4500);

    // t = 0: Pulse #1 fires immediately
    expect(
      loop.start({ phase: DRILL_PHASES.DCH, eventKey: 'drill-1:dch' }),
    ).toBe(true);
    await Promise.resolve();

    expect(loop.isActive()).toBe(true);
    expect(vibrateMock).toHaveBeenCalledTimes(1);
    expect(vibrateMock).toHaveBeenLastCalledWith(
      ALERT_PULSE_VIBRATION_PATTERNS[DRILL_PHASES.DCH],
    );
    expect(instances).toHaveLength(1);
    // DCH pulse schedules 2 dual-oscillator bursts = 4 oscillators
    expect(instances[0].oscillators).toHaveLength(4);

    // During the 2.7s pause window (up to 4499ms), no second pulse should fire
    await vi.advanceTimersByTimeAsync(4499);
    expect(vibrateMock).toHaveBeenCalledTimes(1);
    expect(instances[0].oscillators).toHaveLength(4);

    // t = 4500ms: Pulse #2 fires
    await vi.advanceTimersByTimeAsync(1);
    expect(vibrateMock).toHaveBeenCalledTimes(2);
    expect(instances[0].oscillators).toHaveLength(8);

    // t = 9000ms: Pulse #3 fires
    await vi.advanceTimersByTimeAsync(ALERT_REPEAT_CYCLE_MS);
    expect(vibrateMock).toHaveBeenCalledTimes(3);
    expect(instances[0].oscillators).toHaveLength(12);

    loop.stop();
  });

  it('immediately cancels timers, stops Web Audio nodes, and calls navigator.vibrate(0) on Stop Alert / Silence', async () => {
    const { MockAudioContext, instances } = createMockAudioContextClass();
    const vibrateMock = vi.fn(() => true);
    const soundService = new SoundServiceImpl(MockAudioContext);
    const vibrationService = new VibrationServiceImpl(
      { vibrate: vibrateMock },
      null,
    );
    const loop = new DrillAlertLoopImpl({
      soundService,
      vibrationService,
      targetWindow: createMockWindowTarget(),
    });

    loop.start({ phase: DRILL_PHASES.EVACUATE, eventKey: 'drill-2:evacuate' });
    await Promise.resolve();

    const activeOscillators = [...instances[0].oscillators];
    const activeGains = [...instances[0].gains];
    expect(activeOscillators.length).toBeGreaterThan(0);
    expect(vibrateMock).toHaveBeenCalledWith(
      ALERT_PULSE_VIBRATION_PATTERNS[DRILL_PHASES.EVACUATE],
    );

    // User presses Stop Alert / Silence
    loop.stop({ silenceCurrentKey: true });

    expect(loop.isActive()).toBe(false);
    expect(loop.isSilenced('drill-2:evacuate')).toBe(true);
    expect(vibrateMock).toHaveBeenLastCalledWith(0);
    expect(activeOscillators.every((osc) => osc.stop.mock.calls.length > 0)).toBe(
      true,
    );
    expect(
      activeOscillators.every((osc) => osc.disconnect.mock.calls.length > 0),
    ).toBe(true);
    expect(
      activeGains.every((gain) => gain.disconnect.mock.calls.length > 0),
    ).toBe(true);

    // No further vibration or audio triggers after stop
    const vibrateCallsAfterStop = vibrateMock.mock.calls.length;
    const oscCountAfterStop = instances[0].oscillators.length;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(vibrateMock).toHaveBeenCalledTimes(vibrateCallsAfterStop);
    expect(instances[0].oscillators).toHaveLength(oscCountAfterStop);

    // Same silenced eventKey does not auto-restart unless forced
    expect(
      loop.start({ phase: DRILL_PHASES.EVACUATE, eventKey: 'drill-2:evacuate' }),
    ).toBe(false);
    expect(loop.isActive()).toBe(false);
  });

  it('stops all timers and calls navigator.vibrate(0) when the drill ends', async () => {
    const { MockAudioContext, instances } = createMockAudioContextClass();
    const vibrateMock = vi.fn(() => true);
    const soundService = new SoundServiceImpl(MockAudioContext);
    const vibrationService = new VibrationServiceImpl(
      { vibrate: vibrateMock },
      null,
    );
    const loop = new DrillAlertLoopImpl({
      soundService,
      vibrationService,
      targetWindow: createMockWindowTarget(),
    });

    loop.start({ phase: DRILL_PHASES.DCH, eventKey: 'drill-3:dch' });
    await Promise.resolve();
    expect(loop.isActive()).toBe(true);

    // Drill transitions to ENDED -> must stop loop, oscillators, and vibrate(0)
    expect(
      loop.start({ phase: DRILL_PHASES.ENDED, eventKey: 'drill-3:ended' }),
    ).toBe(false);
    expect(loop.isActive()).toBe(false);
    expect(vibrateMock).toHaveBeenLastCalledWith(0);
    expect(instances[0].oscillators[0].stop).toHaveBeenCalled();

    const callsAtEnd = vibrateMock.mock.calls.length;
    const oscsAtEnd = instances[0].oscillators.length;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(vibrateMock).toHaveBeenCalledTimes(callsAtEnd);
    expect(instances[0].oscillators).toHaveLength(oscsAtEnd);
  });

  it('handles suspended AudioContext autoplay restrictions gracefully and resumes on first user interaction', async () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({
      blockAutoplay: true,
    });
    const vibrateMock = vi.fn(() => true);
    const mockWindow = createMockWindowTarget();
    const soundService = new SoundServiceImpl(MockAudioContext);
    const vibrationService = new VibrationServiceImpl(
      { vibrate: vibrateMock },
      null,
    );
    const loop = new DrillAlertLoopImpl({
      soundService,
      vibrationService,
      targetWindow: mockWindow,
    });

    // Starts without throwing even though AudioContext.resume() rejects
    expect(() =>
      loop.start({ phase: DRILL_PHASES.DCH, eventKey: 'drill-4:dch' }),
    ).not.toThrow();
    await Promise.resolve();
    await Promise.resolve();

    expect(loop.isActive()).toBe(true);
    expect(loop.getState().awaitingAudioUnlock).toBe(true);
    // Haptic vibration still fired immediately (never audio-only)
    expect(vibrateMock).toHaveBeenCalledTimes(1);
    expect(instances[0].oscillators).toHaveLength(0);
    expect(mockWindow.listenerCount('pointerdown')).toBe(1);

    // User interacts -> browser permits AudioContext resume -> audio starts cleanly
    instances[0]._autoplayBlocked = false;
    mockWindow.dispatch('pointerdown');
    await Promise.resolve();
    await Promise.resolve();

    expect(loop.getState().awaitingAudioUnlock).toBe(false);
    expect(mockWindow.listenerCount('pointerdown')).toBe(0);
    expect(instances[0].oscillators.length).toBeGreaterThan(0);

    loop.stop();
  });

  it('supports direct repeating methods on SoundServiceImpl and VibrationServiceImpl with full cleanup', async () => {
    const { MockAudioContext, instances } = createMockAudioContextClass();
    const vibrateMock = vi.fn(() => true);
    const soundService = new SoundServiceImpl(MockAudioContext);
    const vibrationService = new VibrationServiceImpl(
      { vibrate: vibrateMock },
      null,
    );

    expect(soundService.startRepeatingAlertSound(DRILL_PHASES.DCH)).toBe(true);
    expect(vibrationService.startRepeatingPhaseVibration(DRILL_PHASES.DCH)).toBe(
      true,
    );
    await Promise.resolve();

    expect(instances[0].oscillators).toHaveLength(4);
    expect(vibrateMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(ALERT_REPEAT_CYCLE_MS);
    expect(instances[0].oscillators).toHaveLength(8);
    expect(vibrateMock).toHaveBeenCalledTimes(2);

    soundService.stopAlertSound();
    vibrationService.stopVibration();
    expect(vibrateMock).toHaveBeenLastCalledWith(0);

    await vi.advanceTimersByTimeAsync(20_000);
    expect(instances[0].oscillators).toHaveLength(8);
    expect(vibrateMock).toHaveBeenCalledTimes(3); // 2 pulses + 1 stop(0)
  });

  it('renders Stop Alert / Silence button on AlertPhaseCard with >=48px touch target and safe <3Hz pulse badge', () => {
    const activeCardHtml = renderToStaticMarkup(
      createElement(AlertPhaseCard, {
        drill: { id: 'd1', title: 'Earthquake Drill', campusId: 'cit-u' },
        phase: DRILL_PHASES.EVACUATE,
        isLive: true,
        copy: {
          badge: 'EVACUATE NOW • NO ELEVATORS',
          badgeStatus: 'evacuate',
          cardTone: 'danger',
          title: 'EVACUATION PHASE ACTIVE',
          instructions: 'Use stairs only.',
          hapticSummary: 'Urgent pulse-pause-repeat (1.8s burst, 2.7s pause)',
        },
        soundMuted: false,
        alertActive: true,
        awaitingAudioUnlock: false,
        audioSupported: true,
        vibrationSupported: true,
        onToggleSoundMute: () => {},
        onStopOrReplayAlert: () => {},
      }),
    );

    expect(activeCardHtml).toContain('Stop Alert / Silence');
    expect(activeCardHtml).toContain('min-h-12');
    expect(activeCardHtml).toContain('hudyat-alert-pulse');
    expect(activeCardHtml).toContain('Repeating pulse-pause alert active');
  });
});
