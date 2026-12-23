import { useEffect, useRef, useState } from 'react';
import { Camera, QrCode, Search, X } from 'lucide-react';

export default function QrScannerModal({ sampleIds = [], onScan, onClose }) {
  const videoRef = useRef(null);
  const [manualCode, setManualCode] = useState('');
  const [cameraStatus, setCameraStatus] = useState('initializing');

  useEffect(() => {
    let stream = null;
    let rafId = null;
    let stopped = false;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus('unavailable');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraStatus('BarcodeDetector' in window ? 'scanning' : 'preview_only');

        if ('BarcodeDetector' in window && videoRef.current) {
          const detector = new window.BarcodeDetector({
            formats: ['qr_code', 'code_128', 'code_39', 'ean_13'],
          });
          const tick = async () => {
            if (stopped || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0 && codes[0].rawValue) {
                const raw = codes[0].rawValue;
                const match = raw.match(/DTDC[A-Z0-9]+/i);
                onScan(match ? match[0].toUpperCase() : raw.trim().toUpperCase());
                return;
              }
            } catch {
              // ignore transient frame read error
            }
            rafId = requestAnimationFrame(tick);
          };
          rafId = requestAnimationFrame(tick);
        }
      } catch {
        setCameraStatus('unavailable');
      }
    }

    startCamera();
    return () => {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [onScan]);

  function handleSubmit(e) {
    e.preventDefault();
    const cleaned = manualCode.trim().toUpperCase();
    if (!cleaned) return;
    const match = cleaned.match(/DTDC[A-Z0-9]+/i);
    onScan(match ? match[0].toUpperCase() : cleaned);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 dark:bg-[#1E2028]/80 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Waybill QR and Barcode Scanner"
    >
      <div className="bg-white dark:bg-[#3B3E48] rounded-3xl max-w-md w-full p-6 shadow-card relative space-y-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close scanner"
          className="absolute top-4 right-4 p-2 rounded-xl bg-[#FAF8FA] dark:bg-[#474B57] text-[#5C5162] dark:text-[#D8D6E0] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center">
            <QrCode className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
              Waybill QR / Barcode Scanner
            </h2>
            <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">
              Point camera at a printed label or enter a tracking code below.
            </p>
          </div>
        </div>

        <div className="rounded-2xl overflow-hidden bg-[#2E3038] aspect-video flex items-center justify-center relative">
          {cameraStatus === 'unavailable' ? (
            <div className="text-center px-6 text-xs text-[#D8D6E0] space-y-2">
              <Camera className="w-7 h-7 mx-auto opacity-70" aria-hidden="true" />
              <p>Camera unavailable on this device. Use manual waybill scan below.</p>
            </div>
          ) : (
            <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
          )}
          <div className="absolute inset-6 rounded-xl border-2 border-[#F472B6]/70 pointer-events-none" />
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8C8092] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Scan or type DTDC tracking ID..."
              className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl pl-9 pr-3 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-xs font-semibold cursor-pointer"
          >
            Select
          </button>
        </form>

        {sampleIds.length > 0 && (
          <div className="pt-1">
            <p className="text-[11px] font-medium text-[#8C8092] dark:text-[#B8BAC6] mb-1.5">
              Quick-select active queue labels:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {sampleIds.slice(0, 4).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onScan(id)}
                  className="px-2.5 py-1 rounded-lg bg-[#FAF8FA] dark:bg-[#474B57] hover:bg-[#FDF2F7] dark:hover:bg-[#5F3A51] text-[11px] font-mono-tabular font-semibold text-[#C02669] dark:text-[#F472B6] cursor-pointer"
                >
                  {id}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
