import { Trash2, Upload, X } from 'lucide-react';

/**
 * Full-width dark bar that replaces the normal contributor header while one
 * or more portfolio items are selected — structural clone of the reference:
 * X (clear selection) + "N selected out of TOTAL" + "Select page" on the
 * left, a thumbnail of the most-recently-selected item, Submit/Delete
 * icon-over-label buttons on the right.
 */
export default function PortfolioSelectionBar({
  selectedCount,
  totalCount,
  thumbnailUrl,
  onClear,
  onSelectPage,
  onSubmit,
  onDelete,
  isSubmitting,
}) {
  return (
    <header className="flex h-[64px] shrink-0 items-center justify-between bg-slate-900 px-6 text-white">
      <div className="flex items-center gap-4">
        <button type="button" onClick={onClear} aria-label="Clear selection" className="text-white/80 transition hover:text-white">
          <X className="h-5 w-5" />
        </button>
        <span className="text-sm font-medium">{selectedCount} selected out of {totalCount}</span>
        <button type="button" onClick={onSelectPage} className="text-sm font-medium text-sky-400 transition hover:text-sky-300">
          Select page
        </button>
        {thumbnailUrl && (
          <img src={thumbnailUrl} alt="" className="h-10 w-10 rounded object-cover" />
        )}
      </div>

      <div className="flex items-center gap-6">
        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmitting}
          className="flex flex-col items-center gap-0.5 text-xs font-medium text-white/90 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Upload className="h-5 w-5" />
          {isSubmitting ? 'Submitting…' : 'Submit'}
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="flex flex-col items-center gap-0.5 text-xs font-medium text-white/90 transition hover:text-white"
        >
          <Trash2 className="h-5 w-5" />
          Delete
        </button>
      </div>
    </header>
  );
}
