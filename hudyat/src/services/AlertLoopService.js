/**
 * AlertLoopService.js
 * Coordinates the repeating intermittent drill alert cycle (pulse -> pause -> repeat)
 * across Web Audio API (SoundService) and haptic vibration (VibrationService).
 *
 * Default cadence: ~1.8s pulse burst followed by ~2.7s silent/still pause (4.5s cycle).
 * Repeats continuously until stopped by the user, the drill ends, or unmount cleanup.
 */

import { DRILL_PHASES } from '../types/models.js';
import { isActiveDrillPhase } from './AlertCoordinator.js';
import {
  ALERT_PAUSE_DURATION_MS,
  ALERT_PULSE_DURATION_MS,
  ALERT_REPEAT_CYCLE_MS,
  SoundService,
} from './SoundService.js';
import { VibrationService } from './VibrationService.js';

export {
  ALERT_PAUSE_DURATION_MS,
  ALERT_PULSE_DURATION_MS,
  ALERT_REPEAT_CYCLE_MS,
};

const INTERACTION_EVENTS = Object.freeze([
  'pointerdown',
  'touchstart',
  'click',
  'keydown',
]);

export class DrillAlertLoopImpl {
  constructor({
    soundService = SoundService,
    vibrationService = VibrationService,
    pulseMs = ALERT_PULSE_DURATION_MS,
    pauseMs = ALERT_PAUSE_DURATION_MS,
    targetWindow = typeof window !== 'undefined' ? window : null,
  } = {}) {
    this._soundService = soundService;
    this._vibrationService = vibrationService;
    this._pulseMs = pulseMs;
    this._pauseMs = pauseMs;
    this._window = targetWindow;

    this._active = false;
    this._phase = null;
    this._eventKey = null;
    this._silencedEventKey = null;
    this._silencedPhase = null;
    this._awaitingAudioUnlock = false;
    this._intervalId = null;
    this._unlockCleanup = null;
    this._generation = 0;
    this._listeners = new Set();
  }

  getState() {
    return {
      active: this._active,
      phase: this._phase,
      eventKey: this._eventKey,
      silencedEventKey: this._silencedEventKey,
      awaitingAudioUnlock: this._awaitingAudioUnlock,
    };
  }

  isActive() {
    return this._active;
  }

