import { memo } from 'react';

const formatWhen = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

/**
 * Vertical review timeline.
 * events: [{ label, at (nullable), done (bool), active (bool) }]
 */
function Timeline({ events }) {
  if (!events?.length) return null;

  return (
    <ol className="relative ml-2 space-y-4 border-l-2 border-slate-100 pl-5">
      {events.map((event) => (
        <li key={event.label} className="relative">
          <span
            className={`absolute -left-[27px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white ${
              event.done ? 'bg-emerald-500' : event.active ? 'bg-amber-400 animate-pulse' : 'bg-slate-200'
            }`}
          >
            {event.done && (
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="white" className="h-2.5 w-2.5">
                <path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 111.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" />
              </svg>
            )}
          </span>
          <p className={`text-sm font-medium ${event.done || event.active ? 'text-slate-800' : 'text-slate-400'}`}>
            {event.label}
          </p>
          {formatWhen(event.at) && <p className="text-xs text-slate-400">{formatWhen(event.at)}</p>}
        </li>
      ))}
    </ol>
  );
}

export default memo(Timeline);
