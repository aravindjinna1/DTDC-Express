import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, KeyRound, Plus, Search } from 'lucide-react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import StatusText from '../components/StatusText.jsx';
import { useRealtimeStream } from '../hooks/useRealtimeStream.js';
import { getRequiredOtpStage, SERVICE_TYPES, SHIPMENT_STATUSES, ZONES } from '@shared/shippingRules.js';

export default function AdminConsolePage() {
  const { user, authReady } = useAuth();
  const [tab, setTab] = useState('shipments');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Shipments & stats
  const [shipments, setShipments] = useState([]);
  const [stats, setStats] = useState({ totalShipments: 0, totalRevenue: 0, statusCounts: {} });
  const [shipFilter, setShipFilter] = useState({ status: 'All', search: '', fromDate: '', toDate: '' });
  const [editingShipment, setEditingShipment] = useState(null);
  const [editReason, setEditReason] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const [editStaffId, setEditStaffId] = useState('');
  const [editOtp, setEditOtp] = useState('');
  const [editError, setEditError] = useState('');

  // Rates
  const [rates, setRates] = useState([]);
  const [rateForm, setRateForm] = useState({
    zone: 'Metro-to-Metro',
    serviceType: 'Express',
    baseCharge: '175',
    perKgCharge: '65',
    minCharge: '210',
  });

  // Users
  const [users, setUsers] = useState([]);
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'staff',
    password: '',
  });

  // Audit logs
  const [logs, setLogs] = useState([]);

  // SLA Analytics & Claims Queue
  const [sla, setSla] = useState({
    summary: { onTime: 0, atRisk: 0, delayed: 0, delivered: 0 },
    corridors: [],
    alerts: [],
  });
  const [claims, setClaims] = useState([]);
  const [claimNotes, setClaimNotes] = useState({});

  async function loadAllAdminData() {
    setError('');
    try {
      const [shipRes, rateRes, userRes, logRes, slaRes, claimRes] = await Promise.all([
        api.get('/admin/shipments', { params: shipFilter }),
        api.get('/admin/rates'),
        api.get('/admin/users'),
        api.get('/admin/audit-logs'),
        api.get('/admin/sla-analytics').catch(() => ({
          data: { summary: { onTime: 0, atRisk: 0, delayed: 0, delivered: 0 }, corridors: [], alerts: [] },
        })),
        api.get('/features/claims').catch(() => ({ data: { claims: [] } })),
      ]);
      setShipments(shipRes.data.shipments || []);
      setStats(shipRes.data.stats || { totalShipments: 0, totalRevenue: 0, statusCounts: {} });
      setRates(rateRes.data.rates || []);
      setUsers(userRes.data.users || []);
      setLogs(logRes.data.logs || []);
      const slaCounts = slaRes.data.counts || {};
      setSla({
        summary: {
          onTime: slaCounts.onTime ?? 0,
          atRisk: slaCounts.atRisk ?? 0,
          delayed: slaCounts.delayed ?? 0,
          delivered: slaCounts.completed ?? 0,
        },
        corridors: (slaRes.data.corridors || []).map((c) => ({
          corridor: c.corridor,
          avgHours: c.avgTransitHours ?? c.avgHours ?? 0,
          delayed: c.delayedCount ?? c.delayed ?? 0,
        })),
        alerts: (slaRes.data.alerts || []).map((al) => ({
          ...al,
          state: al.slaStatus || al.state || 'At Risk',
          hoursDelta: al.hoursRemaining ?? al.hoursDelta ?? 0,
        })),
      });
      setClaims(claimRes.data.claims || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAllAdminData();
    }
  }, [user]);

  useRealtimeStream({
    enabled: user?.role === 'admin',
    onEvent: () => {
      loadAllAdminData();
    },
  });

  async function handleResolveClaim(claim, nextStatus) {
    setError('');
    setFeedback('');
    try {
      await api.patch(`/features/claims/${claim._id}`, {
        status: nextStatus,
        resolutionNote: claimNotes[claim._id] || `Marked ${nextStatus} by operations admin.`,
      });
      setFeedback(`Claim for ${claim.trackingId} updated to ${nextStatus}.`);
      await loadAllAdminData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleShipmentSearch(e) {
    e.preventDefault();
    await loadAllAdminData();
  }

  function getAdminRequiredOtpStage(shipment, nextStatus) {
    if (!shipment || !nextStatus || nextStatus === shipment.currentStatus) return null;
    const direct = getRequiredOtpStage(shipment.currentStatus, nextStatus);
    if (direct) return direct;
    const isBeforePickup =
      shipment.currentStatus === 'Booked' || shipment.currentStatus === 'Pickup Scheduled';
    const movesPastPickup = ['Picked Up', 'In Transit', 'Out for Delivery', 'Delivery Attempted'].includes(
      nextStatus
    );
    if (isBeforePickup && movesPastPickup && !shipment.pickupVerifiedAt) {
      return 'pickup';
    }
    return null;
  }

  async function handleSaveCorrection(e) {
    e.preventDefault();
    if (!editingShipment) return;
    setError('');
    setEditError('');
    setFeedback('');

    const requiredStage = getAdminRequiredOtpStage(editingShipment, editStatus);
    if (requiredStage && editOtp.trim().length !== 4) {
      const msg =
        requiredStage === 'pickup'
          ? "Enter the customer's exact 4-digit Pickup OTP before moving this order to Picked Up."
          : "Enter the customer's exact 4-digit Delivery OTP before marking this order as Delivered.";
      setEditError(msg);
      return;
    }

    try {
      await api.patch(`/admin/shipments/${editingShipment._id}`, {
        currentStatus: editStatus,
        assignStaffId: editStaffId || undefined,
        reason: editReason,
        ...(requiredStage ? { verificationOtp: editOtp.trim() } : {}),
      });
      setFeedback(`Audited correction applied to ${editingShipment.trackingId}.`);
      setEditingShipment(null);
      setEditReason('');
      setEditOtp('');
      setEditError('');
      await loadAllAdminData();
    } catch (err) {
      const msg = extractErrorMessage(err);
      setEditError(msg);
      setError(msg);
    }
  }

  async function handleCreateRate(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await api.post('/admin/rates', {
        zone: rateForm.zone,
        serviceType: rateForm.serviceType,
        baseCharge: Number(rateForm.baseCharge),
        perKgCharge: Number(rateForm.perKgCharge),
        minCharge: Number(rateForm.minCharge),
        isActive: true,
      });
      setFeedback(`Published active rate for ${rateForm.zone} · ${rateForm.serviceType}.`);
      await loadAllAdminData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleToggleRate(rate) {
    setError('');
    setFeedback('');
    try {
      await api.patch(`/admin/rates/${rate._id}`, { isActive: !rate.isActive });
      setFeedback(`Rate rule ${!rate.isActive ? 'activated' : 'deactivated'}.`);
      await loadAllAdminData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await api.post('/admin/users', newUser);
      setFeedback(`Provisioned ${newUser.role} account for ${newUser.email}.`);
      setNewUser({ name: '', email: '', phone: '', role: 'staff', password: '' });
      await loadAllAdminData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleToggleUserStatus(targetUser) {
    setError('');
    setFeedback('');
    try {
      await api.patch(`/admin/users/${targetUser._id}/status`, {
        isActive: !targetUser.isActive,
      });
      setFeedback(`Account ${targetUser.email} ${!targetUser.isActive ? 'activated' : 'deactivated'}.`);
      await loadAllAdminData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  if (!authReady) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">Loading admin console...</p>
        </div>
      </main>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <h1 className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7]">Administrator Access Required</h1>
          <p className="mt-2 text-sm text-[#5C5162] dark:text-[#D8D6E0]">
            Sign in with an Administrator account to manage shipping rates, users, and audited records.
          </p>
          <Link
            to="/auth?redirect=/admin"
            className="inline-block mt-6 px-6 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn"
          >
            Sign In as Admin
          </Link>
        </div>
      </main>
    );
  }

  const staffUsers = users.filter((u) => u.role === 'staff' && u.isActive);

  return (
    <main className="max-w-7xl mx-auto px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
        <div>
          <p className="text-sm font-medium text-[#C02669] dark:text-[#F472B6]">Operations Oversight</p>
          <h1 className="font-display text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1 tracking-tight">
            Administrator Console
          </h1>
        </div>

        <div className="inline-flex flex-wrap gap-1 p-1 bg-white dark:bg-[#3B3E48] rounded-2xl shadow-card">
          {[
            { id: 'shipments', label: 'Shipments & Reports' },
            { id: 'sla', label: 'SLA & Claims' },
            { id: 'rates', label: 'Shipping Rates' },
            { id: 'users', label: 'Users & Staff' },
            { id: 'audit', label: 'Audit Trail' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#C02669] text-white shadow-soft-btn'
                  : 'text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7]'
              }`}
            >
              {item.label}
            </button>
          ))}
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

      {/* TAB 1: SHIPMENTS & REPORTS */}
      {tab === 'shipments' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-5 shadow-card">
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Total Shipments</p>
              <p className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1 tabular-nums">
                {stats.totalShipments}
              </p>
            </div>
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-5 shadow-card">
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Gross Tariff Value</p>
              <p className="font-display text-2xl font-bold text-[#C02669] dark:text-[#F472B6] mt-1 tabular-nums">
                ₹{stats.totalRevenue}
              </p>
            </div>
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-5 shadow-card">
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">In Transit</p>
              <p className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1 tabular-nums">
                {stats.statusCounts['In Transit'] || 0}
              </p>
            </div>
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-5 shadow-card">
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Out for Delivery</p>
              <p className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1 tabular-nums">
                {stats.statusCounts['Out for Delivery'] || 0}
              </p>
            </div>
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-5 shadow-card">
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Delivered</p>
              <p className="font-display text-2xl font-bold text-[#15803D] dark:text-[#4ADE80] mt-1 tabular-nums">
                {stats.statusCounts.Delivered || 0}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleShipmentSearch}
            className="bg-white dark:bg-[#3B3E48] rounded-2xl p-4 shadow-card flex flex-wrap items-end gap-3"
          >
            <div>
              <label htmlFor="adm-status" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                Status
              </label>
              <select
                id="adm-status"
                value={shipFilter.status}
                onChange={(e) => setShipFilter({ ...shipFilter, status: e.target.value })}
                className="bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              >
                <option value="All">All Statuses</option>
                {SHIPMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="adm-from" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                From Date
              </label>
              <input
                id="adm-from"
                type="date"
                value={shipFilter.fromDate}
                onChange={(e) => setShipFilter({ ...shipFilter, fromDate: e.target.value })}
                className="bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
            </div>
            <div>
              <label htmlFor="adm-to" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                To Date
              </label>
              <input
                id="adm-to"
                type="date"
                value={shipFilter.toDate}
                onChange={(e) => setShipFilter({ ...shipFilter, toDate: e.target.value })}
                className="bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <label htmlFor="adm-search" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                Search
              </label>
              <div className="flex items-center gap-2 bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2">
                <Search className="w-4 h-4 text-[#8C8092] dark:text-[#B8BAC6]" aria-hidden="true" />
                <input
                  id="adm-search"
                  type="text"
                  value={shipFilter.search}
                  onChange={(e) => setShipFilter({ ...shipFilter, search: e.target.value })}
                  placeholder="Tracking ID, city, recipient..."
                  className="bg-transparent text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none w-full"
                />
              </div>
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-xs font-semibold shadow-magenta-btn cursor-pointer"
            >
              Apply Filters
            </button>
          </form>

          {editingShipment && (() => {
            const requiredOtpStage = getAdminRequiredOtpStage(editingShipment, editStatus);
            const blockedSkipToDelivery =
              editStatus === 'Delivered' &&
              (editingShipment.currentStatus === 'Booked' ||
                editingShipment.currentStatus === 'Pickup Scheduled') &&
              !editingShipment.pickupVerifiedAt;

            return (
              <form onSubmit={handleSaveCorrection} className="bg-white dark:bg-[#3B3E48] rounded-3xl p-7 shadow-card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                    Audited Shipment Correction — {editingShipment.trackingId}
                  </h2>
                  <div className="flex items-center gap-3 text-xs">
                    {editingShipment.pickupVerifiedAt && (
                      <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-[#4ADE80] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Pickup OTP verified
                      </span>
                    )}
                    {editingShipment.deliveryVerifiedAt && (
                      <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-[#4ADE80] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Delivery OTP verified
                      </span>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="cor-status" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                      Override Status
                    </label>
                    <select
                      id="cor-status"
                      value={editStatus}
                      onChange={(e) => {
                        setEditStatus(e.target.value);
                        setEditOtp('');
                        setEditError('');
                      }}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    >
                      {SHIPMENT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cor-staff" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                      Assign / Reassign Captain (Staff)
                    </label>
                    <select
                      id="cor-staff"
                      value={editStaffId}
                      onChange={(e) => setEditStaffId(e.target.value)}
                      className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    >
                      <option value="">
                        {editingShipment.assignedStaff
                          ? `Keep current (${editingShipment.assignedStaff.name})`
                          : 'Unassigned — select a captain'}
                      </option>
                      {staffUsers.map((st) => (
                        <option key={st._id} value={st._id}>
                          {st.name} ({st.activeAssignedCount ?? st.assignedCount ?? 0} active)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {blockedSkipToDelivery && (
                  <div
                    role="alert"
                    className="rounded-2xl bg-[#FEF2F2] dark:bg-[#593036] px-4 py-3 text-xs text-[#B91C1C] dark:text-[#FCA5A5]"
                  >
                    This order has not passed Pickup OTP verification yet. Change it to <strong>Picked Up</strong> first using the customer&apos;s 4-digit Pickup OTP.
                  </div>
                )}

                {requiredOtpStage && !blockedSkipToDelivery && (
                  <div className="rounded-2xl bg-[#FDF2F7] dark:bg-[#543247] p-4 space-y-2">
                    <label
                      htmlFor="cor-otp"
                      className="flex items-center gap-1.5 text-xs font-semibold text-[#831843] dark:text-[#F9A8D4]"
                    >
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {requiredOtpStage === 'pickup'
                          ? 'Customer Pickup Verification OTP *'
                          : 'Customer Delivery Handover OTP *'}
                      </span>
                    </label>
                    <input
                      id="cor-otp"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      value={editOtp}
                      onChange={(e) => {
                        setEditOtp(e.target.value.replace(/\D/g, '').slice(0, 4));
                        setEditError('');
                      }}
                      placeholder="Enter exact 4-digit OTP"
                      className="w-full sm:w-56 bg-white dark:bg-[#3B3E48] rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular tracking-[0.25em] text-[#1C1520] dark:text-[#F5F2F7] placeholder:tracking-normal placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] focus:ring-2 focus:ring-[#C02669]/40 outline-none"
                    />
                    <p className="text-[11px] text-[#5C5162] dark:text-[#D8D6E0]">
                      Must match the live 4-digit {requiredOtpStage === 'pickup' ? 'Pickup' : 'Delivery'} OTP shown on the customer&apos;s tracking dashboard.
                    </p>
                  </div>
                )}

                <div>
                  <label htmlFor="cor-reason" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                    Audit Reason *
                  </label>
                  <input
                    id="cor-reason"
                    type="text"
                    required
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="Describe why this operational override is being applied"
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                  />
                </div>

                {editError && (
                  <p role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
                    {editError}
                  </p>
                )}

                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={blockedSkipToDelivery}
                    className="px-5 py-2.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] disabled:opacity-50 text-white text-sm font-semibold shadow-magenta-btn cursor-pointer"
                  >
                    Save Audited Change
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingShipment(null);
                      setEditOtp('');
                      setEditError('');
                    }}
                    className="px-4 py-2.5 text-sm font-medium text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            );
          })()}

          <div className="bg-white dark:bg-[#3B3E48] rounded-3xl shadow-card overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF8FA] dark:bg-[#363943] text-xs font-semibold text-[#5C5162] dark:text-[#D8D6E0]">
                  <th className="py-4 px-6">Tracking ID</th>
                  <th className="py-4 px-4">Customer</th>
                  <th className="py-4 px-4">Route</th>
                  <th className="py-4 px-4">Assigned Captain</th>
                  <th className="py-4 px-4">Status</th>
                  <th className="py-4 px-4 text-right">Charge</th>
                  <th className="py-4 px-6 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/10 text-sm">
                {shipments.map((s) => (
                  <tr key={s._id} className="hover:bg-[#FAF8FA]/70 dark:hover:bg-[#424552]">
                    <td className="py-4 px-6 font-mono-tabular font-semibold text-[#1C1520] dark:text-[#F5F2F7]">
                      {s.trackingId}
                    </td>
                    <td className="py-4 px-4 text-[#5C5162] dark:text-[#D8D6E0]">
                      {s.customerId?.name || s.pickupAddress.contactName}
                    </td>
                    <td className="py-4 px-4 text-[#1C1520] dark:text-[#F5F2F7]">
                      {s.pickupAddress.city} &rarr; {s.deliveryAddress.city}
                    </td>
                    <td className="py-4 px-4 text-[#5C5162] dark:text-[#D8D6E0]">
                      {s.assignedStaff?.name ? (
                        <span className="font-medium text-[#1C1520] dark:text-[#F5F2F7]">
                          {s.assignedStaff.name}
                        </span>
                      ) : (
                        <span className="text-[#8C8092] dark:text-[#B8BAC6]">Unassigned</span>
                      )}
                    </td>
                    <td className="py-4 px-4">
                      <StatusText status={s.currentStatus} />
                    </td>
                    <td className="py-4 px-4 text-right font-mono-tabular font-semibold text-[#1C1520] dark:text-[#F5F2F7]">
                      ₹{s.estimatedCharge}
                    </td>
                    <td className="py-4 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingShipment(s);
                          setEditStatus(s.currentStatus);
                          setEditStaffId(s.assignedStaff?._id || '');
                          setEditReason('');
                          setEditOtp('');
                          setEditError('');
                        }}
                        className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6] hover:underline cursor-pointer"
                      >
                        Correct / Assign
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: SHIPPING RATES */}
      {tab === 'rates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <div className="lg:col-span-4 bg-white dark:bg-[#3B3E48] rounded-3xl p-7 shadow-card">
            <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7] mb-4">
              Publish New Rate Rule
            </h2>
            <form onSubmit={handleCreateRate} className="space-y-4">
              <div>
                <label htmlFor="rate-zone" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                  Shipping Zone
                </label>
                <select
                  id="rate-zone"
                  value={rateForm.zone}
                  onChange={(e) => setRateForm({ ...rateForm, zone: e.target.value })}
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                >
                  {ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="rate-service" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                  Service Type
                </label>
                <select
                  id="rate-service"
                  value={rateForm.serviceType}
                  onChange={(e) => setRateForm({ ...rateForm, serviceType: e.target.value })}
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                >
                  {SERVICE_TYPES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="rate-base" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                    Base (₹)
                  </label>
                  <input
                    id="rate-base"
                    type="number"
                    min="0"
                    required
                    value={rateForm.baseCharge}
                    onChange={(e) => setRateForm({ ...rateForm, baseCharge: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="rate-kg" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                    Per kg (₹)
                  </label>
                  <input
                    id="rate-kg"
                    type="number"
                    min="0"
                    required
                    value={rateForm.perKgCharge}
                    onChange={(e) => setRateForm({ ...rateForm, perKgCharge: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="rate-min" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                    Min (₹)
                  </label>
                  <input
                    id="rate-min"
                    type="number"
                    min="0"
                    required
                    value={rateForm.minCharge}
                    onChange={(e) => setRateForm({ ...rateForm, minCharge: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Activate Rate Rule</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 bg-white dark:bg-[#3B3E48] rounded-3xl shadow-card overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF8FA] dark:bg-[#363943] text-xs font-semibold text-[#5C5162] dark:text-[#D8D6E0]">
                  <th className="py-4 px-6">Zone</th>
                  <th className="py-4 px-4">Service</th>
                  <th className="py-4 px-4 text-right">Base</th>
                  <th className="py-4 px-4 text-right">Per kg</th>
                  <th className="py-4 px-4 text-right">Min</th>
                  <th className="py-4 px-6 text-right">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/10 text-sm">
                {rates.map((r) => (
                  <tr key={r._id} className="hover:bg-[#FAF8FA]/70 dark:hover:bg-[#424552]">
                    <td className="py-3.5 px-6 font-medium text-[#1C1520] dark:text-[#F5F2F7]">{r.zone}</td>
                    <td className="py-3.5 px-4 text-[#5C5162] dark:text-[#D8D6E0]">{r.serviceType}</td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">₹{r.baseCharge}</td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">₹{r.perKgCharge}</td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7]">₹{r.minCharge}</td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleRate(r)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          r.isActive
                            ? 'bg-[#F0FDF4] dark:bg-[#2B4C3C] text-[#15803D] dark:text-[#4ADE80]'
                            : 'bg-[#F3EEF2] dark:bg-[#474B57] text-[#8C8092] dark:text-[#B8BAC6]'
                        }`}
                      >
                        {r.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: USERS & STAFF */}
      {tab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <div className="lg:col-span-4 bg-white dark:bg-[#3B3E48] rounded-3xl p-7 shadow-card">
            <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7] mb-4">
              Provision Staff / User Account
            </h2>
            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label htmlFor="usr-name" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                  Full Name
                </label>
                <input
                  id="usr-name"
                  type="text"
                  required
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                />
              </div>
              <div>
                <label htmlFor="usr-email" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                  Email
                </label>
                <input
                  id="usr-email"
                  type="email"
                  required
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="usr-phone" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                    Phone
                  </label>
                  <input
                    id="usr-phone"
                    type="tel"
                    required
                    value={newUser.phone}
                    onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="usr-role" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                    Role
                  </label>
                  <select
                    id="usr-role"
                    value={newUser.role}
                    onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  >
                    <option value="staff">Operations Staff</option>
                    <option value="admin">Administrator</option>
                    <option value="customer">Customer</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="usr-pass" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                  Initial Password
                </label>
                <input
                  id="usr-pass"
                  type="password"
                  required
                  minLength={6}
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn cursor-pointer"
              >
                Create Account
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 bg-white dark:bg-[#3B3E48] rounded-3xl shadow-card overflow-x-auto">
            <div className="px-6 py-4 border-b border-black/5 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#1C1520] dark:text-[#F5F2F7]">
                Staff Roster &amp; Accounts
              </p>
              <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">
                {staffUsers.length} active staff in round-robin rotation
              </p>
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF8FA] dark:bg-[#363943] text-xs font-semibold text-[#5C5162] dark:text-[#D8D6E0]">
                  <th className="py-4 px-6">Name</th>
                  <th className="py-4 px-4">Email</th>
                  <th className="py-4 px-4">Role</th>
                  <th className="py-4 px-4 text-right">Assigned</th>
                  <th className="py-4 px-6 text-right">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/10 text-sm">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-[#FAF8FA]/70 dark:hover:bg-[#424552]">
                    <td className="py-3.5 px-6 font-medium text-[#1C1520] dark:text-[#F5F2F7]">{u.name}</td>
                    <td className="py-3.5 px-4 text-[#5C5162] dark:text-[#D8D6E0]">{u.email}</td>
                    <td className="py-3.5 px-4 capitalize text-[#1C1520] dark:text-[#F5F2F7]">{u.role}</td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-[#5C5162] dark:text-[#D8D6E0]">
                      {u.role === 'staff' ? `${u.assignedCount ?? 0}` : '—'}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        disabled={String(u._id) === String(user.id)}
                        onClick={() => handleToggleUserStatus(u)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                          u.isActive
                            ? 'bg-[#F0FDF4] dark:bg-[#2B4C3C] text-[#15803D] dark:text-[#4ADE80]'
                            : 'bg-[#FEF2F2] dark:bg-[#593036] text-[#B91C1C] dark:text-[#FCA5A5]'
                        }`}
                      >
                        {u.isActive ? 'Active' : 'Deactivated'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT TRAIL */}
      {tab === 'audit' && (
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl shadow-card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF8FA] dark:bg-[#363943] text-xs font-semibold text-[#5C5162] dark:text-[#D8D6E0]">
                <th className="py-4 px-6">Timestamp</th>
                <th className="py-4 px-4">Administrator</th>
                <th className="py-4 px-4">Entity</th>
                <th className="py-4 px-4">Action</th>
                <th className="py-4 px-6">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/10 text-sm">
              {logs.map((log) => (
                <tr key={log._id} className="hover:bg-[#FAF8FA]/70 dark:hover:bg-[#424552]">
                  <td className="py-3.5 px-6 font-mono-tabular text-xs text-[#8C8092] dark:text-[#B8BAC6] whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3.5 px-4 text-[#1C1520] dark:text-[#F5F2F7] font-medium">
                    {log.adminId?.name || 'Admin'}
                  </td>
                  <td className="py-3.5 px-4 text-[#5C5162] dark:text-[#D8D6E0]">{log.entityType}</td>
                  <td className="py-3.5 px-4 text-[#1C1520] dark:text-[#F5F2F7]">{log.action}</td>
                  <td className="py-3.5 px-6 text-[#5C5162] dark:text-[#D8D6E0]">{log.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* TAB 5: SLA & CLAIMS */}
      {tab === 'sla' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-5 shadow-card">
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">On Time</p>
              <p className="font-display text-2xl font-bold text-[#15803D] dark:text-[#4ADE80] mt-1 tabular-nums">
                {sla.summary.onTime}
              </p>
            </div>
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-5 shadow-card">
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">At Risk</p>
              <p className="font-display text-2xl font-bold text-[#B45309] dark:text-[#FCD34D] mt-1 tabular-nums">
                {sla.summary.atRisk}
              </p>
            </div>
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-5 shadow-card">
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Delayed</p>
              <p className="font-display text-2xl font-bold text-[#B91C1C] dark:text-[#FCA5A5] mt-1 tabular-nums">
                {sla.summary.delayed}
              </p>
            </div>
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-5 shadow-card">
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Open Claims</p>
              <p className="font-display text-2xl font-bold text-[#C02669] dark:text-[#F472B6] mt-1 tabular-nums">
                {claims.filter((c) => c.status !== 'Resolved' && c.status !== 'Rejected').length}
              </p>
            </div>
          </div>

          <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card">
            <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7] mb-3">
              Corridor Avg Transit Hours &amp; Delayed Shipments
            </h2>
            {sla.corridors.length === 0 ? (
              <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">No corridor metrics available.</p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sla.corridors}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                    <XAxis dataKey="corridor" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: 'none',
                        backgroundColor: '#2E3038',
                        color: '#F5F2F7',
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="avgHours" name="Avg Transit (hrs)" fill="#3B82F6" radius={[8, 8, 0, 0]} />
                    <Bar dataKey="delayed" name="Delayed Count" fill="#C02669" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card space-y-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-[#B45309] dark:text-[#FCD34D]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                  SLA Delay Alerts
                </h2>
              </div>
              {sla.alerts.length === 0 ? (
                <p className="text-sm text-[#15803D] dark:text-[#4ADE80]">
                  All active consignments are operating inside SLA targets.
                </p>
              ) : (
                <ul className="divide-y divide-black/5 dark:divide-white/10 text-xs">
                  {sla.alerts.map((al) => (
                    <li key={al.trackingId} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-mono-tabular font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                          {al.trackingId}
                        </p>
                        <p className="text-[#5C5162] dark:text-[#D8D6E0]">
                          {al.route} · {al.serviceType}
                        </p>
                      </div>
                      <span
                        className={`font-mono-tabular font-semibold px-2.5 py-1 rounded-lg ${
                          al.state === 'Delayed'
                            ? 'bg-[#FEF2F2] dark:bg-[#593036] text-[#B91C1C] dark:text-[#FCA5A5]'
                            : 'bg-[#FFFBEB] dark:bg-[#51442B] text-[#B45309] dark:text-[#FCD34D]'
                        }`}
                      >
                        {al.state} ({al.hoursDelta >= 0 ? `${al.hoursDelta}h left` : `${Math.abs(al.hoursDelta)}h overdue`})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card space-y-4">
              <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                Claims Resolution Queue
              </h2>
              {claims.length === 0 ? (
                <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">No claims submitted.</p>
              ) : (
                <div className="space-y-4">
                  {claims.map((c) => (
                    <div key={c._id} className="rounded-2xl bg-[#FAF8FA] dark:bg-[#363943] p-4 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular font-bold text-[#C02669] dark:text-[#F472B6]">
                          {c.trackingId} · {c.type}
                        </span>
                        <span className="font-semibold text-[#1C1520] dark:text-[#F5F2F7]">
                          {c.status} · ₹{c.claimAmount ?? c.claimedAmount ?? 0}
                        </span>
                      </div>
                      <p className="text-[#5C5162] dark:text-[#D8D6E0]">{c.description}</p>
                      <input
                        type="text"
                        value={claimNotes[c._id] ?? c.resolutionNote ?? ''}
                        onChange={(e) => setClaimNotes({ ...claimNotes, [c._id]: e.target.value })}
                        placeholder="Add resolution note..."
                        className="w-full bg-white dark:bg-[#474B57] rounded-xl px-3 py-2 text-xs text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                      />
                      <div className="flex flex-wrap gap-2">
                        {['Under Review', 'Resolved', 'Rejected'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleResolveClaim(c, st)}
                            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                              st === 'Resolved'
                                ? 'bg-[#15803D] text-white'
                                : st === 'Rejected'
                                  ? 'bg-[#B91C1C] text-white'
                                  : 'bg-white dark:bg-[#474B57] text-[#1C1520] dark:text-[#F5F2F7]'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </main>
  );
}
