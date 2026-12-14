/**
 * AlertCoordinator.js
 * Shared pure helpers for selecting a campus's active drill and deduplicating
 * identical `drillId:phase` sound/vibration triggers across ActiveDrillWatcher
 * and AlertScreen.
 */

import { DRILL_PHASES } from '../types/models.js';

export function isActiveDrillPhase(phase) {
  return phase === DRILL_PHASES.DCH || phase === DRILL_PHASES.EVACUATE;
}

export function findActiveDrillForCampus(drills, campusId = 'cit-u') {
  if (!Array.isArray(drills) || drills.length === 0) {
    return null;
  }
  const normalizedCampus = (campusId || 'cit-u').trim().toLowerCase();
  return (
    drills.find((drill) => {
      const drillCampus = (drill?.campusId || 'cit-u').trim().toLowerCase();
      return drillCampus === normalizedCampus && isActiveDrillPhase(drill?.phase);
    }) || null
  );
}

export function findLatestDrillForCampus(drills, campusId = 'cit-u') {
  if (!Array.isArray(drills) || drills.length === 0) {
    return null;
  }
  const active = findActiveDrillForCampus(drills, campusId);
  if (active) {
    return active;
  }
  const normalizedCampus = (campusId || 'cit-u').trim().toLowerCase();
  const sameCampus = drills.find(
    (drill) => (drill?.campusId || 'cit-u').trim().toLowerCase() === normalizedCampus,
  );
  return sameCampus || drills[0] || null;
}

/**
 * Bug #9: Separates "Drill Just Ended (All Clear)" from "No Active Drill (Standby)".
 * - `'active'`: an active (`dch` or `evacuate`) drill is currently running for `campusId`.
 * - `'just_ended'`: no drill is active right now, AND a drill that WAS active during
 *   this session (`hadActiveDrillIdInSession`) has now transitioned to `ended`.
 * - `'standby'`: no drill is active and no drill ended during this session (e.g., student
 *   logged in when `drills` is empty or only contains historical `ended` drills).
 *
 * @param {{
 *   drills?: Array<Record<string, any>>,
 *   campusId?: string,
 *   hadActiveDrillIdInSession?: string | null,
 *   justEndedDrill?: Record<string, any> | null,
 * }} params
 * @returns {{
 *   mode: 'active' | 'just_ended' | 'standby',
 *   drill: Record<string, any> | null,
 *   phase: string | null,
 * }}
 */
export function resolveStudentDrillDisplayState({
  drills = [],
  campusId = 'cit-u',
  hadActiveDrillIdInSession = null,
  justEndedDrill = null,
} = {}) {
  const list = Array.isArray(drills) ? drills : [];
  const active = findActiveDrillForCampus(list, campusId);
  if (active) {
    return {
      mode: 'active',
      drill: active,
      phase: active.phase,
    };
  }

  const trackedId = String(hadActiveDrillIdInSession || '').trim();
  if (trackedId) {
    const matchedEnded = list.find(
      (d) => d?.id === trackedId && d.phase === DRILL_PHASES.ENDED,
    );
    if (matchedEnded) {
      return {
        mode: 'just_ended',
        drill: matchedEnded,
        phase: DRILL_PHASES.ENDED,
      };
    }
  }

  if (justEndedDrill && justEndedDrill.phase === DRILL_PHASES.ENDED) {
    return {
      mode: 'just_ended',
      drill: justEndedDrill,
      phase: DRILL_PHASES.ENDED,
    };
  }

  return {
    mode: 'standby',
    drill: null,
    phase: null,
  };
}

export function getDrillPhaseEventKey(drill) {
  if (!drill?.id || !drill?.phase) {
    return null;
  }
  return `${drill.id}:${drill.phase}`;
}

const triggeredKeys = new Map();

export function markPhaseAlertTriggered(eventKey, now = Date.now()) {
  if (!eventKey) {
    return;
  }
  triggeredKeys.set(eventKey, now);
}

/**
 * Atomically checks whether `eventKey` (`drillId:phase`) has already fired in this
 * session. Returns `true` only on the first call for that key, marking it claimed.
 */
export function claimPhaseAlertTrigger(eventKey, now = Date.now()) {
  if (!eventKey) {
    return false;
  }
  if (triggeredKeys.has(eventKey)) {
    return false;
  }
  triggeredKeys.set(eventKey, now);
  return true;
}

export function hasPhaseAlertTriggered(eventKey) {
  if (!eventKey) {
    return false;
  }
  return triggeredKeys.has(eventKey);
}

export function wasPhaseAlertRecentlyTriggered(eventKey, windowMs = 4000, now = Date.now()) {
  if (!eventKey || !triggeredKeys.has(eventKey)) {
    return false;
  }
  const at = triggeredKeys.get(eventKey);
  return now - at < windowMs;
}

export function resetPhaseAlertTracker() {
  triggeredKeys.clear();
}

