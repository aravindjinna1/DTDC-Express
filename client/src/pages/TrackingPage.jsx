import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, CheckCircle2, Copy, KeyRound, MapPin, Package, QrCode, Search, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import StatusText from '../components/StatusText.jsx';
import LiveRouteMap from '../components/LiveRouteMap.jsx';
import DeliveryPassModal from '../components/DeliveryPassModal.jsx';
import { useRealtimeStream } from '../hooks/useRealtimeStream.js';

const MILESTONE_STEPS = ['Booked', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered'];

const SAMPLES = [
  'DTDC90482174K',
  'DTDC88410293S',
  'DTDC88420914O',
  'DTDC77319042M',
  'DTDC55128490R',
];

function getStepIndex(status) {
  if (status === 'Booked' || status === 'Pickup Scheduled') return 0;
  if (status === 'Picked Up') return 1;
  if (status === 'In Transit' || status === 'Exception') return 2;
  if (status === 'Out for Delivery' || status === 'Delivery Attempted') return 3;
  if (status === 'Delivered') return 4;
  return 0;
}

export default function TrackingPage() {
  const { trackingId: routeTrackingId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [query, setQuery] = useState(routeTrackingId || '');
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [passOpen, setPassOpen] = useState(false);
  const [otpCopied, setOtpCopied] = useState(false);

  async function fetchTracking(idToFetch) {
    const cleaned = (idToFetch || '').trim().toUpperCase();
    if (!cleaned) {
      setTracking(null);
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/tracking/${encodeURIComponent(cleaned)}`);
      setTracking(data.tracking);
    } catch (err) {
      setTracking(null);
      setError(extractErrorMessage(err, 'Shipment not found.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (routeTrackingId) {
      setQuery(routeTrackingId.toUpperCase());
      fetchTracking(routeTrackingId);
    } else {
      setTracking(null);
      setError('');
    }
  }, [routeTrackingId, user?._id]);

  useRealtimeStream({
    trackingId: routeTrackingId || '',
    enabled: Boolean(routeTrackingId),
    onEvent: (eventName) => {
      if (eventName === 'shipment_updated' && routeTrackingId) {
        fetchTracking(routeTrackingId);
      }
    },
  });

  function handleSubmit(e) {
    e.preventDefault();
    const cleaned = query.trim().toUpperCase();
    if (!cleaned) {
      setError('Please enter a tracking ID.');
      return;
    }
    navigate(`/track/${encodeURIComponent(cleaned)}`);
  }

  const activeStep = tracking ? getStepIndex(tracking.currentStatus) : 0;

  return (
    <main className="max-w-5xl mx-auto px-6 py-12 overflow-x-hidden">
      <motion.div
        initial={{ opacity: 0.1, x: -18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-2xl"
      >
        <p className="text-sm font-medium text-[#C02669] dark:text-[#F472B6]">Live Waybill Visibility</p>
        <h1 className="font-display text-3xl lg:text-4xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1.5 tracking-tight">
          Track your shipment
        </h1>
        <p className="mt-2 text-base text-[#5C5162] dark:text-[#D8D6E0]">
          Enter your DTDC tracking reference to inspect real-time hub scans and delivery progress.
        </p>
      </motion.div>

      {/* Search Card */}
      <motion.form
        initial={{ opacity: 0.1, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
        onSubmit={handleSubmit}
        className="mt-7 bg-white dark:bg-[#3B3E48] rounded-2xl p-2.5 shadow-card flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 transition-colors duration-200"
      >
        <div className="flex-1 flex items-center gap-3 px-3">
          <Search className="w-5 h-5 text-[#8C8092] dark:text-[#B8BAC6] shrink-0" aria-hidden="true" />
          <label htmlFor="tracking-lookup-input" className="sr-only">
            Tracking Reference Number
          </label>
          <input
            id="tracking-lookup-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter tracking ID (e.g. DTDC90482174K)"
            className="w-full py-3 bg-transparent font-mono-tabular text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn whitespace-nowrap shrink-0 cursor-pointer"
        >
          {loading ? 'Searching...' : 'Track Parcel'}
        </button>
      </motion.form>

      <div className="mt-3.5 flex flex-wrap items-center gap-3 text-xs text-[#5C5162] dark:text-[#D8D6E0]">
        <span className="text-[#8C8092] dark:text-[#B8BAC6]">Try sample shipments:</span>
        {SAMPLES.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => navigate(`/track/${id}`)}
            className={`font-mono-tabular px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
              routeTrackingId?.toUpperCase() === id
                ? 'bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] font-semibold'
                : 'bg-white dark:bg-[#3B3E48] text-[#5C5162] dark:text-[#D8D6E0] shadow-soft-btn hover:text-[#C02669] dark:hover:text-[#F472B6]'
            }`}
          >
            {id}
          </button>
        ))}
      </div>

      {loading && (
        <div className="mt-8 bg-white dark:bg-[#3B3E48] rounded-3xl p-8 shadow-card animate-pulse space-y-4">
          <div className="h-6 w-48 bg-[#F3EEF2] dark:bg-[#474B57] rounded-lg" />
          <div className="h-4 w-72 bg-[#F3EEF2] dark:bg-[#474B57] rounded-lg" />
          <div className="h-24 w-full bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl" />
        </div>
      )}

      {!loading && error && (
        <div role="alert" className="mt-8 bg-white dark:bg-[#3B3E48] rounded-3xl p-8 shadow-card">
          <p className="font-display text-lg font-bold text-[#B91C1C] dark:text-[#FCA5A5]">
            Shipment Lookup Notice
          </p>
          <p className="mt-2 text-sm text-[#5C5162] dark:text-[#D8D6E0]">{error}</p>
        </div>
      )}

      {!loading && tracking && (
        <motion.div
          key={tracking.trackingId}
          initial={{ opacity: 0.1, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="mt-8 space-y-6"
        >
          {/* Main Shipment Summary */}
          <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-7 lg:p-9 shadow-card transition-colors duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#8C8092] dark:text-[#B8BAC6]">Waybill Reference</p>
                <h2 className="font-mono-tabular text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-0.5">
                  {tracking.trackingId}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPassOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] hover:bg-[#FCE7F3] dark:hover:bg-[#5F3A51] text-[#C02669] dark:text-[#F472B6] text-xs font-semibold cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Delivery Pass &amp; QR</span>
                </button>
                <StatusText status={tracking.currentStatus} size="lg" />
              </div>
            </div>

            {/* Route & Metadata */}
            <div className="mt-7 grid grid-cols-1 md:grid-cols-3 gap-5 bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-5">
              <div>
                <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Origin</p>
                <p className="font-display font-semibold text-[#1C1520] dark:text-[#F5F2F7] mt-1">
                  {tracking.origin.city}, {tracking.origin.state}
                  {tracking.origin.country && tracking.origin.country !== 'India' ? ` · ${tracking.origin.country}` : ''}
                </p>
                <p className="font-mono-tabular text-xs text-[#5C5162] dark:text-[#D8D6E0] mt-0.5">
                  Pin {tracking.origin.postalCodeMasked}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Destination</p>
                <p className="font-display font-semibold text-[#1C1520] dark:text-[#F5F2F7] mt-1">
                  {tracking.destination.city}, {tracking.destination.state}
                  {tracking.destination.country && tracking.destination.country !== 'India'
                    ? ` · ${tracking.destination.country}`
                    : ''}
                </p>
                <p className="font-mono-tabular text-xs text-[#5C5162] dark:text-[#D8D6E0] mt-0.5">
                  Pin {tracking.destination.postalCodeMasked}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Parcel &amp; Service</p>
                <p className="font-display font-semibold text-[#1C1520] dark:text-[#F5F2F7] mt-1">
                  {tracking.serviceType} · {tracking.parcelType}
                </p>
                <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0] mt-0.5 tabular-nums">
                  {tracking.weightKg} kg · Est. {tracking.estimatedWindow}
                </p>
                {tracking.pickupSchedule?.date && (
                  <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6] mt-0.5 font-mono-tabular">
                    Pickup: {tracking.pickupSchedule.date} ({tracking.pickupSchedule.slot})
                  </p>
                )}
              </div>
            </div>

            {tracking.currentStatus === 'Cancelled' ? (
              <div className="mt-7 bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-5 text-sm text-[#5C5162] dark:text-[#D8D6E0]">
                <p className="font-display font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                  Shipment Booking Cancelled
                </p>
                <p className="text-xs mt-1">
                  {tracking.cancellationReason || 'This consignment was cancelled prior to collection.'}
                </p>
              </div>
            ) : (
              /* Progress Stepper */
              <div className="mt-8">
                <div className="grid grid-cols-5 gap-2">
                  {MILESTONE_STEPS.map((step, idx) => {
                    const completed = idx <= activeStep;
                    const isCurrent = idx === activeStep;
                    return (
                      <div key={step} className="flex flex-col items-center text-center">
                        <div className="w-full flex items-center">
                          <div
                            className={`h-1 flex-1 rounded-l-full ${
                              idx === 0
                                ? 'bg-transparent'
                                : idx <= activeStep
                                  ? 'bg-[#C02669]'
                                  : 'bg-[#EFE9EE] dark:bg-[#4E5260]'
                            }`}
                          />
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 transition-colors ${
                              completed
                                ? 'bg-[#C02669] text-white shadow-[0_3px_10px_-2px_rgba(192,38,105,0.45)]'
                                : 'bg-[#F3EEF2] dark:bg-[#474B57] text-[#8C8092] dark:text-[#B8BAC6]'
                            } ${isCurrent ? 'ring-4 ring-[#FDF2F7] dark:ring-[#543247]' : ''}`}
                          >
                            {completed ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : idx + 1}
                          </div>
                          <div
                            className={`h-1 flex-1 rounded-r-full ${
                              idx === MILESTONE_STEPS.length - 1
                                ? 'bg-transparent'
                                : idx < activeStep
                                  ? 'bg-[#C02669]'
                                  : 'bg-[#EFE9EE] dark:bg-[#4E5260]'
                            }`}
                          />
                        </div>
                        <span
                          className={`mt-2 text-xs font-medium leading-tight ${
                            completed
                              ? 'text-[#1C1520] dark:text-[#F5F2F7]'
                              : 'text-[#8C8092] dark:text-[#B8BAC6]'
                          }`}
                        >
                          {step}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Live Two-Stage OTP Verification Panel */}
            {tracking.activeOtp?.code ? (
              <div className="mt-6 rounded-2xl bg-[#FDF2F7] dark:bg-[#543247] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[#831843] dark:text-[#F9A8D4]">
                    <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <p className="font-display text-sm font-bold">{tracking.activeOtp.label}</p>
                  </div>
                  <p className="text-xs text-[#5C5162] dark:text-[#E5DCE4] max-w-md">
                    {tracking.activeOtp.instructions} Shown live in your dashboard (no SMS or email sent).
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span
                    data-testid="live-tracking-otp"
                    className="font-mono-tabular text-2xl font-bold tracking-[0.22em] text-[#C02669] dark:text-[#F472B6] bg-white dark:bg-[#3B3E48] px-4 py-2 rounded-xl shadow-soft-btn"
                  >
                    {tracking.activeOtp.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(tracking.activeOtp.code).catch(() => {});
                      setOtpCopied(true);
                      setTimeout(() => setOtpCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white dark:bg-[#3B3E48] text-[#1C1520] dark:text-[#F5F2F7] text-xs font-semibold shadow-soft-btn cursor-pointer"
                  >
                    {otpCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : tracking.otpStatus?.required && !tracking.otpStatus?.isOwner ? (
              <div className="mt-6 rounded-2xl bg-[#FAF8FA] dark:bg-[#363943] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-[#5C5162] dark:text-[#D8D6E0]">
                  <KeyRound className="w-4 h-4 text-[#C02669] dark:text-[#F472B6] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    {tracking.otpStatus.viewerRole === 'staff' || tracking.otpStatus.viewerRole === 'admin'
                      ? `Ask the ${tracking.otpStatus.stage === 'pickup' ? 'sender' : 'recipient'} for the live 4-digit ${tracking.otpStatus.stage === 'pickup' ? 'Pickup' : 'Delivery Handover'} OTP shown on their dashboard and verify it in Operations Queue.`
                      : `A live 4-digit ${tracking.otpStatus.stage === 'pickup' ? 'Pickup Verification' : 'Delivery Handover'} OTP is required at this stage. Sign in as the shipment owner to view it.`}
                  </span>
                </div>
                {tracking.otpStatus.viewerRole === 'guest' && (
                  <Link
                    to="/auth"
                    className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] text-xs font-semibold shrink-0 whitespace-nowrap"
                  >
                    Sign in to view OTP
                  </Link>
                )}
              </div>
            ) : null}

            {(tracking.otpStatus?.pickupVerified || tracking.otpStatus?.deliveryVerified) && (
              <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[#15803D] dark:text-[#4ADE80]">
                {tracking.otpStatus.pickupVerified && (
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Pickup OTP verified</span>
                  </span>
                )}
                {tracking.otpStatus.deliveryVerified && (
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Delivery OTP verified</span>
                  </span>
                )}
              </div>
            )}

            <p className="mt-6 flex items-center gap-2 text-xs text-[#8C8092] dark:text-[#B8BAC6]">
              <ShieldCheck className="w-4 h-4 text-[#C02669] dark:text-[#F472B6] shrink-0" aria-hidden="true" />
              <span>
                Street addresses, recipient contacts, and OTP codes are protected on public tracking lookups.
              </span>
            </p>
          </section>

          {/* Animated Live Route Map */}
          <LiveRouteMap
            origin={tracking.origin}
            destination={tracking.destination}
            serviceType={tracking.serviceType}
            currentStatus={tracking.currentStatus}
            carbonKg={tracking.carbonKg || 0}
            routeData={tracking.route || null}
          />

          {/* Chronological Timeline */}
          <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-7 lg:p-9 shadow-card transition-colors duration-200">
            <h3 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
              Shipment Scan History
            </h3>

            {tracking.events.length === 0 ? (
              <p className="mt-4 text-sm text-[#5C5162] dark:text-[#D8D6E0]">
                No scan events recorded yet.
              </p>
            ) : (
              <ol className="mt-6 space-y-6">
                {[...tracking.events].reverse().map((ev, index) => (
                  <motion.li
                    key={ev.id || `${ev.status}-${index}`}
                    initial={{ opacity: 0.1, x: -14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.36,
                      delay: Math.min(index * 0.05, 0.25),
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="flex gap-4"
                  >
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-3 h-3 rounded-full mt-1.5 shrink-0 ${
                          index === 0
                            ? 'bg-[#C02669] ring-4 ring-[#FDF2F7] dark:ring-[#543247]'
                            : 'bg-[#D6CBD4] dark:bg-[#525666]'
                        }`}
                      />
                      {index < tracking.events.length - 1 && (
                        <div className="w-px flex-1 bg-[#EFE9EE] dark:bg-[#4E5260] mt-2" />
                      )}
                    </div>
                    <div className="pb-2 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="font-display font-semibold text-sm text-[#1C1520] dark:text-[#F5F2F7]">
                            {ev.status}
                          </span>
                          {ev.hubCode && (
                            <span className="font-mono-tabular text-xs text-[#C02669] dark:text-[#F472B6]">
                              {ev.hubCode}
                            </span>
                          )}
                        </div>
                        <time className="font-mono-tabular text-xs text-[#8C8092] dark:text-[#B8BAC6]">
                          {new Date(ev.eventAt).toLocaleString()}
                        </time>
                      </div>
                      <p className="mt-1 text-sm text-[#5C5162] dark:text-[#D8D6E0] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#8C8092] dark:text-[#B8BAC6] shrink-0" aria-hidden="true" />
                        <span>{ev.location}</span>
                      </p>
                      {ev.remarks && (
                        <p className="mt-1 text-sm text-[#8C8092] dark:text-[#B8BAC6]">{ev.remarks}</p>
                      )}
                    </div>
                  </motion.li>
                ))}
              </ol>
            )}
          </section>
        </motion.div>
      )}

      {!loading && !tracking && !error && (
        <motion.div
          initial={{ opacity: 0.1, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="mt-8 bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card text-center transition-colors duration-200"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center mx-auto">
            <Package className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-4">
            Enter a tracking ID above to begin
          </h2>
          <p className="mt-1.5 text-sm text-[#5C5162] dark:text-[#D8D6E0] max-w-md mx-auto">
            You can also click any of the live sample tracking IDs above to inspect a full multi-hub
            shipment journey.
          </p>
        </motion.div>
      )}
      {passOpen && tracking && (
        <DeliveryPassModal
          trackingId={tracking.trackingId}
          handoverOtp={tracking.activeOtp?.code || ''}
          otpLabel={tracking.activeOtp?.label || 'Secure Handover OTP'}
          onClose={() => setPassOpen(false)}
        />
      )}
    </main>
  );
}
