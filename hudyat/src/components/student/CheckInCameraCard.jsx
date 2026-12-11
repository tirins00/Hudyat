import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StatusBanner from '../ui/StatusBanner.jsx';

/**
 * QR camera scanner viewport card for CheckInScreen.
 */
export default function CheckInCameraCard({
  readerElementId,
  isScanning,
  cameraError,
  disabled = false,
  onStartCamera,
  onStopCamera,
}) {
  return (
    <Card aria-label="QR camera scanner" className="space-y-4">
      <div className="relative bg-[#0B2545]/[0.04] border-2 border-[#0B2545]/20 rounded-xl p-5 flex flex-col items-center justify-center min-h-[260px]">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-3 h-6 w-6 rounded-tl-md border-t-[3px] border-l-[3px] border-[#0E7490]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 h-6 w-6 rounded-tr-md border-t-[3px] border-r-[3px] border-[#0E7490]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-3 h-6 w-6 rounded-bl-md border-b-[3px] border-l-[3px] border-[#0E7490]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-3 h-6 w-6 rounded-br-md border-b-[3px] border-r-[3px] border-[#0E7490]"
        />

        <div
          id={readerElementId}
          className="w-full max-w-sm overflow-hidden rounded-lg"
        />
        {!isScanning && (
          <div className="flex flex-col items-center gap-2 text-center">
            <span
              aria-hidden="true"
              className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0B2545] text-white"
            >
              <HudyatIcon name="qr" className="h-6 w-6" />
            </span>
            <p className="text-base sm:text-sm font-medium text-[#475569] mt-1">
              Camera view — tap Start Camera Scan or use the simulator below
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row flex-wrap gap-3">
        {!isScanning ? (
          <Button
            variant="primary"
            disabled={disabled}
            onClick={() => void onStartCamera()}
          >
            {disabled ? 'Check-In Paused (Active SOS)' : 'Start Camera Scan'}
          </Button>
        ) : (
          <Button variant="danger" onClick={() => void onStopCamera()}>
            Stop Camera
          </Button>
        )}
      </div>

      <StatusBanner tone="warning" message={cameraError} />
    </Card>
  );
}