/**
 * Background-capable drill alert controller used by ActiveDrillWatcher directly
 * inside the Firestore snapshot callback (without blocking on foreground
 * visibility or a React render/effect flush) as well as on foreground resume.
 */
export function createDrillAlertCoordinator({
  alertLoop,
  localNotificationService = null,
  getCampusId = () => 'cit-u',
  isBackgrounded = () => false,
} = {}) {
  let lastAlertedKey = null;
  let lastForegroundAlertedKey = null;
  let lastNotifiedKey = null;
  let trackedActiveDrillId = null;
  let latestDrills = [];

  function triggerAlertForPhase(activeDrill, eventKey) {
    if (typeof alertLoop?.updatePhase === 'function') {
      alertLoop.updatePhase({
        phase: activeDrill.phase,
        eventKey,
        reAlertIfSilenced: true,
      });
    } else {
      alertLoop?.start?.({ phase: activeDrill.phase, eventKey });
    }
  }

  function handleDrillsSnapshot(drills) {
    const list = Array.isArray(drills) ? drills : [];
    latestDrills = list;
    const campusId = getCampusId() || 'cit-u';
    const backgrounded = Boolean(isBackgrounded());
    const activeDrill = findActiveDrillForCampus(list, campusId);

    if (activeDrill) {
      trackedActiveDrillId = activeDrill.id;
      const eventKey = getDrillPhaseEventKey(activeDrill);

      if (eventKey) {
        if (backgrounded && lastNotifiedKey !== eventKey) {
          lastNotifiedKey = eventKey;
          void localNotificationService?.sendPhaseLocalNotification?.({
            drillId: activeDrill.id,
            phase: activeDrill.phase,
            title: activeDrill.title,
          });
        }

        const isNewPhaseEvent = lastAlertedKey !== eventKey;
        const activePhaseMismatch =
          Boolean(alertLoop?.isActive?.()) &&
          alertLoop?.getState?.()?.phase !== activeDrill.phase;

        if (isNewPhaseEvent || activePhaseMismatch) {
          lastAlertedKey = eventKey;
          claimPhaseAlertTrigger(eventKey);
          triggerAlertForPhase(activeDrill, eventKey);
        }

        if (!backgrounded) {
          lastForegroundAlertedKey = eventKey;
        }
      }

      return { activeDrill, eventKey, backgrounded };
    }

    // No active drill (standby or transitioned to ENDED):
    const previousDrillId = trackedActiveDrillId;
    if (previousDrillId) {
      const endedDrill = list.find(
        (d) => d.id === previousDrillId && d.phase === DRILL_PHASES.ENDED,
      );
      trackedActiveDrillId = null;

      if (endedDrill) {
        const endedKey = getDrillPhaseEventKey(endedDrill);
        if (endedKey && backgrounded && lastNotifiedKey !== endedKey) {
          lastNotifiedKey = endedKey;
          void localNotificationService?.sendPhaseLocalNotification?.({
            drillId: endedDrill.id,
            phase: DRILL_PHASES.ENDED,
            title: endedDrill.title,
          });
        }

        if (endedKey && lastAlertedKey !== endedKey) {
          lastAlertedKey = endedKey;
          claimPhaseAlertTrigger(endedKey);
          if (typeof alertLoop?.playAllClear === 'function') {
            alertLoop.playAllClear();
          } else {
            alertLoop?.stop?.({ silenceCurrentKey: false });
          }
          return {
            activeDrill: null,
            endedDrill,
            eventKey: endedKey,
            backgrounded,
          };
        }
      }
    }

    if (alertLoop?.isActive?.()) {
      alertLoop.stop({ silenceCurrentKey: false });
    }

    return { activeDrill: null, eventKey: null, backgrounded };
  }

  function handleForegroundResume(drills = latestDrills) {
    const list = Array.isArray(drills) ? drills : [];
    const campusId = getCampusId() || 'cit-u';
    const activeDrill = findActiveDrillForCampus(list, campusId);
    if (!activeDrill) {
      return { activeDrill: null, eventKey: null };
    }

    const eventKey = getDrillPhaseEventKey(activeDrill);
    if (eventKey && lastForegroundAlertedKey !== eventKey) {
      lastForegroundAlertedKey = eventKey;
      lastAlertedKey = eventKey;
      claimPhaseAlertTrigger(eventKey);
      if (typeof alertLoop?.resumeOnForeground === 'function') {
        alertLoop.resumeOnForeground({ phase: activeDrill.phase, eventKey });
      } else {
        alertLoop?.start?.({ phase: activeDrill.phase, eventKey });
      }
    }

    return { activeDrill, eventKey };
  }

  function reset({ stopLoop = false } = {}) {
    lastAlertedKey = null;
    lastForegroundAlertedKey = null;
    lastNotifiedKey = null;
    trackedActiveDrillId = null;
    latestDrills = [];
    if (stopLoop) {
      alertLoop?.stop?.({ silenceCurrentKey: false });
    }
  }

  return {
    handleDrillsSnapshot,
    handleForegroundResume,
    reset,
  };
}
