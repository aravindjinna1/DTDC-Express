import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  Bell,
  CalendarClock,
  CheckCheck,
  MapPin,
  Package,
  Plus,
  Printer,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import StatusText from '../components/StatusText.jsx';
import PrintableWaybillModal from '../components/PrintableWaybillModal.jsx';
import LiveRouteMap from '../components/LiveRouteMap.jsx';
import DeliveryPassModal from '../components/DeliveryPassModal.jsx';
import { useRealtimeStream } from '../hooks/useRealtimeStream.js';
import { canCustomerModifyShipment, PICKUP_SLOTS } from '@shared/shippingRules.js';

export function CustomerDashboardPage() {
  const { user, authReady } = useAuth();
  const navigate = useNavigate();
  const [shipments, setShipments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');

  async function loadShipments() {
    setLoading(true);
    setError('');
    try {
      const [shipRes, notifRes] = await Promise.all([
        api.get('/shipments/my', { params: { status: statusFilter, search } }),
        api.get('/notifications').catch(() => ({ data: { notifications: [], unreadCount: 0 } })),
      ]);
      setShipments(shipRes.data.shipments || []);
      setNotifications(notifRes.data.notifications || []);
      setUnreadCount(notifRes.data.unreadCount || 0);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user) loadShipments();
  }, [user, statusFilter]);

  useRealtimeStream({
    enabled: Boolean(user),
    onEvent: () => {
      loadShipments();
    },
  });

  async function handleMarkAllRead() {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore transient error
    }
  }

  async function handleOpenNotification(item) {
    if (!item.isRead) {
      try {
        await api.patch(`/notifications/${item._id}/read`);
        setNotifications((prev) =>
          prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    if (item.shipmentId) {
      navigate(`/shipments/${item.shipmentId}`);
    } else if (item.trackingId) {
      navigate(`/track/${item.trackingId}`);
    }
  }

  if (!authReady) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">Restoring workspace...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <h1 className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7]">Sign in to view your bookings</h1>
          <p className="mt-2 text-sm text-[#5C5162] dark:text-[#D8D6E0]">
            View shipment history, download charge receipts, and follow delivery timelines.
          </p>
          <Link
            to="/auth?redirect=/dashboard"
            className="inline-block mt-6 px-6 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn"
          >
            Sign In
          </Link>
        </div>
      </main>
    );
  }

  const totalCount = shipments.length;
  const activeCount = shipments.filter(
    (s) => s.currentStatus !== 'Delivered' && s.currentStatus !== 'Cancelled'
  ).length;
  const deliveredCount = shipments.filter((s) => s.currentStatus === 'Delivered').length;
  const totalSpend = shipments
    .filter((s) => s.currentStatus !== 'Cancelled')
    .reduce((sum, s) => sum + (Number(s.estimatedCharge) || 0), 0);

  return (
    <main className="max-w-7xl mx-auto px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#C02669] dark:text-[#F472B6]">Customer Workspace</p>
          <h1 className="font-display text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1 tracking-tight">
            My Shipments
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/hub"
            className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white dark:bg-[#3B3E48] text-[#1C1520] dark:text-[#F5F2F7] text-sm font-semibold shadow-card hover:text-[#C02669] dark:hover:text-[#F472B6] whitespace-nowrap shrink-0"
          >
            <span>Business Hub</span>
          </Link>
          <Link
            to="/book"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New Parcel Booking</span>
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="mt-7 grid grid-cols-2 lg:grid-cols-4 gap-5">
        {[
          { label: 'Total Bookings', value: totalCount },
          { label: 'In Progress', value: activeCount },
          { label: 'Delivered', value: deliveredCount },
          { label: 'Active Charges', value: `₹${totalSpend}` },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white dark:bg-[#3B3E48] rounded-2xl p-6 shadow-card">
            <p className="text-xs font-medium text-[#8C8092] dark:text-[#B8BAC6]">{kpi.label}</p>
            <p className="font-display text-2xl lg:text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1.5 tabular-nums">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Customer Milestone Notifications */}
      {notifications.length > 0 && (
        <section className="mt-7 bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center">
                <Bell className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                  Shipment Updates{' '}
                  {unreadCount > 0 && (
                    <span className="ml-1.5 font-mono-tabular text-xs font-semibold text-[#C02669] dark:text-[#F472B6]">
                      ({unreadCount} unread)
                    </span>
                  )}
                </h2>
              </div>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FAF8FA] dark:bg-[#363943] hover:bg-[#FDF2F7] dark:hover:bg-[#5F3A51] text-xs font-semibold text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#C02669] dark:hover:text-[#F472B6] cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {notifications.slice(0, 3).map((item) => (
              <button
                key={item._id}
                type="button"
                onClick={() => handleOpenNotification(item)}
                className={`text-left rounded-2xl p-4 transition-all cursor-pointer ${
                  item.isRead
                    ? 'bg-[#FAF8FA] dark:bg-[#363943] text-[#5C5162] dark:text-[#D8D6E0] hover:bg-[#F3EEF2] dark:hover:bg-[#525766]'
                    : 'bg-[#FDF2F7]/75 dark:bg-[#543247] text-[#1C1520] dark:text-[#F5F2F7] shadow-[0_8px_22px_-6px_rgba(192,38,105,0.18)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold text-[#1C1520] dark:text-[#F5F2F7] truncate">
                    {item.title}
                  </span>
                  {!item.isRead && (
                    <span className="text-[11px] font-semibold text-[#C02669] dark:text-[#F472B6] shrink-0">New</span>
                  )}
                </div>
                <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0] mt-1 line-clamp-2">{item.message}</p>
                <time className="block font-mono-tabular text-[11px] text-[#8C8092] dark:text-[#B8BAC6] mt-2">
                  {new Date(item.createdAt).toLocaleString()}
                </time>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Filter & Search Bar */}
      <div className="mt-7 bg-white dark:bg-[#3B3E48] rounded-2xl p-4 shadow-card flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {['All', 'Booked', 'In Transit', 'Out for Delivery', 'Delivered', 'Delivery Attempted', 'Cancelled'].map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6]'
                    : 'text-[#5C5162] dark:text-[#D8D6E0] hover:bg-[#FAF8FA] dark:hover:bg-[#424552]'
                }`}
              >
                {st}
              </button>
            )
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadShipments();
          }}
          className="flex items-center gap-2"
        >
          <div className="flex items-center gap-2 bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2">
            <Search className="w-4 h-4 text-[#8C8092] dark:text-[#B8BAC6]" aria-hidden="true" />
            <label htmlFor="my-shipments-search" className="sr-only">
              Search shipments
            </label>
            <input
              id="my-shipments-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tracking ID or city..."
              className="bg-transparent text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none w-44"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#1C1520] dark:bg-[#F5F2F7] hover:bg-[#312538] dark:hover:bg-[#E4DCEB] text-white dark:text-[#23252C] text-xs font-semibold shadow-soft-btn cursor-pointer"
          >
            Filter
          </button>
        </form>
      </div>

      {error && (
        <p role="alert" className="mt-6 text-sm text-[#B91C1C] dark:text-[#FCA5A5] bg-white dark:bg-[#593036] rounded-2xl p-5 shadow-card">
          {error}
        </p>
      )}

      {loading ? (
        <div className="mt-6 bg-white dark:bg-[#3B3E48] rounded-3xl p-8 shadow-card animate-pulse space-y-4">
          <div className="h-5 w-48 bg-[#F3EEF2] dark:bg-[#474B57] rounded" />
          <div className="h-12 w-full bg-[#FAF8FA] dark:bg-[#363943] rounded-xl" />
          <div className="h-12 w-full bg-[#FAF8FA] dark:bg-[#363943] rounded-xl" />
        </div>
      ) : shipments.length === 0 ? (
        <div className="mt-6 bg-white dark:bg-[#3B3E48] rounded-3xl p-12 shadow-card text-center">
          <Package className="w-10 h-10 text-[#C02669] dark:text-[#F472B6] mx-auto" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-3">No shipments match this view</h2>
          <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0] mt-1">
            Book your first parcel pickup or adjust the status filter above.
          </p>
          <Link
            to="/book"
            className="inline-block mt-5 px-5 py-2.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn"
          >
            Book a Parcel
          </Link>
        </div>
      ) : (
        <div className="mt-6 bg-white dark:bg-[#3B3E48] rounded-3xl shadow-card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF8FA] dark:bg-[#363943] text-xs font-semibold text-[#5C5162] dark:text-[#D8D6E0]">
                <th className="py-4 px-6">Tracking ID</th>
                <th className="py-4 px-4">Route</th>
                <th className="py-4 px-4">Service &amp; Weight</th>
                <th className="py-4 px-4">Status</th>
                <th className="py-4 px-4 text-right">Charge</th>
                <th className="py-4 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/10 text-sm">
              {shipments.map((s) => (
                <tr key={s._id} className="hover:bg-[#FAF8FA]/70 dark:hover:bg-[#424552] transition-colors">
                  <td className="py-4 px-6 font-mono-tabular font-semibold text-[#1C1520] dark:text-[#F5F2F7]">
                    {s.trackingId}
                  </td>
                  <td className="py-4 px-4">
                    <p className="font-medium text-[#1C1520] dark:text-[#F5F2F7]">
                      {s.pickupAddress.city} &rarr; {s.deliveryAddress.city}
                    </p>
                    <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">To {s.deliveryAddress.contactName}</p>
                  </td>
                  <td className="py-4 px-4 text-[#5C5162] dark:text-[#D8D6E0]">
                    <span>{s.serviceType}</span>
                    <span className="mx-1.5 text-[#8C8092] dark:text-[#B8BAC6]" aria-hidden="true">·</span>
                    <span className="tabular-nums">{s.weightKg} kg</span>
                  </td>
                  <td className="py-4 px-4">
                    <StatusText status={s.currentStatus} />
                  </td>
                  <td className="py-4 px-4 text-right font-mono-tabular font-semibold text-[#1C1520] dark:text-[#F5F2F7]">
                    ₹{s.estimatedCharge}
                  </td>
                  <td className="py-4 px-6 text-right space-x-3 whitespace-nowrap">
                    <Link
                      to={`/shipments/${s._id}`}
                      className="text-xs font-semibold text-[#1C1520] dark:text-[#F5F2F7] hover:text-[#C02669] dark:hover:text-[#F472B6]"
                    >
                      Details
                    </Link>
                    <Link
                      to={`/track/${s.trackingId}`}
                      className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6] hover:underline"
                    >
                      Track
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

export function ShipmentDetailPage() {
  const { id } = useParams();
  const { user, authReady } = useAuth();
  const [shipment, setShipment] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [printOpen, setPrintOpen] = useState(false);
  const [passOpen, setPassOpen] = useState(false);

  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState(new Date().toISOString().slice(0, 10));
  const [rescheduleSlot, setRescheduleSlot] = useState(PICKUP_SLOTS[0]);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // In-transit delivery controls
  const [prefOpen, setPrefOpen] = useState(false);
  const [prefForm, setPrefForm] = useState({
    mode: 'doorstep',
    pickupHubName: '',
    gateInstructions: '',
    preferredDate: '',
  });

  // Claim / exception mini-form
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimForm, setClaimForm] = useState({
    type: 'Delay',
    claimedAmount: '500',
    description: '',
    evidencePhotoUrl: '',
  });

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    api
      .get(`/shipments/${id}`)
      .then(({ data }) => {
        setShipment(data.shipment);
        setEvents(data.events || []);
        if (data.shipment?.pickupSchedule?.date) {
          setRescheduleDate(data.shipment.pickupSchedule.date);
        }
        if (data.shipment?.pickupSchedule?.slot) {
          setRescheduleSlot(data.shipment.pickupSchedule.slot);
        }
        if (data.shipment?.inTransitPreference) {
          setPrefForm({
            mode: data.shipment.inTransitPreference.mode || 'doorstep',
            pickupHubName: data.shipment.inTransitPreference.pickupHubName || '',
            gateInstructions: data.shipment.inTransitPreference.gateInstructions || '',
            preferredDate: data.shipment.inTransitPreference.preferredDate || '',
          });
        }
      })
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [id, user]);

  async function handleRescheduleSubmit(e) {
    e.preventDefault();
    setError('');
    setActionNotice('');
    setActionLoading(true);
    try {
      const { data } = await api.patch(`/shipments/${id}/reschedule`, {
        date: rescheduleDate,
        slot: rescheduleSlot,
      });
      setShipment(data.shipment);
      setEvents(data.events || []);
      setRescheduleOpen(false);
      setActionNotice(`Pickup window updated to ${rescheduleDate} (${rescheduleSlot}).`);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCancelSubmit(e) {
    e.preventDefault();
    setError('');
    setActionNotice('');
    setActionLoading(true);
    try {
      const { data } = await api.post(`/shipments/${id}/cancel`, { reason: cancelReason });
      setShipment(data.shipment);
      setEvents(data.events || []);
      setCancelOpen(false);
      setActionNotice('Booking cancelled before collection.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSavePreferences(e) {
    e.preventDefault();
    setError('');
    setActionNotice('');
    setActionLoading(true);
    try {
      const { data } = await api.patch(`/shipments/${id}/delivery-preferences`, prefForm);
      setShipment(data.shipment);
      setPrefOpen(false);
      setActionNotice('In-transit delivery preferences updated.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  }

  function handleClaimPhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 500 * 1024) {
      setError('Evidence photo must be PNG, JPEG, or WebP under 500 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setClaimForm((prev) => ({ ...prev, evidencePhotoUrl: reader.result }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleFileClaim(e) {
    e.preventDefault();
    if (!shipment) return;
    setError('');
    setActionNotice('');
    setActionLoading(true);
    try {
      await api.post('/features/claims', {
        shipmentId: shipment._id,
        trackingId: shipment.trackingId,
        type: claimForm.type.toLowerCase(),
        claimAmount: Number(claimForm.claimedAmount),
        description: claimForm.description,
        photoDataUrl: claimForm.evidencePhotoUrl,
      });
      setClaimOpen(false);
      setClaimForm({ type: 'Delay', claimedAmount: '500', description: '', evidencePhotoUrl: '' });
      setActionNotice('Claim submitted. Track resolution status inside the Business Hub.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  }

  if (!authReady) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">Loading shipment details...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <h1 className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7]">Authentication Required</h1>
          <Link
            to="/auth"
            className="inline-block mt-6 px-6 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn"
          >
            Sign In
          </Link>
        </div>
      </main>
    );
  }

  const modifiable = shipment ? canCustomerModifyShipment(shipment.currentStatus) : false;

  return (
    <main className="max-w-5xl mx-auto px-6 py-10">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 text-sm font-medium text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#C02669] dark:hover:text-[#F472B6] mb-6"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to My Shipments</span>
      </Link>

      {loading && (
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-8 shadow-card animate-pulse h-64" />
      )}

      {!loading && error && (
        <p role="alert" className="mb-6 bg-[#FEF2F2] dark:bg-[#593036] rounded-2xl px-5 py-3.5 text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
          {error}
        </p>
      )}

      {actionNotice && (
        <p className="mb-6 bg-[#F0FDF4] dark:bg-[#2B4C3C] rounded-2xl px-5 py-3.5 text-sm font-medium text-[#15803D] dark:text-[#4ADE80]">
          {actionNotice}
        </p>
      )}

      {!loading && shipment && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-8 shadow-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Shipment Reference</p>
                <h1 className="font-mono-tabular text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-0.5">
                  {shipment.trackingId}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPassOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-xs font-semibold text-[#C02669] dark:text-[#F472B6] cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Delivery Pass &amp; QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FAF8FA] dark:bg-[#363943] hover:bg-[#FDF2F7] dark:hover:bg-[#5F3A51] text-xs font-semibold text-[#1C1520] dark:text-[#F5F2F7] hover:text-[#C02669] dark:hover:text-[#F472B6] shadow-soft-btn cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Print Label &amp; Invoice</span>
                </button>
                <StatusText status={shipment.currentStatus} size="lg" />
              </div>
            </div>

            {shipment.currentStatus === 'Cancelled' && shipment.cancellationReason && (
              <div className="mt-5 bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl px-4 py-3 text-xs text-[#5C5162] dark:text-[#D8D6E0] flex items-center gap-2">
                <Ban className="w-4 h-4 text-[#5C5162] dark:text-[#D8D6E0] shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-[#1C1520] dark:text-[#F5F2F7]">Cancellation Reason:</strong>{' '}
                  {shipment.cancellationReason}
                </span>
              </div>
            )}

            <div className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-6 bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-6 text-sm">
              <div>
                <p className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6]">Pickup Details</p>
                <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7] mt-1.5">{shipment.pickupAddress.contactName}</p>
                <p className="text-[#5C5162] dark:text-[#D8D6E0]">{shipment.pickupAddress.phone}</p>
                <p className="text-[#5C5162] dark:text-[#D8D6E0] mt-1">
                  {shipment.pickupAddress.line1}, {shipment.pickupAddress.city},{' '}
                  {shipment.pickupAddress.state} {shipment.pickupAddress.postalCode}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6]">Delivery Details</p>
                <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7] mt-1.5">{shipment.deliveryAddress.contactName}</p>
                <p className="text-[#5C5162] dark:text-[#D8D6E0]">{shipment.deliveryAddress.phone}</p>
                <p className="text-[#5C5162] dark:text-[#D8D6E0] mt-1">
                  {shipment.deliveryAddress.line1}, {shipment.deliveryAddress.city},{' '}
                  {shipment.deliveryAddress.state} {shipment.deliveryAddress.postalCode}
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div>
                <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Service Tier</p>
                <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7] mt-0.5">{shipment.serviceType}</p>
              </div>
              <div>
                <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Pickup Schedule</p>
                <p className="font-mono-tabular font-semibold text-[#1C1520] dark:text-[#F5F2F7] mt-0.5 text-xs">
                  {shipment.pickupSchedule?.date
                    ? `${shipment.pickupSchedule.date} · ${shipment.pickupSchedule.slot}`
                    : 'Standard Dispatch'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Weight &amp; Dimensions</p>
                <p className="font-mono-tabular font-semibold text-[#1C1520] dark:text-[#F5F2F7] mt-0.5">
                  {shipment.weightKg} kg ({shipment.dimensions?.lengthCm}x
                  {shipment.dimensions?.widthCm}x{shipment.dimensions?.heightCm} cm)
                </p>
              </div>
              <div>
                <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Total Charge</p>
                <p className="font-mono-tabular font-bold text-[#C02669] dark:text-[#F472B6] mt-0.5">
                  ₹{shipment.estimatedCharge}
                </p>
              </div>
            </div>

            {/* Customer Self-Service Actions while Booked / Pickup Scheduled */}
            {modifiable && (
              <div className="mt-6 pt-6 border-t border-black/5 dark:border-white/10 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setRescheduleOpen((v) => !v);
                      setCancelOpen(false);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] text-xs font-semibold cursor-pointer"
                  >
                    <CalendarClock className="w-4 h-4" aria-hidden="true" />
                    <span>Reschedule Pickup</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCancelOpen((v) => !v);
                      setRescheduleOpen(false);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FEF2F2] dark:bg-[#593036] text-[#B91C1C] dark:text-[#FCA5A5] text-xs font-semibold cursor-pointer"
                  >
                    <Ban className="w-4 h-4" aria-hidden="true" />
                    <span>Cancel Booking</span>
                  </button>
                </div>

                {rescheduleOpen && (
                  <form
                    onSubmit={handleRescheduleSubmit}
                    className="bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
                  >
                    <div>
                      <label htmlFor="rs-date" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                        New Pickup Date
                      </label>
                      <input
                        id="rs-date"
                        type="date"
                        required
                        value={rescheduleDate}
                        onChange={(e) => setRescheduleDate(e.target.value)}
                        className="w-full bg-white dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none shadow-soft-btn"
                      />
                    </div>
                    <div>
                      <label htmlFor="rs-slot" className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5">
                        New Time Slot
                      </label>
                      <select
                        id="rs-slot"
                        value={rescheduleSlot}
                        onChange={(e) => setRescheduleSlot(e.target.value)}
                        className="w-full bg-white dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none shadow-soft-btn"
                      >
                        {PICKUP_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={actionLoading}
                      className="px-5 py-2.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-xs font-semibold shadow-magenta-btn cursor-pointer"
                    >
                      {actionLoading ? 'Saving...' : 'Save New Pickup Window'}
                    </button>
                  </form>
                )}

                {cancelOpen && (
                  <form
                    onSubmit={handleCancelSubmit}
                    className="bg-[#FEF2F2]/70 dark:bg-[#593036] rounded-2xl p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
                  >
                    <div className="flex-1">
                      <label htmlFor="cx-reason" className="block text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5] mb-1.5">
                        Cancellation Reason *
                      </label>
                      <input
                        id="cx-reason"
                        type="text"
                        required
                        minLength={3}
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="e.g. Order postponed / Rebooking with updated address"
                        className="w-full bg-white dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={actionLoading}
                      className="px-5 py-2.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold shadow-soft-btn cursor-pointer whitespace-nowrap"
                    >
                      {actionLoading ? 'Cancelling...' : 'Confirm Cancellation'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* In-Transit Controls & Claims */}
            <div className="mt-6 pt-6 border-t border-black/5 dark:border-white/10 space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                {shipment.currentStatus !== 'Delivered' && shipment.currentStatus !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrefOpen((v) => !v);
                      setClaimOpen(false);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EFF6FF] dark:bg-[#2D485F] text-[#1D4ED8] dark:text-[#7DD3FC] text-xs font-semibold cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>In-Transit Delivery Controls</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setClaimOpen((v) => !v);
                    setPrefOpen(false);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FAF8FA] dark:bg-[#474B57] text-[#1C1520] dark:text-[#F5F2F7] hover:text-[#C02669] dark:hover:text-[#F472B6] text-xs font-semibold cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>File Claim / Report Issue</span>
                </button>
                {(shipment.currentStatus === 'Booked' || shipment.currentStatus === 'Pickup Scheduled') &&
                  shipment.pickupOtp && (
                    <span className="text-xs font-mono-tabular px-3 py-1.5 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#831843] dark:text-[#F9A8D4]">
                      Pickup OTP: <strong>{shipment.pickupOtp}</strong>
                    </span>
                  )}
                {(shipment.currentStatus === 'Out for Delivery' || shipment.currentStatus === 'Delivery Attempted') &&
                  shipment.handoverOtp && (
                    <span className="text-xs font-mono-tabular px-3 py-1.5 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#831843] dark:text-[#F9A8D4]">
                      Delivery OTP: <strong>{shipment.handoverOtp}</strong>
                    </span>
                  )}
                {shipment.pickupVerifiedAt && (
                  <span className="text-xs font-medium text-[#15803D] dark:text-[#4ADE80]">
                    Pickup OTP verified
                  </span>
                )}
                {shipment.deliveryVerifiedAt && (
                  <span className="text-xs font-medium text-[#15803D] dark:text-[#4ADE80]">
                    Delivery OTP verified
                  </span>
                )}
              </div>

              {prefOpen && (
                <form
                  onSubmit={handleSavePreferences}
                  className="bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4"
                >
                  <div>
                    <label className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                      Delivery Mode
                    </label>
                    <select
                      value={prefForm.mode}
                      onChange={(e) => setPrefForm({ ...prefForm, mode: e.target.value })}
                      className="w-full bg-white dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    >
                      <option value="doorstep">Doorstep Delivery</option>
                      <option value="hub_pickup">Hold at Nearby Hub / Locker</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                      Preferred Delivery Date
                    </label>
                    <input
                      type="date"
                      value={prefForm.preferredDate}
                      onChange={(e) => setPrefForm({ ...prefForm, preferredDate: e.target.value })}
                      className="w-full bg-white dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                  {prefForm.mode === 'hub_pickup' && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                        Preferred Hub / Locker Name
                      </label>
                      <input
                        type="text"
                        required
                        value={prefForm.pickupHubName}
                        onChange={(e) => setPrefForm({ ...prefForm, pickupHubName: e.target.value })}
                        placeholder="e.g. Indiranagar Smart Locker Hub"
                        className="w-full bg-white dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                      />
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1">
                      Gate / Courier Instructions
                    </label>
                    <input
                      type="text"
                      value={prefForm.gateInstructions}
                      onChange={(e) => setPrefForm({ ...prefForm, gateInstructions: e.target.value })}
                      placeholder="e.g. Call on arrival / Leave with reception desk"
                      className="w-full bg-white dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={actionLoading}
                      className="px-5 py-2.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-xs font-semibold cursor-pointer"
                    >
                      Save Delivery Preferences
                    </button>
                  </div>
                </form>
              )}

              {claimOpen && (
                <form
                  onSubmit={handleFileClaim}
                  className="bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-5 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={claimForm.type}
                      onChange={(e) => setClaimForm({ ...claimForm, type: e.target.value })}
                      className="bg-white dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    >
                      <option value="Delay">Delay</option>
                      <option value="Damage">Damage</option>
                      <option value="Lost">Lost</option>
                      <option value="Missing Item">Missing Item</option>
                      <option value="Address Issue">Address Issue</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      required
                      value={claimForm.claimedAmount}
                      onChange={(e) => setClaimForm({ ...claimForm, claimedAmount: e.target.value })}
                      placeholder="Claim amount INR"
                      className="bg-white dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                    />
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={claimForm.description}
                    onChange={(e) => setClaimForm({ ...claimForm, description: e.target.value })}
                    placeholder="Describe the issue with this shipment..."
                    className="w-full bg-white dark:bg-[#474B57] rounded-xl p-3 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleClaimPhoto}
                      className="text-xs text-[#5C5162] dark:text-[#D8D6E0]"
                    />
                    <button
                      type="submit"
                      disabled={actionLoading}
                      className="px-5 py-2 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-xs font-semibold cursor-pointer"
                    >
                      Submit Claim
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>

          <LiveRouteMap
            origin={shipment.pickupAddress}
            destination={shipment.deliveryAddress}
            serviceType={shipment.serviceType}
            currentStatus={shipment.currentStatus}
            carbonKg={shipment.carbonKg || 0}
          />

          {/* Proof of Delivery Card */}
          {shipment.proofOfDelivery?.confirmationCode && (
            <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-8 shadow-card">
              <div className="flex items-center gap-2.5 text-[#15803D] dark:text-[#4ADE80] mb-4">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                  Proof of Delivery
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#FAF8FA] dark:bg-[#363943] rounded-2xl p-5 text-sm">
                <div>
                  <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Signed By</p>
                  <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7] mt-0.5">
                    {shipment.proofOfDelivery.recipientName}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Confirmation Code</p>
                  <p className="font-mono-tabular font-bold text-[#C02669] dark:text-[#F472B6] mt-0.5">
                    {shipment.proofOfDelivery.confirmationCode}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Delivered At</p>
                  <p className="font-mono-tabular text-xs text-[#1C1520] dark:text-[#F5F2F7] mt-0.5">
                    {shipment.proofOfDelivery.capturedAt
                      ? new Date(shipment.proofOfDelivery.capturedAt).toLocaleString()
                      : 'Verified'}
                  </p>
                </div>
              </div>
              {shipment.proofOfDelivery.notes && (
                <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0] mt-3">{shipment.proofOfDelivery.notes}</p>
              )}
              {shipment.proofOfDelivery.photoDataUrl && (
                <img
                  src={shipment.proofOfDelivery.photoDataUrl}
                  alt={`Delivery proof for ${shipment.trackingId}`}
                  className="mt-4 max-h-56 rounded-2xl object-cover shadow-soft-btn"
                />
              )}
            </section>
          )}

          <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-8 shadow-card">
            <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7] mb-5">Tracking Events</h2>
            <ol className="space-y-5">
              {[...events].reverse().map((ev, i) => (
                <li key={ev._id || i} className="flex gap-4">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#C02669] dark:bg-[#F472B6] mt-1.5 shrink-0" />
                  <div className="flex-1">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-semibold text-sm text-[#1C1520] dark:text-[#F5F2F7]">
                        {ev.status} {ev.hubCode ? `· ${ev.hubCode}` : ''}
                      </span>
                      <time className="font-mono-tabular text-xs text-[#8C8092] dark:text-[#B8BAC6]">
                        {new Date(ev.eventAt).toLocaleString()}
                      </time>
                    </div>
                    <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0] flex items-center gap-1.5 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-[#8C8092] dark:text-[#B8BAC6]" aria-hidden="true" />
                      <span>{ev.location}</span>
                    </p>
                    {ev.remarks && <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6] mt-1">{ev.remarks}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}

      {printOpen && shipment && (
        <PrintableWaybillModal shipment={shipment} onClose={() => setPrintOpen(false)} />
      )}
      {passOpen && shipment && (() => {
        const isPickupStage =
          shipment.currentStatus === 'Booked' || shipment.currentStatus === 'Pickup Scheduled';
        const isDeliveryStage =
          shipment.currentStatus === 'Out for Delivery' || shipment.currentStatus === 'Delivery Attempted';
        const modalOtp = isPickupStage
          ? shipment.pickupOtp || ''
          : isDeliveryStage
            ? shipment.handoverOtp || ''
            : '';
        const modalLabel = isPickupStage ? 'Pickup Verification OTP' : 'Delivery Handover OTP';
        return (
          <DeliveryPassModal
            trackingId={shipment.trackingId}
            handoverOtp={modalOtp}
            otpLabel={modalLabel}
            onClose={() => setPassOpen(false)}
          />
        );
      })()}
    </main>
  );
}

