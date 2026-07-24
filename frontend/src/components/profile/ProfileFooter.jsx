import { memo, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Globe, LogOut, Moon } from 'lucide-react';

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ur', label: 'اردو' },
  { code: 'de', label: 'Deutsch' },
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
];

function ProfileFooter({ onLogout, loggingOut }) {
  const [language, setLanguage] = useState(() => localStorage.getItem('nexora_lang') || 'en');
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('nexora_dark') === '1');

  useEffect(() => {
    localStorage.setItem('nexora_lang', language);
  }, [language]);

  useEffect(() => {
    localStorage.setItem('nexora_dark', darkMode ? '1' : '0');
    // Theme class hook for future dark styles.
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  return (
    <div className="border-t border-slate-100 px-6 py-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <label className="flex flex-1 items-center gap-2 text-sm text-slate-600">
          <Globe className="h-4 w-4 text-slate-400" />
          <select
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-700 outline-none focus:border-blue-400"
            aria-label="Language"
          >
            {LANGUAGES.map((option) => (
              <option key={option.code} value={option.code}>{option.label}</option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => setDarkMode((current) => !current)}
          className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 transition hover:bg-slate-50"
          aria-pressed={darkMode}
        >
          <Moon className={`h-4 w-4 ${darkMode ? 'fill-slate-700 text-slate-700' : 'text-slate-400'}`} />
          <span className={`relative h-4 w-8 rounded-full transition-colors ${darkMode ? 'bg-slate-800' : 'bg-slate-200'}`}>
            <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${darkMode ? 'left-[18px]' : 'left-0.5'}`} />
          </span>
        </button>
      </div>

      <motion.button
        type="button"
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.98 }}
        onClick={onLogout}
        disabled={loggingOut}
        className="flex w-full items-center justify-center gap-2 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <LogOut className="h-4 w-4" />
        {loggingOut ? 'Logging out…' : 'Logout'}
      </motion.button>
    </div>
  );
}

export default memo(ProfileFooter);
