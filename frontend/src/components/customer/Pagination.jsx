/**
 * Shared Previous/Next pager — hidden when there's only one page.
 * `compact` drops the default top margin, for when this is reused inline
 * next to other controls (e.g. a filter row) instead of standalone below a grid.
 */
export default function Pagination({ page, lastPage, onChange, compact = false }) {
  if (!lastPage || lastPage <= 1) return null;

  return (
    <div className={`flex items-center justify-center gap-3 ${compact ? '' : 'mt-8'}`}>
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Previous
      </button>
      <span className="text-xs font-medium text-slate-500">Page {page} of {lastPage}</span>
      <button
        type="button"
        disabled={page >= lastPage}
        onClick={() => onChange(page + 1)}
        className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Next
      </button>
    </div>
  );
}
