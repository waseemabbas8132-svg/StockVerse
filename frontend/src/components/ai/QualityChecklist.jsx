import { memo } from 'react';

const ROWS = [
  { key: 'resolution', label: 'Resolution' },
  { key: 'file_size', label: 'File Size' },
  { key: 'sharpness', label: 'Sharpness' },
  { key: 'brightness', label: 'Brightness' },
  { key: 'contrast', label: 'Contrast' },
  { key: 'noise', label: 'Noise' },
  { key: 'ocr', label: 'Watermark / Text' },
  { key: 'logo', label: 'Logo / Brand' },
  { key: 'nsfw', label: 'Content Safety' },
  { key: 'duplicate', label: 'Duplicate' },
  { key: 'metadata_validation', label: 'Metadata' },
];

function stateFor(check) {
  if (!check) return { icon: '—', text: 'Not checked', className: 'text-slate-400' };
  if (check.passed === false) return { icon: '✖', text: 'Fail', className: 'text-rose-600' };
  if ((check.score ?? 100) < 70) return { icon: '⚠', text: 'Needs improvement', className: 'text-amber-600' };
  return { icon: '✔', text: 'Pass', className: 'text-emerald-600' };
}

/** Per-check pass/warn/fail grid from the AI report's `checks` object. */
function QualityChecklist({ checks }) {
  if (!checks) return null;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-100">
      {ROWS.map(({ key, label }, index) => {
        const state = stateFor(checks[key]);
        return (
          <div
            key={key}
            className={`flex items-center justify-between px-4 py-2.5 text-sm ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}`}
          >
            <span className="text-slate-600">{label}</span>
            <span className={`flex items-center gap-1.5 text-xs font-semibold ${state.className}`}>
              <span aria-hidden="true">{state.icon}</span>
              {state.text}
              {checks[key]?.score != null && <span className="font-normal opacity-60">({checks[key].score})</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default memo(QualityChecklist);
