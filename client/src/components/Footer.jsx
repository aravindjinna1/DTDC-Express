import { Link } from 'react-router-dom';
import { motion } from 'motion/react';

export default function Footer() {
  return (
    <motion.footer
      initial={{ opacity: 0.1, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="bg-white dark:bg-[#343741] mt-20 shadow-[0_-4px_24px_-8px_rgba(28,21,32,0.05)] dark:shadow-[0_-1px_0_0_rgba(255,255,255,0.10)] transition-colors duration-200"
    >
      <div className="max-w-7xl mx-auto px-6 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div>
          <p className="font-display text-base font-bold text-[#1C1520] dark:text-[#F5F2F7]">
            DTDC Express
          </p>
          <p className="text-sm text-[#5C5162] dark:text-[#D8D6E0] mt-1">
            Door-to-door parcel booking, live hub tracking, and delivery management.
          </p>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-6 text-sm text-[#5C5162] dark:text-[#D8D6E0]"
        >
          <Link to="/track" className="hover:text-[#C02669] dark:hover:text-[#F472B6] transition-colors">
            Track Shipment
          </Link>
          <Link to="/book" className="hover:text-[#C02669] dark:hover:text-[#F472B6] transition-colors">
            Book Pickup
          </Link>
          <Link to="/profile" className="hover:text-[#C02669] dark:hover:text-[#F472B6] transition-colors">
            Account Profile
          </Link>
          <Link
            to="/track/DTDC90482174K"
            className="hover:text-[#C02669] dark:hover:text-[#F472B6] transition-colors"
          >
            Sample Waybill
          </Link>
        </nav>

        <p className="text-xs text-[#8C8092] dark:text-[#B8BAC6]">
          &copy; {new Date().getFullYear()} DTDC Express Courier Services
        </p>
      </div>
    </motion.footer>
  );
}
