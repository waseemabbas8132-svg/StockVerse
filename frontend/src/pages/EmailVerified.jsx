import { Link, useSearchParams } from 'react-router-dom';
import AuthLayout from './AuthLayout';

export default function EmailVerified() {
  const [searchParams] = useSearchParams();
  const verified = searchParams.get('verified') === '1';

  return (
    <AuthLayout title="Email verified" subtitle="Your account is now active.">
      <div className="space-y-6 rounded-3xl border border-slate-200 bg-white/80 p-8 text-center shadow-xl shadow-slate-200/70 backdrop-blur">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl">✓</div>
        <div className="space-y-2">
          <h3 className="text-xl font-semibold text-slate-900">Email Verified Successfully</h3>
          <p className="text-sm leading-6 text-slate-600">{verified ? 'Your account has been activated. You can now sign in and continue.' : 'This page was opened without a verification result. Please return to login and sign in.'}</p>
        </div>
        <Link to="/login" className="inline-flex w-full items-center justify-center rounded-2xl bg-sky-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-700">
          Continue to Login
        </Link>
      </div>
    </AuthLayout>
  );
}
