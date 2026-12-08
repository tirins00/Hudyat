/**
 * SoundService.js
 * Offline-safe emergency alert audio synthesizer built on pure Web Audio API
 * (AudioContext + OscillatorNode, no external audio files).
 *
 * Always paired with visual and haptic cues — never used as a sound-only alert.
 */

import { DRILL_PHASES } from '../types/models.js';

const RAMP_SEC = 0.015; // 15ms linear fade-in and fade-out to prevent clicks/distortion
const SCHEDULE_LOOKAHEAD_SEC = 0.02;

export const ALERT_PULSE_DURATION_MS = 1800;
export const ALERT_PAUSE_DURATION_MS = 2700;
export const ALERT_REPEAT_CYCLE_MS =
  ALERT_PULSE_DURATION_MS + ALERT_PAUSE_DURATION_MS;
export const AUDIO_RESUME_TIMEOUT_MS = 150;

function getDefaultAudioContextCtor() {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.AudioContext || window.webkitAudioContext || null;
}

export class SoundServiceImpl {
  constructor(audioContextCtor = undefined) {
    this._audioContextCtor =
      audioContextCtor === undefined ? getDefaultAudioContextCtor() : audioContextCtor;
    this._ctx = null;
    this._unlocked = false;
    this._muted = false;
    this._muteListeners = new Set();
    this._activeNodes = new Set();
    this._activeTimers = new Set();
    this._repeatIntervalId = null;
    this._repeatPhase = null;
    this._playRequestId = 0;
  }

  isSupported() {
    return typeof this._audioContextCtor === 'function';
  }

  getContextState() {
    return this._ctx ? this._ctx.state : 'uninitialized';
  }

  isRunning() {
    return Boolean(this._ctx && this._ctx.state === 'running');
  }

  isSuspended() {
    return Boolean(this._ctx && this._ctx.state === 'suspended');
  }

  isMuted() {
    return this._muted;
  }

  setMuted(muted) {
    const next = Boolean(muted);
    if (this._muted === next) {
      return this._muted;
    }
    this._muted = next;
    if (next) {
      this.stopAlertSound();
    }
    for (const listener of this._muteListeners) {
      listener(this._muted);
    }
    return this._muted;
  }

  toggleMuted() {
    return this.setMuted(!this._muted);
  }

  subscribeMute(listener) {
    this._muteListeners.add(listener);
    return () => {
      this._muteListeners.delete(listener);
    };
  }

  _ensureContext() {
    if (!this.isSupported()) {
      return null;
    }
    if (!this._ctx || this._ctx.state === 'closed') {
      try {
        this._ctx = new this._audioContextCtor();
        this._unlocked = false;
      } catch {
        return null;
      }
    }
    return this._ctx;
  }

  unlockAudio() {
    const ctx = this._ensureContext();
    if (!ctx) {
      return false;
    }

    if (this._unlocked && ctx.state === 'running') {
      return true;
    }

    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        Promise.resolve(ctx.resume())
          .then(() => {
            if (ctx.state === 'running') {
              this._unlocked = true;
            }
          })
          .catch(() => {});
      }

