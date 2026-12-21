import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Package,
  RotateCcw,
  Truck,
} from 'lucide-react';

const STATUS_STYLE = {
  Booked: {
    color: 'text-[#831843] dark:text-[#F9A8D4]',
    bg: 'bg-[#FDF2F7] dark:bg-[#543247]',
    Icon: Package,
  },
  'Pickup Scheduled': {
    color: 'text-[#9D174D] dark:text-[#F472B6]',
    bg: 'bg-[#FCE7F3] dark:bg-[#543247]',
    Icon: Clock,
  },
  'Picked Up': {
    color: 'text-[#6D28D9] dark:text-[#C4B5FD]',
    bg: 'bg-[#F5F3FF] dark:bg-[#453D61]',
    Icon: Package,
  },
  'In Transit': {
    color: 'text-[#0369A1] dark:text-[#7DD3FC]',
    bg: 'bg-[#F0F9FF] dark:bg-[#2D485F]',
    Icon: Truck,
  },
  'Out for Delivery': {
    color: 'text-[#C02669] dark:text-[#F472B6]',
    bg: 'bg-[#FDF2F7] dark:bg-[#543247]',
    Icon: Truck,
  },
  Delivered: {
    color: 'text-[#15803D] dark:text-[#4ADE80]',
    bg: 'bg-[#F0FDF4] dark:bg-[#2B4C3C]',
    Icon: CheckCircle2,
  },
  'Delivery Attempted': {
    color: 'text-[#B45309] dark:text-[#FCD34D]',
    bg: 'bg-[#FFFBEB] dark:bg-[#54462A]',
    Icon: RotateCcw,
  },
  Exception: {
    color: 'text-[#B91C1C] dark:text-[#FCA5A5]',
    bg: 'bg-[#FEF2F2] dark:bg-[#593036]',
    Icon: AlertTriangle,
  },
  Cancelled: {
    color: 'text-[#5C5162] dark:text-[#D8D6E0]',
    bg: 'bg-[#F3EEF2] dark:bg-[#474B57]',
    Icon: Ban,
  },
};

export default function StatusText({ status, size = 'sm' }) {
  const meta = STATUS_STYLE[status] || STATUS_STYLE.Booked;
  const Icon = meta.Icon;
  const paddingClass = size === 'lg' ? 'px-3.5 py-1.5 text-sm' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 ${meta.bg} ${meta.color} ${paddingClass}`}
    >
      <Icon className={size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5'} aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
