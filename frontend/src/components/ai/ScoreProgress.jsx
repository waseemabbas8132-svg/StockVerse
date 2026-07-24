import { memo, useEffect, useState } from 'react';

const toneFor = (value) => {
  if (value >= 90) return 'bg-emerald-500';
  if (value >= 75) return 'bg-blue-500';
  if (value >= 50) return 'bg-amber-500';
  return 'bg-rose-500';
};

/** Animated horizontal score bar (0-100). Width eases in on mount/update. */
function ScoreProgress({ label, value }) {
  const safe = Math.max(0, Math.min(100, Math.round(value ?? 0)));
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setWidth(safe), 60);
    return () => window.clearTimeout(timer);
  }, [safe]);

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="font-bold text-slate-900">{safe}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-700 ease-out ${toneFor(safe)}`}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

export default memo(ScoreProgress);
