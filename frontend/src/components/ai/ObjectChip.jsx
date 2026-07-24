import { memo } from 'react';

/** Read-only chip for an AI-detected object / scene tag. */
function ObjectChip({ label }) {
  return (
    <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium capitalize text-indigo-700 ring-1 ring-inset ring-indigo-100">
      {label}
    </span>
  );
}

export default memo(ObjectChip);
