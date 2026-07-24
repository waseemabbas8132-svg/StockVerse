import { Link } from 'react-router-dom';
import { useState } from 'react';
import AuthLayout from './AuthLayout';
import LoadingButton from '../components/LoadingButton';
import Toast from '../components/Toast';
import { useAuth } from '../context/AuthContext';

export default function CheckEmail() {
  const { resendVerificationEmail } = useAuth();
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });

  const handleResend = async () => {
    setLoading(true);
    try {
      const response = await resendVerificationEmail();
      setToast({ visible: true, message: response.data?.message || 'Verification email sent.', type: 'success' });
    } catch (error) {
      setToast({ visible: true, message: error.response?.data?.message || 'Unable to resend verification email.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Check your email" subtitle="We have sent you a secure verification link.">
      <Toast {...toast} onClose={() => setToast((prev) => ({ ...prev, visible: false }))} />
      <div className="space-y-6 rounded-3xl border border-slate-200 bg-white/80 p-8 shadow-xl shadow-slate-200/70 backdrop-blur">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-sky-100 text-3xl">✉️</div>
          <h3 className="text-xl font-semibold text-slate-900">We have sent a verification link to your email address.</h3>
          <p className="text-sm leading-6 text-slate-600">Open your inbox and follow the link to activate your account. If you do not see it, please check your spam or promotion folder.</p>
        </div>

        <div className="space-y-3">
          <LoadingButton loading={loading} onClick={handleResend} className="w-full">Resend Verification Email</LoadingButton>
          <Link to="/login" className="flex w-full items-center justify-center rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50">
            Back to Login
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
