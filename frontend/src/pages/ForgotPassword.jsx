import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from './AuthLayout';
import LoadingButton from '../components/LoadingButton';
import Alert from '../components/Alert';
import { useAuth } from '../context/AuthContext';

export default function ForgotPassword() {
  const navigate = useNavigate();
  const { forgotPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await forgotPassword({ email });
      setSuccess(response.data.message);
      navigate('/verify-otp', { state: { email } });
    } catch (err) {
      const data = err.response?.data;
      setError(data?.message || (data?.errors ? Object.values(data.errors).flat().join(' ') : 'Unable to send OTP.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Forgot password" subtitle="Reset your password with email OTP">
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && <Alert type="error" message={error} />}
        {success && <Alert type="success" message={success} />}

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">Email address</label>
          <input id="email" name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 text-sm shadow-sm focus:border-sky-500 focus:outline-none" placeholder="you@example.com" />
        </div>

        <LoadingButton loading={loading}>Send OTP</LoadingButton>

        <p className="text-sm text-slate-500">After sending the OTP, check your inbox and enter the code to reset your password.</p>

        <p className="text-sm text-slate-600">
          Remembered your password? <Link to="/login" className="font-medium text-sky-600 hover:text-sky-700">Log in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
