import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, KeyRound, MapPin, QrCode, Search, ShieldCheck, Truck } from 'lucide-react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import StatusText from '../components/StatusText.jsx';
import QrScannerModal from '../components/QrScannerModal.jsx';
import { useRealtimeStream } from '../hooks/useRealtimeStream.js';
import { ALLOWED_STATUS_TRANSITIONS, SHIPMENT_STATUSES } from '@shared/shippingRules.js';

export default function StaffQueuePage() {
  const { user, authReady } = useAuth();
  const [shipments, setShipments] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [eventForm, setEventForm] = useState({
    status: '',
    location: '',
    hubCode: '',
    remarks: '',
    otp: '',
  });
  const [deliveryForm, setDeliveryForm] = useState({
    outcome: 'Delivered',
    recipientName: '',
    confirmationCode: '',
    location: '',
    remarks: '',
    photoDataUrl: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [otpVerifyStatus, setOtpVerifyStatus] = useState('');
  const [eventOtpVerifyStatus, setEventOtpVerifyStatus] = useState('');

  async function loadQueue() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/staff/shipments', {
        params: { status: statusFilter, search },
      });
      const list = data.shipments || [];
      setShipments(list);
      if (list.length > 0) {
        const stillExists = list.find((s) => s._id === selectedId);
        const target = stillExists || list[0];
        setSelectedId(target._id);
        const allowed = ALLOWED_STATUS_TRANSITIONS[target.currentStatus] || [];
        setEventForm((prev) => ({
          ...prev,
          status: allowed[0] || target.currentStatus,
          location: `${target.deliveryAddress.city} Regional Hub`,
        }));
      } else {
        setSelectedId(null);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user && (user.role === 'staff' || user.role === 'admin')) {
      loadQueue();
    }
  }, [user, statusFilter]);

  useRealtimeStream({
    enabled: Boolean(user && (user.role === 'staff' || user.role === 'admin')),
    onEvent: () => {
      loadQueue();
    },
  });

  const selected = shipments.find((s) => s._id === selectedId) || null;
  const allowedNextStatuses = selected ? ALLOWED_STATUS_TRANSITIONS[selected.currentStatus] || [] : [];
  const canRecordOutcome =
    selected &&
    (allowedNextStatuses.includes('Delivered') || allowedNextStatuses.includes('Delivery Attempted'));
  const eventOtpStage =
    selected &&
    (selected.currentStatus === 'Booked' || selected.currentStatus === 'Pickup Scheduled') &&
    eventForm.status === 'Picked Up'
      ? 'pickup'
      : selected && eventForm.status === 'Delivered' && selected.currentStatus !== 'Delivered'
        ? 'delivery'
        : null;

  function selectShipment(s) {
    setSelectedId(s._id);
    setFeedback('');
    setError('');
    setOtpVerifyStatus('');
    setEventOtpVerifyStatus('');
    const nextList = ALLOWED_STATUS_TRANSITIONS[s.currentStatus] || [];
    setEventForm({
      status: nextList[0] || s.currentStatus,
      location: `${s.deliveryAddress.city} Transit Hub`,
      hubCode: `${s.deliveryAddress.city.slice(0, 3).toUpperCase()}-HUB`,
      remarks: '',
      otp: '',
    });
    setDeliveryForm({
      outcome: 'Delivered',
      recipientName: s.deliveryAddress.contactName || '',
      confirmationCode: '',
      location: `${s.deliveryAddress.city} Delivery Unit`,
      remarks: '',
      photoDataUrl: '',
    });
  }

  function handlePodPhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Proof photo must be PNG, JPEG, or WebP format.');
      return;
    }
    if (file.size > 500 * 1024) {
      setError('Proof photo must be smaller than 500 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDeliveryForm((prev) => ({ ...prev, photoDataUrl: reader.result }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleAddEvent(e) {
    e.preventDefault();
    if (!selected) return;
    setError('');
    setFeedback('');
    setSubmitting(true);
    try {
      const payload = {
        status: eventForm.status,
        location: eventForm.location,
        hubCode: eventForm.hubCode,
        remarks: eventForm.remarks,
      };
      if (eventOtpStage === 'pickup') payload.pickupOtp = eventForm.otp.trim();
      if (eventOtpStage === 'delivery') payload.handoverOtp = eventForm.otp.trim();

      await api.post(`/staff/shipments/${selected._id}/events`, payload);
      setFeedback(`Tracking milestone recorded for ${selected.trackingId}.`);
      setEventForm((prev) => ({ ...prev, remarks: '', otp: '' }));
      setEventOtpVerifyStatus('');
      await loadQueue();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyEventOtp() {
    if (!selected || !eventForm.otp.trim() || !eventOtpStage) return;
    setEventOtpVerifyStatus('checking');
    try {
      const { data } = await api.post(`/staff/shipments/${selected._id}/verify-otp`, {
        stage: eventOtpStage,
        otp: eventForm.otp.trim(),
      });
      setEventOtpVerifyStatus(data.verified ? 'verified' : 'mismatch');
    } catch {
      setEventOtpVerifyStatus('mismatch');
    }
  }

  async function handleDeliveryOutcome(e) {
    e.preventDefault();
    if (!selected) return;
    setError('');
    setFeedback('');
    setSubmitting(true);
    try {
      await api.post(`/staff/shipments/${selected._id}/delivery-outcome`, deliveryForm);
      setFeedback(`Recorded "${deliveryForm.outcome}" for ${selected.trackingId}.`);
      setOtpVerifyStatus('');
      await loadQueue();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp() {
    if (!selected || !deliveryForm.confirmationCode.trim()) return;
    setOtpVerifyStatus('checking');
    try {
      const { data } = await api.post(`/staff/shipments/${selected._id}/verify-otp`, {
        stage: 'delivery',
        otp: deliveryForm.confirmationCode.trim(),
      });
      setOtpVerifyStatus(data.verified ? 'verified' : 'mismatch');
    } catch {
      setOtpVerifyStatus('mismatch');
    }
  }

  function handleScannedCode(code) {
    setScannerOpen(false);
    const match = shipments.find((s) => s.trackingId.toUpperCase() === code.toUpperCase());
    if (match) {
      selectShipment(match);
      setFeedback(`Scanned and opened waybill ${match.trackingId}.`);
    } else {
      setSearch(code);
      setFeedback(`Scanned ${code} — click Find to search all queues.`);
    }
  }

  if (!authReady) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">Loading operations queue...</p>
        </div>
      </main>
    );
  }

  if (!user || (user.role !== 'staff' && user.role !== 'admin')) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <h1 className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7]">Operations Staff Access Only</h1>
          <p className="mt-2 text-sm text-[#5C5162] dark:text-[#D8D6E0]">
            Sign in with an Operations Staff or Administrator account to update hub scans and delivery outcomes.
          </p>
          <Link
            to="/auth?redirect=/staff"
            className="inline-block mt-6 px-6 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn"
          >
            Sign In as Staff
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
        <div>
          <p className="text-sm font-medium text-[#C02669] dark:text-[#F472B6]">Courier Operations Desk</p>
          <h1 className="font-display text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1 tracking-tight">
            Shipment Dispatch Queue
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="staff-status-filter" className="sr-only">
            Filter queue by status
          </label>
          <select
            id="staff-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white dark:bg-[#3B3E48] shadow-card rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
          >
            <option value="All">All Statuses</option>
            {SHIPMENT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadQueue();
            }}
            className="flex items-center gap-2 bg-white dark:bg-[#3B3E48] shadow-card rounded-xl px-3 py-1.5"
          >
            <Search className="w-4 h-4 text-[#8C8092] dark:text-[#B8BAC6]" aria-hidden="true" />
            <label htmlFor="staff-search" className="sr-only">
              Search queue
            </label>
            <input
              id="staff-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tracking ID or city..."
              className="text-sm bg-transparent text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none w-40"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-[#C02669] hover:bg-[#A61D59] text-white text-xs font-semibold cursor-pointer"
            >
              Find
            </button>
          </form>

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] hover:bg-[#FCE7F3] dark:hover:bg-[#5F3A51] text-[#C02669] dark:text-[#F472B6] text-xs font-semibold shadow-card cursor-pointer"
          >
            <QrCode className="w-4 h-4" aria-hidden="true" />
            <span>Scan Waybill QR</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="mb-6 bg-[#F0FDF4] dark:bg-[#2B4C3C] text-[#15803D] dark:text-[#4ADE80] rounded-2xl px-5 py-3.5 text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-6 bg-[#FEF2F2] dark:bg-[#593036] text-[#B91C1C] dark:text-[#FCA5A5] rounded-2xl px-5 py-3.5 text-sm">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Queue List */}
        <div className="lg:col-span-5 space-y-3">
          {loading ? (
            <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-8 shadow-card animate-pulse h-48" />
          ) : shipments.length === 0 ? (
            <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-8 shadow-card text-center">
              <Truck className="w-8 h-8 text-[#C02669] dark:text-[#F472B6] mx-auto" aria-hidden="true" />
              <p className="font-display font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-3">Queue is clear</p>
              <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0] mt-1">No shipments match the selected filter.</p>
            </div>
          ) : (
            shipments.map((s) => {
              const active = s._id === selectedId;
              return (
                <button
                  key={s._id}
                  type="button"
                  onClick={() => selectShipment(s)}
                  className={`w-full text-left rounded-2xl p-5 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#FDF2F7]/80 dark:bg-[#543247] shadow-[0_14px_34px_-8px_rgba(192,38,105,0.24)]'
                      : 'bg-white dark:bg-[#3B3E48] shadow-card shadow-card-hover'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular font-bold text-sm text-[#1C1520] dark:text-[#F5F2F7]">
                      {s.trackingId}
                    </span>
                    <StatusText status={s.currentStatus} />
                  </div>
                  <p className="mt-2 text-sm font-medium text-[#1C1520] dark:text-[#F5F2F7]">
                    {s.pickupAddress.city} &rarr; {s.deliveryAddress.city}
                  </p>
                  <p className="mt-1 text-xs text-[#8C8092] dark:text-[#B8BAC6]">
                    {s.serviceType} · {s.weightKg} kg · {s.parcelType}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Operational Controls */}
        <div className="lg:col-span-7 space-y-6">
          {selected && (
            <>
              <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-7 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div>
                    <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Selected Consignment</p>
                    <h2 className="font-mono-tabular text-xl font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                      {selected.trackingId}
                    </h2>
                  </div>
                  <StatusText status={selected.currentStatus} size="lg" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-4 text-sm mb-6">
                  <div>
                    <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Sender</p>
                    <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7]">{selected.pickupAddress.contactName}</p>
                    <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">
                      {selected.pickupAddress.city} ({selected.pickupAddress.postalCode})
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Recipient</p>
                    <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7]">{selected.deliveryAddress.contactName}</p>
                    <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">
                      {selected.deliveryAddress.line1}, {selected.deliveryAddress.city}
                    </p>
                  </div>
                </div>

                {(selected.pickupVerifiedAt || selected.deliveryVerifiedAt) && (
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[#15803D] dark:text-[#4ADE80] mb-5">
                    {selected.pickupVerifiedAt && (
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Pickup OTP verified</span>
                      </span>
                    )}
                    {selected.deliveryVerifiedAt && (
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delivery OTP verified</span>
                      </span>
                    )}
                  </div>
                )}

                {/* Append Tracking Event / Transition */}
                <h3 className="font-display text-base font-bold text-[#1C1520] dark:text-[#F5F2F7] mb-3">
                  Record Hub Scan &amp; Status Transition
                </h3>
                <form onSubmit={handleAddEvent} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                    <div className="sm:col-span-5">
                      <label htmlFor="ops-status" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                        Status Update
                      </label>
                      <select
                        id="ops-status"
                        value={eventForm.status}
                        onChange={(e) => setEventForm({ ...eventForm, status: e.target.value })}
                        className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                      >
                        <option value={selected.currentStatus}>
                          Keep {selected.currentStatus}
                        </option>
                        {allowedNextStatuses.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-4">
                      <label htmlFor="ops-location" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                        Hub / Checkpoint *
                      </label>
                      <input
                        id="ops-location"
                        type="text"
                        required
                        value={eventForm.location}
                        onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                        className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label htmlFor="ops-hub" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                        Hub Code
                      </label>
                      <input
                        id="ops-hub"
                        type="text"
                        value={eventForm.hubCode}
                        onChange={(e) => setEventForm({ ...eventForm, hubCode: e.target.value })}
                        placeholder="BOM-HUB"
                        className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="ops-remarks" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                      Operational Remarks
                    </label>
                    <input
                      id="ops-remarks"
                      type="text"
                      value={eventForm.remarks}
                      onChange={(e) => setEventForm({ ...eventForm, remarks: e.target.value })}
                      placeholder="e.g. Loaded onto overnight express line-haul"
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                    />
                  </div>
                  {eventOtpStage && (
                    <div className="rounded-2xl bg-[#FDF2F7] dark:bg-[#543247] p-4 space-y-2">
                      <label htmlFor="ops-stage-otp" className="block text-xs font-semibold text-[#831843] dark:text-[#F9A8D4]">
                        {eventOtpStage === 'pickup'
                          ? 'Pickup Verification OTP (Required from sender dashboard) *'
                          : 'Delivery Handover OTP (Required from recipient dashboard) *'}
                      </label>
                      <div className="flex gap-2 max-w-sm">
                        <input
                          id="ops-stage-otp"
                          type="text"
                          required
                          value={eventForm.otp}
                          onChange={(e) => {
                            setEventOtpVerifyStatus('');
                            setEventForm({ ...eventForm, otp: e.target.value });
                          }}
                          placeholder="Enter 4-digit OTP"
                          className="flex-1 min-w-0 bg-white dark:bg-[#3B3E48] rounded-xl px-3.5 py-2 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleVerifyEventOtp}
                          className="inline-flex items-center gap-1 px-3 rounded-xl bg-white dark:bg-[#3B3E48] text-[#C02669] dark:text-[#F472B6] text-xs font-semibold cursor-pointer shrink-0 shadow-soft-btn"
                        >
                          <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Verify</span>
                        </button>
                      </div>
                      {eventOtpVerifyStatus === 'verified' && (
                        <p className="text-[11px] font-semibold text-[#15803D] dark:text-[#4ADE80]">
                          OTP matched — ready to submit transition
                        </p>
                      )}
                      {eventOtpVerifyStatus === 'mismatch' && (
                        <p className="text-[11px] font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                          OTP mismatch — check the live code on the customer&apos;s tracking dashboard
                        </p>
                      )}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn cursor-pointer"
                  >
                    {submitting ? 'Updating...' : 'Record Milestone'}
                  </button>
                </form>
              </section>

              {/* Saved Proof of Delivery summary */}
              {selected.proofOfDelivery?.confirmationCode && (
                <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-7 shadow-card">
                  <div className="flex items-center gap-2 text-[#15803D] dark:text-[#4ADE80] mb-3">
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                    <h3 className="font-display text-base font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                      Proof of Delivery Recorded
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-4 text-xs">
                    <div>
                      <p className="text-[#8C8092] dark:text-[#B8BAC6]">Signed By</p>
                      <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7] mt-0.5">
                        {selected.proofOfDelivery.recipientName}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#8C8092] dark:text-[#B8BAC6]">Confirmation Code</p>
                      <p className="font-mono-tabular font-bold text-[#C02669] dark:text-[#F472B6] mt-0.5">
                        {selected.proofOfDelivery.confirmationCode}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#8C8092] dark:text-[#B8BAC6]">Captured At</p>
                      <p className="font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] mt-0.5">
                        {selected.proofOfDelivery.capturedAt
                          ? new Date(selected.proofOfDelivery.capturedAt).toLocaleString()
                          : 'Verified'}
                      </p>
                    </div>
                  </div>
                  {selected.proofOfDelivery.photoDataUrl && (
                    <img
                      src={selected.proofOfDelivery.photoDataUrl}
                      alt={`Delivery proof for ${selected.trackingId}`}
                      className="mt-4 max-h-48 rounded-2xl object-cover shadow-soft-btn"
                    />
                  )}
                </section>
              )}

              {/* Delivery Outcome Form */}
              {canRecordOutcome && (
                <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-7 shadow-card">
                  <h3 className="font-display text-base font-bold text-[#1C1520] dark:text-[#F5F2F7] mb-3">
                    Record Final Delivery Outcome &amp; Proof
                  </h3>
                  <form onSubmit={handleDeliveryOutcome} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label htmlFor="dlv-outcome" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                          Outcome
                        </label>
                        <select
                          id="dlv-outcome"
                          value={deliveryForm.outcome}
                          onChange={(e) => setDeliveryForm({ ...deliveryForm, outcome: e.target.value })}
                          className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                        >
                          <option value="Delivered">Delivered</option>
                          <option value="Delivery Attempted">Delivery Attempted</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="dlv-recipient" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                          Signed By / Contact Name
                        </label>
                        <input
                          id="dlv-recipient"
                          type="text"
                          value={deliveryForm.recipientName}
                          onChange={(e) =>
                            setDeliveryForm({ ...deliveryForm, recipientName: e.target.value })
                          }
                          className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="dlv-code" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                          Delivery OTP {deliveryForm.outcome === 'Delivered' ? '*' : '(Optional)'}
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            id="dlv-code"
                            type="text"
                            required={deliveryForm.outcome === 'Delivered'}
                            value={deliveryForm.confirmationCode}
                            onChange={(e) => {
                              setOtpVerifyStatus('');
                              setDeliveryForm({ ...deliveryForm, confirmationCode: e.target.value });
                            }}
                            placeholder="e.g. 4829"
                            className="flex-1 min-w-0 bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleVerifyOtp}
                            title="Verify Handover OTP"
                            className="inline-flex items-center gap-1 px-2.5 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] text-xs font-semibold cursor-pointer shrink-0"
                          >
                            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Verify</span>
                          </button>
                        </div>
                        {otpVerifyStatus === 'verified' && (
                          <p className="mt-1 text-[11px] font-semibold text-[#15803D] dark:text-[#4ADE80]">
                            OTP matched securely
                          </p>
                        )}
                        {otpVerifyStatus === 'mismatch' && (
                          <p className="mt-1 text-[11px] font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                            OTP mismatch — check recipient pass
                          </p>
                        )}
                      </div>
                    </div>
                    <div>
                      <label htmlFor="dlv-remarks" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                        Delivery Remarks
                      </label>
                      <input
                        id="dlv-remarks"
                        type="text"
                        value={deliveryForm.remarks}
                        onChange={(e) => setDeliveryForm({ ...deliveryForm, remarks: e.target.value })}
                        placeholder="e.g. Handed directly to recipient / Gate closed"
                        className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                      />
                    </div>
                    {deliveryForm.outcome === 'Delivered' && (
                      <div className="bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <label
                            htmlFor="dlv-photo"
                            className="inline-flex items-center gap-2 text-xs font-semibold text-[#1C1520] dark:text-[#F5F2F7]"
                          >
                            <Camera className="w-4 h-4 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
                            <span>Proof Photo (Optional, PNG/JPEG &lt; 500 KB)</span>
                          </label>
                          <input
                            id="dlv-photo"
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handlePodPhotoChange}
                            className="text-xs text-[#5C5162] dark:text-[#D8D6E0] file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-white dark:file:bg-[#3B3E48] file:text-[#1C1520] dark:file:text-[#F5F2F7] file:shadow-soft-btn cursor-pointer"
                          />
                        </div>
                        {deliveryForm.photoDataUrl && (
                          <div className="flex items-center gap-3">
                            <img
                              src={deliveryForm.photoDataUrl}
                              alt="Proof preview"
                              className="h-16 w-16 rounded-xl object-cover shadow-soft-btn"
                            />
                            <button
                              type="button"
                              onClick={() => setDeliveryForm({ ...deliveryForm, photoDataUrl: '' })}
                              className="text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] cursor-pointer"
                            >
                              Remove Photo
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2.5 rounded-xl bg-[#1C1520] dark:bg-[#F5F2F7] hover:bg-[#312538] dark:hover:bg-[#E4DCEB] text-white dark:text-[#23252C] text-sm font-semibold shadow-soft-btn cursor-pointer"
                    >
                      Save Delivery Outcome
                    </button>
                  </form>
                </section>
              )}

              {/* Event Log */}
              <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-7 shadow-card">
                <h3 className="font-display text-base font-bold text-[#1C1520] dark:text-[#F5F2F7] mb-4">
                  Milestone History ({selected.events?.length || 0})
                </h3>
                <ol className="space-y-4">
                  {[...(selected.events || [])].reverse().map((ev, idx) => (
                    <li key={ev._id || idx} className="flex gap-3 text-sm">
                      <div className="w-2 h-2 rounded-full bg-[#C02669] dark:bg-[#F472B6] mt-2 shrink-0" />
                      <div className="flex-1">
                        <div className="flex flex-wrap justify-between gap-2">
                          <span className="font-semibold text-[#1C1520] dark:text-[#F5F2F7]">
                            {ev.status} {ev.hubCode ? `· ${ev.hubCode}` : ''}
                          </span>
                          <time className="font-mono-tabular text-xs text-[#8C8092] dark:text-[#B8BAC6]">
                            {new Date(ev.eventAt).toLocaleString()}
                          </time>
                        </div>
                        <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0] flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3" aria-hidden="true" />
                          <span>{ev.location}</span>
                        </p>
                        {ev.remarks && <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6] mt-0.5">{ev.remarks}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}
        </div>
      </div>
      {scannerOpen && (
        <QrScannerModal
          sampleIds={shipments.map((s) => s.trackingId)}
          onScan={handleScannedCode}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </main>
  );
}
