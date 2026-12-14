import Button from '../ui/Button.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * Collapsible manual assembly code entry & peer/teacher assisted check-in fallback
 * for students whose device camera is unavailable during evacuation.
 */
export default function ManualAssemblyFallback({
  open,
  onToggle,
  expectedCampusId,
  hintCode,
  manualCodeInput,
  onManualCodeChange,
  onVerifyManualCode,
  submitting,
  assistedCheckInPath,
}) {
  return (
    <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 space-y-3">
      <Button
        variant="ghost"
        fullWidth
        aria-expanded={open}
        onClick={onToggle}
        className="justify-between px-3 text-left text-navy"
      >
        <span>Camera not working? Enter zone code manually</span>
        <span aria-hidden="true" className="text-xs font-semibold text-signal">
          {open ? 'Hide ▲' : 'Show ▼'}
        </span>
      </Button>

      {open && (
        <div className="space-y-4 border-t border-slate-200 pt-4">
          <div className="space-y-2.5">
            <p className="text-sm font-semibold text-slate-900">
              Option A: Enter Printed Assembly Code
            </p>
            <p className="text-sm sm:text-xs font-normal text-slate-600">
              Type the official assembly code posted on the muster point sign (for
              example:{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold text-navy border border-slate-300">
                {hintCode}
              </code>{' '}
              or{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold text-navy border border-slate-300">
                HUDYAT|{expectedCampusId}|assembly|{hintCode}
              </code>
              ).
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={manualCodeInput}
                onChange={(e) => onManualCodeChange(e.target.value)}
                placeholder={`e.g., ${hintCode}`}
                aria-label="Printed assembly area code"
                className="hudyat-input flex-1 font-mono font-semibold"
              />
              <Button
                variant="accent"
                onClick={onVerifyManualCode}
                disabled={submitting}
              >
                <HudyatIcon name="check-circle" className="h-4 w-4 shrink-0" />
                <span>Verify Printed Code</span>
              </Button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
            <p className="text-sm font-semibold text-slate-900">
              Option B: Peer / Teacher Check-In
            </p>
            <p className="text-sm sm:text-xs font-normal text-slate-600">
              If your phone or camera is unusable, ask a classmate or teacher at
              the assembly area to mark you present via Assisted Check-In.
            </p>
            <Button to={assistedCheckInPath} variant="secondary">
              <HudyatIcon name="users" className="h-4 w-4 shrink-0" />
              <span>Check In a Classmate / Assisted Check-In</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
