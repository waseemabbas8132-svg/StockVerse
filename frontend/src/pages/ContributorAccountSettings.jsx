import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HelpCircle, X } from 'lucide-react';
import api from '../services/api';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import Toast from '../components/Toast';
import { COUNTRIES } from '../utils/countries';
import './ContributorDashboard.css';

const EXPERTISE_LEVELS = ['Beginner', 'Amateur', 'Semi-professional', 'Professional', 'Expert'];
const PAYOUT_METHODS = [
  { value: '', label: 'None selected' },
  { value: 'paypal', label: 'PayPal' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'skrill', label: 'Skrill' },
];
const CURRENCIES = ['USD', 'PKR', 'EUR', 'GBP'];

const EMPTY = {
  id: null, name: '', email: '', email_verified: false,
  display_name: '', level_of_expertise: '',
  mailing_address: '', mailing_address_line2: '', mailing_city: '', mailing_postal_code: '', mailing_country: '', mailing_province: '',
  residential_same_as_mailing: true,
  residential_address: '', residential_address_line2: '', residential_city: '', residential_postal_code: '', residential_country: '', residential_province: '',
  phone: '',
  payee_name: '', payout_method: '', payout_email: '', minimum_payout: 25, payout_currency: 'USD',
  license_image: true, license_video: true, license_image_data: true, license_video_data: true,
};

function Row({ label, help, value, action, children }) {
  return (
    <div className="grid grid-cols-1 gap-2 border-b border-slate-100 px-5 py-4 last:border-b-0 sm:grid-cols-[220px_1fr_auto] sm:items-center sm:gap-4">
      <p className="flex items-center gap-1.5 text-sm text-slate-500">
        {label}
        {help && <HelpCircle className="h-3.5 w-3.5 text-slate-300" title={help} />}
      </p>
      <div className="text-sm text-slate-900">{children ?? (value || <span className="text-slate-300">—</span>)}</div>
      {action && <div className="sm:text-right">{action}</div>}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="mb-8">
      <h2 className="mb-3 text-sm font-bold text-slate-900">{title}</h2>
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">{children}</div>
    </div>
  );
}

const inputClass = 'w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100';

