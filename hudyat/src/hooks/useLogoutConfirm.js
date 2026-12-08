import { useCallback, useState } from 'react';

/**
 * Shared state hook for opening, cancelling, and confirming logout via
 * LogoutConfirmModal across AppShell (desktop sidebar + mobile header)
 * and SettingsPage.
 */
export function useLogoutConfirm({ logout, onLoggedOut } = {}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const requestLogout = useCallback(() => {
    if (!logout || isLoggingOut) {
      return;
    }
    setIsOpen(true);
  }, [logout, isLoggingOut]);

  const cancelLogout = useCallback(() => {
    if (isLoggingOut) {
      return;
    }
    setIsOpen(false);
  }, [isLoggingOut]);

  const confirmLogout = useCallback(async () => {
    if (!logout || isLoggingOut) {
      return;
    }
    setIsLoggingOut(true);
    try {
      await logout();
      setIsOpen(false);
      onLoggedOut?.();
    } finally {
      setIsLoggingOut(false);
    }
  }, [logout, isLoggingOut, onLoggedOut]);

  return {
    isOpen,
    isLoggingOut,
    requestLogout,
    cancelLogout,
    confirmLogout,
  };
}
