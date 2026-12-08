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
    this._awaitingAudioUnlock = false;
    this._intervalId = null;
    this._unlockCleanup = null;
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

  isSilenced(eventKey) {
    return Boolean(eventKey && this._silencedEventKey === eventKey);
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
      this._clearUnlockListener();
      if (!this._active || !this._phase) {
        return;
      }

      try {
        this._soundService?.unlockAudio?.();
      } catch {
        // Swallow unlock failures cleanly
      }

      if (!this._soundService?.isMuted?.()) {
        this._awaitingAudioUnlock = false;
        this._playSoundPulseSafe(this._phase, { attachOnBlocked: false });
        this._notify();
      }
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

  _playSoundPulseSafe(phase, { attachOnBlocked = true } = {}) {
    if (
      !this._soundService ||
      typeof this._soundService.playAlertPulse !== 'function' ||
      this._soundService.isMuted?.()
    ) {
      return;
    }

    const runEventKey = this._eventKey;
    const runPhase = phase;

    Promise.resolve(this._soundService.playAlertPulse(phase))
      .then((played) => {
        if (!this._active || this._phase !== runPhase || this._eventKey !== runEventKey) {
          return;
        }
        if (played) {
          if (this._awaitingAudioUnlock) {
            this._awaitingAudioUnlock = false;
            this._clearUnlockListener();
            this._notify();
          }
          return;
        }
        if (
          attachOnBlocked &&
          this._soundService.isSupported?.() &&
          !this._soundService.isMuted?.()
        ) {
          this._awaitingAudioUnlock = true;
          this._attachAutoplayUnlockListener();
          this._notify();
        }
      })
      .catch(() => {
        if (attachOnBlocked && this._active) {
          this._awaitingAudioUnlock = true;
          this._attachAutoplayUnlockListener();
          this._notify();
        }
      });
  }

  _triggerPulse(phase) {
    if (this._vibrationService?.isSupported?.()) {
      if (typeof this._vibrationService.vibrateAlertPulse === 'function') {
        this._vibrationService.vibrateAlertPulse(phase);
      } else if (typeof this._vibrationService.vibratePhase === 'function') {
        this._vibrationService.vibratePhase(phase);
      }
    }

    this._playSoundPulseSafe(phase, { attachOnBlocked: true });
  }

  /**
   * Starts the repeating pulse-pause-repeat drill alert loop for an active drill
   * phase (`dch` or `evacuate`). Calling with `ended` immediately stops all cues.
   */
  start({ phase, eventKey = null, force = false } = {}) {
    if (!isActiveDrillPhase(phase)) {
      this.stop({ silenceCurrentKey: false });
      return false;
    }

    if (!force && eventKey && this._silencedEventKey === eventKey) {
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
    if (this._intervalId !== null) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
    this._clearUnlockListener();
    if (wasActive) {
      this._soundService?.stopAlertSound?.();
      this._vibrationService?.stopVibration?.();
    }

    if (force || (eventKey && this._silencedEventKey !== eventKey)) {
      this._silencedEventKey = null;
    }

    this._active = true;
    this._phase = phase;
    this._eventKey = eventKey;
    this._awaitingAudioUnlock = false;

    this._triggerPulse(phase);

    const cycleMs = Math.max(500, Number(this._pulseMs) + Number(this._pauseMs));
    this._intervalId = setInterval(() => {
      if (!this._active) {
        return;
      }
      this._triggerPulse(this._phase);
    }, cycleMs);

    this._notify();
    return true;
  }

  /**
   * Immediately stops the repeating timer, stops all Web Audio oscillators and
   * gain nodes, cancels vibration (`navigator.vibrate(0)`), and removes any
   * autoplay unlock listeners.
   */
  stop({ silenceCurrentKey = false } = {}) {
    if (silenceCurrentKey && this._eventKey) {
      this._silencedEventKey = this._eventKey;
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
   * Stops playback and clears any silenced phase tracking (for resets/tests).
   */
  reset() {
    this.stop({ silenceCurrentKey: false });
    this._eventKey = null;
    this._silencedEventKey = null;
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
