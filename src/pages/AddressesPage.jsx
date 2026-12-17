import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const INITIAL_FORM = {
  label: 'Office',
  contactName: '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'India',
};

export default function AddressesPage() {
  const { user, authReady } = useAuth();
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  async function fetchAddresses() {
    setLoading(true);
    try {
      const { data } = await api.get('/addresses');
      setAddresses(data.addresses || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user) fetchAddresses();
  }, [user]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (editingId) {
        await api.patch(`/addresses/${editingId}`, form);
      } else {
        await api.post('/addresses', form);
      }
      setForm(INITIAL_FORM);
      setEditingId(null);
      await fetchAddresses();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    setError('');
    try {
      await api.delete(`/addresses/${id}`);
      await fetchAddresses();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  function startEdit(addr) {
    setEditingId(addr._id);
    setForm({
      label: addr.label || 'Saved',
      contactName: addr.contactName,
      phone: addr.phone,
      line1: addr.line1,
      line2: addr.line2 || '',
      city: addr.city,
      state: addr.state,
      postalCode: addr.postalCode,
      country: addr.country || 'India',
    });
  }

  if (!authReady) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">Loading address book...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <h1 className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7]">
            Sign in to manage addresses
          </h1>
          <Link
            to="/auth?redirect=/addresses"
            className="inline-block mt-6 px-6 py-3 rounded-xl bg-[#C02669] text-white text-sm font-semibold shadow-magenta-btn"
          >
            Sign In
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-6 py-10">
      <div className="max-w-2xl mb-8">
        <p className="text-sm font-medium text-[#C02669] dark:text-[#F472B6]">Address Book</p>
        <h1 className="font-display text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1 tracking-tight">
          Saved Pickup &amp; Delivery Locations
        </h1>
        <p className="mt-1.5 text-sm text-[#5C5162] dark:text-[#D8D6E0]">
          Store frequent pickup warehouses and client delivery destinations for single-click booking.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-[#3B3E48] rounded-3xl p-7 shadow-card">
          <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7] mb-5">
            {editingId ? 'Update Saved Address' : 'Add New Address'}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="addr-label"
                  className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
                >
                  Address Label
                </label>
                <input
                  id="addr-label"
                  type="text"
                  required
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  placeholder="Home / Studio"
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="addr-name"
                  className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
                >
                  Contact Name
                </label>
                <input
                  id="addr-name"
                  type="text"
                  required
                  value={form.contactName}
                  onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="addr-phone"
                className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
              >
                Contact Phone
              </label>
              <input
                id="addr-phone"
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="addr-line1"
                className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
              >
                Street Address
              </label>
              <input
                id="addr-line1"
                type="text"
                required
                value={form.line1}
                onChange={(e) => setForm({ ...form, line1: e.target.value })}
                className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="addr-city"
                  className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
                >
                  City
                </label>
                <input
                  id="addr-city"
                  type="text"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="addr-state"
                  className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
                >
                  State
                </label>
                <input
                  id="addr-state"
                  type="text"
                  required
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="addr-pin"
                  className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
                >
                  Pin Code
                </label>
                <input
                  id="addr-pin"
                  type="text"
                  required
                  value={form.postalCode}
                  onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                  className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                />
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="text-sm text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#593036] rounded-xl px-4 py-2.5"
              >
                {error}
              </p>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{saving ? 'Saving...' : editingId ? 'Save Changes' : 'Save Address'}</span>
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setForm(INITIAL_FORM);
                  }}
                  className="px-4 py-3 text-sm font-medium text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
          {loading ? (
            <div className="sm:col-span-2 bg-white dark:bg-[#3B3E48] rounded-3xl p-8 shadow-card animate-pulse h-40" />
          ) : addresses.length === 0 ? (
            <div className="sm:col-span-2 bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card text-center">
              <MapPin className="w-8 h-8 text-[#C02669] dark:text-[#F472B6] mx-auto" aria-hidden="true" />
              <p className="font-display font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-3">
                No saved addresses yet
              </p>
              <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0] mt-1">
                Add an address on the left to use it during parcel booking.
              </p>
            </div>
          ) : (
            addresses.map((addr) => (
              <div
                key={addr._id}
                className="bg-white dark:bg-[#3B3E48] rounded-2xl p-6 shadow-card shadow-card-hover flex flex-col justify-between transition-colors duration-200"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6]">
                      {addr.label}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(addr)}
                        aria-label={`Edit address ${addr.label}`}
                        className="p-1.5 rounded-lg text-[#5C5162] dark:text-[#D8D6E0] hover:bg-[#FDF2F7] dark:hover:bg-[#5F3A51] hover:text-[#C02669] dark:hover:text-[#F472B6] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(addr._id)}
                        aria-label={`Delete address ${addr.label}`}
                        className="p-1.5 rounded-lg text-[#5C5162] dark:text-[#D8D6E0] hover:bg-[#FEF2F2] dark:hover:bg-[#66383E] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="font-display font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-2">
                    {addr.contactName}
                  </p>
                  <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6] mt-0.5">{addr.phone}</p>
                  <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0] mt-2 leading-relaxed">
                    {addr.line1}
                    {addr.line2 ? `, ${addr.line2}` : ''}
                    <br />
                    {addr.city}, {addr.state} {addr.postalCode}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </main>
  );
}
