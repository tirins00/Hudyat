import { useEffect, useRef } from 'react';
import {
  shouldDismissOnBackdropClick,
  shouldDismissOnEscape,
} from '../../utils/logoutConfirm.js';
import Button from './Button.jsx';

/**
 * Accessible logout confirmation dialog shared by the desktop sidebar,
 * mobile top header bar, and Settings page.
 * Supports Escape-key and backdrop dismissal and enforces >=48px touch targets.
 */
export default function LogoutConfirmModal({
  open,
  onCancel,
  onConfirm,
  isLoggingOut = false,
  userEmail = null,
}) {
  const cancelButtonRef = useRef(null);

  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      return undefined;
    }

    if (cancelButtonRef.current && typeof cancelButtonRef.current.focus === 'function') {
      cancelButtonRef.current.focus();
    }

    function handleKeyDown(event) {
      if (shouldDismissOnEscape(event, isLoggingOut)) {
        onCancel?.();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, isLoggingOut, onCancel]);

  if (!open) {
    return null;
  }

  function handleBackdropClick(event) {
    if (shouldDismissOnBackdropClick(event, isLoggingOut)) {
      onCancel?.();
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-confirm-title"
      aria-describedby="logout-confirm-description"
      data-testid="logout-confirm-backdrop"
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-5">
        <div className="space-y-2">
          <h2
            id="logout-confirm-title"
            className="text-xl font-extrabold text-slate-950"
          >
            Confirm Log Out
          </h2>
          <p
            id="logout-confirm-description"
            className="text-sm font-medium text-slate-700"
          >
            {userEmail
              ? `Are you sure you want to log out of ${userEmail}? You will need to sign in again to access drill tools.`
              : 'Are you sure you want to log out? You will need to sign in again to access drill tools.'}
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-1">
          <Button
            ref={cancelButtonRef}
            variant="secondary"
            onClick={onCancel}
            disabled={isLoggingOut}
            className="min-h-12 min-w-28"
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={onConfirm}
            disabled={isLoggingOut}
            className="min-h-12 min-w-28"
          >
            {isLoggingOut ? 'Logging out…' : 'Log Out'}
          </Button>
        </div>
      </div>
    </div>
  );
}
