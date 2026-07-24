import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from './AuthLayout';
import LoadingButton from '../components/LoadingButton';
import Alert from '../components/Alert';
import { useAuth } from '../context/AuthContext';

export default function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '', password_confirmation: '', role: 'customer' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const normalizeError = (err) => {
    const data = err.response?.data;
    if (!data) {
      return 'Registration failed. Please check your input.';
    }
    if (typeof data.message === 'string') {
      return data.message;
    }
    if (data.errors) {
      return Object.values(data.errors).flat().join(' ');
    }
    return 'Registration failed. Please check your input.';
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      await register(form);
      setSuccess('Verification email sent successfully. Please verify your email before logging in.');
      setTimeout(() => navigate('/check-email'), 1200);
    } catch (err) {
      setError(normalizeError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Create account" subtitle="Join as customer or contributor">
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && <Alert type="error" message={error} />}
        {success && <Alert type="success" message={success} />}

        <div>
          <label htmlFor="name" className="block text-sm font-medium text-slate-700">Full Name</label>
          <input id="name" name="name" type="text" required value={form.name} onChange={handleChange} className="mt-2 w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 text-sm shadow-sm focus:border-sky-500 focus:outline-none" placeholder="John Doe" />
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">Email</label>
          <input id="email" name="email" type="email" required value={form.email} onChange={handleChange} className="mt-2 w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 text-sm shadow-sm focus:border-sky-500 focus:outline-none" placeholder="you@example.com" />
        </div>

        <div>
          <label htmlFor="role" className="block text-sm font-medium text-slate-700">Role</label>
          <select id="role" name="role" value={form.role} onChange={handleChange} className="mt-2 w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 text-sm shadow-sm focus:border-sky-500 focus:outline-none">
            <option value="customer">Purchaser</option>
            <option value="contributor">Seller</option>
          </select>
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-slate-700">Password</label>
          <div className="mt-2 relative">
            <input id="password" name="password" type={showPassword ? 'text' : 'password'} required value={form.password} onChange={handleChange} className="w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 pr-12 text-sm shadow-sm focus:border-sky-500 focus:outline-none" placeholder="Choose a strong password" />
            <button type="button" onClick={() => setShowPassword((prev) => !prev)} className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">{showPassword ? 'Hide' : 'Show'}</button>
          </div>
        </div>

        <div>
          <label htmlFor="password_confirmation" className="block text-sm font-medium text-slate-700">Confirm Password</label>
          <input id="password_confirmation" name="password_confirmation" type={showPassword ? 'text' : 'password'} required value={form.password_confirmation} onChange={handleChange} className="mt-2 w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 text-sm shadow-sm focus:border-sky-500 focus:outline-none" placeholder="Confirm your password" />
        </div>

        <div className="text-sm text-slate-600">
          <span>Already have an account? </span>
          <Link to="/login" className="font-medium text-sky-600 hover:text-sky-700">Log in</Link>
        </div>

        <LoadingButton loading={loading}>Register</LoadingButton>
      </form>
    </AuthLayout>
  );
}
