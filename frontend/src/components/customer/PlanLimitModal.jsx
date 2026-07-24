import { ArrowUpCircle, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

/**
 * Shown the moment a customer's shared plan-download pool runs out. The
 * backend has already emailed them an "Upgrade Plan" link by the time this
 * renders (see PlanLimitReachedNotification) — this popup is the immediate,
 * in-the-moment version of that same CTA.
 */
export default function PlanLimitModal({ open, image, onClose }) {
  const navigate = useNavigate();

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl animate-scaleIn">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 text-slate-400 transition hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-500">
          <ArrowUpCircle className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">You've reached your plan's limit</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          You've used every download included in your current plan. We've also sent you an email with a link to upgrade.
        </p>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Maybe later
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              if (image?.id) navigate(`/customer/plans/${image.id}`);
            }}
            className="flex-1 rounded-full bg-rose-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-rose-600"
          >
            Upgrade Plan
          </button>
        </div>
      </div>
    </div>
  );
}
