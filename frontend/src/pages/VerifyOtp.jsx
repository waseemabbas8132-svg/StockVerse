import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from './AuthLayout';
import LoadingButton from '../components/LoadingButton';
import Alert from '../components/Alert';
import { useAuth } from '../context/AuthContext';
import useCountdown from '../hooks/useCountdown';

export default function VerifyOtp() {
  const navigate = useNavigate();
  const location = useLocation();
  const { email: initialEmail } = location.state || {};
  const { verifyOtp, resendOtp } = useAuth();
  const [email, setEmail] = useState(initialEmail || '');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [countdownKey, setCountdownKey] = useState(Date.now());
  const { remaining, formatted } = useCountdown(120);

  useEffect(() => {
    if (!email) {
      navigate('/forgot-password');
    }
  }, [email, navigate]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      await verifyOtp({ email, otp });
      setSuccess('OTP verified. Redirecting to reset password.');
      setTimeout(() => navigate('/reset-password', { state: { email } }), 1200);
    } catch (err) {
      setError(err.response?.data?.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResendLoading(true);
    setError('');
    setSuccess('');

    try {
      await resendOtp({ email });
      setSuccess('A new OTP has been sent to your email.');
      setCountdownKey(Date.now());
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to resend OTP.');
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <AuthLayout title="Verify OTP" subtitle="Enter the 6-digit code sent to your email">
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && <Alert type="error" message={error} />}
        {success && <Alert type="success" message={success} />}

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">Email address</label>
          <input id="email" name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 text-sm shadow-sm focus:border-sky-500 focus:outline-none" />
        </div>

        <div>
          <label htmlFor="otp" className="block text-sm font-medium text-slate-700">OTP code</label>
          <input id="otp" name="otp" type="text" required maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} className="mt-2 w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 text-sm shadow-sm focus:border-sky-500 focus:outline-none" placeholder="000000" />
        </div>

        <div className="flex items-center justify-between text-sm text-slate-600">
          <span>Expires in {formatted}</span>
          <button type="button" disabled={resendLoading || remaining > 0} onClick={handleResend} className="text-sky-600 hover:text-sky-700 disabled:text-slate-400">
            Resend OTP
          </button>
        </div>

        <LoadingButton loading={loading}>Verify OTP</LoadingButton>
      </form>
    </AuthLayout>
  );
}
