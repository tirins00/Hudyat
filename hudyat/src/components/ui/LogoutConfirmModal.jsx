import { useEffect, useRef } from 'react';
import {
  shouldDismissOnBackdropClick,
  shouldDismissOnEscape,
} from '../../utils/logoutConfirm.js';
import Button from './Button.jsx';

/**
 * Accessible logout confirmation dialog shared by the desktop sidebar and Settings page.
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-deep/60 p-4 pt-[max(1rem,var(--hudyat-sat))] pb-[max(1rem,var(--hudyat-sab))]"
    >
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-[0_24px_48px_-12px_rgba(7,25,49,0.45)] space-y-5">
        <div className="space-y-2">
          <h2
            id="logout-confirm-title"
            className="text-2xl font-bold text-navy"
          >
            Confirm Log Out
          </h2>
          <p
            id="logout-confirm-description"
            className="text-base sm:text-sm font-normal text-slate-600"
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
