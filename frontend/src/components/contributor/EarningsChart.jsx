import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

function EarningsTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const { earned, downloads } = payload[0].payload;
  return (
    <div className="rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs text-white shadow-lg">
      <p className="font-semibold">{label}</p>
      <p className="mt-1 text-emerald-300">Rs. {earned.toLocaleString()}</p>
      <p className="text-slate-400">{downloads} paid download{downloads === 1 ? '' : 's'}</p>
    </div>
  );
}

/** 6-month earnings trend — same visual language as the admin revenue chart. */
export default function EarningsChart({ data, loading }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-900">Earnings Trend</h2>
        <p className="text-xs text-slate-400">Last 6 months</p>
      </div>
      <div className="mt-3 h-64">
        {loading ? (
          <div className="h-full w-full animate-pulse rounded-xl bg-slate-100" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="earningsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#059669" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#059669" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => `Rs. ${v >= 1000 ? `${v / 1000}k` : v}`} />
              <Tooltip content={<EarningsTooltip />} />
              <Area type="monotone" dataKey="earned" stroke="#059669" strokeWidth={2.5} fill="url(#earningsFill)" />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
