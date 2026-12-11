import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Phase 1 (Drop, Cover & Hold) 1-tap safety confirmation card.
 * Uses strict Amber (#F59E0B) with high-contrast dark text (#111827).
 */
export default function DchConfirmationCard({
  note,
  onNoteChange,
  submitting,
  saved,
  sosLocked = false,
  onConfirm,
}) {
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
          <h2 className="text-xl font-extrabold text-[#111827]">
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

      <Button
        variant="dch"
        fullWidth
        disabled={submitting || sosLocked}
        onClick={onConfirm}
        className="min-h-14 text-base font-extrabold"
      >
        {sosLocked
          ? 'Confirmation Paused (Active SOS Pending)'
          : submitting
            ? 'Confirming…'
            : saved
              ? 'Drop, Cover & Hold Confirmed (Tap to Update)'
              : 'Confirm Drop, Cover & Hold'}
      </Button>
    </Card>
  );
}