  isSilenced(eventKey, phase = null) {
    if (eventKey && this._silencedEventKey === eventKey) {
      return true;
    }
    if (!eventKey && !this._silencedEventKey && phase && this._silencedPhase === phase) {
      return true;
    }
    return false;
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  _notify() {
    const snapshot = this.getState();
    for (const listener of this._listeners) {
      listener(snapshot);
    }
  }

  _clearUnlockListener() {
    if (this._unlockCleanup) {
      this._unlockCleanup();
      this._unlockCleanup = null;
    }
  }

  _attachAutoplayUnlockListener() {
    if (
      this._unlockCleanup ||
      !this._window ||
      typeof this._window.addEventListener !== 'function'
    ) {
      return;
    }

    const handleInteraction = () => {
      if (!this._active || !this._phase) {
        this._clearUnlockListener();
        return;
      }

      if (this._soundService?.isMuted?.()) {
        this._awaitingAudioUnlock = false;
        this._clearUnlockListener();
        this._notify();
        return;
      }

      // Synchronously invoke unlockAudio() inside the user gesture call stack
      // so browsers register user activation for AudioContext.resume().
      try {
        this._soundService?.unlockAudio?.();
      } catch {
        // Swallow unlock failures cleanly
      }

      this._playSoundPulseSafe(this._phase, { attachOnBlocked: true });
    };

    INTERACTION_EVENTS.forEach((eventName) => {
      this._window.addEventListener(eventName, handleInteraction, {
        passive: true,
        capture: true,
      });
    });

    this._unlockCleanup = () => {
      INTERACTION_EVENTS.forEach((eventName) => {
        this._window.removeEventListener(eventName, handleInteraction, {
          capture: true,
        });
      });
    };
  }

  /**
   * Explicitly unlocks Web Audio from a user gesture (such as clicking the
   * "Tap to enable alert sound" prompt) and immediately fires an audio pulse
   * for the active phase without resetting or stopping the alert loop.
   */
  unlockAudio() {
    if (!this._active || !this._phase) {
      return false;
    }

    try {
      this._soundService?.unlockAudio?.();
    } catch {
      // Swallow unlock failures cleanly
    }

    if (!this._soundService?.isMuted?.()) {
      this._playSoundPulseSafe(this._phase, { attachOnBlocked: true });
    }
    return true;
  }

  _playSoundPulseSafe(phase, { attachOnBlocked = true } = {}) {
    if (
      !this._soundService ||
      typeof this._soundService.playAlertPulse !== 'function' ||
      this._soundService.isMuted?.()
    ) {
      if (this._awaitingAudioUnlock) {
        this._awaitingAudioUnlock = false;
        this._clearUnlockListener();
        this._notify();
      }
      return;
    }

    const runEventKey = this._eventKey;
    const runPhase = phase;
    const runGeneration = this._generation;

    // Proactively attach global unlock listeners if AudioContext is already suspended
    // so an immediate click/tap unlocks audio even before resume() times out.
    if (attachOnBlocked && this._soundService.isSuspended?.()) {
      this._attachAutoplayUnlockListener();
    }

    Promise.resolve(this._soundService.playAlertPulse(phase))
      .then((played) => {
        if (
          !this._active ||
          this._generation !== runGeneration ||
          this._phase !== runPhase ||
          this._eventKey !== runEventKey
        ) {
          return;
        }
        if (played) {
          const changed = this._awaitingAudioUnlock;
          this._awaitingAudioUnlock = false;
          this._clearUnlockListener();
          if (changed) {
            this._notify();
          }
          return;
        }
        if (
          attachOnBlocked &&
          this._soundService.isSupported?.() &&
          !this._soundService.isMuted?.()
        ) {
          const changed = !this._awaitingAudioUnlock;
          this._awaitingAudioUnlock = true;
          this._attachAutoplayUnlockListener();
          if (changed) {
            this._notify();
          }
        }
      })
      .catch(() => {
        if (
          attachOnBlocked &&
          this._active &&
          this._generation === runGeneration
        ) {
          const changed = !this._awaitingAudioUnlock;
          this._awaitingAudioUnlock = true;
          this._attachAutoplayUnlockListener();
          if (changed) {
            this._notify();
          }
        }
      });
  }

  _triggerPulse(phase) {
    const vibrationSupported =
      this._vibrationService &&
      (typeof this._vibrationService.isSupported !== 'function' ||
        this._vibrationService.isSupported());

    if (vibrationSupported) {
      if (typeof this._vibrationService.vibrateAlertPulse === 'function') {
        this._vibrationService.vibrateAlertPulse(phase);
      } else if (typeof this._vibrationService.vibratePhase === 'function') {
        this._vibrationService.vibratePhase(phase);
      }
    }

    this._playSoundPulseSafe(phase, { attachOnBlocked: true });
  }

  _startInterval() {
    if (this._intervalId !== null) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
    const cycleMs = Math.max(500, Number(this._pulseMs) + Number(this._pauseMs));
    this._intervalId = setInterval(() => {
      if (!this._active || !this._phase) {
        return;
      }
      this._triggerPulse(this._phase);
    }, cycleMs);
  }

  /**
   * Starts the repeating pulse-pause-repeat drill alert loop for an active drill
   * phase (`dch` or `evacuate`). Calling with `ended` immediately stops all cues.
   *
   * Transitions seamlessly when called with a new phase/eventKey (cancelling
   * the previous phase's tone/vibration immediately and clearing prior silence
   * so Phase 2 re-alerts even if Phase 1 was silenced).
   */
  start({ phase, eventKey = null, force = false } = {}) {
    if (!isActiveDrillPhase(phase)) {
      this.stop({ silenceCurrentKey: false });
      return false;
    }

    if (!force && this.isSilenced(eventKey, phase)) {
      return false;
    }

    if (
      !force &&
      this._active &&
      this._phase === phase &&
      this._eventKey === eventKey
    ) {
      return true;
    }

    // Tear down any previous active cycle cleanly before starting the new phase
    const wasActive = this._active;
    this._generation += 1;
    if (this._intervalId !== null) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
    this._clearUnlockListener();
    if (wasActive) {
      this._soundService?.stopAlertSound?.();
      this._vibrationService?.stopVibration?.();
    }

    this._silencedEventKey = null;
    this._silencedPhase = null;

    this._active = true;
    this._phase = phase;
    this._eventKey = eventKey;
    this._awaitingAudioUnlock = false;

    this._triggerPulse(this._phase);
    this._startInterval();

    this._notify();
    return true;
  }

  /**
   * Dynamically updates the alert loop when a live drill transitions phases
   * (e.g. `dch` -> `evacuate`), even while backgrounded. If the previous phase
   * was silenced, the new phase re-triggers immediately by default.
   */
  updatePhase({ phase, eventKey = null, reAlertIfSilenced = true } = {}) {
    if (!isActiveDrillPhase(phase)) {
      this.stop({ silenceCurrentKey: false });
      return false;
    }

    if (!this._active && !reAlertIfSilenced) {
      return false;
    }

    return this.start({ phase, eventKey, force: false });
  }

  /**
   * Called when the app returns to foreground after starting an alert in the
   * background. Re-fires a pulse and refreshes the timer cadence if still active
   * and not silenced by the user, so suspended background audio/timers resume
   * immediately on foreground refocus.
   */
  resumeOnForeground({ phase = null, eventKey = null } = {}) {
    const targetPhase = phase || this._phase;
    const targetEventKey = eventKey || this._eventKey;

    if (!isActiveDrillPhase(targetPhase)) {
      return false;
    }

    if (this.isSilenced(targetEventKey, targetPhase)) {
      return false;
    }

    if (
      !this._active ||
      this._phase !== targetPhase ||
      this._eventKey !== targetEventKey
    ) {
      return this.start({ phase: targetPhase, eventKey: targetEventKey });
    }

    this._generation += 1;
    this._triggerPulse(this._phase);
    this._startInterval();
    return true;
  }

  /**
   * Immediately stops the repeating timer, stops all Web Audio oscillators and
   * gain nodes, cancels vibration (`navigator.vibrate(0)`), and removes any
   * autoplay unlock listeners.
   */
  stop({ silenceCurrentKey = false, eventKey = null } = {}) {
    this._generation += 1;

    if (silenceCurrentKey) {
      const keyToSilence = eventKey || this._eventKey;
      if (keyToSilence) {
        this._silencedEventKey = keyToSilence;
      }
      if (this._phase) {
        this._silencedPhase = this._phase;
      }
    }

    if (this._intervalId !== null) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }

    this._clearUnlockListener();
    this._soundService?.stopAlertSound?.();
    this._vibrationService?.stopVibration?.();

    const wasActive = this._active || this._awaitingAudioUnlock;
    this._active = false;
    this._phase = null;
    this._awaitingAudioUnlock = false;

    if (wasActive || silenceCurrentKey) {
      this._notify();
    }
  }

