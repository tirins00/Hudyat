/**
 * Pure dismissal and state-flow helpers for LogoutConfirmModal.
 */

export function shouldDismissOnEscape(event, isLoggingOut = false) {
  return Boolean(event && event.key === 'Escape' && !isLoggingOut);
}

export function shouldDismissOnBackdropClick(event, isLoggingOut = false) {
  return Boolean(
    event && event.target === event.currentTarget && !isLoggingOut,
  );
}

/**
 * Pure controller matching the `useLogoutConfirm` state transitions so
 * cancel / confirm / Escape / backdrop flows can be verified deterministically.
 */
export function createLogoutConfirmFlow({
  logout,
  onOpenChange,
  onLoggingOutChange,
  onLoggedOut,
} = {}) {
  let isOpen = false;
  let isLoggingOut = false;

  const setOpen = (next) => {
    isOpen = next;
    onOpenChange?.(next);
  };

  const setLoggingOut = (next) => {
    isLoggingOut = next;
    onLoggingOutChange?.(next);
  };

  return {
    getState: () => ({ isOpen, isLoggingOut }),
    requestLogout: () => {
      if (!logout || isLoggingOut) {
        return false;
      }
      setOpen(true);
      return true;
    },
    cancelLogout: () => {
      if (isLoggingOut) {
        return false;
      }
      setOpen(false);
      return true;
    },
    handleKeyDown: (event) => {
      if (isOpen && shouldDismissOnEscape(event, isLoggingOut)) {
        setOpen(false);
        return true;
      }
      return false;
    },
    handleBackdropClick: (event) => {
      if (isOpen && shouldDismissOnBackdropClick(event, isLoggingOut)) {
        setOpen(false);
        return true;
      }
      return false;
    },
    confirmLogout: async () => {
      if (!logout || isLoggingOut) {
        return false;
      }
      setLoggingOut(true);
      try {
        await logout();
        setOpen(false);
        onLoggedOut?.();
        return true;
      } finally {
        setLoggingOut(false);
      }
    },
  };
}
