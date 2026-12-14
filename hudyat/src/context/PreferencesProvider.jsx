import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  PREFERENCES_STORAGE_KEYS,
  PreferencesContext,
  readShowDemoControls,
  readSidebarCollapsed,
  writeShowDemoControls,
  writeSidebarCollapsed,
} from './preferencesStore.js';

/**
 * Shared UI preferences provider persisted to localStorage:
 * - `sidebarCollapsed` (default: `false`)
 * - `showDemoControls` (default: `false`)
 */
export function PreferencesProvider({ children }) {
  const [sidebarCollapsed, setSidebarCollapsedState] = useState(() =>
    readSidebarCollapsed(),
  );
  const [showDemoControls, setShowDemoControlsState] = useState(() =>
    readShowDemoControls(),
  );

  const setSidebarCollapsed = useCallback((nextValue) => {
    setSidebarCollapsedState((prev) => {
      const resolved =
        typeof nextValue === 'function' ? Boolean(nextValue(prev)) : Boolean(nextValue);
      writeSidebarCollapsed(resolved);
      return resolved;
    });
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, [setSidebarCollapsed]);

  const setShowDemoControls = useCallback((nextValue) => {
    setShowDemoControlsState((prev) => {
      const resolved =
        typeof nextValue === 'function' ? Boolean(nextValue(prev)) : Boolean(nextValue);
      writeShowDemoControls(resolved);
      return resolved;
    });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return undefined;
    }
    const handleStorage = (event) => {
      if (!event || event.key === PREFERENCES_STORAGE_KEYS.SHOW_DEMO_CONTROLS || event.key === null) {
        setShowDemoControlsState(readShowDemoControls());
      }
      if (!event || event.key === PREFERENCES_STORAGE_KEYS.SIDEBAR_COLLAPSED || event.key === null) {
        setSidebarCollapsedState(readSidebarCollapsed());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const value = useMemo(
    () => ({
      sidebarCollapsed,
      setSidebarCollapsed,
      toggleSidebarCollapsed,
      showDemoControls,
      setShowDemoControls,
    }),
    [
      sidebarCollapsed,
      setSidebarCollapsed,
      toggleSidebarCollapsed,
      showDemoControls,
      setShowDemoControls,
    ],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}
