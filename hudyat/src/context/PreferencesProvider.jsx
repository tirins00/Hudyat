import { useCallback, useMemo, useState } from 'react';
import {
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
