import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from './AuthLayout';
import LoadingButton from '../components/LoadingButton';
import Alert from '../components/Alert';
import { useAuth } from '../context/AuthContext';
import { purchaseAndRedirect } from '../utils/purchase';

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await login(form);

      // A guest who picked a plan on a Photo Detail page (or the public
      // Pricing page) before signing in gets sent straight to Stripe for
      // that purchase instead of the generic dashboard — see
      // PhotoDetailPage.jsx's handlePurchase() / PricingPage.jsx's
      // choosePlan(). imageId is absent for a plan bought with no specific
      // image involved (PricingPage.jsx).
      const pending = response.data?.role === 'customer' ? localStorage.getItem('pending_checkout') : null;
      if (pending) {
        localStorage.removeItem('pending_checkout');
        const { imageId, planId } = JSON.parse(pending);
        try {
          await purchaseAndRedirect({ uploadId: imageId, planId, navigate });
        } catch (purchaseErr) {
          // Order creation failed post-login — fall back to the manual
          // checkout page instead of stranding them with no way forward.
          console.error('Auto-purchase after login failed', purchaseErr);
          navigate(imageId ? `/customer/checkout/${imageId}/${planId}` : '/pricing');
        }
        return;
      }

      if (response.data?.redirect) {
        navigate(response.data.redirect);
      }
    } catch (err) {
      const message = err.response?.data?.message || 'Login failed. Please try again.';
      setError(message);
      if (message === 'Please verify your email before logging in.') {
        navigate('/check-email');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Login to your account">
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && <Alert type="error" message={error} />}
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            value={form.email}
            onChange={handleChange}
            className="mt-2 w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 text-sm shadow-sm focus:border-sky-500 focus:outline-none"
            placeholder="you@example.com"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-slate-700">
            Password
          </label>
          <div className="mt-2 relative">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              required
              value={form.password}
              onChange={handleChange}
              className="w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 pr-12 text-sm shadow-sm focus:border-sky-500 focus:outline-none"
              placeholder="Enter your password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500"
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-sm text-slate-600">
          <Link to="/forgot-password" className="font-medium text-sky-600 hover:text-sky-700">
            Forgot Password?
          </Link>
          <Link to="/register" className="font-medium text-slate-900 hover:text-slate-700">
            Create account
          </Link>
        </div>

        <LoadingButton loading={loading}>Sign in</LoadingButton>
      </form>
    </AuthLayout>
  );
}
