import { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, MessageCircle, QrCode, X } from 'lucide-react';
import { api } from '../api/client.js';

export default function DeliveryPassModal({
  trackingId,
  handoverOtp = '',
  otpLabel = 'Secure Handover OTP',
  onClose,
}) {
  const [qrData, setQrData] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!trackingId) return;
    api
      .get(`/tracking/${encodeURIComponent(trackingId)}/qr`)
      .then(({ data }) => setQrData(data))
      .catch(() => {});
  }, [trackingId]);

  const shareUrl = qrData?.shareUrl || `${window.location.origin}/track/${trackingId}`;
  const whatsappText = encodeURIComponent(
    `Track your DTDC Express parcel (${trackingId}) live: ${shareUrl}${
      handoverOtp ? `\n${otpLabel}: ${handoverOtp}` : ''
    }`
  );

  function handleCopy() {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 dark:bg-[#1E2028]/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Shareable Delivery Pass"
    >
      <div className="bg-white dark:bg-[#3B3E48] rounded-3xl max-w-md w-full p-7 shadow-card relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close delivery pass"
          className="absolute top-4 right-4 p-2 rounded-xl bg-[#FAF8FA] dark:bg-[#474B57] text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center">
            <QrCode className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
              Live Delivery Pass
            </h2>
            <p className="text-xs font-mono-tabular text-[#5C5162] dark:text-[#D8D6E0]">
              {trackingId}
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-2xl bg-[#FAF8FA] dark:bg-[#474B57] p-5 flex flex-col items-center">
          {qrData?.qrDataUrl ? (
            <img
              src={qrData.qrDataUrl}
              alt={`QR code for tracking ${trackingId}`}
              className="w-44 h-44 rounded-xl bg-white p-2 shadow-soft-btn"
            />
          ) : (
            <div className="w-44 h-44 rounded-xl bg-white/70 dark:bg-[#3B3E48] flex items-center justify-center text-xs text-[#8C8092] dark:text-[#B8BAC6]">
              Generating QR...
            </div>
          )}
          <p className="mt-3 text-xs text-[#5C5162] dark:text-[#D8D6E0] text-center">
            Scan with any phone camera to open live tracking status, or scan at a courier hub.
          </p>
        </div>

        {handoverOtp && (
          <div className="mt-4 rounded-2xl bg-[#FDF2F7] dark:bg-[#543247] px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-[#831843] dark:text-[#F9A8D4]">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span className="font-semibold">{otpLabel}</span>
            </div>
            <span className="font-mono-tabular text-lg font-bold tracking-widest text-[#C02669] dark:text-[#F472B6]">
              {handoverOtp}
            </span>
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#1C1520] dark:bg-[#F5F2F7] text-white dark:text-[#23252C] text-xs font-semibold cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{copied ? 'Link Copied' : 'Copy Link'}</span>
          </button>
          <a
            href={`https://wa.me/?text=${whatsappText}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold"
          >
            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Share WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}
