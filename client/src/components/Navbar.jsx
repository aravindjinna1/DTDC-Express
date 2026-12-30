import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Moon, Sun, User, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  const navLinks = [
    { to: '/track', label: 'Track' },
    { to: '/book', label: 'Book Parcel' },
  ];

  if (user?.role === 'customer') {
    navLinks.push({ to: '/dashboard', label: 'My Shipments' });
    navLinks.push({ to: '/hub', label: 'Business Hub' });
    navLinks.push({ to: '/addresses', label: 'Addresses' });
  } else if (user?.role === 'staff') {
    navLinks.push({ to: '/staff', label: 'Operations' });
  } else if (user?.role === 'admin') {
    navLinks.push({ to: '/admin', label: 'Admin' });
    navLinks.push({ to: '/hub', label: 'Business Hub' });
    navLinks.push({ to: '/staff', label: 'Operations' });
  } else {
    navLinks.push({ to: '/#fleet', label: 'Live Fleet' });
    navLinks.push({ to: '/#services', label: 'Services' });
    navLinks.push({ to: '/#rates', label: 'Rate Estimator' });
  }

  function handleLogout() {
    logout();
    setMobileOpen(false);
    navigate('/');
  }

  return (
    <motion.header
      initial={{ opacity: 0.9, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className="sticky top-0 z-40 bg-white/95 dark:bg-[#343741]/95 backdrop-blur-md shadow-[0_2px_20px_-6px_rgba(28,21,32,0.08)] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.10),0_10px_24px_-10px_rgba(15,17,23,0.34)] transition-colors duration-200"
    >
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          to="/"
          className="flex items-center gap-2.5 text-[#1C1520] dark:text-[#F5F2F7] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C02669] rounded-lg"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="8" fill="#C02669" />
            <path
              d="M7 10.5L14 7L21 10.5V17.5L14 21L7 17.5V10.5Z"
              stroke="white"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            <path
              d="M7 10.5L14 14L21 10.5M14 14V21"
              stroke="white"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            DTDC Express
          </span>
        </Link>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {navLinks.map((item) => {
            const active = isActive(item.to);
            if (item.to.startsWith('/#')) {
              return (
                <a
                  key={item.to}
                  href={item.to}
                  className="text-sm font-medium text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#C02669] dark:hover:text-[#F472B6] transition-colors whitespace-nowrap shrink-0 py-1"
                >
                  {item.label}
                </a>
              );
            }
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 relative ${
                  active
                    ? 'text-[#C02669] dark:text-[#F472B6]'
                    : 'text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#1C1520] dark:hover:text-[#F5F2F7]'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="nav-active-underline"
                    aria-hidden="true"
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-[#C02669] dark:bg-[#F472B6] rounded-full"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Theme Toggle Icon + Primary Account Action */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-10 h-10 rounded-xl bg-[#FAF8FA] dark:bg-[#474B57] text-[#1C1520] dark:text-[#F5F2F7] hover:bg-[#FDF2F7] dark:hover:bg-[#5F3A51] hover:text-[#C02669] dark:hover:text-[#F472B6] flex items-center justify-center shadow-soft-btn cursor-pointer shrink-0 transition-colors"
          >
            {isDark ? (
              <Sun className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : (
              <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>

          {user ? (
            <>
              <button
                type="button"
                onClick={handleLogout}
                className="px-4 py-2 rounded-xl bg-[#FAF8FA] dark:bg-[#474B57] text-[#1C1520] dark:text-[#F5F2F7] text-sm font-medium shadow-soft-btn hover:bg-[#FDF2F7] dark:hover:bg-[#5F3A51] hover:text-[#C02669] dark:hover:text-[#F472B6] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign Out
              </button>
              <Link
                to="/profile"
                aria-label="Profile"
                title="Profile"
                className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-soft-btn shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C02669] ${
                  isActive('/profile')
                    ? 'bg-[#FDF2F7] dark:bg-[#5F3A51] text-[#C02669] dark:text-[#F472B6]'
                    : 'bg-[#FAF8FA] dark:bg-[#474B57] text-[#1C1520] dark:text-[#F5F2F7] hover:bg-[#FDF2F7] dark:hover:bg-[#5F3A51] hover:text-[#C02669] dark:hover:text-[#F472B6]'
                }`}
              >
                <User className="w-[18px] h-[18px]" aria-hidden="true" />
              </Link>
            </>
          ) : (
            <Link
              to="/auth"
              className="px-5 py-2.5 rounded-xl bg-[#C02669] hover:bg-[#A61D59] text-white text-sm font-medium shadow-magenta-btn whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          )}
        </div>

        {/* Mobile Theme Icon + Menu Button + Profile Icon */}
        <div className="flex md:hidden items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-10 h-10 rounded-xl bg-[#FAF8FA] dark:bg-[#474B57] text-[#1C1520] dark:text-[#F5F2F7] hover:text-[#C02669] dark:hover:text-[#F472B6] flex items-center justify-center shadow-soft-btn cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : (
              <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>

          {user && (
            <Link
              to="/profile"
              aria-label="Profile"
              title="Profile"
              className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-soft-btn shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C02669] ${
                isActive('/profile')
                  ? 'bg-[#FDF2F7] dark:bg-[#5F3A51] text-[#C02669] dark:text-[#F472B6]'
                  : 'bg-[#FAF8FA] dark:bg-[#474B57] text-[#1C1520] dark:text-[#F5F2F7] hover:bg-[#FDF2F7] dark:hover:bg-[#5F3A51] hover:text-[#C02669] dark:hover:text-[#F472B6]'
              }`}
            >
              <User className="w-[18px] h-[18px]" aria-hidden="true" />
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="p-2.5 rounded-xl text-[#1C1520] dark:text-[#F5F2F7] hover:bg-[#FDF2F7] dark:hover:bg-[#4C505F] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="md:hidden bg-white dark:bg-[#3B3E48] shadow-[0_14px_32px_-8px_rgba(28,21,32,0.12)] dark:shadow-[0_14px_32px_-8px_rgba(15,17,23,0.45)] px-6 py-4 space-y-2"
          >
            {navLinks.map((item) =>
              item.to.startsWith('/#') ? (
                <a
                  key={item.to}
                  href={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="block py-2.5 text-sm font-medium text-[#5C5162] dark:text-[#D8D6E0] hover:text-[#C02669] dark:hover:text-[#F472B6]"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`block py-2.5 text-sm font-medium ${
                    isActive(item.to)
                      ? 'text-[#C02669] dark:text-[#F472B6]'
                      : 'text-[#5C5162] dark:text-[#D8D6E0]'
                  }`}
                >
                  {item.label}
                </Link>
              )
            )}
            <div className="pt-2">
              {user ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full px-4 py-2.5 rounded-xl bg-[#FDF2F7] dark:bg-[#543247] text-[#C02669] dark:text-[#F472B6] text-sm font-medium cursor-pointer"
                >
                  Sign Out
                </button>
              ) : (
                <Link
                  to="/auth"
                  onClick={() => setMobileOpen(false)}
                  className="block w-full text-center px-5 py-2.5 rounded-xl bg-[#C02669] text-white text-sm font-medium shadow-magenta-btn"
                >
                  Sign In
                </Link>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
