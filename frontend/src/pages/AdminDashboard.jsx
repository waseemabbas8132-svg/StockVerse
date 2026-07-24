import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  ArrowUpRight, DollarSign, Film, Image as ImageIcon, Layers, PenTool, ShieldAlert,
  ShieldCheck, Shapes, Sparkles, Users, Wallet,
} from 'lucide-react';
import api from '../services/api';
import AdminLayout from '../components/admin/AdminLayout';
import StatCard from '../components/admin/StatCard';

const EMPTY_STATS = {
  users: { contributors: 0, customers: 0, suspended: 0 },
  content: {
    total: 0, images: 0, videos: 0, illustrations: 0, vectors: 0,
    published: 0, pending: 0, manual_review: 0, rejected: 0,
  },
  orders: { total_paid: 0, revenue: 0 },
  monthly_revenue: [],
  alerts_unread: 0,
};

const QUICK_LINKS = [
  {
    to: '/admin/content', label: 'Content Moderation', icon: ShieldCheck,
    description: 'Review pending submissions, override AI decisions, or pull content off the marketplace.',
    accent: 'from-blue-600 to-blue-500',
  },
  {
    to: '/admin/users', label: 'Manage Users', icon: Users,
    description: 'Search every contributor and customer — restrict, ban (temporary or permanent), or reactivate.',
    accent: 'from-amber-600 to-amber-500',
  },
  {
    to: '/admin/plans', label: 'Subscription Plans', icon: Layers,
    description: 'Add, edit, or retire plans — pricing, download limits, and license terms.',
    accent: 'from-violet-600 to-violet-500',
  },
  {
    to: '/admin/notifications', label: 'Send Notification', icon: Sparkles,
    description: 'Compose a message and email it to one user or broadcast it to everyone.',
    accent: 'from-emerald-600 to-emerald-500',
  },
  {
    to: '/admin/orders', label: 'Orders', icon: Wallet,
    description: 'Browse every purchase — customer, contributor, plan, payment status and reference.',
    accent: 'from-slate-800 to-slate-700',
  },
];

function RevenueTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const { revenue, orders } = payload[0].payload;
  return (
    <div className="rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs text-white shadow-lg">
      <p className="font-semibold">{label}</p>
      <p className="mt-1 text-emerald-300">Rs. {revenue.toLocaleString()}</p>
      <p className="text-slate-400">{orders} paid order{orders === 1 ? '' : 's'}</p>
    </div>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(EMPTY_STATS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api.get('/admin/dashboard')
      .then((response) => { if (!cancelled) setStats(response.data); })
      .catch((error) => console.error('Failed to load admin stats', error))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const fmt = (value) => (loading ? '—' : value.toLocaleString());
  const totalUsers = stats.users.contributors + stats.users.customers;

  return (
    <AdminLayout title="Dashboard" subtitle="Platform overview at a glance">
      {/* Needs-attention banner */}
      {!loading && (stats.content.manual_review > 0 || stats.content.pending > 0) && (
        <button
          type="button"
          onClick={() => navigate('/admin/content?status=manual_review')}
          className="mb-6 flex w-full items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-5 py-4 text-left transition hover:bg-violet-100"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-500 text-white">
              <ShieldAlert className="h-4 w-4" />
            </span>
            <p className="text-sm font-semibold text-violet-800">
              {stats.content.manual_review} item{stats.content.manual_review === 1 ? '' : 's'} awaiting your manual decision,
              {' '}{stats.content.pending} still in the AI pipeline.
            </p>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-violet-500" />
        </button>
      )}

      {/* KPI grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Users} label="Total Users" value={fmt(totalUsers)} tone="blue" hint={`${stats.users.contributors} contributors · ${stats.users.customers} customers`} />
        <StatCard icon={ImageIcon} label="Images" value={fmt(stats.content.images)} tone="slate" />
        <StatCard icon={Shapes} label="Illustrations" value={fmt(stats.content.illustrations)} tone="amber" />
        <StatCard icon={PenTool} label="Vectors" value={fmt(stats.content.vectors)} tone="blue" />
        <StatCard icon={Film} label="Videos" value={fmt(stats.content.videos)} tone="violet" />
        <StatCard icon={ShieldCheck} label="Live in Marketplace" value={fmt(stats.content.published)} tone="emerald" />
        <StatCard icon={ShieldAlert} label="Manual Review" value={fmt(stats.content.manual_review)} tone="amber" hint="Needs your decision" />
        <StatCard icon={Sparkles} label="Pending AI Review" value={fmt(stats.content.pending)} tone="blue" />
        <StatCard icon={DollarSign} label="Revenue (paid orders)" value={loading ? '—' : `Rs. ${stats.orders.revenue.toLocaleString()}`} tone="emerald" hint={`${stats.orders.total_paid} paid orders`} />
        <StatCard icon={ShieldAlert} label="Restricted / Banned" value={fmt(stats.users.suspended)} tone="rose" />
      </div>

      {/* Monthly revenue */}
      <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Monthly Revenue</h2>
            <p className="text-xs text-slate-400">Realized revenue from paid orders, last 6 months</p>
          </div>
        </div>
        <div className="mt-4 h-64">
          {loading ? (
            <div className="h-full w-full animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.monthly_revenue} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#059669" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => `Rs. ${v >= 1000 ? `${v / 1000}k` : v}`} />
                <Tooltip content={<RevenueTooltip />} />
                <Area type="monotone" dataKey="revenue" stroke="#059669" strokeWidth={2.5} fill="url(#revenueFill)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Quick links */}
      <h2 className="mb-4 mt-10 text-sm font-bold uppercase tracking-wide text-slate-400">Quick Actions</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {QUICK_LINKS.map((link) => (
          <button
            key={link.to}
            type="button"
            onClick={() => navigate(link.to)}
            className="group relative overflow-hidden rounded-2xl bg-white p-6 text-left shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${link.accent}`} />
            <div className="flex items-start justify-between">
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${link.accent} text-white shadow-sm`}>
                <link.icon className="h-5 w-5" />
              </span>
              <ArrowUpRight className="h-4 w-4 text-slate-300 transition group-hover:text-slate-500" />
            </div>
            <p className="mt-4 text-base font-bold text-slate-900">{link.label}</p>
            <p className="mt-1 text-sm text-slate-500">{link.description}</p>
          </button>
        ))}
      </div>
    </AdminLayout>
  );
}
