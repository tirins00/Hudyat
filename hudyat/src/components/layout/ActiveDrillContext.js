import { createContext } from 'react';

/**
 * Shared context populated by `ActiveDrillWatcher` so `AppShell` can stack the
 * persistent "ACTIVE DRILL — Return to Alert" banner cleanly below the mobile
 * sticky top bar and beside the desktop sidebar without overlapping content.
 */
export const ActiveDrillBannerContext = createContext(null);

/**
 * Shared student live session state populated by `ActiveDrillWatcher`:
 * - `activeDrill`: currently active campus drill (`dch` | `evacuate`), or `null`
 * - `justEndedDrill`: set ONLY when an active drill observed in this session ends
 * - `activeSos`: student's unresolved SOS alert (`active` | `acknowledged`), or `null`
 * - `dismissJustEnded`: clears the All Clear banner to return to Standby
 */
export const StudentLiveStateContext = createContext(null);