  /**
   * Immediately stops any repeating alert loop and plays a single, non-repeating
   * "All Clear" chime + short 200ms confirmation vibration pulse.
   */
  playAllClear() {
    this.stop({ silenceCurrentKey: false });

    const vibrationSupported =
      this._vibrationService &&
      (typeof this._vibrationService.isSupported !== 'function' ||
        this._vibrationService.isSupported());

    if (vibrationSupported) {
      if (typeof this._vibrationService.vibrateAllClear === 'function') {
        this._vibrationService.vibrateAllClear();
      } else if (typeof this._vibrationService.vibrate === 'function') {
        this._vibrationService.vibrate([200]);
      }
    }

    if (this._soundService && !this._soundService.isMuted?.()) {
      if (typeof this._soundService.playAllClearChime === 'function') {
        void this._soundService.playAllClearChime();
      } else if (typeof this._soundService.playPhaseAlertSound === 'function') {
        void this._soundService.playPhaseAlertSound(DRILL_PHASES.ENDED);
      }
    }

    return true;
  }

  /**
   * Stops playback and clears any silenced phase tracking (for resets/tests).
   */
  reset() {
    this.stop({ silenceCurrentKey: false });
    this._eventKey = null;
    this._silencedEventKey = null;
    this._silencedPhase = null;
    this._notify();
  }
}

export function isEndedPhase(phase) {
  return phase === DRILL_PHASES.ENDED;
}

export const DrillAlertLoop = new DrillAlertLoopImpl({
  soundService: SoundService,
  vibrationService: VibrationService,
});
