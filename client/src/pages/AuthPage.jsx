import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Shield, Truck, User } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../api/client.js';

const DEMO_ACCOUNTS = [
  {
    role: 'customer',
    label: 'Customer Demo',
    name: 'Aravind Jinna',
    email: 'aravind@customer.demo',
    pass: 'Customer@123',
    hint: 'Book parcels, manage addresses, view bookings',
    Icon: User,
  },
  {
    role: 'staff',
    label: 'Operations Staff',
    name: 'Priya Nair',
    email: 'priya.ops@dtdc.demo',
    pass: 'Staff@123',
    hint: 'Process pickup queue, scan hubs, record delivery',
    Icon: Truck,
  },
  {
    role: 'admin',
    label: 'Administrator',
    name: 'Rajesh Menon',
    email: 'rajesh.admin@dtdc.demo',
    pass: 'Admin@123',
    hint: 'Manage rate rules, users, shipments & audit trail',
    Icon: Shield,
  },
];

export default function AuthPage() {
  const { login, register, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectParam = new URLSearchParams(location.search).get('redirect');

  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [error, setError] = useState('');

  function routeAfterAuth(user) {
    if (redirectParam) {
      navigate(redirectParam);
      return;
    }
    if (user.role === 'admin') navigate('/admin');
    else if (user.role === 'staff') navigate('/staff');
    else navigate('/dashboard');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      let user;
      if (mode === 'login') {
        user = await login(form.email, form.password);
      } else {
        user = await register(form);
      }
      routeAfterAuth(user);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleDemoSignIn(account) {
    setError('');
    try {
      const user = await login(account.email, account.pass);
      routeAfterAuth(user);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  return (
    <main className="max-w-5xl mx-auto px-6 py-12 lg:py-16 overflow-x-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <motion.div
          initial={{ opacity: 0.1, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-7 bg-white dark:bg-[#3B3E48] rounded-3xl p-8 lg:p-10 shadow-card transition-colors duration-200"
        >
          <div className="inline-flex p-1 bg-[#FAF8FA] dark:bg-[#474B57] rounded-xl mb-7">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                mode === 'login'
                  ? 'bg-white dark:bg-[#3B3E48] text-[#C02669] dark:text-[#F472B6] shadow-soft-btn'
                  : 'text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                mode === 'register'
                  ? 'bg-white dark:bg-[#3B3E48] text-[#C02669] dark:text-[#F472B6] shadow-soft-btn'
                  : 'text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7]'
              }`}
            >
              Create Customer Account
            </button>
          </div>

          <h1 className="font-display text-2xl lg:text-3xl font-bold text-[#1C1520] dark:text-[#F5F2F7] tracking-tight">
            {mode === 'login' ? 'Welcome back to DTDC Express' : 'Open a customer shipping account'}
          </h1>
          <p className="mt-1.5 text-sm text-[#5C5162] dark:text-[#D8D6E0]">
            {mode === 'login'
              ? 'Access your bookings, saved pickup addresses, or courier operations workspace.'
              : 'Register to book parcel pickups, store frequent addresses, and manage shipments.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {mode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Ananya Deshmukh"
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-4 py-3 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="auth-phone"
                    className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
                  >
                    Mobile Phone
                  </label>
                  <input
                    id="auth-phone"
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91 98450 00000"
                    className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-4 py-3 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-4 py-3 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-[#5C5162] dark:text-[#D8D6E0] mb-1.5"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="At least 6 characters"
                className="w-full bg-[#F7F3F6] dark:bg-[#474B57] focus:bg-white dark:focus:bg-[#525766] focus:ring-2 focus:ring-[#C02669]/35 rounded-xl px-4 py-3 text-sm text-[#1C1520] dark:text-[#F5F2F7] placeholder:text-[#8C8092] dark:placeholder:text-[#B8BAC6] outline-none"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="text-sm text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#593036] rounded-xl px-4 py-2.5"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-semibold shadow-magenta-btn disabled:opacity-60 cursor-pointer"
            >
              {loading
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign In to Account'
                  : 'Create Customer Account'}
            </button>
          </form>
        </motion.div>

        {/* Instant Role Demo Switcher */}
        <div className="lg:col-span-5 space-y-4">
          <motion.div
            initial={{ opacity: 0.1, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="px-1"
          >
            <p className="text-xs font-semibold text-[#C02669] dark:text-[#F472B6]">Quick Role Access</p>
            <h2 className="font-display text-lg font-bold text-[#1C1520] dark:text-[#F5F2F7] mt-1">
              Explore by role
            </h2>
            <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0] mt-1">
              Sign in with one click using pre-configured workspace accounts to test booking,
              courier hub scans, and rate configuration.
            </p>
          </motion.div>

          {DEMO_ACCOUNTS.map((acc, idx) => {
            const Icon = acc.Icon;
            return (
              <motion.button
                key={acc.role}
                type="button"
                disabled={loading}
                initial={{ opacity: 0.1, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.42, delay: 0.06 + idx * 0.07, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ y: -2, transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] } }}
                whileTap={{ scale: 0.99 }}
                onClick={() => handleDemoSignIn(acc)}
                className="w-full text-left bg-white dark:bg-[#3B3E48] rounded-2xl p-5 shadow-card shadow-card-hover flex items-start justify-between gap-4 cursor-pointer transition-colors duration-200"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold text-[#1C1520] dark:text-[#F5F2F7]">
                      {acc.label} — {acc.name}
                    </p>
                    <p className="text-xs text-[#5C5162] dark:text-[#D8D6E0] mt-0.5">{acc.hint}</p>
                    <p className="font-mono-tabular text-xs text-[#8C8092] dark:text-[#B8BAC6] mt-1.5">
                      {acc.email}
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="w-4 h-4 text-[#C02669] dark:text-[#F472B6] shrink-0 mt-1"
                  aria-hidden="true"
                />
              </motion.button>
            );
          })}
        </div>
      </div>
    </main>
  );
}
