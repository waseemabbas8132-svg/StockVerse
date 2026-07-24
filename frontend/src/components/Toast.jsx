import { useEffect } from 'react';

export default function Toast({ type = 'success', message, visible, onClose }) {
  useEffect(() => {
    if (!visible) return;

    const timer = window.setTimeout(() => onClose?.(), 4000);
    return () => window.clearTimeout(timer);
  }, [visible, onClose]);

  if (!visible || !message) return null;

  const styles = type === 'error'
    ? 'border-red-200 bg-red-50 text-red-700'
    : 'border-emerald-200 bg-emerald-50 text-emerald-700';

  return (
    <div className={`fixed right-4 top-4 z-50 max-w-sm rounded-2xl border px-4 py-3 shadow-lg ${styles}`}>
      <p className="text-sm font-medium">{message}</p>
    </div>
  );
}
