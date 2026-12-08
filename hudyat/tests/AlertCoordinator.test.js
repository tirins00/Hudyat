import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  claimPhaseAlertTrigger,
  createDrillAlertCoordinator,
  findActiveDrillForCampus,
  findLatestDrillForCampus,
  getDrillPhaseEventKey,
  hasPhaseAlertTriggered,
  markPhaseAlertTriggered,
  resetPhaseAlertTracker,
  wasPhaseAlertRecentlyTriggered,
} from '../src/services/AlertCoordinator.js';
import { DRILL_PHASES } from '../src/types/models.js';

describe('AlertCoordinator', () => {
  afterEach(() => {
    resetPhaseAlertTracker();
  });

  it('selects only active (dch/evacuate) drills matching the student campus', () => {
    const drills = [
      { id: 'd-other', campusId: 'other-campus', phase: DRILL_PHASES.DCH },
      { id: 'd-ended', campusId: 'cit-u', phase: DRILL_PHASES.ENDED },
      { id: 'd-active', campusId: 'cit-u', phase: DRILL_PHASES.EVACUATE },
    ];

    expect(findActiveDrillForCampus(drills, 'cit-u')?.id).toBe('d-active');
    expect(
      findActiveDrillForCampus(
        [{ id: 'd-ended', campusId: 'cit-u', phase: DRILL_PHASES.ENDED }],
        'cit-u',
      ),
    ).toBeNull();
  });

  it('falls back to the latest ended drill for the campus when no active drill exists', () => {
    const drills = [
      { id: 'd-other', campusId: 'other', phase: DRILL_PHASES.DCH },
      { id: 'd-ended', campusId: 'cit-u', phase: DRILL_PHASES.ENDED },
    ];

    expect(findLatestDrillForCampus(drills, 'cit-u')?.id).toBe('d-ended');
  });

  it('deduplicates identical drillId:phase alert triggers across watcher and AlertScreen', () => {
    const dchKey = getDrillPhaseEventKey({ id: 'drill-1', phase: DRILL_PHASES.DCH });
    const evacKey = getDrillPhaseEventKey({ id: 'drill-1', phase: DRILL_PHASES.EVACUATE });

    expect(dchKey).toBe('drill-1:dch');
    expect(hasPhaseAlertTriggered(dchKey)).toBe(false);

    // First claim succeeds; subsequent claims for same drillId:phase return false
    expect(claimPhaseAlertTrigger(dchKey, 1000)).toBe(true);
    expect(hasPhaseAlertTriggered(dchKey)).toBe(true);
    expect(claimPhaseAlertTrigger(dchKey, 2000)).toBe(false);
    expect(claimPhaseAlertTrigger(dchKey, 60000)).toBe(false);

    // Advancing to a new phase claims cleanly
    expect(claimPhaseAlertTrigger(evacKey, 65000)).toBe(true);
    expect(claimPhaseAlertTrigger(evacKey, 66000)).toBe(false);
  });

  it('keeps time-window helper compatible for callers checking recent triggers', () => {
    const key = getDrillPhaseEventKey({ id: 'drill-2', phase: DRILL_PHASES.DCH });
    expect(wasPhaseAlertRecentlyTriggered(key, 4000, 1000)).toBe(false);

    markPhaseAlertTriggered(key, 1000);
    expect(wasPhaseAlertRecentlyTriggered(key, 4000, 2500)).toBe(true);
    expect(wasPhaseAlertRecentlyTriggered(key, 4000, 6000)).toBe(false);
  });

  it('coordinates background notifications, live phase transitions, and All Clear teardown on drill end', () => {
    const alertLoop = {
      active: false,
      phase: null,
      isActive() {
        return this.active;
      },
      getState() {
        return { active: this.active, phase: this.phase };
      },
      updatePhase: vi.fn(({ phase }) => {
        alertLoop.active = true;
        alertLoop.phase = phase;
        return true;
      }),
      resumeOnForeground: vi.fn(() => true),
      stop: vi.fn(() => {
        alertLoop.active = false;
        alertLoop.phase = null;
      }),
    };
    const sendPhaseLocalNotification = vi.fn(async () => true);

    const coordinator = createDrillAlertCoordinator({
      alertLoop,
      localNotificationService: { sendPhaseLocalNotification },
      getCampusId: () => 'cit-u',
      isBackgrounded: () => true,
    });

    coordinator.handleDrillsSnapshot([
      { id: 'd9', campusId: 'cit-u', phase: DRILL_PHASES.DCH, title: 'Q4 Drill' },
    ]);
    expect(alertLoop.updatePhase).toHaveBeenCalledWith({
      phase: DRILL_PHASES.DCH,
      eventKey: 'd9:dch',
      reAlertIfSilenced: true,
    });
    expect(sendPhaseLocalNotification).toHaveBeenCalledTimes(1);

    coordinator.handleDrillsSnapshot([
      { id: 'd9', campusId: 'cit-u', phase: DRILL_PHASES.EVACUATE, title: 'Q4 Drill' },
    ]);
    expect(alertLoop.updatePhase).toHaveBeenCalledWith({
      phase: DRILL_PHASES.EVACUATE,
      eventKey: 'd9:evacuate',
      reAlertIfSilenced: true,
    });
    expect(sendPhaseLocalNotification).toHaveBeenCalledTimes(2);

    coordinator.handleDrillsSnapshot([
      { id: 'd9', campusId: 'cit-u', phase: DRILL_PHASES.ENDED, title: 'Q4 Drill' },
    ]);
    expect(alertLoop.stop).toHaveBeenCalledWith({ silenceCurrentKey: false });
    expect(sendPhaseLocalNotification).toHaveBeenLastCalledWith({
      drillId: 'd9',
      phase: DRILL_PHASES.ENDED,
      title: 'Q4 Drill',
    });
  });

  it('plays one-shot All Clear chime + vibration on live evacuate -> ended transition, but NOT when initial drill is already ended', () => {
    const alertLoop = {
      active: false,
      phase: null,
      isActive() {
        return this.active;
      },
      getState() {
        return { active: this.active, phase: this.phase };
      },
      updatePhase: vi.fn(({ phase }) => {
        alertLoop.active = true;
        alertLoop.phase = phase;
        return true;
      }),
      playAllClear: vi.fn(() => {
        alertLoop.active = false;
        alertLoop.phase = null;
        return true;
      }),
      stop: vi.fn(() => {
        alertLoop.active = false;
        alertLoop.phase = null;
      }),
    };
    const sendPhaseLocalNotification = vi.fn(async () => true);

    const coordinator = createDrillAlertCoordinator({
      alertLoop,
      localNotificationService: { sendPhaseLocalNotification },
      getCampusId: () => 'cit-u',
      isBackgrounded: () => true,
    });

    // Initial load with an already-ended drill must NOT fire All Clear or notify
    coordinator.handleDrillsSnapshot([
      { id: 'd-old', campusId: 'cit-u', phase: DRILL_PHASES.ENDED, title: 'Past Drill' },
    ]);
    expect(alertLoop.playAllClear).not.toHaveBeenCalled();
    expect(sendPhaseLocalNotification).not.toHaveBeenCalled();

    // Live drill starts in evacuate, then transitions to ended -> fires playAllClear once
    coordinator.handleDrillsSnapshot([
      { id: 'd-live', campusId: 'cit-u', phase: DRILL_PHASES.EVACUATE, title: 'Live Drill' },
    ]);
    expect(alertLoop.updatePhase).toHaveBeenCalledTimes(1);

    coordinator.handleDrillsSnapshot([
      { id: 'd-live', campusId: 'cit-u', phase: DRILL_PHASES.ENDED, title: 'Live Drill' },
    ]);
    expect(alertLoop.playAllClear).toHaveBeenCalledTimes(1);
    expect(sendPhaseLocalNotification).toHaveBeenLastCalledWith({
      drillId: 'd-live',
      phase: DRILL_PHASES.ENDED,
      title: 'Live Drill',
    });

    // Repeated ended snapshots must NOT replay All Clear
    coordinator.handleDrillsSnapshot([
      { id: 'd-live', campusId: 'cit-u', phase: DRILL_PHASES.ENDED, title: 'Live Drill' },
    ]);
    expect(alertLoop.playAllClear).toHaveBeenCalledTimes(1);
  });
});
