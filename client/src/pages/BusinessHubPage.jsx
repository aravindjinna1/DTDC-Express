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
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Leaf,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wallet,
  Webhook,
} from 'lucide-react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtimeStream } from '../hooks/useRealtimeStream.js';
import { PARCEL_TYPES, PICKUP_SLOTS, SERVICE_TYPES } from '@shared/shippingRules.js';

const CLAIM_TYPES = [
  { value: 'delay', label: 'Delay' },
  { value: 'damage', label: 'Damage' },
  { value: 'missing', label: 'Missing / Lost Item' },
  { value: 'customs_hold', label: 'Customs Hold' },
];
const WEBHOOK_EVENTS = [
  'shipment.booked',
  'shipment.status_updated',
  'shipment.delivered',
  'claim.created',
  'claim.updated',
];

export default function BusinessHubPage() {
  const { user, authReady } = useAuth();
  const [tab, setTab] = useState('wallet');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Wallet & analytics
  const [wallet, setWallet] = useState({ balance: 0, transactions: [] });
  const [topupAmount, setTopupAmount] = useState('1500');
  const [analytics, setAnalytics] = useState({
    totalSpend: 0,
    totalShipments: 0,
    totalCarbonKg: 0,
    byService: [],
    byRoute: [],
  });

  // Recurring pickups
  const [recurring, setRecurring] = useState([]);
  const [recForm, setRecForm] = useState({
    label: '',
    frequency: 'weekly',
    serviceType: 'Express',
    parcelType: 'Documents',
    weightKg: '1.5',
    pickupSlot: PICKUP_SLOTS[0],
    pickupCity: 'Bengaluru',
    pickupState: 'Karnataka',
    pickupPin: '560038',
    pickupLine1: '100 Feet Road, Indiranagar',
    deliveryName: '',
    deliveryPhone: '+91 98200 11223',
    deliveryLine1: 'Bandra West Office',
    deliveryCity: 'Mumbai',
    deliveryState: 'Maharashtra',
    deliveryPin: '400050',
  });

  // Claims
  const [claims, setClaims] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [claimForm, setClaimForm] = useState({
    shipmentId: '',
    trackingId: '',
    type: 'delay',
    claimAmount: '500',
    description: '',
    photoDataUrl: '',
  });

  // Integrations (API Keys, Webhooks, MCP)
  const [integrations, setIntegrations] = useState({
    apiKeys: [],
    webhooks: [],
    mcpEndpoint: '/api/mcp',
    mcpTools: [],
  });
  const [newKeyName, setNewKeyName] = useState('');
  const [revealedKey, setRevealedKey] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);
  const [whForm, setWhForm] = useState({
    name: '',
    url: '',
    events: ['shipment.status_updated', 'shipment.delivered'],
  });

  async function loadAll() {
    setError('');
    setLoading(true);
    try {
      const [wRes, aRes, rRes, cRes, sRes, iRes] = await Promise.all([
        api.get('/features/wallet'),
        api.get('/features/analytics/spend'),
        api.get('/features/recurring'),
        api.get('/features/claims'),
        api.get('/shipments/my'),
        api.get('/features/integrations'),
      ]);
      setWallet({
        balance: wRes.data.balance ?? 0,
        transactions: wRes.data.transactions || [],
      });
      const summary = aRes.data.summary || {};
      setAnalytics({
        totalSpend: summary.totalSpend ?? 0,
        totalShipments: summary.shipmentCount ?? 0,
        totalCarbonKg: summary.totalCarbonKg ?? 0,
        byService: (aRes.data.byService || []).map((row) => ({
          serviceType: row.name,
          spend: row.amount,
        })),
        byRoute: (aRes.data.byRoute || []).map((row) => ({
          route: row.route,
          spend: row.amount,
        })),
      });
      setRecurring(rRes.data.pickups || []);
      setClaims(cRes.data.claims || []);
      const shipList = sRes.data.shipments || [];
      setShipments(shipList);
      if (shipList.length > 0 && !claimForm.shipmentId) {
        setClaimForm((prev) => ({
          ...prev,
          shipmentId: shipList[0]._id,
          trackingId: shipList[0].trackingId,
        }));
      }
      setIntegrations({
        apiKeys: iRes.data.apiKeys || [],
        webhooks: iRes.data.webhooks || [],
        mcpEndpoint: iRes.data.mcpEndpoint || '/api/mcp',
        mcpTools: iRes.data.mcpTools || [],
      });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user && (user.role === 'customer' || user.role === 'admin')) {
      loadAll();
    }
  }, [user]);

  useRealtimeStream({
    enabled: Boolean(user && (user.role === 'customer' || user.role === 'admin')),
    onEvent: () => {
      loadAll();
    },
  });

  async function handleTopup(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      const { data } = await api.post('/features/wallet/topup', {
        amount: Number(topupAmount),
      });
      setFeedback(`Added ₹${topupAmount} to your shipping wallet. New balance: ₹${data.balance}.`);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleCreateRecurring(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await api.post('/features/recurring', {
        label: recForm.label,
        frequency: recForm.frequency.toLowerCase(),
        serviceType: recForm.serviceType,
        parcelType: recForm.parcelType,
        weightKg: Number(recForm.weightKg),
        pickupSlot: recForm.pickupSlot,
        pickupAddress: {
          contactName: user?.name || 'Business Desk',
          phone: user?.phone || '+91 98450 00000',
          line1: recForm.pickupLine1,
          city: recForm.pickupCity,
          state: recForm.pickupState,
          postalCode: recForm.pickupPin,
          country: 'India',
        },
        deliveryAddress: {
          contactName: recForm.deliveryName || 'Recipient Desk',
          phone: recForm.deliveryPhone,
          line1: recForm.deliveryLine1,
          city: recForm.deliveryCity,
          state: recForm.deliveryState,
          postalCode: recForm.deliveryPin,
          country: 'India',
        },
      });
      setFeedback(`Created recurring schedule "${recForm.label}".`);
      setRecForm((prev) => ({ ...prev, label: '', deliveryName: '' }));
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleRunRecurring(item) {
    setError('');
    setFeedback('');
    try {
      const { data } = await api.post(`/features/recurring/${item._id}/run`);
      setFeedback(
        `Booked parcel ${data.shipment?.trackingId || ''} from recurring schedule "${item.label}".`
      );
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleToggleRecurring(item) {
    setError('');
    setFeedback('');
    try {
      const nextActive = !item.isActive;
      await api.patch(`/features/recurring/${item._id}`, { isActive: nextActive });
      setFeedback(`Schedule "${item.label}" is now ${nextActive ? 'Active' : 'Paused'}.`);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleDeleteRecurring(item) {
    setError('');
    setFeedback('');
    try {
      await api.delete(`/features/recurring/${item._id}`);
      setFeedback(`Removed schedule "${item.label}".`);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  function handleClaimPhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Evidence photo must be PNG, JPEG, or WebP.');
      return;
    }
    if (file.size > 500 * 1024) {
      setError('Evidence photo must be smaller than 500 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setClaimForm((prev) => ({ ...prev, photoDataUrl: reader.result }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleCreateClaim(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await api.post('/features/claims', {
        ...claimForm,
        claimAmount: Number(claimForm.claimAmount),
      });
      setFeedback('Claim submitted to the exceptions resolution queue.');
      setClaimForm((prev) => ({ ...prev, description: '', photoDataUrl: '' }));
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleCreateApiKey(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    setRevealedKey('');
    try {
      const { data } = await api.post('/features/integrations/api-keys', {
        name: newKeyName,
      });
      setRevealedKey(data.secretOnce || '');
      setNewKeyName('');
      setFeedback('API key generated. Copy the secret now — it will not be shown again.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleDeleteApiKey(id) {
    setError('');
    setFeedback('');
    try {
      await api.delete(`/features/integrations/api-keys/${id}`);
      setFeedback('API key revoked.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleCreateWebhook(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await api.post('/features/integrations/webhooks', whForm);
      setFeedback(`Registered HMAC-signed webhook "${whForm.name}".`);
      setWhForm({ name: '', url: '', events: ['shipment.updated', 'shipment.delivered'] });
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleDeleteWebhook(id) {
    setError('');
    setFeedback('');
    try {
      await api.delete(`/features/integrations/webhooks/${id}`);
      setFeedback('Webhook subscription removed.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  function toggleWebhookEvent(ev) {
    setWhForm((prev) => ({
      ...prev,
      events: prev.events.includes(ev)
        ? prev.events.filter((x) => x !== ev)
        : [...prev.events, ev],
    }));
  }

  if (!authReady) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">Loading business hub...</p>
        </div>
      </main>
    );
  }

  if (!user || (user.role !== 'customer' && user.role !== 'admin')) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <h1 className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7]">
            Business Hub Sign-In Required
          </h1>
          <p className="mt-2 text-sm text-[#5C5162] dark:text-[#D8D6E0]">
            Sign in with a customer or administrator account to manage your shipping wallet,
            recurring pickups, claims, API keys, and webhooks.
          </p>
          <Link
            to="/auth?redirect=/hub"
            className="inline-block mt-6 px-6 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn"
          >
            Sign In
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-6 py-10 space-y-7">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#C02669] dark:text-[#F472B6]">
            Growth &amp; Automation Suite
          </p>
          <h1 className="font-display text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1 tracking-tight">
            Business Hub
          </h1>
        </div>

        <div className="inline-flex flex-wrap gap-1 p-1 bg-white dark:bg-[#3B3E48] rounded-2xl shadow-card">
          {[
            { id: 'wallet', label: 'Wallet & Analytics' },
            { id: 'recurring', label: 'Recurring Pickups' },
            { id: 'claims', label: 'Claims & Exceptions' },
            { id: 'integrations', label: 'API Keys & Webhooks' },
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
        <div className="bg-[#F0FDF4] dark:bg-[#2B4C3C] text-[#15803D] dark:text-[#4ADE80] rounded-2xl px-5 py-3.5 text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <p role="alert" className="bg-[#FEF2F2] dark:bg-[#593036] text-[#B91C1C] dark:text-[#FCA5A5] rounded-2xl px-5 py-3.5 text-sm">
          {error}
        </p>
      )}

      {loading && (
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card animate-pulse h-52" />
      )}

      {/* TAB 1: WALLET & ANALYTICS */}
      {!loading && tab === 'wallet' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-6 shadow-card">
              <div className="flex items-center gap-2 text-xs text-[#8C8092] dark:text-[#B8BAC6]">
                <Wallet className="w-4 h-4 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
                <span>Wallet Balance</span>
              </div>
              <p className="font-display text-3xl font-bold text-[#C02669] dark:text-[#F472B6] mt-2 tabular-nums">
                ₹{wallet.balance.toLocaleString()}
              </p>
            </div>
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-6 shadow-card">
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Total Shipping Spend</p>
              <p className="font-display text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-2 tabular-nums">
                ₹{analytics.totalSpend.toLocaleString()}
              </p>
            </div>
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-6 shadow-card">
              <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">Active Shipments</p>
              <p className="font-display text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-2 tabular-nums">
                {analytics.totalShipments}
              </p>
            </div>
            <div className="bg-white dark:bg-[#3B3E48] rounded-2xl p-6 shadow-card">
              <div className="flex items-center gap-1.5 text-xs text-[#8C8092] dark:text-[#B8BAC6]">
                <Leaf className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                <span>Total Carbon Footprint</span>
              </div>
              <p className="font-display text-3xl font-bold text-[#15803D] dark:text-[#4ADE80] mt-2 tabular-nums">
                {analytics.totalCarbonKg} kg
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Top-Up & Charts */}
            <div className="lg:col-span-7 space-y-6">
              <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card">
                <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7] mb-3">
                  Spend by Service Tier
                </h2>
                {analytics.byService.length === 0 ? (
                  <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">
                    Book a shipment to populate spend analytics.
                  </p>
                ) : (
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.byService}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                        <XAxis dataKey="serviceType" tick={{ fontSize: 11, fill: '#94A3B8' }} />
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
                        <Bar dataKey="spend" name="Spend (INR)" fill="#C02669" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card">
                <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7] mb-3">
                  Top Corridors by Spend
                </h2>
                {analytics.byRoute.length === 0 ? (
                  <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">No corridor data yet.</p>
                ) : (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.byRoute}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                        <XAxis dataKey="route" tick={{ fontSize: 10, fill: '#94A3B8' }} />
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
                        <Bar dataKey="spend" name="Spend (INR)" fill="#3B82F6" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>
            </div>

            <div className="lg:col-span-5 space-y-6">
              <form
                onSubmit={handleTopup}
                className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card space-y-4"
              >
                <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                  Add Wallet Credits
                </h2>
                <div className="flex flex-wrap gap-2">
                  {[500, 1500, 3000, 5000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTopupAmount(String(amt))}
                      className={`px-3 py-1.5 rounded-xl text-xs font-mono-tabular font-semibold cursor-pointer ${
                        Number(topupAmount) === amt
                          ? 'bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6]'
                          : 'bg-[#FAF8FA] dark:bg-[#474B57] text-[#5C5162] dark:text-[#D8D6E0]'
                      }`}
                    >
                      +₹{amt}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="100"
                    max="100000"
                    required
                    aria-label="Top-up amount in INR"
                    value={topupAmount}
                    onChange={(e) => setTopupAmount(e.target.value)}
                    className="flex-1 bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-xs font-semibold shadow-magenta-btn cursor-pointer"
                  >
                    Top Up
                  </button>
                </div>
              </form>

              <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card">
                <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7] mb-3">
                  Wallet Ledger
                </h2>
                {wallet.transactions.length === 0 ? (
                  <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">No transactions yet.</p>
                ) : (
                  <ul className="divide-y divide-black/5 dark:divide-white/10 text-xs">
                    {wallet.transactions.slice(0, 8).map((tx) => (
                      <li key={tx._id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7]">
                            {tx.description}
                          </p>
                          <p className="text-[#8C8092] dark:text-[#B8BAC6] font-mono-tabular mt-0.5">
                            {new Date(tx.createdAt).toLocaleDateString()}
                            {tx.trackingId ? ` · ${tx.trackingId}` : ''}
                          </p>
                        </div>
                        <span
                          className={`font-mono-tabular font-bold ${
                            tx.type === 'credit'
                              ? 'text-[#15803D] dark:text-[#4ADE80]'
                              : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {tx.type === 'credit' ? '+' : '-'}₹{tx.amount}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RECURRING PICKUPS */}
      {!loading && tab === 'recurring' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateRecurring}
            className="lg:col-span-5 bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card space-y-4"
          >
            <div className="flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                New Recurring Pickup
              </h2>
            </div>
            <input
              type="text"
              required
              placeholder="Schedule name (e.g. Weekly Mumbai Samples)"
              value={recForm.label}
              onChange={(e) => setRecForm({ ...recForm, label: e.target.value })}
              className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={recForm.frequency}
                onChange={(e) => setRecForm({ ...recForm, frequency: e.target.value })}
                className="bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Biweekly</option>
                <option value="monthly">Monthly</option>
              </select>
              <select
                value={recForm.serviceType}
                onChange={(e) => setRecForm({ ...recForm, serviceType: e.target.value })}
                className="bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              >
                {SERVICE_TYPES.slice(0, 3).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={recForm.parcelType}
                onChange={(e) => setRecForm({ ...recForm, parcelType: e.target.value })}
                className="bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              >
                {PARCEL_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={recForm.weightKg}
                onChange={(e) => setRecForm({ ...recForm, weightKg: e.target.value })}
                placeholder="Weight kg"
                className="bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
            </div>
            <select
              value={recForm.pickupSlot}
              onChange={(e) => setRecForm({ ...recForm, pickupSlot: e.target.value })}
              className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
            >
              {PICKUP_SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Pickup city"
                value={recForm.pickupCity}
                onChange={(e) => setRecForm({ ...recForm, pickupCity: e.target.value })}
                className="bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
              <input
                type="text"
                required
                placeholder="Delivery city"
                value={recForm.deliveryCity}
                onChange={(e) => setRecForm({ ...recForm, deliveryCity: e.target.value })}
                className="bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
            </div>
            <input
              type="text"
              required
              placeholder="Recipient contact name"
              value={recForm.deliveryName}
              onChange={(e) => setRecForm({ ...recForm, deliveryName: e.target.value })}
              className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Save Schedule</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {recurring.length === 0 ? (
              <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card text-center text-sm text-[#5C5162] dark:text-[#D8D6E0]">
                No recurring pickups scheduled yet.
              </div>
            ) : (
              recurring.map((item) => (
                <section
                  key={item._id}
                  className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="font-display font-bold text-base text-[#1C1520] dark:text-[#F5F2F7]">
                        {item.label}
                      </h3>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-lg ${
                          item.isActive
                            ? 'bg-[#F0FDF4] dark:bg-[#2B4C3C] text-[#15803D] dark:text-[#4ADE80]'
                            : 'bg-[#FAF8FA] dark:bg-[#474B57] text-[#8C8092] dark:text-[#B8BAC6]'
                        }`}
                      >
                        {item.isActive ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0] mt-1 capitalize">
                      {item.frequency} · {item.pickupAddress?.city} → {item.deliveryAddress?.city} ·{' '}
                      {item.serviceType} · {item.weightKg} kg
                    </p>
                    <p className="text-[11px] font-mono-tabular text-[#8C8092] dark:text-[#B8BAC6] mt-0.5">
                      Slot: {item.pickupSlot} · Runs completed: {item.runCount || 0}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRunRecurring(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Book Now
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleRecurring(item)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FAF8FA] dark:bg-[#474B57] text-[#1C1520] dark:text-[#F5F2F7] text-xs font-semibold cursor-pointer"
                    >
                      {item.isActive ? (
                        <>
                          <Pause className="w-3.5 h-3.5" aria-hidden="true" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" aria-hidden="true" /> Resume
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRecurring(item)}
                      aria-label={`Delete schedule ${item.label}`}
                      className="p-2 rounded-xl bg-[#FEF2F2] dark:bg-[#593036] text-[#B91C1C] dark:text-[#FCA5A5] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </section>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CLAIMS & EXCEPTIONS */}
      {!loading && tab === 'claims' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateClaim}
            className="lg:col-span-5 bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card space-y-4"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                File Shipment Claim
              </h2>
            </div>
            <select
              value={claimForm.shipmentId}
              onChange={(e) => {
                const match = shipments.find((s) => s._id === e.target.value);
                setClaimForm({
                  ...claimForm,
                  shipmentId: e.target.value,
                  trackingId: match?.trackingId || '',
                });
              }}
              required
              className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
            >
              <option value="">Select shipment...</option>
              {shipments.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.trackingId} — {s.pickupAddress?.city} → {s.deliveryAddress?.city}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={claimForm.type}
                onChange={(e) => setClaimForm({ ...claimForm, type: e.target.value })}
                className="bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              >
                {CLAIM_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                required
                value={claimForm.claimAmount}
                onChange={(e) => setClaimForm({ ...claimForm, claimAmount: e.target.value })}
                placeholder="Claim INR"
                className="bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
            </div>
            <textarea
              required
              rows={3}
              value={claimForm.description}
              onChange={(e) => setClaimForm({ ...claimForm, description: e.target.value })}
              placeholder="Describe the damage, delay, or exception..."
              className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl p-3 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
            />
            <div className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">
              <label htmlFor="hub-claim-photo" className="block font-medium mb-1">
                Evidence Photo (optional, PNG/JPEG &lt; 500 KB)
              </label>
              <input
                id="hub-claim-photo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleClaimPhoto}
                className="text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn cursor-pointer"
            >
              Submit Claim
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {claims.length === 0 ? (
              <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card text-center text-sm text-[#5C5162] dark:text-[#D8D6E0]">
                No claims filed.
              </div>
            ) : (
              claims.map((c) => (
                <section key={c._id} className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular font-bold text-sm text-[#C02669] dark:text-[#F472B6]">
                        {c.trackingId}
                      </span>
                      <span className="text-xs font-semibold text-[#1C1520] dark:text-[#F5F2F7]">
                        · {c.type}
                      </span>
                    </div>
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${
                        c.status === 'Resolved'
                          ? 'bg-[#F0FDF4] dark:bg-[#2B4C3C] text-[#15803D] dark:text-[#4ADE80]'
                          : c.status === 'Rejected'
                            ? 'bg-[#FEF2F2] dark:bg-[#593036] text-[#B91C1C] dark:text-[#FCA5A5]'
                            : 'bg-[#FFFBEB] dark:bg-[#51442B] text-[#B45309] dark:text-[#FCD34D]'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">{c.description}</p>
                  <p className="text-xs font-mono-tabular text-[#8C8092] dark:text-[#B8BAC6]">
                    Claimed: ₹{c.claimAmount ?? c.claimedAmount ?? 0} · Filed {new Date(c.createdAt).toLocaleDateString()}
                  </p>
                  {c.resolutionNote && (
                    <p className="text-xs bg-[#FAF8FA] dark:bg-[#363943] rounded-xl px-3 py-2 text-[#1C1520] dark:text-[#F5F2F7]">
                      <strong>Resolution:</strong> {c.resolutionNote}
                    </p>
                  )}
                </section>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: API KEYS, WEBHOOKS & MCP */}
      {!loading && tab === 'integrations' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* API Keys */}
            <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                  Partner API Keys
                </h2>
              </div>
              <form onSubmit={handleCreateApiKey} className="flex gap-2">
                <input
                  type="text"
                  required
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Key label (e.g. Shopify Store Sync)"
                  className="flex-1 bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Generate Key
                </button>
              </form>
              {revealedKey && (
                <div className="rounded-xl bg-[#FDF2F7] dark:bg-[#543247] p-3 flex items-center justify-between gap-2 text-xs">
                  <code className="font-mono-tabular text-[#831843] dark:text-[#F9A8D4] break-all">
                    {revealedKey}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(revealedKey).catch(() => {});
                      setCopiedKey(true);
                      setTimeout(() => setCopiedKey(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#3B3E48] text-[#1C1520] dark:text-[#F5F2F7] font-semibold cursor-pointer shrink-0"
                  >
                    {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}
              <ul className="divide-y divide-black/5 dark:divide-white/10 text-xs">
                {integrations.apiKeys.map((k) => (
                  <li key={k._id} className="py-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7]">{k.name}</p>
                      <p className="font-mono-tabular text-[#8C8092] dark:text-[#B8BAC6]">
                        {k.keyPrefix}••••••••
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteApiKey(k._id)}
                      className="text-[#B91C1C] dark:text-[#FCA5A5] font-semibold cursor-pointer"
                    >
                      Revoke
                    </button>
                  </li>
                ))}
                {integrations.apiKeys.length === 0 && (
                  <li className="py-3 text-[#8C8092] dark:text-[#B8BAC6]">No active API keys yet.</li>
                )}
              </ul>
            </section>

            {/* Webhooks */}
            <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card space-y-4">
              <div className="flex items-center gap-2">
                <Webhook className="w-5 h-5 text-[#1D4ED8] dark:text-[#7DD3FC]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                  Outbound Webhooks (HMAC-SHA256)
                </h2>
              </div>
              <form onSubmit={handleCreateWebhook} className="space-y-3">
                <input
                  type="text"
                  required
                  value={whForm.name}
                  onChange={(e) => setWhForm({ ...whForm, name: e.target.value })}
                  placeholder="Webhook name (e.g. ERP Order Updates)"
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                />
                <input
                  type="url"
                  required
                  value={whForm.url}
                  onChange={(e) => setWhForm({ ...whForm, url: e.target.value })}
                  placeholder="https://example.com/webhooks/dtdc"
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] rounded-xl px-3.5 py-2 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                />
                <div className="flex flex-wrap gap-2">
                  {WEBHOOK_EVENTS.map((ev) => (
                    <button
                      key={ev}
                      type="button"
                      onClick={() => toggleWebhookEvent(ev)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-tabular cursor-pointer ${
                        whForm.events.includes(ev)
                          ? 'bg-[#EFF6FF] dark:bg-[#2D485F] text-[#1D4ED8] dark:text-[#7DD3FC] font-semibold'
                          : 'bg-[#FAF8FA] dark:bg-[#474B57] text-[#8C8092] dark:text-[#B8BAC6]'
                      }`}
                    >
                      {ev}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#1C1520] dark:bg-[#F5F2F7] text-white dark:text-[#23252C] text-xs font-semibold cursor-pointer"
                >
                  Add Webhook
                </button>
              </form>
              <ul className="divide-y divide-black/5 dark:divide-white/10 text-xs">
                {integrations.webhooks.map((wh) => (
                  <li key={wh._id} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1C1520] dark:text-[#F5F2F7]">{wh.name}</p>
                      <p className="font-mono-tabular text-[#8C8092] dark:text-[#B8BAC6] truncate">
                        {wh.url}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteWebhook(wh._id)}
                      className="text-[#B91C1C] dark:text-[#FCA5A5] font-semibold cursor-pointer shrink-0"
                    >
                      Remove
                    </button>
                  </li>
                ))}
                {integrations.webhooks.length === 0 && (
                  <li className="py-3 text-[#8C8092] dark:text-[#B8BAC6]">
                    No webhook endpoints registered yet.
                  </li>
                )}
              </ul>
            </section>
          </div>

          {/* Public MCP Server Overview */}
          <section className="bg-white dark:bg-[#3B3E48] rounded-3xl p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                  Model Context Protocol (MCP) Server
                </h2>
                <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0] mt-0.5">
                  Connect external logistics workflows via JSON-RPC 2.0 at{' '}
                  <code className="font-mono-tabular font-semibold text-[#C02669] dark:text-[#F472B6]">
                    POST {integrations.mcpEndpoint}
                  </code>
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {integrations.mcpTools.map((tool) => (
                <div
                  key={tool.name}
                  className="rounded-2xl bg-[#FAF8FA] dark:bg-[#363943] p-4 space-y-1"
                >
                  <p className="font-mono-tabular text-xs font-bold text-[#C02669] dark:text-[#F472B6]">
                    {tool.name}
                  </p>
                  <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">{tool.description}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
