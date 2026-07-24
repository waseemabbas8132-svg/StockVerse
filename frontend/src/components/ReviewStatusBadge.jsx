import { memo } from 'react';

// Read-only AI review status indicator shown on portfolio cards. AI review
// only ever runs after Submit now (see backend/app/Observers/UploadObserver.php)
// — a not-yet-submitted upload never gets a real review_status verdict, so
// "draft" is split client-side into two states the contributor actually
// needs to distinguish: has the metadata form been saved yet or not.
const STYLES = {
  submitted: { label: 'Queued', className: 'bg-amber-50 text-amber-700 ring-amber-200', spinner: true },
  reviewing: { label: 'Reviewing', className: 'bg-amber-50 text-amber-700 ring-amber-200', spinner: true },
  approved: { label: 'Approved', className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  rejected: { label: 'Rejected', className: 'bg-rose-50 text-rose-700 ring-rose-200' },
  removed: { label: 'Removed', className: 'bg-slate-200 text-slate-700 ring-slate-300' },
  published: { label: 'Published', className: 'bg-blue-50 text-blue-700 ring-blue-200' },
  pending_ai: { label: 'Pending AI', className: 'bg-slate-100 text-slate-600 ring-slate-200' },
  manual_review: { label: 'Manual Review', className: 'bg-violet-50 text-violet-700 ring-violet-200' },
  processing: { label: 'Processing', className: 'bg-sky-50 text-sky-700 ring-sky-200', spinner: true },
  queued: { label: 'Queued', className: 'bg-sky-50 text-sky-700 ring-sky-200', spinner: true },
  draft: { label: 'Draft', className: 'bg-slate-100 text-slate-600 ring-slate-200' },
  action_required: { label: 'Action Required', className: 'bg-orange-50 text-orange-700 ring-orange-200' },
  saved: { label: 'Saved Content', className: 'bg-blue-50 text-blue-700 ring-blue-200' },
};

function ReviewStatusBadge({ status, score, hasMetadata }) {
  const key = (status || 'draft').toLowerCase();
  const resolvedKey = key === 'draft' ? (hasMetadata ? 'saved' : 'action_required') : key;
  const style = STYLES[resolvedKey] || STYLES.draft;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${style.className}`}
      title={score != null ? `AI score: ${score}/100` : 'Awaiting AI review'}
    >
      {style.spinner && (
        <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
        </svg>
      )}
      {style.label}
      {!style.spinner && key !== 'draft' && score != null && (
        <span className="opacity-70">· {score}</span>
      )}
    </span>
  );
}

export default memo(ReviewStatusBadge);
