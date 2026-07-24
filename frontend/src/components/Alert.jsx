export default function Alert({ type = 'info', message }) {
  const color = type === 'error' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200';

  return (
    <div className={`rounded-2xl border p-4 text-sm ${color}`}>
      <p>{message}</p>
    </div>
  );
}
