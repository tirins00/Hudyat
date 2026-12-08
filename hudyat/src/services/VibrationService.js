/**
 * VibrationService.js
 * Safe haptic/vibration wrapper using @capacitor/haptics (sequenced multi-pulse patterns
 * on native platforms) with Web Vibration API (navigator.vibrate) fallback.
 */

import { Capacitor } from '@capacitor/core';
import { Haptics } from '@capacitor/haptics';
import { DRILL_PHASES } from '../types/models.js';

export const VIBRATION_PATTERNS = Object.freeze({
  DCH: Object.freeze([900, 250, 900, 250, 900]),
  EVACUATE: Object.freeze([550, 150, 550, 150, 550, 150, 550, 150, 550]),
  ENDED: Object.freeze([1200, 600, 1200]),
  ALL_CLEAR: Object.freeze([200]),
  ALERT: Object.freeze([900, 250, 900, 250, 900]),
  STEP_CONFIRMED: Object.freeze([80, 60, 120]),
  SOS: Object.freeze([200, 100, 200, 100, 200, 250, 500, 100, 500, 100, 500]),
});

export const PHASE_VIBRATION_PATTERNS = Object.freeze({
  [DRILL_PHASES.DCH]: VIBRATION_PATTERNS.DCH,
  [DRILL_PHASES.EVACUATE]: VIBRATION_PATTERNS.EVACUATE,
  [DRILL_PHASES.ENDED]: VIBRATION_PATTERNS.ENDED,
});

// ~1.8s repeating alert pulse bursts (paired with ~2.7s pause in repeating loop)
export const ALERT_PULSE_VIBRATION_PATTERNS = Object.freeze({
  [DRILL_PHASES.DCH]: Object.freeze([800, 200, 800]),
  [DRILL_PHASES.EVACUATE]: Object.freeze([350, 130, 350, 130, 350, 130, 360]),
  [DRILL_PHASES.ENDED]: Object.freeze([600, 200, 600]),
  ALERT: Object.freeze([800, 200, 800]),
});

export function getPhaseVibrationPattern(phase) {
  const key = typeof phase === 'string' ? phase.toLowerCase() : '';
  return PHASE_VIBRATION_PATTERNS[key] || VIBRATION_PATTERNS.ALERT;
}

export function getPhasePulseVibrationPattern(phase) {
  const key = typeof phase === 'string' ? phase.toLowerCase() : '';
  return (
    ALERT_PULSE_VIBRATION_PATTERNS[key] || ALERT_PULSE_VIBRATION_PATTERNS.ALERT
  );
}

function getDefaultHaptics() {
  try {
    if (
      Capacitor &&
      typeof Capacitor.isNativePlatform === 'function' &&
      Capacitor.isNativePlatform()
    ) {
      return Haptics;
    }
  } catch {
    // Ignore platform detection failures in non-native environments
  }
  return null;
}

function normalizePattern(pattern) {
  if (typeof pattern === 'number') {
    return pattern > 0 ? [pattern] : [];
  }
  if (Array.isArray(pattern)) {
    return pattern.map((ms) => Math.max(0, Number(ms) || 0));
  }
  return [];
}

export class VibrationServiceImpl {
  constructor(
    navigatorRef = typeof navigator !== 'undefined' ? navigator : null,
    hapticsRef = undefined,
  ) {
    this._navigator = navigatorRef;
    this._haptics = hapticsRef === undefined ? getDefaultHaptics() : hapticsRef;
    this._activeTimers = new Set();
    this._repeatIntervalId = null;
    this._repeatPhase = null;
    this._sequenceId = 0;
  }

  _hasHaptics() {
    return Boolean(this._haptics && typeof this._haptics.vibrate === 'function');
  }

  _hasNavigatorVibrate() {
    return Boolean(this._navigator && typeof this._navigator.vibrate === 'function');
  }

  _clearRepeatTimer() {
    if (this._repeatIntervalId !== null) {
      clearInterval(this._repeatIntervalId);
      this._repeatIntervalId = null;
    }
    this._repeatPhase = null;
  }

