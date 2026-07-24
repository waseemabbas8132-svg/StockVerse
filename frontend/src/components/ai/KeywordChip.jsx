import { memo } from 'react';

/**
 * AI-suggested keyword chip.
 * Click body = accept (adds to the real keyword list), click × = dismiss.
 */
function KeywordChip({ label, onAccept, onRemove }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 text-xs font-medium text-sky-700 ring-1 ring-inset ring-sky-100 transition hover:bg-sky-100">
      <button type="button" onClick={() => onAccept(label)} className="py-1 pl-3 capitalize" title="Add to keywords">
        + {label}
      </button>
      <button
        type="button"
        onClick={() => onRemove(label)}
        aria-label={`Dismiss ${label}`}
        className="py-1 pr-2 text-sky-400 hover:text-sky-700"
        title="Dismiss suggestion"
      >
        ×
      </button>
    </span>
  );
}

export default memo(KeywordChip);
