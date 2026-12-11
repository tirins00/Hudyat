import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import HudyatIcon from './ui/HudyatIcon.jsx';

/**
 * Reusable camera QR code scanner with crisp viewfinder frame.
 * Uses rear camera (`facingMode: 'environment'`) and releases stream cleanly on unmount.
 */
export default function QrCameraScanner({
  elementId = 'hudyat-step-qr-reader',
  onScan,
  disabled = false,
  idleHint = 'Point your camera at the Assembly Area QR code, then tap Start Camera Scan.',
}) {
  const scannerRef = useRef(null);
  const onScanRef = useRef(onScan);
  const [isScanning, setIsScanning] = useState(false);
  const [cameraError, setCameraError] = useState('');

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const stopCamera = useCallback(async () => {
    const scanner = scannerRef.current;
    if (!scanner) {
      setIsScanning(false);
      return;
    }
    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }
      scanner.clear();
    } catch {
      // Ignore cleanup errors when stream is already stopped
    } finally {
      scannerRef.current = null;
      setIsScanning(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  async function startCamera() {
    if (disabled || scannerRef.current?.isScanning) {
      return;
    }

    setCameraError('');

    try {
      const scanner = new Html5Qrcode(elementId, { verbose: false });
      scannerRef.current = scanner;
      setIsScanning(true);

      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          void stopCamera().then(() => {
            if (typeof onScanRef.current === 'function') {
              onScanRef.current(decodedText);
            }
          });
        },
        () => {
          // Ignore per-frame decode misses while camera searches for a QR code
        },
      );
    } catch (err) {
      setIsScanning(false);
      scannerRef.current = null;
      setCameraError(
        err instanceof Error
          ? `Camera unavailable: ${err.message}. Check camera permissions and try again.`
          : 'Camera unavailable. Check camera permissions and try again.',
      );
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative rounded-xl border-2 border-[#0B2545]/20 bg-[#0B2545]/[0.04] p-4 sm:p-5 flex flex-col items-center justify-center min-h-[176px] sm:min-h-[248px]">
        {/* Crisp viewfinder corner brackets */}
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
          id={elementId}
          className="w-full max-w-sm overflow-hidden rounded-lg"
        />
        {!isScanning && (
          <div className="flex flex-col items-center gap-2.5 text-center max-w-xs">
            <span
              aria-hidden="true"
              className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0B2545] text-white"
            >
              <HudyatIcon name="qr" className="h-6 w-6" />
            </span>
            <p className="text-base sm:text-sm font-medium text-[#475569]">
              {idleHint}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row flex-wrap gap-3">
        {!isScanning ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void startCamera()}
            className="hudyat-btn hudyat-btn-primary w-full sm:w-auto"
          >
            <HudyatIcon name="camera" className="h-5 w-5 shrink-0" />
            <span>Start Camera Scan</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void stopCamera()}
            className="hudyat-btn hudyat-btn-danger w-full sm:w-auto"
          >
            <span>Stop Camera</span>
          </button>
        )}
      </div>

      {cameraError && (
        <p
          role="alert"
          className="rounded-xl border border-[#D97706] bg-[#FFFBEB] px-4 py-3 text-sm font-semibold text-[#111827]"
        >
          {cameraError}
        </p>
      )}
    </div>
  );
}
