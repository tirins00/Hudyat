import { useState } from 'react';
import QrCameraScanner from '../QrCameraScanner.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import ManualAssemblyFallback from './ManualAssemblyFallback.jsx';
import {
  formatConfirmationMethod,
  formatConfirmationTime,
} from './stepConfirmationFormatters.js';

const EVACUATION_SAFETY_STEPS = Object.freeze([
  { id: 'dch', label: 'Completed Drop, Cover, and Hold On during shaking' },
  { id: 'stairs', label: 'Evacuated using stairs only (no elevators)' },
  {
    id: 'assembly',
    label: 'Arrived at designated Assembly Area and verified code',
  },
]);

/**
 * Phase 2 (Evacuate) assembly QR check-in flow wrapping `<QrCameraScanner>`,
 * `<ManualAssemblyFallback>`, numbered safety instructions, and safe arrival CTA.
 */
export default function EvacuationCheckInCard({
  expectedCampusId,
  hintCode,
  showManualFallback,
  onToggleManualFallback,
  manualCodeInput,
  onManualCodeChange,
  onQrDecoded,
  onVerifyManualCode,
  verifiedScan,
  onResetScan,
  scanError,
  note,
  onNoteChange,
  submitting,
  saved = null,
  sosLocked = false,
  confirmSectionRef,
  assistedCheckInPath,
  onSubmit,
}) {
  const [rescanning, setRescanning] = useState(false);

  if (saved && !rescanning) {
    const zoneLabel = saved.nodeId || saved.currentNodeId || 'Assembly Area';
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
          <StatusBadge status="safe">Step 2 Confirmed · Checked In</StatusBadge>
          {confirmedTime && (
            <span className="text-xs font-semibold text-[#166534] tabular-nums hudyat-tabular">
              Confirmed at {confirmedTime}
            </span>
          )}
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
              Safe Arrival Confirmed
            </h2>
            <p className="text-base sm:text-sm font-medium text-[#166534]">
              You are accounted for at{' '}
              <strong className="font-bold text-[#14532D]">{zoneLabel}</strong>{' '}
              via {methodLabel}. Remain at your assembly area until the All Clear
              signal is given.
            </p>
            {saved.qrCode && (
              <p className="text-xs font-mono font-semibold text-[#166534]">
                Verified Code: {saved.qrCode}
              </p>
            )}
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
            onClick={() => {
              setRescanning(true);
              onResetScan?.();
            }}
          >
            Rescan / Update Assembly Code
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <form
      onSubmit={async (event) => {
        await onSubmit(event);
        setRescanning(false);
      }}
      className="space-y-5"
    >
      <Card className="border-t-4 border-t-[#C2410C] space-y-4">
        <div className="space-y-2">
          <StatusBadge status="evacuate" pulse>
            Phase 2 — Evacuation &amp; Assembly Check-In
          </StatusBadge>
          <h2 className="text-lg font-bold text-slate-900">
            1. Scan Official Assembly Area QR Code
          </h2>
          <p className="text-base sm:text-sm font-normal text-slate-600">
            Proceed to your designated assembly area using stairs only and scan
            the posted{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-navy">
              HUDYAT|{expectedCampusId}|assembly|…
            </code>{' '}
            QR code to check in and record your safe arrival.
          </p>
        </div>

        <QrCameraScanner
          elementId="hudyat-step-assembly-qr-reader"
          onScan={onQrDecoded}
          disabled={submitting}
        />

        <ManualAssemblyFallback
          open={showManualFallback}
          onToggle={onToggleManualFallback}
          expectedCampusId={expectedCampusId}
          hintCode={hintCode}
          manualCodeInput={manualCodeInput}
          onManualCodeChange={onManualCodeChange}
          onVerifyManualCode={onVerifyManualCode}
          submitting={submitting}
          assistedCheckInPath={assistedCheckInPath}
        />

        {scanError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[#B91C1C]/40 bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#991B1B]"
          >
            <HudyatIcon
              name="warning"
              className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]"
            />
            <span>Code Rejected: {scanError}</span>
          </div>
        )}

        {verifiedScan && (
          <div
            role="status"
            className="rounded-xl border border-[#15803D]/40 bg-[#F0FDF4] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <HudyatIcon
                name="check-circle"
                className="mt-0.5 h-6 w-6 shrink-0 text-[#15803D]"
              />
              <div>
                <p className="text-xs font-semibold text-[#15803D]">
                  {verifiedScan.method === 'manual_code'
                    ? 'Printed Assembly Code Verified'
                    : 'Assembly QR Verified'}
                </p>
                <p className="text-base sm:text-sm font-semibold text-slate-900">
                  Assembly Area: {verifiedScan.nodeId} (Campus:{' '}
                  {verifiedScan.campusId})
                </p>
                <p className="text-xs font-mono text-[#166534]">
                  {verifiedScan.qrCode}
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={onResetScan}>
              Rescan / Change Code
            </Button>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card title="2. Evacuation Safety Steps">
          <ol className="space-y-2.5">
            {EVACUATION_SAFETY_STEPS.map((step, idx) => (
              <li
                key={step.id}
                className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-semibold text-white tabular-nums"
                >
                  {idx + 1}
                </span>
                <span className="text-base sm:text-sm font-medium text-slate-900">
                  {step.label}
                </span>
              </li>
            ))}
          </ol>
        </Card>

        <Card
          ref={confirmSectionRef}
          tone={verifiedScan ? 'success' : 'default'}
          title="3. Confirm Safe Arrival at Assembly"
          className={`space-y-4 transition-all ${
            verifiedScan ? 'ring-2 ring-[#15803D]/50' : ''
          }`}
        >
          <label className="block">
            <span className="block text-sm font-semibold text-slate-900 mb-1.5">
              Optional Note
            </span>
            <input
              type="text"
              value={note}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder="e.g., Arrived with Section CS-3A"
              className="hudyat-input"
            />
          </label>

          {!verifiedScan ? (
            <p className="rounded-xl border border-[#D97706]/50 bg-[#FFFBEB] px-3.5 py-2.5 text-sm sm:text-xs font-semibold text-[#111827]">
              Scan the {expectedCampusId} Assembly Area QR code (or verify the
              printed assembly code) above to unlock check-in.
            </p>
          ) : (
            <p className="rounded-xl border border-[#15803D]/40 bg-white px-3.5 py-2.5 text-sm sm:text-xs font-semibold text-[#14532D]">
              Ready to record safe arrival &amp; assembly check-in at{' '}
              {verifiedScan.nodeId}.
            </p>
          )}

          <Button
            type="submit"
            variant="success"
            fullWidth
            disabled={!verifiedScan || submitting || sosLocked}
            className="min-h-14 text-base font-semibold"
          >
            {sosLocked
              ? 'Check-In Paused (Active SOS Pending)'
              : submitting
                ? 'Recording Safe Arrival…'
                : 'Confirm Safe Arrival at Assembly'}
          </Button>
        </Card>
      </div>
    </form>
  );
}