  _clearTimers() {
    this._sequenceId += 1;
    for (const timerId of this._activeTimers) {
      clearTimeout(timerId);
    }
    this._activeTimers.clear();
  }

  _triggerHapticsPulse(duration) {
    try {
      Promise.resolve(this._haptics.vibrate({ duration })).catch(() => {
        if (this._hasNavigatorVibrate()) {
          try {
            this._navigator.vibrate(duration);
          } catch {
            // Ignore fallback vibration errors
          }
        }
      });
    } catch {
      if (this._hasNavigatorVibrate()) {
        try {
          this._navigator.vibrate(duration);
        } catch {
          // Ignore fallback vibration errors
        }
      }
    }
  }

  _runHapticsSequence(pattern) {
    const pulses = normalizePattern(pattern);
    if (pulses.length === 0) {
      return true;
    }

    const runId = this._sequenceId;
    let offsetMs = 0;
    let triggeredAny = false;

    for (let i = 0; i < pulses.length; i += 2) {
      const duration = pulses[i] || 0;
      const pauseAfter = pulses[i + 1] || 0;

      if (duration > 0) {
        triggeredAny = true;
        if (offsetMs === 0) {
          this._triggerHapticsPulse(duration);
        } else {
          const timerId = setTimeout(() => {
            this._activeTimers.delete(timerId);
            if (this._sequenceId !== runId) {
              return;
            }
            this._triggerHapticsPulse(duration);
          }, offsetMs);
          this._activeTimers.add(timerId);
        }
      }

      offsetMs += duration + pauseAfter;
    }

    return triggeredAny;
  }

  isSupported() {
    return this._hasHaptics() || this._hasNavigatorVibrate();
  }

  vibrate(pattern) {
    if (!this.isSupported()) {
      return false;
    }

    if (pattern === 0 || (Array.isArray(pattern) && pattern.length === 0)) {
      return this.stopVibration();
    }

    this._clearTimers();

    if (this._hasHaptics()) {
      return this._runHapticsSequence(pattern);
    }

    try {
      return Boolean(this._navigator.vibrate(pattern));
    } catch {
      return false;
    }
  }

  vibratePhase(phase) {
    return this.vibrate(getPhaseVibrationPattern(phase));
  }

  vibrateAlertPulse(phase) {
    return this.vibrate(getPhasePulseVibrationPattern(phase));
  }

  startRepeatingPhaseVibration(
    phase,
    { pulseMs = 1800, pauseMs = 2700 } = {},
  ) {
    if (!this.isSupported()) {
      return false;
    }

    this._clearRepeatTimer();
    this._repeatPhase = phase;
    const cycleMs = Math.max(500, Number(pulseMs) + Number(pauseMs));
    this.vibrateAlertPulse(this._repeatPhase);

    this._repeatIntervalId = setInterval(() => {
      if (this._repeatPhase) {
        this.vibrateAlertPulse(this._repeatPhase);
      }
    }, cycleMs);

    return true;
  }

  updateRepeatingPhase(phase) {
    if (this._repeatIntervalId === null) {
      return false;
    }
    this._repeatPhase = phase;
    return this.vibrateAlertPulse(this._repeatPhase);
  }

  vibrateAlert(phase = null) {
    if (phase) {
      return this.vibratePhase(phase);
    }
    return this.vibrate(VIBRATION_PATTERNS.ALERT);
  }

  vibrateStepConfirmed() {
    return this.vibrate(VIBRATION_PATTERNS.STEP_CONFIRMED);
  }

  vibrateAllClear() {
    return this.vibrate(VIBRATION_PATTERNS.ALL_CLEAR);
  }

  vibrateSos() {
    return this.vibrate(VIBRATION_PATTERNS.SOS);
  }

  stopVibration() {
    this._clearRepeatTimer();
    this._clearTimers();

    if (this._hasNavigatorVibrate()) {
      try {
        return Boolean(this._navigator.vibrate(0));
      } catch {
        return this._hasHaptics();
      }
    }

    return this._hasHaptics();
  }
}

export const VibrationService = new VibrationServiceImpl();
