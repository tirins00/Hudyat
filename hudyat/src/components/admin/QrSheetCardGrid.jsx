import { NODE_TYPES } from '../../types/models.js';
import Button from '../ui/Button.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import HudyatLogo from '../ui/HudyatLogo.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Printable physical campus signage QR plaques:
 * Styled like wall-mounted muster-point placards with Green (#15803D) header
 * for Assembly Check-In points, Navy (#0B2545) header for campus locations,
 * oversized QR frame, and clear printed manual fallback code.
 */
export default function QrSheetCardGrid({
  nodes,
  selectedIds,
  qrDataUrls,
  onToggleSelection,
  onDownloadPng,
}) {
  return (
    <section
      aria-label="Printable QR cards"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 gap-5"
    >
      {nodes.map((node) => {
        const isIncluded = !selectedIds || selectedIds.has(node.id);
        const isAssembly = node.type === NODE_TYPES.ASSEMBLY;
        const qrUrl = qrDataUrls[node.id];

        return (
          <article
            key={node.id}
            className={`overflow-hidden rounded-xl border-2 bg-white shadow-[0_4px_14px_rgba(11,37,69,0.06)] flex flex-col justify-between break-inside-avoid ${
              isIncluded
                ? isAssembly
                  ? 'border-[#15803D]'
                  : 'border-navy'
                : 'border-slate-300 opacity-50 print:hidden'
            }`}
          >
            <div>
              {/* Wall-Mounted Signage Header Band */}
              <div
                className={`px-4 py-3 text-white flex items-center justify-between gap-2 ${
                  isAssembly ? 'bg-[#15803D]' : 'bg-navy'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <HudyatLogo className="h-5 w-5 shrink-0 text-white" />
                  <span className="hudyat-display truncate text-xs font-bold tracking-[0.14em]">
                    {isAssembly
                      ? 'HUDYAT ASSEMBLY POINT'
                      : 'HUDYAT LOCATION TAG'}
                  </span>
                </div>
                <StatusBadge
                  status={isAssembly ? 'safe' : 'idle'}
                  className="border-white/35 bg-white/15 text-white"
                >
                  {node.type}
                </StatusBadge>
              </div>

              <div className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 leading-tight">
                      {node.label}
                    </h2>
                    <p className="mt-1 text-xs font-semibold text-slate-600">
                      {node.buildingId ? `Building ${node.buildingId}` : 'Campus Grounds'}
                      {typeof node.floor === 'number'
                        ? ` · Floor ${node.floor}`
                        : ''}
                    </p>
                  </div>
                </div>

                {/* Optical QR Scan Plaque */}
                <div className="relative my-4 flex items-center justify-center rounded-xl border-2 border-slate-300 bg-white p-4">
                  <span
                    aria-hidden="true"
                    className="absolute top-2 left-2 h-2 w-2 rounded-full bg-slate-300"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute top-2 right-2 h-2 w-2 rounded-full bg-slate-300"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-2 left-2 h-2 w-2 rounded-full bg-slate-300"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-2 right-2 h-2 w-2 rounded-full bg-slate-300"
                  />

                  {qrUrl ? (
                    <img
                      src={qrUrl}
                      alt={`QR code for ${node.label}: ${node.qrPayload}`}
                      className="h-48 w-48 object-contain"
                    />
                  ) : (
                    <div className="h-48 w-48 flex items-center justify-center text-xs font-semibold text-slate-600">
                      Rendering QR…
                    </div>
                  )}
                </div>

                {/* Human-Readable Fallback Zone Code Band */}
                <div className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-center space-y-1">
                  <p className="text-[11px] font-semibold text-slate-600">
                    Manual Fallback Code
                  </p>
                  <p className="hudyat-display text-lg font-bold tracking-wider text-navy">
                    {node.id}
                  </p>
                  <p className="font-mono text-[11px] font-semibold text-slate-600 break-all">
                    {node.qrPayload}
                  </p>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 print:hidden">
              <label className="inline-flex min-h-12 items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isIncluded}
                  onChange={() => onToggleSelection(node.id)}
                  className="h-5 w-5 rounded border-navy accent-navy"
                />
                Include in print
              </label>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => onDownloadPng(node)}
                disabled={!qrUrl}
              >
                <HudyatIcon
                  name="download"
                  className="h-4 w-4 shrink-0 text-signal"
                />
                <span>Download PNG</span>
              </Button>
            </div>
          </article>
        );
      })}
    </section>
  );
}
