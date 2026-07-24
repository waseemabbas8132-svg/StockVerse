import { memo } from 'react';

const TILES = [
  { key: 'total', label: 'Images' },
  { key: 'published', label: 'Published', tone: 'text-blue-600' },
  { key: 'reviewing', label: 'Reviewing', tone: 'text-amber-600' },
  { key: 'rejected', label: 'Rejected', tone: 'text-rose-600' },
  { key: 'draft', label: 'Draft' },
  { key: 'today', label: "Today's Uploads" },
];

function ProfileStats({ stats, loading }) {
  return (
    <div className="px-6 py-5">
      <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">Quick Stats</h3>

      <div className="grid grid-cols-3 gap-2">
        {TILES.map((tile) => (
          <div key={tile.key} className="rounded-xl bg-slate-50 p-3 text-center">
            <p className={`text-lg font-bold ${tile.tone || 'text-slate-900'}`}>
              {loading ? '…' : stats[tile.key] ?? 0}
            </p>
            <p className="text-[10px] font-medium leading-tight text-slate-500">{tile.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-emerald-50 p-3 text-center">
          <p className="text-lg font-bold text-emerald-700">{loading ? '…' : `${stats.approvalRate}%`}</p>
          <p className="text-[10px] font-medium text-emerald-600">Approval Rate</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3 text-center">
          <p className="text-lg font-bold text-slate-900">$0.00</p>
          <p className="text-[10px] font-medium text-slate-500">Monthly Earnings</p>
        </div>
      </div>
    </div>
  );
}

export default memo(ProfileStats);
