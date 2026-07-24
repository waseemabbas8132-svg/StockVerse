import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HelpCircle } from 'lucide-react';
import api from '../services/api';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import Toast from '../components/Toast';

const EMPTY = {
  tax_us_person: null, tax_entity_type: '',
  mailing_address: '', mailing_address_line2: '', mailing_city: '', mailing_postal_code: '', mailing_country: '', mailing_province: '',
  residential_same_as_mailing: true,
  residential_address: '', residential_address_line2: '', residential_city: '', residential_postal_code: '', residential_country: '', residential_province: '',
  phone: '',
};

function Field({ label, help, required, children }) {
  return (
    <div className="grid grid-cols-1 gap-2 border-b border-slate-100 px-5 py-4 last:border-b-0 sm:grid-cols-[260px_1fr] sm:items-center sm:gap-4">
      <p className="flex items-center gap-1.5 text-sm text-slate-600">
        {label}
        {required && <span className="text-rose-500">*</span>}
        {help && <HelpCircle className="h-3.5 w-3.5 shrink-0 text-slate-300" title={help} />}
      </p>
      <div className="max-w-md">{children}</div>
    </div>
  );
}

const selectClass = 'w-full max-w-xs rounded-full border border-slate-200 px-3.5 py-1.5 text-sm outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100';
const disabledSelectClass = 'w-full max-w-xs rounded-full border border-slate-200 bg-slate-100 px-3.5 py-1.5 text-sm text-slate-400';
const disabledInputClass = 'w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-1.5 text-sm text-slate-400';

