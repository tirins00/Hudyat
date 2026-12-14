import { useEffect, useState } from 'react';
import {
  SOS_FALLBACK_ZONES,
  SOS_PRESETS,
  sendSos,
  subscribeToSosAlerts,
} from '../services/SosService.js';
import Button from './ui/Button.jsx';
import Card from './ui/Card.jsx';
import HudyatIcon from './ui/HudyatIcon.jsx';
import StatusBadge from './ui/StatusBadge.jsx';

const PRESET_ICON_BY_ID = Object.freeze({
  injured: 'warning',
  trapped: 'sos-bell',
  'blocked-exit': 'warning',
  helping: 'users',
});

function formatSosTime(sos) {
  const createdAt = sos?.createdAt;
  if (!createdAt) return 'Just now';
  if (typeof createdAt.toDate === 'function') {
    return createdAt.toDate().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
  if (createdAt instanceof Date) {
    return createdAt.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
  return 'Just now';
}

/**
 * Campus Emergency Call-Box SOS sheet (#B91C1C beacon header with signal arcs,
 * tactile one-tap emergency dispatch tiles, and indoor zone selector).
 */
export function SosSheet({
  drillId,
  studentUid,
  studentName,
  defaultZoneId = '',
  zoneOptions = SOS_FALLBACK_ZONES,
  useDemoMode = false,
  onClose,
  onSent,
}) {
  const effectiveZoneOptions =
    Array.isArray(zoneOptions) && zoneOptions.length > 0
      ? zoneOptions
      : SOS_FALLBACK_ZONES;

  const [selectedPreset, setSelectedPreset] = useState(SOS_PRESETS[0].label);
  const [selectedZoneId, setSelectedZoneId] = useState(defaultZoneId);
  const [note, setNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState(null);
  const [sentSosId, setSentSosId] = useState(null);
  const [sentSosSnapshot, setSentSosSnapshot] = useState(null);

  const effectiveSelectedZoneId = effectiveZoneOptions.some(
    (z) => z.nodeId === selectedZoneId,
  )
    ? selectedZoneId
    : effectiveZoneOptions[0].nodeId;

  useEffect(() => {
    if (!sentSosId || !drillId) return;
    const unsub = subscribeToSosAlerts(
      drillId,
      (alerts) => {
        const match = alerts.find((a) => a.id === sentSosId);
        if (match) {
          setSentSosSnapshot(match);
        }
      },
      { useDemoMode, uid: studentUid },
    );
    return () => unsub();
  }, [drillId, sentSosId, studentUid, useDemoMode]);

  const handleSendSos = async () => {
    setError(null);
    setIsSending(true);
    try {
      const zoneObj = effectiveZoneOptions.find(
        (z) => z.nodeId === effectiveSelectedZoneId,
      );
      const created = await sendSos(
        {
          drillId,
          uid: studentUid,
          nodeId: effectiveSelectedZoneId,
          zoneLabel: zoneObj?.label ?? effectiveSelectedZoneId,
          message: selectedPreset,
          note,
        },
        { useDemoMode },
      );
      setSentSosId(created.id);
      setSentSosSnapshot(created);
      onSent?.(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send SOS.');
    } finally {
      setIsSending(false);
    }
  };

  const confirmationStatusLabel =
    sentSosSnapshot?.status === 'resolved'
      ? 'Resolved'
      : sentSosSnapshot?.status === 'acknowledged'
        ? 'Acknowledged'
        : 'Sent';

  return (
    <Card
      aria-label="Emergency SOS"
      padding="none"
      className="overflow-hidden border-2 border-[#B91C1C]"
    >
      {/* Campus Emergency Call-Box Header with Radiating Signal Arcs */}
      <div className="relative overflow-hidden bg-[#B91C1C] px-4 py-4 sm:px-5 sm:py-5 text-white flex items-start justify-between gap-3">
        <svg
          aria-hidden="true"
          viewBox="0 0 180 180"
          className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 text-white/12"
          fill="none"
        >
          <circle cx="120" cy="60" r="36" stroke="currentColor" strokeWidth="6" />
          <circle cx="120" cy="60" r="66" stroke="currentColor" strokeWidth="6" />
          <circle cx="120" cy="60" r="96" stroke="currentColor" strokeWidth="6" />
        </svg>

        <div className="relative space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-0.5 text-xs font-semibold text-[#B91C1C]">
            <HudyatIcon name="sos-bell" className="h-3.5 w-3.5 shrink-0" />
            <span>EMERGENCY CALL BOX</span>
          </div>
          <h2 className="text-2xl font-bold text-white">
            What do you need?
          </h2>
          {studentName && (
            <p className="text-sm font-medium text-red-100">
              Sending as: {studentName}
            </p>
          )}
        </div>
        {onClose && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onClose}
            className="relative"
          >
            Close
          </Button>
        )}
      </div>

      <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 bg-white">
        {sentSosSnapshot ? (
          <div
            role="status"
            aria-live="assertive"
            className={`rounded-xl p-5 space-y-3 border-2 ${
              sentSosSnapshot.status === 'acknowledged'
                ? 'bg-[#ECFEFF] border-[#0E7490]'
                : sentSosSnapshot.status === 'resolved'
                  ? 'bg-[#F0FDF4] border-[#15803D]'
                  : 'bg-[#FEF2F2] border-[#B91C1C]/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span
                className={`hudyat-display text-lg font-bold ${
                  sentSosSnapshot.status === 'acknowledged'
                    ? 'text-[#0B2545]'
                    : sentSosSnapshot.status === 'resolved'
                      ? 'text-[#14532D]'
                      : 'text-[#7F1D1D]'
                }`}
              >
                SOS Alert {confirmationStatusLabel}
              </span>
              <StatusBadge status={sentSosSnapshot.status}>
                {confirmationStatusLabel}
              </StatusBadge>
            </div>

            {sentSosSnapshot.status === 'acknowledged' && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[#0E7490]/40 bg-white px-3.5 py-3 text-sm font-semibold text-[#0B2545]"
              >
                <HudyatIcon
                  name="check-circle"
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#0E7490]"
                />
                <span>
                  Help is on the way — Your SOS has been acknowledged by a
                  coordinator/marshal.
                </span>
              </div>
            )}

            <dl className="text-base sm:text-sm space-y-1.5 text-slate-900">
              <div>
                <dt className="inline font-semibold">Message: </dt>
                <dd className="inline font-medium">{sentSosSnapshot.message}</dd>
              </div>
              {sentSosSnapshot.note && (
                <div>
                  <dt className="inline font-semibold">Note: </dt>
                  <dd className="inline font-medium">{sentSosSnapshot.note}</dd>
                </div>
              )}
              <div>
                <dt className="inline font-semibold">Last known zone: </dt>
                <dd className="inline font-medium">
                  {sentSosSnapshot.zoneLabel ?? sentSosSnapshot.nodeId}
                </dd>
              </div>
              <div>
                <dt className="inline font-semibold">Time sent: </dt>
                <dd className="inline font-medium tabular-nums hudyat-tabular">
                  {formatSosTime(sentSosSnapshot)}
                </dd>
              </div>
            </dl>

            <Button
              variant="primary"
              onClick={() => {
                setSentSosId(null);
                setSentSosSnapshot(null);
                setNote('');
              }}
            >
              Send Another SOS
            </Button>
          </div>
        ) : (
          <>
            <div
              role="radiogroup"
              aria-label="SOS message presets"
              className="grid grid-cols-1 gap-2.5"
            >
              {SOS_PRESETS.map((preset) => {
                const isSelected = selectedPreset === preset.label;
                const iconName = PRESET_ICON_BY_ID[preset.id] || 'sos-bell';
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setSelectedPreset(preset.label)}
                    className={
                      isSelected
                        ? 'min-h-14 sm:min-h-16 w-full px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-xl text-left border border-[#7F1D1D] bg-[#B91C1C] text-white font-semibold text-[15px] sm:text-base cursor-pointer flex items-center justify-between gap-2.5 transition-colors'
                        : 'min-h-14 sm:min-h-16 w-full px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-xl text-left border border-slate-300 bg-white text-slate-900 font-medium text-[15px] sm:text-base hover:border-[#B91C1C] hover:bg-[#FEF2F2]/40 cursor-pointer flex items-center justify-between gap-2.5 transition-colors'
                    }
                  >
                    <span className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg ${
                          isSelected
                            ? 'bg-white text-[#B91C1C]'
                            : 'bg-[#FEF2F2] text-[#B91C1C]'
                        }`}
                      >
                        <HudyatIcon name={iconName} className="h-5 w-5" />
                      </span>
                      <span className="truncate">
                        {preset.label}
                      </span>
                    </span>
                    <span
                      className={`hidden sm:inline text-xs font-semibold shrink-0 ${
                        isSelected ? 'text-red-100' : 'text-slate-600'
                      }`}
                    >
                      {preset.shortText}
                    </span>
                  </button>
                );
              })}
            </div>

            <label className="block space-y-1.5">
              <span className="block text-sm font-medium text-slate-700">
                Current / Last known zone
              </span>
              <select
                value={effectiveSelectedZoneId}
                onChange={(e) => setSelectedZoneId(e.target.value)}
                className="hudyat-input font-medium"
              >
                {effectiveZoneOptions.map((z) => (
                  <option key={z.nodeId} value={z.nodeId}>
                    {z.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="block text-sm font-medium text-slate-700">
                Optional short note (optional)
              </span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={140}
                placeholder="e.g. Near east stairs, 2nd floor"
                className="hudyat-input"
              />
            </label>

            {error && (
              <div
                role="alert"
                className="bg-[#FEF2F2] border border-[#B91C1C]/30 text-[#991B1B] rounded-lg px-4 py-3 text-sm font-medium"
              >
                {error}
              </div>
            )}

            <Button
              variant="danger"
              fullWidth
              disabled={isSending}
              onClick={() => void handleSendSos()}
              className="min-h-14 text-base font-semibold"
            >
              <HudyatIcon name="sos-bell" className="h-5 w-5 shrink-0" />
              <span>{isSending ? 'SENDING SOS…' : 'SEND SOS'}</span>
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}

export default SosSheet;