      // Play a 1-sample silent buffer once to reliably unlock Android/iOS WebViews.
      if (
        !this._unlocked &&
        typeof ctx.createBuffer === 'function' &&
        typeof ctx.createBufferSource === 'function' &&
        ctx.destination
      ) {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        if (typeof source.start === 'function') {
          source.start(0);
        }
      }
      if (ctx.state === 'running') {
        this._unlocked = true;
      }
      return true;
    } catch {
      return false;
    }
  }

  _stopActiveNodes() {
    for (const entry of this._activeNodes) {
      try {
        if (entry.osc && typeof entry.osc.stop === 'function') {
          entry.osc.stop();
        }
      } catch {
        // Ignore already-stopped oscillator errors
      }
      try {
        if (entry.osc && typeof entry.osc.disconnect === 'function') {
          entry.osc.disconnect();
        }
      } catch {
        // Ignore disconnect errors
      }
      try {
        if (entry.gain && typeof entry.gain.disconnect === 'function') {
          entry.gain.disconnect();
        }
      } catch {
        // Ignore disconnect errors
      }
    }
    this._activeNodes.clear();
  }

  stopAlertSound() {
    this._playRequestId += 1;

    if (this._repeatIntervalId !== null) {
      clearInterval(this._repeatIntervalId);
      this._repeatIntervalId = null;
    }
    this._repeatPhase = null;

    for (const timerId of this._activeTimers) {
      clearTimeout(timerId);
    }
    this._activeTimers.clear();

    this._stopActiveNodes();
  }

  _scheduleTone(ctx, { type = 'sine', frequency = 440, startTime, duration, peakGain = 0.2 }) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const endTime = startTime + duration;
    const ramp = Math.min(RAMP_SEC, duration / 2);
    const fadeOutStart = Math.max(startTime + ramp, endTime - ramp);

    osc.type = type;
    if (osc.frequency && typeof osc.frequency.setValueAtTime === 'function') {
      osc.frequency.setValueAtTime(frequency, startTime);
    } else if (osc.frequency) {
      osc.frequency.value = frequency;
    }

    if (gain.gain && typeof gain.gain.setValueAtTime === 'function') {
      gain.gain.setValueAtTime(0, startTime);
      if (typeof gain.gain.linearRampToValueAtTime === 'function') {
        gain.gain.linearRampToValueAtTime(peakGain, startTime + ramp);
        gain.gain.setValueAtTime(peakGain, fadeOutStart);
        gain.gain.linearRampToValueAtTime(0, endTime);
      } else {
        gain.gain.setValueAtTime(peakGain, startTime);
      }
    } else if (gain.gain) {
      gain.gain.value = peakGain;
    }

    osc.connect(gain);
    gain.connect(ctx.destination);

    const entry = { osc, gain };
    this._activeNodes.add(entry);

    if (typeof osc.onended !== 'undefined' || 'onended' in osc) {
      osc.onended = () => {
        this._activeNodes.delete(entry);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };
    }

    osc.start(startTime);
    osc.stop(endTime + 0.01);
  }

  _schedulePhasePattern(ctx, phase, baseTime) {
    const normalized = typeof phase === 'string' ? phase.toLowerCase() : DRILL_PHASES.DCH;

    if (normalized === DRILL_PHASES.EVACUATE) {
      // Urgent alternating two-tone siren (960 Hz / 640 Hz): 5 pulses matching 3350ms cadence
      const pulseDur = 0.55;
      const pauseDur = 0.15;
      const halfDur = pulseDur / 2;
      for (let i = 0; i < 5; i += 1) {
        const pulseStart = baseTime + i * (pulseDur + pauseDur);
        this._scheduleTone(ctx, {
          type: 'sawtooth',
          frequency: 960,
          startTime: pulseStart,
          duration: halfDur,
          peakGain: 0.18,
        });
        this._scheduleTone(ctx, {
          type: 'sawtooth',
          frequency: 640,
          startTime: pulseStart + halfDur,
          duration: halfDur,
          peakGain: 0.18,
        });
      }
      return;
    }

    if (normalized === DRILL_PHASES.ENDED) {
      // Gentle ascending "All Clear" chime (C5 -> E5 -> G5), 2 steady phrases matching 3000ms cadence
      const phraseOffsets = [0, 1.8];
      const phraseNotes = [
        { freq: 523.25, offset: 0, dur: 0.35 },
        { freq: 659.25, offset: 0.32, dur: 0.35 },
        { freq: 783.99, offset: 0.64, dur: 0.56 },
      ];
      phraseOffsets.forEach((phraseOffset) => {
        phraseNotes.forEach((note) => {
          this._scheduleTone(ctx, {
            type: 'sine',
            frequency: note.freq,
            startTime: baseTime + phraseOffset + note.offset,
            duration: note.dur,
            peakGain: 0.18,
          });
        });
      });
      return;
    }

    // Default / DCH (Drop, Cover & Hold): 3 heavy pulsing emergency bursts matching 3200ms cadence
    const pulseDur = 0.9;
    const pauseDur = 0.25;
    for (let i = 0; i < 3; i += 1) {
      const start = baseTime + i * (pulseDur + pauseDur);
      this._scheduleTone(ctx, {
        type: 'square',
        frequency: 820,
        startTime: start,
        duration: pulseDur,
        peakGain: 0.15,
      });
      this._scheduleTone(ctx, {
        type: 'triangle',
        frequency: 615,
        startTime: start,
        duration: pulseDur,
        peakGain: 0.1,
      });
    }
  }

  _schedulePulsePattern(ctx, phase, baseTime) {
    const normalized = typeof phase === 'string' ? phase.toLowerCase() : DRILL_PHASES.DCH;

    if (normalized === DRILL_PHASES.EVACUATE) {
      // 1.8s urgent alternating two-tone siren burst (960 Hz / 640 Hz):
      // 3x (0.35s on + 0.13s gap) + 0.36s = 1.80s
      const pulseDurations = [0.35, 0.35, 0.35, 0.36];
      const gapDur = 0.13;
      let offset = 0;
      for (const dur of pulseDurations) {
        const halfDur = dur / 2;
        this._scheduleTone(ctx, {
          type: 'sawtooth',
          frequency: 960,
          startTime: baseTime + offset,
          duration: halfDur,
          peakGain: 0.24,
        });
        this._scheduleTone(ctx, {
          type: 'sawtooth',
          frequency: 640,
          startTime: baseTime + offset + halfDur,
          duration: halfDur,
          peakGain: 0.24,
        });
        offset += dur + gapDur;
      }
      return;
    }

    if (normalized === DRILL_PHASES.ENDED) {
      // Single ascending "All Clear" phrase (1.2s)
      const phraseNotes = [
        { freq: 523.25, offset: 0, dur: 0.35 },
        { freq: 659.25, offset: 0.32, dur: 0.35 },
        { freq: 783.99, offset: 0.64, dur: 0.56 },
      ];
      phraseNotes.forEach((note) => {
        this._scheduleTone(ctx, {
          type: 'sine',
          frequency: note.freq,
          startTime: baseTime + note.offset,
          duration: note.dur,
          peakGain: 0.18,
        });
      });
      return;
    }

    // Default / DCH (Drop, Cover & Hold): 1.8s burst (0.8s on, 0.2s gap, 0.8s on)
    const pulseOffsets = [0, 1.0];
    for (const offset of pulseOffsets) {
      const start = baseTime + offset;
      this._scheduleTone(ctx, {
        type: 'square',
        frequency: 820,
        startTime: start,
        duration: 0.8,
        peakGain: 0.22,
      });
      this._scheduleTone(ctx, {
        type: 'triangle',
        frequency: 615,
        startTime: start,
        duration: 0.8,
        peakGain: 0.15,
      });
    }
  }

  /**
   * Plays a single ~1.8s alert pulse burst. Gracefully returns `false` without
   * throwing if muted, unsupported, or blocked by browser autoplay policy.
   */
  playAlertPulse(phase, { resumeTimeoutMs = AUDIO_RESUME_TIMEOUT_MS } = {}) {
    if (this._muted) {
      return Promise.resolve(false);
    }

    const ctx = this._ensureContext();
    if (!ctx) {
      return Promise.resolve(false);
    }

    this._stopActiveNodes();
    this._playRequestId += 1;
    const requestId = this._playRequestId;

    const finalizePlay = () => {
      if (
        requestId !== this._playRequestId ||
        this._muted ||
        ctx.state !== 'running'
      ) {
        return false;
      }

      this._unlocked = true;
      const now = typeof ctx.currentTime === 'number' ? ctx.currentTime : 0;
      const baseTime = now + SCHEDULE_LOOKAHEAD_SEC;
      this._schedulePulsePattern(ctx, phase, baseTime);
      return true;
    };

    if (ctx.state === 'running') {
      try {
        return Promise.resolve(finalizePlay());
      } catch {
        return Promise.resolve(false);
      }
    }

    if (ctx.state === 'closed' || typeof ctx.resume !== 'function') {
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      let settled = false;
      let timerId = null;

      const finish = (value) => {
        if (settled) {
          return;
        }
        settled = true;
        if (timerId !== null) {
          clearTimeout(timerId);
          timerId = null;
        }
        resolve(value);
      };

      if (resumeTimeoutMs > 0) {
        timerId = setTimeout(() => {
          try {
            finish(finalizePlay());
          } catch {
            finish(false);
          }
        }, resumeTimeoutMs);
      }

      try {
        Promise.resolve(ctx.resume()).then(
          () => {
            try {
              finish(finalizePlay());
            } catch {
              finish(false);
            }
          },
          () => {
            finish(false);
          },
        );
      } catch {
        finish(false);
      }
    });
  }

  /**
   * Plays a distinct, non-repeating one-shot ascending "All Clear" chime
   * (C5 -> E5 -> G5, ~1.2s) when a live drill transitions to `ended`.
   */
  playAllClearChime({ resumeTimeoutMs = AUDIO_RESUME_TIMEOUT_MS } = {}) {
    return this.playAlertPulse(DRILL_PHASES.ENDED, { resumeTimeoutMs });
  }

  /**
   * Starts a repeating intermittent pulse-pause-repeat audio pattern
   * (~1.8s pulse followed by ~2.7s silence) until `stopAlertSound()` is called.
   */
  startRepeatingAlertSound(
    phase,
    {
      pulseMs = ALERT_PULSE_DURATION_MS,
      pauseMs = ALERT_PAUSE_DURATION_MS,
    } = {},
  ) {
    this.stopAlertSound();

    if (!this.isSupported()) {
      return false;
    }

    this._repeatPhase = phase;
    const cycleMs = Math.max(500, Number(pulseMs) + Number(pauseMs));
    if (!this._muted) {
      void this.playAlertPulse(this._repeatPhase);
    }

    this._repeatIntervalId = setInterval(() => {
      if (!this._muted && this._repeatPhase) {
        void this.playAlertPulse(this._repeatPhase);
      }
    }, cycleMs);

    return true;
  }

  updateRepeatingPhase(phase) {
    if (this._repeatIntervalId === null) {
      return false;
    }
    this._repeatPhase = phase;
    if (!this._muted) {
      void this.playAlertPulse(this._repeatPhase);
    }
    return true;
  }

  async playPhaseAlertSound(phase) {
    if (this._muted) {
      return false;
    }

    const ctx = this._ensureContext();
    if (!ctx) {
      return false;
    }

    this.stopAlertSound();
    const requestId = this._playRequestId;

    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        await ctx.resume();
      }

      // Bail out cleanly if stopped, muted, or superseded while awaiting resume()
      if (requestId !== this._playRequestId || this._muted) {
        return false;
      }

      const now = typeof ctx.currentTime === 'number' ? ctx.currentTime : 0;
      const baseTime = now + SCHEDULE_LOOKAHEAD_SEC;
      this._schedulePhasePattern(ctx, phase, baseTime);
      return true;
    } catch {
      return false;
    }
  }
}

export const SoundService = new SoundServiceImpl();

export function unlockAudio() {
  return SoundService.unlockAudio();
}

export function playPhaseAlertSound(phase) {
  return SoundService.playPhaseAlertSound(phase);
}

export function playAllClearChime(options) {
  return SoundService.playAllClearChime(options);
}

export function stopAlertSound() {
  return SoundService.stopAlertSound();
}

export function isSoundMuted() {
  return SoundService.isMuted();
}

export function setSoundMuted(muted) {
  return SoundService.setMuted(muted);
}

export function toggleSoundMuted() {
  return SoundService.toggleMuted();
}

export function subscribeSoundMute(listener) {
  return SoundService.subscribeMute(listener);
}

export function isAudioSupported() {
  return SoundService.isSupported();
}