export default function ContributorTaxCenter() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(EMPTY);
  const [draft, setDraft] = useState({ tax_us_person: null, tax_entity_type: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showTaxForm, setShowTaxForm] = useState(false);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/profile/settings');
      const next = { ...EMPTY, ...data.user };
      setProfile(next);
      setDraft({ tax_us_person: next.tax_us_person, tax_entity_type: next.tax_entity_type });
      // No tax form on file yet — go straight to the submission flow.
      setShowTaxForm(next.tax_us_person === null || !next.tax_entity_type);
    } catch (error) {
      console.error('Failed to load tax profile', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProfile(); }, []);

  const startNewTaxForm = () => {
    setDraft({ tax_us_person: profile.tax_us_person, tax_entity_type: profile.tax_entity_type });
    setShowTaxForm(true);
  };

  const submitTaxForm = async () => {
    if (draft.tax_us_person === null || !draft.tax_entity_type) return;

    setSaving(true);
    try {
      const { data } = await api.put('/profile/tax-profile', {
        tax_us_person: !!draft.tax_us_person,
        tax_entity_type: draft.tax_entity_type,
      });
      const next = { ...profile, ...data.user };
      setProfile(next);
      setDraft({ tax_us_person: next.tax_us_person, tax_entity_type: next.tax_entity_type });
      setShowTaxForm(false);
      setToast({ visible: true, type: 'success', message: data.message });
    } catch (error) {
      setToast({ visible: true, type: 'error', message: error.response?.data?.message || 'Failed to submit tax form.' });
    } finally {
      setSaving(false);
    }
  };

  const canSubmit = draft.tax_us_person !== null && !!draft.tax_entity_type;

  return (
    <div className="contributor-dashboard">
      <div className="page-shell">
        <ContributorSidebar />

        <div className="main-content">
          <ContributorHeader />

          <main className="content-area">
            <h1 className="text-2xl font-bold text-slate-900">Tax center</h1>

            {loading ? (
              <div className="mt-6 space-y-4">
                {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-32 animate-pulse rounded-2xl bg-slate-100" />)}
              </div>
            ) : (
              <>
                {showTaxForm ? (
                  <div className="mb-8 mt-4">
                    <p className="text-sm text-slate-600">
                      Before we can pay you, nexora needs to have your correct tax form on file.
                    </p>
                    <p className="mt-2 text-sm text-slate-600">
                      While we can't give you tax or legal advice, we've created the following questions to help you choose the best tax form and make your own decision about how to comply with applicable U.S. tax laws. If you still have questions after reviewing the information we've provided, please contact your legal and/or tax advisor.
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-700">
                      Please answer the following questions to help us determine which tax form is appropriate for your situation:
                    </p>

                    <div className="mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm">
                      <Field label="For U.S. tax purposes, are you a U.S. person?" required help="A U.S. person includes a U.S. citizen, resident, or entity.">
                        <select
                          className={selectClass}
                          value={draft.tax_us_person === null ? '' : draft.tax_us_person ? 'yes' : 'no'}
                          onChange={(event) => setDraft((current) => ({ ...current, tax_us_person: event.target.value === '' ? null : event.target.value === 'yes' }))}
                        >
                          <option value="">Select</option>
                          <option value="yes">Yes</option>
                          <option value="no">No</option>
                        </select>
                      </Field>
                      <Field label="Are you contributing to nexora as an individual or as a business?" required>
                        <select
                          className={selectClass}
                          value={draft.tax_entity_type || ''}
                          onChange={(event) => setDraft((current) => ({ ...current, tax_entity_type: event.target.value }))}
                        >
                          <option value="">Select</option>
                          <option value="individual">Individual</option>
                          <option value="business">Business</option>
                        </select>
                      </Field>
                    </div>

                    <div className="mt-4 flex justify-end gap-3">
                      {profile.tax_us_person !== null && (
                        <button type="button" onClick={() => setShowTaxForm(false)} disabled={saving} className="text-sm font-semibold text-slate-500 hover:text-slate-700">
                          Cancel
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={submitTaxForm}
                        disabled={saving || !canSubmit}
                        className="rounded-full bg-rose-600 px-6 py-2 text-sm font-bold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {saving ? 'Submitting…' : 'Submit'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mb-8 mt-6">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-900">Your tax profile</h2>
                      <button type="button" onClick={startNewTaxForm} className="text-sm font-semibold text-blue-600 hover:text-blue-700">
                        Submit a new tax form
                      </button>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                      <Field label="For U.S. tax purposes, are you a U.S. person?" help="A U.S. person includes a U.S. citizen, resident, or entity.">
                        <select disabled className={disabledSelectClass} value={profile.tax_us_person ? 'yes' : 'no'}>
                          <option value="yes">Yes</option>
                          <option value="no">No</option>
                        </select>
                      </Field>
                      <Field label="Are you contributing to nexora as an individual or as a business?">
                        <select disabled className={disabledSelectClass} value={profile.tax_entity_type}>
                          <option value="individual">Individual</option>
                          <option value="business">Business</option>
                        </select>
                      </Field>
                    </div>
                  </div>
                )}

                <div className="mb-8">
                  <h2 className="mb-3 text-sm font-bold text-slate-900">Your address</h2>
                  <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <Field label="Mailing Address" help="Pulled from your account settings">
                      <input disabled className={disabledInputClass} value={profile.mailing_address || ''} readOnly />
                      <p className="mt-1.5 text-xs text-slate-400">
                        The address used on your nexora account, or you can{' '}
                        <button type="button" onClick={() => navigate('/contributor/settings')} className="font-medium text-blue-600 hover:text-blue-700">
                          change the address on your account settings
                        </button>.
                      </p>
                    </Field>
                    <Field label="Address line 2 (Apartment #, street #)">
                      <input disabled className={disabledInputClass} value={profile.mailing_address_line2 || ''} readOnly />
                    </Field>
                    <Field label="City">
                      <input disabled className={disabledInputClass} value={profile.mailing_city || ''} readOnly />
                    </Field>
                    <Field label="Postal/Zip code">
                      <input disabled className={disabledInputClass} value={profile.mailing_postal_code || ''} readOnly />
                    </Field>
                    <Field label="Country">
                      <input disabled className={disabledInputClass} value={profile.mailing_country || ''} readOnly />
                    </Field>
                    <Field label="Province">
                      <input disabled className={disabledInputClass} value={profile.mailing_province || ''} readOnly />
                    </Field>

                    {!profile.residential_same_as_mailing && (
                      <>
                        <Field label="Residential address" help="Pulled from your account settings">
                          <input disabled className={disabledInputClass} value={profile.residential_address || ''} readOnly />
                        </Field>
                        <Field label="Address line 2 (Apartment #, street #)">
                          <input disabled className={disabledInputClass} value={profile.residential_address_line2 || ''} readOnly />
                        </Field>
                        <Field label="City">
                          <input disabled className={disabledInputClass} value={profile.residential_city || ''} readOnly />
                        </Field>
                        <Field label="Postal/Zip code">
                          <input disabled className={disabledInputClass} value={profile.residential_postal_code || ''} readOnly />
                        </Field>
                        <Field label="Country">
                          <input disabled className={disabledInputClass} value={profile.residential_country || ''} readOnly />
                        </Field>
                        <Field label="Province">
                          <input disabled className={disabledInputClass} value={profile.residential_province || ''} readOnly />
                        </Field>
                      </>
                    )}

                    <Field label="Phone">
                      <input disabled className={disabledInputClass} value={profile.phone || ''} readOnly />
                    </Field>
                  </div>
                </div>

                <h2 className="mb-3 text-sm font-bold text-slate-900">Help</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <p className="border-b border-slate-100 pb-2.5 text-sm font-bold text-slate-900">Questions?</p>
                    <ul className="mt-2.5 space-y-2 text-sm text-slate-400">
                      <li>W-8 Frequently Asked Questions</li>
                      <li>1042-S Frequently Asked Questions</li>
                      <li>W-9 Frequently Asked Questions</li>
                      <li>How do I know if my submitted tax form was reviewed?</li>
                    </ul>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <p className="border-b border-slate-100 pb-2.5 text-sm font-bold text-slate-900">Download other tax forms</p>
                    <ul className="mt-2.5 space-y-2 text-sm text-slate-400">
                      <li>W-8 BENE Form · Instructions</li>
                      <li>W-8 ECI Form · Instructions</li>
                      <li>W-8 IMY Form · Instructions</li>
                      <li>W-8 EXP Form · Instructions</li>
                    </ul>
                  </div>
                </div>
              </>
            )}
          </main>

          <ContributorFooter />
        </div>
      </div>

      <Toast
        type={toast.type}
        message={toast.message}
        visible={toast.visible}
        onClose={() => setToast((current) => ({ ...current, visible: false }))}
      />
    </div>
  );
}
