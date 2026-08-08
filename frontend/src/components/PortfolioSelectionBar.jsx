import { Trash2, Upload, X } from 'lucide-react';

// Caps how many thumbnails render before collapsing into a "+N" tile —
// selecting hundreds of items shouldn't blow the header out to hundreds of
// images wide.
const MAX_VISIBLE_THUMBNAILS = 6;

/**
 * Full-width dark bar that replaces the normal contributor header while one
 * or more portfolio items are selected: X (clear selection) + "N selected
 * out of TOTAL" + "Select page" on the left, a thumbnail for every selected
 * item (overflow collapsed into a "+N" tile) in selection order — hovering
 * a thumbnail reveals a ✕ that removes just that item from the selection —
 * Submit/Delete icon-over-label buttons on the right.
 */
export default function PortfolioSelectionBar({
  selectedCount,
  totalCount,
  thumbnails = [],
  onRemoveThumbnail,
  pageFullySelected = false,
  onClear,
  onSelectPage,
  onSubmit,
  onDelete,
  isSubmitting,
}) {
  const visibleThumbnails = thumbnails.slice(0, MAX_VISIBLE_THUMBNAILS);
  const overflowCount = thumbnails.length - visibleThumbnails.length;

  return (
    <header className="flex h-[64px] shrink-0 items-center justify-between bg-slate-900 px-6 text-white">
      <div className="flex items-center gap-4">
        <button type="button" onClick={onClear} aria-label="Clear selection" className="text-white/80 transition hover:text-white">
          <X className="h-5 w-5" />
        </button>
        <span className="text-sm font-medium">{selectedCount} selected out of {totalCount}</span>
        <button type="button" onClick={onSelectPage} className="text-sm font-medium text-sky-400 transition hover:text-sky-300">
          {pageFullySelected ? 'Deselect page' : 'Select page'}
        </button>
        {visibleThumbnails.length > 0 && (
          <div className="flex items-center gap-1.5">
            {visibleThumbnails.map((thumbnail) => (
              <div key={thumbnail.id} className="group relative">
                <img src={thumbnail.url} alt="" className="h-10 w-10 rounded object-cover" />
                <button
                  type="button"
                  onClick={() => onRemoveThumbnail?.(thumbnail.id)}
                  aria-label="Remove from selection"
                  className="absolute inset-0 flex items-center justify-center rounded bg-slate-900/60 opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <X className="h-4 w-4 text-white" />
                </button>
              </div>
            ))}
            {overflowCount > 0 && (
              <span className="flex h-10 w-10 items-center justify-center rounded bg-white/10 text-xs font-semibold text-white/90">
                +{overflowCount}
              </span>
            )}
          </div>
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
