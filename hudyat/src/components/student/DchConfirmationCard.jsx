import { useState } from 'react';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import {
  formatConfirmationMethod,
  formatConfirmationTime,
} from './stepConfirmationFormatters.js';

/**
 * Phase 1 (Drop, Cover & Hold) 1-tap safety confirmation card.
 * Uses strict Amber (#F59E0B) with high-contrast dark text (#111827) prior to
 * confirmation, and switches to a high-contrast green Success Confirmation
 * card once Step 1 is confirmed.
 */
export default function DchConfirmationCard({
  note,
  onNoteChange,
  submitting,
  saved,
  sosLocked = false,
  onConfirm,
}) {
  const [isEditing, setIsEditing] = useState(false);

  if (saved && !isEditing) {
    const confirmedTime = formatConfirmationTime(saved);
    const methodLabel = formatConfirmationMethod(saved);

    return (
      <Card
        role="status"
        aria-live="polite"
        tone="success"
        className="border-2 border-[#15803D] bg-[#F0FDF4] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge status="safe">Step 1 Confirmed</StatusBadge>
          <span className="text-xs font-semibold text-[#166534] tabular-nums hudyat-tabular">
            {confirmedTime ? `Confirmed at ${confirmedTime}` : 'Recorded'}
          </span>
        </div>

        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#15803D] text-white"
          >
            <HudyatIcon name="check-circle" className="h-6 w-6" />
          </span>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-[#14532D]">
              Drop, Cover &amp; Hold Confirmed
            </h2>
            <p className="text-base sm:text-sm font-medium text-[#166534]">
              Your Step 1 safety status has been recorded ({methodLabel}). Stay
              under cover until the Evacuate signal sounds.
            </p>
            {saved.note && (
              <p className="text-xs font-semibold text-[#14532D]">
                Note: {saved.note}
              </p>
            )}
          </div>
        </div>

        <div className="pt-1">
          <Button
            variant="secondary"
            size="sm"
            disabled={sosLocked}
            onClick={() => setIsEditing(true)}
          >
            Update Note / Re-confirm
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card
      tone="warning"
      className="border-2 border-[#F59E0B] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge status="dch" pulse>
          Phase 1 — Drop, Cover &amp; Hold On
        </StatusBadge>
        {saved && <StatusBadge status="safe">Confirmed</StatusBadge>}
      </div>

      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F59E0B] text-[#111827]"
        >
          <HudyatIcon name="shield" className="h-6 w-6" />
        </span>
        <div>
          <h2 className="text-xl font-bold text-[#111827]">
            1-Tap Safety Confirmation
          </h2>
          <p className="mt-1 text-base sm:text-sm font-medium text-[#1F2937]">
            Stay under a sturdy desk or table and hold on. No QR scan is needed
            during Phase 1 — tap once below when you are safely taking cover.
          </p>
        </div>
      </div>

      <label className="block">
        <span className="block text-sm font-semibold text-[#111827] mb-1.5">
          Optional Note
        </span>
        <input
          type="text"
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
          placeholder="e.g., Taking cover in Room NGE-301"
          className="hudyat-input"
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="dch"
          fullWidth={!isEditing}
          disabled={submitting || sosLocked}
          onClick={async () => {
            await onConfirm();
            setIsEditing(false);
          }}
          className="min-h-14 text-base font-semibold flex-1"
        >
          {sosLocked
            ? 'Confirmation Paused (Active SOS Pending)'
            : submitting
              ? 'Confirming…'
              : saved
                ? 'Save Updated Confirmation'
                : 'Confirm Drop, Cover & Hold'}
        </Button>

        {isEditing && (
          <Button
            variant="secondary"
            onClick={() => setIsEditing(false)}
          >
            Cancel
          </Button>
        )}
      </div>
    </Card>
  );
}
