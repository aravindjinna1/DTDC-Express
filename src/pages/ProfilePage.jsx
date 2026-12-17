import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Package,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { motion } from 'motion/react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const MOTION_EASE = [0.22, 1, 0.36, 1];

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProfilePage() {
  const { user, authReady, updateProfile, changePassword, logout } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState('');
  const [profileError, setProfileError] = useState('');

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwFeedback, setPwFeedback] = useState('');
  const [pwError, setPwError] = useState('');

  useEffect(() => {
    if (!user) return;
    setProfileForm({
      name: user.name || '',
      phone: user.phone || '',
    });
    api
      .get('/auth/profile')
      .then(({ data }) => {
        if (data?.stats) setStats(data.stats);
      })
      .catch(() => {});
  }, [user]);

  async function handleSaveProfile(e) {
    e.preventDefault();
    setProfileError('');
    setProfileFeedback('');
    setProfileSaving(true);
    try {
      await updateProfile(profileForm);
      setProfileFeedback('Profile details updated.');
    } catch (err) {
      setProfileError(extractErrorMessage(err));
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwError('');
    setPwFeedback('');
    if (pwForm.newPassword.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    setPwSaving(true);
    try {
      await changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwFeedback('Password updated cleanly.');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setPwError(extractErrorMessage(err));
    } finally {
      setPwSaving(false);
    }
  }

  function handleSignOut() {
    logout();
    navigate('/');
  }

  if (!authReady) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card">
          <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0]">Loading profile...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <motion.div
          initial={{ opacity: 0.1, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: MOTION_EASE }}
          className="bg-white dark:bg-[#3B3E48] rounded-3xl p-10 shadow-card"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center mx-auto">
            <User className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-5">
            Sign in to view your profile
          </h1>
          <p className="mt-2 text-sm text-[#5C5162] dark:text-[#D8D6E0] max-w-md mx-auto">
            Manage your contact information, review account activity, and update your sign-in
            password.
          </p>
          <Link
            to="/auth?redirect=/profile"
            className="inline-block mt-6 px-6 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn"
          >
            Sign In
          </Link>
        </motion.div>
      </main>
    );
  }

  const memberSince = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-IN', {
        month: 'short',
        year: 'numeric',
      })
    : '2026';

  const roleLabel =
    user.role === 'admin'
      ? 'Administrator'
      : user.role === 'staff'
        ? 'Operations Staff'
        : 'Customer Account';

  const summaryItems =
    user.role === 'customer'
      ? [
          { label: 'Total Shipments', value: stats?.totalShipments ?? '—' },
          { label: 'Active Parcels', value: stats?.activeShipments ?? '—' },
          { label: 'Saved Addresses', value: stats?.savedAddresses ?? '—' },
        ]
      : user.role === 'staff'
        ? [
            { label: 'Assigned Tasks', value: stats?.assignedShipments ?? '—' },
            { label: 'Active Network Queue', value: stats?.activeQueue ?? '—' },
            { label: 'Workspace Role', value: 'Field Ops' },
          ]
        : [
            { label: 'Network Shipments', value: stats?.totalShipments ?? '—' },
            { label: 'Registered Accounts', value: stats?.totalUsers ?? '—' },
            { label: 'Workspace Role', value: 'Admin' },
          ];

  return (
    <main className="max-w-6xl mx-auto px-6 py-10 lg:py-12 overflow-x-hidden">
      {/* Header Identity Banner */}
      <motion.section
        initial={{ opacity: 0.1, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: MOTION_EASE }}
        className="bg-white dark:bg-[#3B3E48] rounded-3xl p-7 lg:p-9 shadow-card flex flex-col md:flex-row md:items-center justify-between gap-6"
      >
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-[#C02669] text-white font-display text-xl font-bold flex items-center justify-center shrink-0 shadow-magenta-btn">
            {getInitials(user.name)}
          </div>
          <div>
            <p className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6]">
              Account Profile
            </p>
            <h1 className="font-display text-2xl lg:text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-0.5 tracking-tight">
              {user.name}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#5C5162] dark:text-[#D8D6E0]">
              <span>{roleLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{user.email}</span>
              <span aria-hidden="true">·</span>
              <span>Member since {memberSince}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user.role === 'customer' && (
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FAF8FA] dark:bg-[#474B57] text-[#1C1520] dark:text-[#F5F2F7] hover:text-[#C02669] dark:hover:text-[#F472B6] text-xs font-semibold shadow-soft-btn whitespace-nowrap"
            >
              <Package className="w-4 h-4 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
              <span>My Shipments</span>
            </Link>
          )}
          {user.role === 'staff' && (
            <Link
              to="/staff"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FAF8FA] dark:bg-[#474B57] text-[#1C1520] dark:text-[#F5F2F7] hover:text-[#C02669] dark:hover:text-[#F472B6] text-xs font-semibold shadow-soft-btn whitespace-nowrap"
            >
              <Package className="w-4 h-4 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
              <span>Operations Queue</span>
            </Link>
          )}
          {user.role === 'admin' && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FAF8FA] dark:bg-[#474B57] text-[#1C1520] dark:text-[#F5F2F7] hover:text-[#C02669] dark:hover:text-[#F472B6] text-xs font-semibold shadow-soft-btn whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 text-[#C02669] dark:text-[#F472B6]" aria-hidden="true" />
              <span>Admin Console</span>
            </Link>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1C1520] dark:bg-[#F5F2F7] hover:bg-[#312538] dark:hover:bg-white text-white dark:text-[#23252C] text-xs font-semibold shadow-soft-btn cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </motion.section>

      {/* Account Activity Strip */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-5">
        {summaryItems.map((item, idx) => (
          <motion.div
            key={item.label}
            initial={{ opacity: 0.1, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, delay: 0.06 + idx * 0.06, ease: MOTION_EASE }}
            whileHover={{ y: -2 }}
            className="bg-white dark:bg-[#3B3E48] rounded-2xl p-6 shadow-card shadow-card-hover"
          >
            <p className="text-xs font-medium text-[#8C8092] dark:text-[#B8BAC6]">{item.label}</p>
            <p className="font-display text-2xl font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1.5 tabular-nums">
              {item.value}
            </p>
          </motion.div>
        ))}
      </div>

      {/* Main Forms Split */}
      <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left: Personal Details */}
        <motion.section
          initial={{ opacity: 0.1, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, delay: 0.12, ease: MOTION_EASE }}
          className="lg:col-span-7 bg-white dark:bg-[#3B3E48] rounded-3xl p-7 lg:p-8 shadow-card"
        >
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-9 h-9 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center">
              <User className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                Personal &amp; Contact Information
              </h2>
              <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">
                Used automatically to pre-fill parcel pickup bookings and receipts.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
              >
                Full Name
              </label>
              <input
                id="profile-name"
                type="text"
                required
                minLength={2}
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-4 py-3 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-phone"
                  className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
                >
                  Mobile Phone
                </label>
                <div className="relative">
                  <Phone
                    className="w-4 h-4 text-[#8C8092] dark:text-[#B8BAC6] absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="profile-phone"
                    type="tel"
                    required
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl pl-10 pr-4 py-3 text-sm font-mono-tabular text-[#1C1520] dark:text-[#F5F2F7] outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
                >
                  Registered Email
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-[#8C8092] dark:text-[#B8BAC6] absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="profile-email"
                    type="email"
                    readOnly
                    value={user.email}
                    className="w-full bg-[#FAF8FA] dark:bg-[#343741] rounded-xl pl-10 pr-4 py-3 text-sm font-mono-tabular text-[#8C8092] dark:text-[#B8BAC6] outline-none cursor-not-allowed"
                  />
                </div>
              </div>
            </div>

            {profileFeedback && (
              <div className="bg-[#F0FDF4] dark:bg-[#2B4C3C] text-[#15803D] dark:text-[#4ADE80] rounded-xl px-4 py-2.5 text-sm font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{profileFeedback}</span>
              </div>
            )}

            {profileError && (
              <p
                role="alert"
                className="text-sm text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#593036] rounded-xl px-4 py-2.5"
              >
                {profileError}
              </p>
            )}

            <div className="pt-1 flex flex-wrap items-center justify-between gap-4">
              <button
                type="submit"
                disabled={profileSaving}
                className="px-6 py-3 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn disabled:opacity-60 cursor-pointer"
              >
                {profileSaving ? 'Saving Details...' : 'Save Profile Changes'}
              </button>

              {(user.role === 'customer' || user.role === 'admin') && (
                <Link
                  to="/addresses"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C02669] dark:text-[#F472B6] hover:underline"
                >
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Manage Saved Addresses</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          </form>
        </motion.section>

        {/* Right: Password & Security */}
        <motion.section
          initial={{ opacity: 0.1, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, delay: 0.16, ease: MOTION_EASE }}
          className="lg:col-span-5 bg-white dark:bg-[#3B3E48] rounded-3xl p-7 lg:p-8 shadow-card"
        >
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-9 h-9 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                Password &amp; Security
              </h2>
              <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0]">
                Update your account sign-in password.
              </p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label
                htmlFor="pw-current"
                className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
              >
                Current Password
              </label>
              <input
                id="pw-current"
                type="password"
                required
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-4 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="pw-new"
                className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
              >
                New Password
              </label>
              <input
                id="pw-new"
                type="password"
                required
                minLength={6}
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                placeholder="At least 6 characters"
                className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-4 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="pw-confirm"
                className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
              >
                Confirm New Password
              </label>
              <input
                id="pw-confirm"
                type="password"
                required
                minLength={6}
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-4 py-2.5 text-sm text-[#1C1520] dark:text-[#F5F2F7] outline-none"
              />
            </div>

            {pwFeedback && (
              <div className="bg-[#F0FDF4] dark:bg-[#2B4C3C] text-[#15803D] dark:text-[#4ADE80] rounded-xl px-4 py-2.5 text-sm font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{pwFeedback}</span>
              </div>
            )}

            {pwError && (
              <p
                role="alert"
                className="text-sm text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#593036] rounded-xl px-4 py-2.5"
              >
                {pwError}
              </p>
            )}

            <button
              type="submit"
              disabled={pwSaving}
              className="w-full py-3 rounded-xl bg-[#1C1520] dark:bg-[#F5F2F7] hover:bg-[#312538] dark:hover:bg-white text-white dark:text-[#23252C] text-sm font-semibold shadow-soft-btn disabled:opacity-60 cursor-pointer"
            >
              {pwSaving ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </motion.section>
      </div>
    </main>
  );
}