export default function ContributorAccountSettings() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState(EMPTY);
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });

  const [emailModal, setEmailModal] = useState(false);
  const [emailForm, setEmailForm] = useState({ email: '', password: '' });
  const [passwordModal, setPasswordModal] = useState(false);
  const [passwordStep, setPasswordStep] = useState('otp'); // 'otp' | 'reset'
  const [otp, setOtp] = useState('');
  const [otpSentTo, setOtpSentTo] = useState('');
  const [passwordForm, setPasswordForm] = useState({ password: '', password_confirmation: '' });
  const [deleteModal, setDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletionInfo, setDeletionInfo] = useState(null);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/profile/settings');
      setSettings(data.user);
      setForm(data.user);
    } catch (error) {
      console.error('Failed to load account settings', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchSettings(); }, []);

  const set = (key) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [key]: value }));
  };

  const startEdit = () => { setForm(settings); setEditing(true); };
  const cancelEdit = () => { setForm(settings); setEditing(false); };

  const save = async () => {
    setSaving(true);
    try {
      const { data } = await api.put('/profile/settings', {
        display_name: form.display_name || null,
        level_of_expertise: form.level_of_expertise || null,
        mailing_address: form.mailing_address || null,
        mailing_address_line2: form.mailing_address_line2 || null,
        mailing_city: form.mailing_city || null,
        mailing_postal_code: form.mailing_postal_code || null,
        mailing_country: form.mailing_country || null,
        mailing_province: form.mailing_province || null,
        residential_same_as_mailing: !!form.residential_same_as_mailing,
        residential_address: form.residential_address || null,
        residential_address_line2: form.residential_address_line2 || null,
        residential_city: form.residential_city || null,
        residential_postal_code: form.residential_postal_code || null,
        residential_country: form.residential_country || null,
        residential_province: form.residential_province || null,
        phone: form.phone || null,
        payee_name: form.payee_name || null,
        payout_method: form.payout_method || null,
        payout_email: form.payout_email || null,
        minimum_payout: form.minimum_payout || 25,
        payout_currency: form.payout_currency || 'USD',
        license_image: !!form.license_image,
        license_video: !!form.license_video,
        license_image_data: !!form.license_image_data,
        license_video_data: !!form.license_video_data,
      });
      setSettings(data.user);
      setForm(data.user);
      setEditing(false);
      setToast({ visible: true, type: 'success', message: data.message });
    } catch (error) {
      setToast({ visible: true, type: 'error', message: error.response?.data?.message || 'Failed to save changes.' });
    } finally {
      setSaving(false);
    }
  };

  const submitEmail = async () => {
    setModalSubmitting(true);
    setModalError('');
    try {
      const { data } = await api.put('/profile/email', emailForm);
      setSettings(data.user);
      setForm(data.user);
      setEmailModal(false);
      setEmailForm({ email: '', password: '' });
      setToast({ visible: true, type: 'success', message: data.message });
    } catch (error) {
      setModalError(error.response?.data?.message || Object.values(error.response?.data?.errors || {})[0]?.[0] || 'Failed to update email.');
    } finally {
      setModalSubmitting(false);
    }
  };

  const openPasswordModal = async () => {
    setPasswordModal(true);
    setPasswordStep('otp');
    setOtp('');
    setPasswordForm({ password: '', password_confirmation: '' });
    setModalError('');
    setModalSubmitting(true);
    try {
      const { data } = await api.post('/profile/password/send-otp');
      setOtpSentTo(settings.email);
      setToast({ visible: true, type: 'success', message: data.message });
    } catch (error) {
      setModalError(error.response?.data?.message || 'Failed to send OTP.');
    } finally {
      setModalSubmitting(false);
    }
  };

  const resendOtp = async () => {
    setModalSubmitting(true);
    setModalError('');
    try {
      const { data } = await api.post('/profile/password/send-otp');
      setToast({ visible: true, type: 'success', message: data.message });
    } catch (error) {
      setModalError(error.response?.data?.message || 'Failed to resend OTP.');
    } finally {
      setModalSubmitting(false);
    }
  };

  const submitOtp = async () => {
    setModalSubmitting(true);
    setModalError('');
    try {
      await api.post('/profile/password/verify-otp', { otp });
      setPasswordStep('reset');
    } catch (error) {
      setModalError(error.response?.data?.message || 'Invalid OTP.');
    } finally {
      setModalSubmitting(false);
    }
  };

  const submitPassword = async () => {
    setModalSubmitting(true);
    setModalError('');
    try {
      const { data } = await api.put('/profile/password', passwordForm);
      setPasswordModal(false);
      setToast({ visible: true, type: 'success', message: data.message });
    } catch (error) {
      setModalError(error.response?.data?.message || Object.values(error.response?.data?.errors || {})[0]?.[0] || 'Failed to update password.');
    } finally {
      setModalSubmitting(false);
    }
  };

  const submitDelete = async () => {
    setModalSubmitting(true);
    setModalError('');
    try {
      const { data } = await api.delete('/profile', { data: { password: deletePassword } });
      setDeleteModal(false);
      setDeletionInfo(data);
      localStorage.removeItem('auth_user');
      localStorage.removeItem('auth_role');
      localStorage.removeItem('auth_token');
      delete api.defaults.headers.common.Authorization;
    } catch (error) {
      setModalError(error.response?.data?.message || Object.values(error.response?.data?.errors || {})[0]?.[0] || 'Failed to delete account.');
    } finally {
      setModalSubmitting(false);
    }
  };

  const active = editing ? form : settings;

  if (deletionInfo) {
    const deletionDate = new Date(deletionInfo.scheduled_deletion_at).toLocaleDateString(undefined, {
      year: 'numeric', month: 'long', day: 'numeric',
    });

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl ring-1 ring-slate-100">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50">
            <X className="h-6 w-6 text-rose-500" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">Account scheduled for deletion</h1>
          <p className="mt-3 text-sm text-slate-500">
            Your account will be <strong>permanently deleted on {deletionDate}</strong> (30 days from today).
          </p>
          <p className="mt-3 text-sm text-slate-500">
            Changed your mind? You can recover your account before then by emailing our admin team at{' '}
            <a href={`mailto:${deletionInfo.admin_contact_email}`} className="font-semibold text-blue-600 hover:text-blue-700">
              {deletionInfo.admin_contact_email}
            </a>.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="mt-6 w-full rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700"
          >
            Back to login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="contributor-dashboard">
      <div className="page-shell">
        <ContributorSidebar />

        <div className="main-content">
          <ContributorHeader />

          <main className="content-area">
            <div className="mb-6 flex items-center justify-between">
              <h1 className="text-2xl font-bold text-slate-900">Account settings</h1>
              {!editing && (
                <button
                  type="button"
                  onClick={startEdit}
                  disabled={loading}
                  className="rounded-full bg-rose-600 px-6 py-2 text-sm font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
                >
                  Edit
                </button>
              )}
            </div>

            <Section title="User details">
              <Row label="Email address" value={settings.email} action={<button type="button" onClick={() => setEmailModal(true)} className="text-sm font-semibold text-blue-600 hover:text-blue-700">Change email</button>} />
              <Row label="ID" value={settings.id} />
              <Row label="Display name">
                {editing ? <input className={inputClass} value={form.display_name || ''} onChange={set('display_name')} placeholder="e.g. yourname001" /> : (settings.display_name || <span className="text-slate-300">—</span>)}
              </Row>
              <Row
                label="Level of Expertise"
                help="This information will not be shown on your profile and has no effect on your status or royalties"
              >
                {editing ? (
                  <select className={inputClass} value={form.level_of_expertise || ''} onChange={set('level_of_expertise')}>
                    <option value="">Select a level</option>
                    {EXPERTISE_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
                  </select>
                ) : (settings.level_of_expertise || 'Select a level')}
              </Row>
            </Section>

            <Section title="Contact information">
              <Row label="Mailing Address">
                {editing ? <input className={inputClass} value={form.mailing_address || ''} onChange={set('mailing_address')} /> : settings.mailing_address}
              </Row>
              <Row label="Address line 2 (Apartment #, street #)">
                {editing ? <input className={inputClass} value={form.mailing_address_line2 || ''} onChange={set('mailing_address_line2')} /> : settings.mailing_address_line2}
              </Row>
              <Row label="City">
                {editing ? <input className={inputClass} value={form.mailing_city || ''} onChange={set('mailing_city')} /> : settings.mailing_city}
              </Row>
              <Row label="Postal/Zip code">
                {editing ? <input className={inputClass} value={form.mailing_postal_code || ''} onChange={set('mailing_postal_code')} /> : settings.mailing_postal_code}
              </Row>
              <Row label="Country">
                {editing ? (
                  <select className={inputClass} value={form.mailing_country || ''} onChange={set('mailing_country')}>
                    <option value="">Select a country</option>
                    {COUNTRIES.map((country) => <option key={country} value={country}>{country}</option>)}
                  </select>
                ) : settings.mailing_country}
              </Row>
              <Row label="Province">
                {editing ? <input className={inputClass} value={form.mailing_province || ''} onChange={set('mailing_province')} /> : settings.mailing_province}
              </Row>
              <Row label="Residential and mailing addresses are the same">
                {editing ? (
                  <select
                    className={inputClass}
                    value={form.residential_same_as_mailing ? 'yes' : 'no'}
                    onChange={(event) => setForm((current) => ({ ...current, residential_same_as_mailing: event.target.value === 'yes' }))}
                  >
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                ) : (settings.residential_same_as_mailing ? 'Yes' : 'No')}
              </Row>
              {!active.residential_same_as_mailing && (
                <>
                  <Row label="Residential address">
                    {editing ? <input className={inputClass} value={form.residential_address || ''} onChange={set('residential_address')} /> : settings.residential_address}
                  </Row>
                  <Row label="Address line 2 (Apartment #, street #)">
                    {editing ? <input className={inputClass} value={form.residential_address_line2 || ''} onChange={set('residential_address_line2')} /> : settings.residential_address_line2}
                  </Row>
                  <Row label="City">
                    {editing ? <input className={inputClass} value={form.residential_city || ''} onChange={set('residential_city')} /> : settings.residential_city}
                  </Row>
                  <Row label="Postal/Zip code">
                    {editing ? <input className={inputClass} value={form.residential_postal_code || ''} onChange={set('residential_postal_code')} /> : settings.residential_postal_code}
                  </Row>
                  <Row label="Country">
                    {editing ? (
                      <select className={inputClass} value={form.residential_country || ''} onChange={set('residential_country')}>
                        <option value="">Select a country</option>
                        {COUNTRIES.map((country) => <option key={country} value={country}>{country}</option>)}
                      </select>
                    ) : settings.residential_country}
                  </Row>
                  <Row label="Province">
                    {editing ? <input className={inputClass} value={form.residential_province || ''} onChange={set('residential_province')} /> : settings.residential_province}
                  </Row>
                </>
              )}
              <Row label="Phone">
                {editing ? <input className={inputClass} value={form.phone || ''} onChange={set('phone')} /> : settings.phone}
              </Row>
            </Section>

            <Section title="Update password">
              <Row label="Current password" value="••••••••••••" action={<button type="button" onClick={openPasswordModal} className="text-sm font-semibold text-blue-600 hover:text-blue-700">Change password</button>} />
            </Section>

            <Section title="Payout information">
              <Row label="Make payments to">
                {editing ? <input className={inputClass} value={form.payee_name || ''} onChange={set('payee_name')} /> : (settings.payee_name || settings.name)}
              </Row>
              <Row label="Payout method">
                {editing ? (
                  <select className={inputClass} value={form.payout_method || ''} onChange={set('payout_method')}>
                    {PAYOUT_METHODS.map((method) => <option key={method.value} value={method.value}>{method.label}</option>)}
                  </select>
                ) : (PAYOUT_METHODS.find((method) => method.value === settings.payout_method)?.label || 'None selected')}
              </Row>
              <Row label="Payout email">
                {editing ? <input className={inputClass} value={form.payout_email || ''} onChange={set('payout_email')} /> : (settings.payout_email || settings.email)}
              </Row>
              <Row label="Minimum payout" help="The minimum unpaid balance before a payout is issued">
                {editing ? (
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">$</span>
                    <input type="number" min="1" className={inputClass} value={form.minimum_payout ?? 25} onChange={set('minimum_payout')} />
                    <select className={inputClass} value={form.payout_currency || 'USD'} onChange={set('payout_currency')}>
                      {CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
                    </select>
                  </div>
                ) : (
                  <span>$ {settings.minimum_payout} <span className="ml-2 text-slate-400">{settings.payout_currency}</span></span>
                )}
              </Row>
            </Section>

            <Section title="Licensing options">
              {[
                ['license_image', 'Image licensing'],
                ['license_video', 'Video licensing'],
                ['license_image_data', 'Image data licensing'],
                ['license_video_data', 'Video data licensing'],
              ].map(([key, label]) => (
                <Row key={key} label={label} help="Allow this type of licensing for your content">
                  {editing ? (
                    <select
                      className={inputClass}
                      value={form[key] ? 'yes' : 'no'}
                      onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value === 'yes' }))}
                    >
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  ) : (settings[key] ? 'Yes' : 'No')}
                </Row>
              ))}
            </Section>

            <Section title="Delete account">
              <div className="px-5 py-4">
                <p className="text-sm text-slate-500">This will remove all of your personal data forever.</p>
                <button type="button" onClick={() => setDeleteModal(true)} className="mt-1 text-sm font-semibold text-blue-600 hover:text-blue-700">
                  Delete my account
                </button>
              </div>
            </Section>

            {editing && (
              <div className="sticky bottom-4 flex justify-end gap-3 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur">
                <button type="button" onClick={cancelEdit} disabled={saving} className="rounded-full border border-slate-200 px-6 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">
                  Cancel
                </button>
                <button type="button" onClick={save} disabled={saving} className="rounded-full bg-slate-900 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700 disabled:opacity-50">
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            )}
          </main>

          <ContributorFooter />
        </div>
      </div>

      {/* Change email modal */}
      {emailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70" onClick={() => !modalSubmitting && setEmailModal(false)} />
          <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Change email</h2>
              <button type="button" onClick={() => setEmailModal(false)} className="text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>
            </div>
            {modalError && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">{modalError}</p>}
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">New email address</label>
                <input type="email" className={inputClass} value={emailForm.email} onChange={(event) => setEmailForm((current) => ({ ...current, email: event.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Current password</label>
                <input type="password" className={inputClass} value={emailForm.password} onChange={(event) => setEmailForm((current) => ({ ...current, password: event.target.value }))} />
              </div>
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setEmailModal(false)} disabled={modalSubmitting} className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
              <button type="button" onClick={submitEmail} disabled={modalSubmitting || !emailForm.email || !emailForm.password} className="flex-1 rounded-full bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-50">
                {modalSubmitting ? 'Saving…' : 'Update email'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change password modal — step 1: verify identity via emailed OTP, step 2: set new password */}
      {passwordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70" onClick={() => !modalSubmitting && setPasswordModal(false)} />
          <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Change password</h2>
              <button type="button" onClick={() => setPasswordModal(false)} className="text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>
            </div>
            {modalError && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">{modalError}</p>}

            {passwordStep === 'otp' ? (
              <>
                <p className="mt-3 text-sm text-slate-500">
                  For your security, we've sent a 6-digit code to <strong>{otpSentTo || settings.email}</strong>. Enter it below to continue.
                </p>
                <div className="mt-4">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Verification code</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    className={`${inputClass} tracking-[0.3em]`}
                    value={otp}
                    onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                  />
                  <button type="button" onClick={resendOtp} disabled={modalSubmitting} className="mt-2 text-xs font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-50">
                    Resend code
                  </button>
                </div>
                <div className="mt-5 flex gap-2">
                  <button type="button" onClick={() => setPasswordModal(false)} disabled={modalSubmitting} className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                  <button type="button" onClick={submitOtp} disabled={modalSubmitting || otp.length !== 6} className="flex-1 rounded-full bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-50">
                    {modalSubmitting ? 'Verifying…' : 'Verify code'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="mt-4 space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">New password</label>
                    <input type="password" className={inputClass} value={passwordForm.password} onChange={(event) => setPasswordForm((current) => ({ ...current, password: event.target.value }))} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Confirm new password</label>
                    <input type="password" className={inputClass} value={passwordForm.password_confirmation} onChange={(event) => setPasswordForm((current) => ({ ...current, password_confirmation: event.target.value }))} />
                  </div>
                </div>
                <div className="mt-5 flex gap-2">
                  <button type="button" onClick={() => setPasswordModal(false)} disabled={modalSubmitting} className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                  <button type="button" onClick={submitPassword} disabled={modalSubmitting || !passwordForm.password} className="flex-1 rounded-full bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-50">
                    {modalSubmitting ? 'Saving…' : 'Update password'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Delete account modal */}
      {deleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70" onClick={() => !modalSubmitting && setDeleteModal(false)} />
          <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-900">Delete your account?</h2>
            <p className="mt-1.5 text-sm text-slate-500">This permanently removes your profile, uploads, and personal data. This can't be undone.</p>
            {modalError && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">{modalError}</p>}
            <div className="mt-4">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Confirm your password</label>
              <input type="password" className={inputClass} value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} />
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setDeleteModal(false)} disabled={modalSubmitting} className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
              <button type="button" onClick={submitDelete} disabled={modalSubmitting || !deletePassword} className="flex-1 rounded-full bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-500 disabled:opacity-50">
                {modalSubmitting ? 'Deleting…' : 'Delete account'}
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast
        type={toast.type}
        message={toast.message}
        visible={toast.visible}
        onClose={() => setToast((current) => ({ ...current, visible: false }))}
      />
    </div>
  );
}
