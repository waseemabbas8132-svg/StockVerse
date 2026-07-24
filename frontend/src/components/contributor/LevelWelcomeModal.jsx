import { Award } from 'lucide-react';

/** One-time "Level 1 achieved" welcome popup — shown until dismissed (see ContributorLevelController::markWelcomeSeen()). */
export default function LevelWelcomeModal({ level, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm animate-fadeIn" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-2xl animate-scaleIn"
        role="dialog"
        aria-modal="true"
        aria-labelledby="level-welcome-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-slate-800 to-slate-600 text-white">
          <Award className="h-8 w-8" />
        </div>

        <h2 id="level-welcome-title" className="mt-5 text-xl font-black text-slate-900">
          Level {level.level_number} Achieved: {level.name}!
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          Welcome aboard — every contributor starts at {level.name}. Sell more downloads to level up and unlock the next tier.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
