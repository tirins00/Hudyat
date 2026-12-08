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
