import { createContext, useContext } from 'react';

export const PREFERENCES_STORAGE_KEYS = Object.freeze({
  SIDEBAR_COLLAPSED: 'hudyat:sidebarCollapsed',
  SHOW_DEMO_CONTROLS: 'hudyat:showDemoControls',
});

export const DEFAULT_PREFERENCES = Object.freeze({
  sidebarCollapsed: false,
  showDemoControls: false,
});

function getDefaultStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage access
  }
  return null;
}

/**
 * Reads a persisted boolean preference from storage, falling back to `defaultValue`.
 *
 * @param {string} key
 * @param {boolean} [defaultValue]
 * @param {Storage | null} [storage]
 * @returns {boolean}
 */
export function readBooleanPreference(
  key,
  defaultValue = false,
  storage = getDefaultStorage(),
) {
  if (!storage || typeof storage.getItem !== 'function') {
    return defaultValue;
  }
  try {
    const raw = storage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return defaultValue;
  } catch {
    return defaultValue;
  }
}

/**
 * Persists a boolean preference to storage.
 *
 * @param {string} key
 * @param {boolean} value
 * @param {Storage | null} [storage]
 * @returns {boolean}
 */
export function writeBooleanPreference(
  key,
  value,
  storage = getDefaultStorage(),
) {
  const normalized = Boolean(value);
  if (!storage || typeof storage.setItem !== 'function') {
    return normalized;
  }
  try {
    storage.setItem(key, String(normalized));
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
  return normalized;
}

export function readSidebarCollapsed(storage = getDefaultStorage()) {
  return readBooleanPreference(
    PREFERENCES_STORAGE_KEYS.SIDEBAR_COLLAPSED,
    DEFAULT_PREFERENCES.sidebarCollapsed,
    storage,
  );
}

export function writeSidebarCollapsed(collapsed, storage = getDefaultStorage()) {
  return writeBooleanPreference(
    PREFERENCES_STORAGE_KEYS.SIDEBAR_COLLAPSED,
    collapsed,
    storage,
  );
}

export function readShowDemoControls(storage = getDefaultStorage()) {
  return readBooleanPreference(
    PREFERENCES_STORAGE_KEYS.SHOW_DEMO_CONTROLS,
    DEFAULT_PREFERENCES.showDemoControls,
    storage,
  );
}

export function writeShowDemoControls(show, storage = getDefaultStorage()) {
  return writeBooleanPreference(
    PREFERENCES_STORAGE_KEYS.SHOW_DEMO_CONTROLS,
    show,
    storage,
  );
}

export const PreferencesContext = createContext({
  sidebarCollapsed: DEFAULT_PREFERENCES.sidebarCollapsed,
  setSidebarCollapsed: () => {},
  toggleSidebarCollapsed: () => {},
  showDemoControls: DEFAULT_PREFERENCES.showDemoControls,
  setShowDemoControls: () => {},
});

export function usePreferences() {
  return useContext(PreferencesContext);
}
