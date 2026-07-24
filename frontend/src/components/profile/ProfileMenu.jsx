import { memo } from 'react';
import { motion } from 'framer-motion';
import {
  User, Briefcase, DollarSign, TrendingUp, Upload, ScanSearch,
  Bell, Settings, CreditCard, HelpCircle, ChevronRight,
} from 'lucide-react';

const ITEMS = [
  { label: 'Profile', icon: User },
  { label: 'Portfolio', icon: Briefcase, to: '/contributor/portfolio' },
  { label: 'Earnings', icon: DollarSign },
  { label: 'Sales', icon: TrendingUp },
  { label: 'Uploads', icon: Upload, to: '/contributor/portfolio' },
  { label: 'AI Review History', icon: ScanSearch, to: '/contributor/portfolio' },
  { label: 'Notifications', icon: Bell },
  { label: 'Settings', icon: Settings },
  { label: 'Billing', icon: CreditCard },
  { label: 'Help Center', icon: HelpCircle },
];

function ProfileMenu({ onNavigate }) {
  return (
    <nav className="px-3 py-2">
      <h3 className="mb-1 px-3 text-xs font-bold uppercase tracking-wide text-slate-400">Account</h3>
      {ITEMS.map(({ label, icon: Icon, to }) => (
        <motion.button
          key={label}
          type="button"
          whileHover={{ x: 4 }}
          transition={{ duration: 0.15 }}
          onClick={() => onNavigate(to)}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <Icon className="h-[18px] w-[18px] text-slate-400" />
          <span className="flex-1">{label}</span>
          <ChevronRight className="h-4 w-4 text-slate-300" />
        </motion.button>
      ))}
    </nav>
  );
}

export default memo(ProfileMenu);
