import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AlertPhaseCard from '../src/components/student/AlertPhaseCard.jsx';
import {
  createDrillAlertCoordinator,
  resetPhaseAlertTracker,
} from '../src/services/AlertCoordinator.js';
import {
  ALERT_PAUSE_DURATION_MS,
  ALERT_PULSE_DURATION_MS,
  ALERT_REPEAT_CYCLE_MS,
  DrillAlertLoopImpl,
} from '../src/services/AlertLoopService.js';
import {
  AUDIO_RESUME_TIMEOUT_MS,
  SoundServiceImpl,
} from '../src/services/SoundService.js';
import {
  ALERT_PULSE_VIBRATION_PATTERNS,
  VIBRATION_PATTERNS,
  VibrationServiceImpl,
} from '../src/services/VibrationService.js';
import { DRILL_PHASES } from '../src/types/models.js';

function createMockAudioContextClass({
  blockAutoplay = false,
  hangResume = false,
} = {}) {
  const instances = [];

  class MockAudioContext {
    constructor() {
      this.state = blockAutoplay || hangResume ? 'suspended' : 'running';
      this.currentTime = 1.0;
      this.destination = { kind: 'destination' };
      this.oscillators = [];
      this.gains = [];
      this._autoplayBlocked = blockAutoplay;
      this._hangResume = hangResume;

      this.resume = vi.fn(() => {
        if (this._hangResume) {
          return new Promise(() => {});
        }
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
    resetPhaseAlertTracker();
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

  it('renders Stop Alert / Silence and Mute Sound buttons on AlertPhaseCard without technical status subtext', () => {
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
    expect(activeCardHtml).toContain('Mute Sound');
    expect(activeCardHtml).toContain('min-h-12');
    expect(activeCardHtml).toContain('hudyat-alert-pulse');
    expect(activeCardHtml).not.toContain('Repeating pulse-pause alert active');
    expect(activeCardHtml).not.toContain('Haptic / Vibration:');
    expect(activeCardHtml).not.toContain('Not supported on this device');
  });

  it('connects oscillators through audible gain nodes to ctx.destination on PC and recovers from hanging suspended AudioContext', async () => {
    // Simulate Chromium/Edge desktop autoplay block where ctx.resume() hangs pending until a user gesture
    const { MockAudioContext, instances } = createMockAudioContextClass({
      hangResume: true,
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

    expect(
      loop.start({ phase: DRILL_PHASES.DCH, eventKey: 'drill-pc:dch' }),
    ).toBe(true);

    // Vibration fires immediately without waiting for AudioContext resume
    expect(vibrateMock).toHaveBeenCalledTimes(1);
    expect(instances).toHaveLength(1);
    expect(instances[0].state).toBe('suspended');

    // After the short resume timeout, loop surfaces awaitingAudioUnlock and listens globally
    await vi.advanceTimersByTimeAsync(AUDIO_RESUME_TIMEOUT_MS);
    expect(loop.isActive()).toBe(true);
    expect(loop.getState().awaitingAudioUnlock).toBe(true);
    expect(mockWindow.listenerCount('pointerdown')).toBe(1);
    expect(mockWindow.listenerCount('keydown')).toBe(1);
    expect(mockWindow.listenerCount('click')).toBe(1);

    // Non-activating key press while still blocked must NOT discard the unlock listeners
    mockWindow.dispatch('keydown');
    await vi.advanceTimersByTimeAsync(AUDIO_RESUME_TIMEOUT_MS);
    expect(loop.getState().awaitingAudioUnlock).toBe(true);
    expect(mockWindow.listenerCount('click')).toBe(1);

    // User clicks/taps -> AudioContext resumes -> oscillators connect through non-zero gain to ctx.destination
    instances[0]._hangResume = false;
    mockWindow.dispatch('click');
    await Promise.resolve();
    await Promise.resolve();

    expect(loop.getState().awaitingAudioUnlock).toBe(false);
    expect(mockWindow.listenerCount('click')).toBe(0);
    expect(instances[0].oscillators).toHaveLength(4);
    expect(instances[0].gains).toHaveLength(4);

    for (let i = 0; i < instances[0].oscillators.length; i += 1) {
      const osc = instances[0].oscillators[i];
      const gainNode = instances[0].gains[i];
      expect(osc.connect).toHaveBeenCalledWith(gainNode);
      expect(gainNode.connect).toHaveBeenCalledWith(instances[0].destination);
      const peakGain = gainNode.gain.linearRampToValueAtTime.mock.calls[0][0];
      expect(peakGain).toBeGreaterThan(0);
      expect(osc.start).toHaveBeenCalledTimes(1);
      expect(osc.stop).toHaveBeenCalledTimes(1);
    }

    // Subsequent repeating pulse also connects and pulses on PC
    await vi.advanceTimersByTimeAsync(ALERT_REPEAT_CYCLE_MS);
    expect(instances[0].oscillators).toHaveLength(8);
    expect(instances[0].gains[7].connect).toHaveBeenCalledWith(
      instances[0].destination,
    );

    loop.stop();
  });

  it('renders inline "Tap to enable alert sound" prompt on AlertPhaseCard when autoplay is blocked', () => {
    const blockedCardHtml = renderToStaticMarkup(
      createElement(AlertPhaseCard, {
        drill: { id: 'd-pc', title: 'PC Drill', campusId: 'cit-u' },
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
        vibrationSupported: true,
        onToggleSoundMute: () => {},
        onStopOrReplayAlert: () => {},
        onEnableAudio: () => {},
      }),
    );

    expect(blockedCardHtml).toContain('Tap to enable alert sound');
    expect(blockedCardHtml).toContain('min-h-12');
    expect(blockedCardHtml).toContain('Visual and haptic alerts are still active');
  });

  it('starts background haptics, audio, and native local notification without blocking on foreground visibility or suspended AudioContext', async () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({
      hangResume: true,
    });
    const hapticsCalls = [];
    const mockHaptics = {
      vibrate: vi.fn(async (opts) => {
        hapticsCalls.push(opts);
      }),
    };
    const sendPhaseLocalNotification = vi.fn(async () => true);

    const soundService = new SoundServiceImpl(MockAudioContext);
    const vibrationService = new VibrationServiceImpl(null, mockHaptics);
    const loop = new DrillAlertLoopImpl({
      soundService,
      vibrationService,
      targetWindow: createMockWindowTarget(),
    });

    let backgrounded = true;
    const coordinator = createDrillAlertCoordinator({
      alertLoop: loop,
      localNotificationService: { sendPhaseLocalNotification },
      getCampusId: () => 'cit-u',
      isBackgrounded: () => backgrounded,
    });

    // Firestore pushes an active drill while Android APK is backgrounded
    coordinator.handleDrillsSnapshot([
      {
        id: 'drill-bg',
        campusId: 'cit-u',
        phase: DRILL_PHASES.DCH,
        title: 'Background Earthquake Drill',
      },
    ]);

    // Native notification and Capacitor Haptics fire immediately despite suspended AudioContext
    expect(sendPhaseLocalNotification).toHaveBeenCalledTimes(1);
    expect(sendPhaseLocalNotification).toHaveBeenCalledWith({
      drillId: 'drill-bg',
      phase: DRILL_PHASES.DCH,
      title: 'Background Earthquake Drill',
    });
    expect(loop.isActive()).toBe(true);
    expect(hapticsCalls).toEqual([{ duration: 800 }]);

    // Second half of the 1.8s DCH haptic burst fires at t = 1000ms
    await vi.advanceTimersByTimeAsync(1000);
    expect(hapticsCalls).toEqual([{ duration: 800 }, { duration: 800 }]);

    // Returning to foreground resumes audio and re-pulses without requiring a manual restart
    backgrounded = false;
    instances[0]._hangResume = false;
    coordinator.handleForegroundResume();
    await Promise.resolve();
    await Promise.resolve();

    expect(instances[0].oscillators.length).toBeGreaterThan(0);
    expect(hapticsCalls.length).toBeGreaterThanOrEqual(3);

    loop.stop();
  });

  it('dynamically switches active sound and vibration pattern on live phase transition (dch -> evacuate) without stale closures', async () => {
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
    const sendPhaseLocalNotification = vi.fn(async () => true);

    const coordinator = createDrillAlertCoordinator({
      alertLoop: loop,
      localNotificationService: { sendPhaseLocalNotification },
      getCampusId: () => 'cit-u',
      isBackgrounded: () => true,
    });

    // Phase 1: DCH starts in background
    coordinator.handleDrillsSnapshot([
      {
        id: 'drill-live',
        campusId: 'cit-u',
        phase: DRILL_PHASES.DCH,
        title: 'Live Transition Drill',
      },
    ]);
    await Promise.resolve();

    const dchOscs = [...instances[0].oscillators];
    expect(dchOscs.map((o) => o.frequency.value)).toEqual([820, 615, 820, 615]);
    expect(vibrateMock).toHaveBeenLastCalledWith(
      ALERT_PULSE_VIBRATION_PATTERNS[DRILL_PHASES.DCH],
    );

    // Mid-cycle (500ms later, still backgrounded): drill transitions DCH -> EVACUATE
    await vi.advanceTimersByTimeAsync(500);
    instances[0].oscillators.length = 0;

    coordinator.handleDrillsSnapshot([
      {
        id: 'drill-live',
        campusId: 'cit-u',
        phase: DRILL_PHASES.EVACUATE,
        title: 'Live Transition Drill',
      },
    ]);
    await Promise.resolve();

    // Previous DCH oscillators stopped immediately; EVACUATE siren & vibration fire right away
    expect(dchOscs.every((o) => o.stop.mock.calls.length > 0)).toBe(true);
    expect(loop.getState().phase).toBe(DRILL_PHASES.EVACUATE);
    expect(instances[0].oscillators.map((o) => o.frequency.value)).toEqual([
      960, 640, 960, 640, 960, 640, 960, 640,
    ]);
    expect(vibrateMock).toHaveBeenLastCalledWith(
      ALERT_PULSE_VIBRATION_PATTERNS[DRILL_PHASES.EVACUATE],
    );
    expect(sendPhaseLocalNotification).toHaveBeenLastCalledWith({
      drillId: 'drill-live',
      phase: DRILL_PHASES.EVACUATE,
      title: 'Live Transition Drill',
    });

    // Next repeating interval tick uses EVACUATE (not stale DCH closure)
    instances[0].oscillators.length = 0;
    await vi.advanceTimersByTimeAsync(ALERT_REPEAT_CYCLE_MS);
    expect(instances[0].oscillators.map((o) => o.frequency.value)).toEqual([
      960, 640, 960, 640, 960, 640, 960, 640,
    ]);
    expect(vibrateMock).toHaveBeenLastCalledWith(
      ALERT_PULSE_VIBRATION_PATTERNS[DRILL_PHASES.EVACUATE],
    );

    loop.stop();
  });

  it('re-triggers sound and vibration when Phase 2 (evacuate) starts after Phase 1 (dch) was silenced', async () => {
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

    const coordinator = createDrillAlertCoordinator({
      alertLoop: loop,
      getCampusId: () => 'cit-u',
      isBackgrounded: () => true,
    });

    // Phase 1 (DCH) starts and user presses Stop Alert / Silence
    coordinator.handleDrillsSnapshot([
      { id: 'drill-resurface', campusId: 'cit-u', phase: DRILL_PHASES.DCH },
    ]);
    await Promise.resolve();
    expect(loop.isActive()).toBe(true);

    loop.stop({ silenceCurrentKey: true });
    expect(loop.isActive()).toBe(false);
    expect(loop.isSilenced('drill-resurface:dch')).toBe(true);

    // Repeated DCH snapshot must respect user silence
    const vibrateCountWhileSilenced = vibrateMock.mock.calls.length;
    coordinator.handleDrillsSnapshot([
      { id: 'drill-resurface', campusId: 'cit-u', phase: DRILL_PHASES.DCH },
    ]);
    await vi.advanceTimersByTimeAsync(ALERT_REPEAT_CYCLE_MS * 2);
    expect(loop.isActive()).toBe(false);
    expect(vibrateMock).toHaveBeenCalledTimes(vibrateCountWhileSilenced);

    // Phase 2 (EVACUATE) begins -> must clear Phase 1 silence and re-alert immediately!
    instances[0].oscillators.length = 0;
    coordinator.handleDrillsSnapshot([
      { id: 'drill-resurface', campusId: 'cit-u', phase: DRILL_PHASES.EVACUATE },
    ]);
    await Promise.resolve();

    expect(loop.isActive()).toBe(true);
    expect(loop.getState().phase).toBe(DRILL_PHASES.EVACUATE);
    expect(loop.isSilenced('drill-resurface:evacuate')).toBe(false);
    expect(vibrateMock).toHaveBeenLastCalledWith(
      ALERT_PULSE_VIBRATION_PATTERNS[DRILL_PHASES.EVACUATE],
    );
    expect(instances[0].oscillators.map((o) => o.frequency.value)).toEqual([
      960, 640, 960, 640, 960, 640, 960, 640,
    ]);

    loop.stop();
  });

  it('stops repeating loop and plays one-shot All Clear chime + short 200ms vibration on live evacuate -> ended transition only', async () => {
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
    const coordinator = createDrillAlertCoordinator({
      alertLoop: loop,
      getCampusId: () => 'cit-u',
      isBackgrounded: () => false,
    });

    // 1. Initial load where latest drill is ALREADY ended -> must NOT play chime or vibrate
    coordinator.handleDrillsSnapshot([
      { id: 'drill-already-ended', campusId: 'cit-u', phase: DRILL_PHASES.ENDED },
    ]);
    await Promise.resolve();
    expect(loop.isActive()).toBe(false);
    expect(vibrateMock).not.toHaveBeenCalled();
    expect(instances).toHaveLength(0);

    // 2. Live drill starts in EVACUATE
    coordinator.handleDrillsSnapshot([
      { id: 'drill-all-clear', campusId: 'cit-u', phase: DRILL_PHASES.EVACUATE },
    ]);
    await Promise.resolve();
    expect(loop.isActive()).toBe(true);
    const evacOscs = [...instances[0].oscillators];
    expect(evacOscs.length).toBeGreaterThan(0);

    // 3. Live transition EVACUATE -> ENDED: stops repeating loop, plays one-shot All Clear chime + 200ms pulse
    instances[0].oscillators.length = 0;
    vibrateMock.mockClear();

    coordinator.handleDrillsSnapshot([
      { id: 'drill-all-clear', campusId: 'cit-u', phase: DRILL_PHASES.ENDED },
    ]);
    await Promise.resolve();

    expect(loop.isActive()).toBe(false);
    expect(evacOscs.every((o) => o.stop.mock.calls.length > 0)).toBe(true);
    // Cancel ongoing alarm (0), then fire short single 200ms confirmation pulse
    expect(vibrateMock.mock.calls).toEqual([[0], [VIBRATION_PATTERNS.ALL_CLEAR]]);
    expect(VIBRATION_PATTERNS.ALL_CLEAR).toEqual([200]);

    // Ascending C5 -> E5 -> G5 sine chime (3 oscillators) connected to destination
    expect(instances[0].oscillators).toHaveLength(3);
    expect(instances[0].oscillators.every((o) => o.type === 'sine')).toBe(true);
    expect(instances[0].oscillators.map((o) => o.frequency.value)).toEqual([
      523.25, 659.25, 783.99,
    ]);

    // Non-repeating: advancing timers must NOT trigger any further chimes or vibrations
    await vi.advanceTimersByTimeAsync(ALERT_REPEAT_CYCLE_MS * 3);
    expect(instances[0].oscillators).toHaveLength(3);
    expect(vibrateMock).toHaveBeenCalledTimes(2);
  });
});
