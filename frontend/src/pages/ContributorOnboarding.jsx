import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Image as ImageIcon, MapPin, User as UserIcon, Video } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { COUNTRIES } from '../utils/countries';

const EXPERTISE_LEVELS = ['Beginner', 'Amateur', 'Semi-professional', 'Professional', 'Expert'];

const EMPTY = {
  display_name: '', level_of_expertise: '',
  mailing_address: '', mailing_city: '', mailing_postal_code: '', mailing_country: '', mailing_province: '',
  phone: '',
  license_image: true, license_video: true, license_image_data: true, license_video_data: true,
};

const inputClass = 'w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-rose-300 focus:ring-4 focus:ring-rose-100';
const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-600';

function SectionHeader({ icon: Icon, title, subtitle }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
    </div>
  );
}

export default function ContributorOnboarding() {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [key]: value }));
  };

  const finish = async (payload) => {
    setSubmitting(true);
    setError('');
    try {
      const { data } = await api.post('/profile/onboarding', payload);
      updateUser({ profile_onboarded: true, name: data.user?.display_name || user?.name });
      navigate('/contributor/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong. Please try again.');
      setSubmitting(false);
    }
  };

  const handleSkip = () => finish({});

  const handleSubmit = (event) => {
    event.preventDefault();
    finish({
      display_name: form.display_name || null,
      level_of_expertise: form.level_of_expertise || null,
      mailing_address: form.mailing_address || null,
      mailing_city: form.mailing_city || null,
      mailing_postal_code: form.mailing_postal_code || null,
      mailing_country: form.mailing_country || null,
      mailing_province: form.mailing_province || null,
      phone: form.phone || null,
      license_image: !!form.license_image,
      license_video: !!form.license_video,
      license_image_data: !!form.license_image_data,
      license_video_data: !!form.license_video_data,
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 sm:py-14">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 text-center">
          <span className="text-xl font-black tracking-tight text-slate-900">
            nexora<span className="text-rose-500">.</span>
          </span>
          <h1 className="mt-3 text-2xl font-black tracking-tight text-slate-900">Welcome aboard, {user?.name?.split(' ')[0] || 'there'}</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            A few quick details help buyers trust your work and get your payouts right. Takes under a minute — or skip it and fill it in later from Account Settings.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-100 sm:p-8">
          {error && (
            <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-600 ring-1 ring-inset ring-rose-100">
              {error}
            </div>
          )}

          {/* User details */}
          <div>
            <SectionHeader icon={UserIcon} title="User details" subtitle="How you'll appear to customers on the marketplace" />
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Display name</label>
                <input className={inputClass} value={form.display_name} onChange={set('display_name')} placeholder="e.g. yourname001" />
              </div>
              <div>
                <label className={labelClass}>Level of expertise</label>
                <select className={inputClass} value={form.level_of_expertise} onChange={set('level_of_expertise')}>
                  <option value="">Select a level</option>
                  {EXPERTISE_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100" />

          {/* Contact information */}
          <div>
            <SectionHeader icon={MapPin} title="Contact information" subtitle="Used for payout verification, kept private" />
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelClass}>Mailing address</label>
                <input className={inputClass} value={form.mailing_address} onChange={set('mailing_address')} />
              </div>
              <div>
                <label className={labelClass}>City</label>
                <input className={inputClass} value={form.mailing_city} onChange={set('mailing_city')} />
              </div>
              <div>
                <label className={labelClass}>Postal/Zip code</label>
                <input className={inputClass} value={form.mailing_postal_code} onChange={set('mailing_postal_code')} />
              </div>
              <div>
                <label className={labelClass}>Country</label>
                <select className={inputClass} value={form.mailing_country} onChange={set('mailing_country')}>
                  <option value="">Select a country</option>
                  {COUNTRIES.map((country) => <option key={country} value={country}>{country}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>Province</label>
                <input className={inputClass} value={form.mailing_province} onChange={set('mailing_province')} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Phone</label>
                <input className={inputClass} value={form.phone} onChange={set('phone')} />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100" />

          {/* Licensing options */}
          <div>
            <SectionHeader icon={ImageIcon} title="Licensing options" subtitle="Choose what buyers can license from you — change anytime later" />
            <div className="grid gap-2.5 sm:grid-cols-2">
              {[
                ['license_image', 'Image licensing', ImageIcon],
                ['license_video', 'Video licensing', Video],
                ['license_image_data', 'Image data licensing', ImageIcon],
                ['license_video_data', 'Video data licensing', Video],
              ].map(([key, label, Icon]) => (
                <label
                  key={key}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                    form[key] ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4" />
                    {label}
                  </span>
                  <input type="checkbox" className="h-4 w-4 accent-rose-500" checked={!!form[key]} onChange={set(key)} />
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={handleSkip}
              disabled={submitting}
              className="rounded-full border border-slate-200 px-6 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Skip for now
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center justify-center gap-2 rounded-full bg-slate-900 px-6 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-slate-700 disabled:opacity-50"
            >
              {submitting ? 'Saving…' : 'Continue to dashboard'}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
