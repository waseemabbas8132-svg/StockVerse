import { useEffect, useRef, useState } from 'react';
import { ExternalLink, HelpCircle, User as UserIcon } from 'lucide-react';
import api from '../services/api';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import Toast from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { COUNTRIES } from '../utils/countries';

// lucide-react ships no brand/logo icons — small inline glyphs instead of a
// dedicated icon-pack dependency for four uses.
const FacebookGlyph = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M22 12.06C22 6.51 17.52 2 12 2S2 6.51 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.51 1.49-3.9 3.77-3.9 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.44 2.91h-2.34V22c4.78-.76 8.44-4.92 8.44-9.94z" /></svg>
);
const InstagramGlyph = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="3.6" /><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" /></svg>
);
const LinkedInGlyph = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 110-4.12 2.06 2.06 0 010 4.12zM7.11 20.45H3.56V9h3.55v11.45z" /></svg>
);
const XGlyph = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24H16.2l-5.21-6.82-5.96 6.82H1.71l7.73-8.84L1.3 2.25h7.36l4.71 6.23 4.87-6.23zm-1.16 17.4h1.83L7.02 4.13H5.06l12.02 15.52z" /></svg>
);

const CONTRIBUTOR_TYPES = ['Photographer', 'Videographer', 'Illustrator', '3D Artist', 'Vector Artist', 'Music Producer'];
const STYLES = ['Minimal', 'Vintage', 'Modern', 'Candid', 'Cinematic', 'Documentary', 'Abstract', 'Editorial'];
const SUBJECTS = ['Nature', 'Business', 'People', 'Technology', 'Food', 'Travel', 'Architecture', 'Animals'];

const EMPTY = {
  display_name: '', portfolio_slug: '', website: '', tagline: '', public_location: '',
  contributor_type: '', styles: '', subjects: '', equipment: '', biography: '',
  social_facebook: '', social_instagram: '', social_linkedin: '', social_twitter: '',
  avatar_url: null,
};

function Field({ label, help, children }) {
  return (
    <div className="grid grid-cols-1 gap-2 border-b border-slate-100 px-5 py-4 last:border-b-0 sm:grid-cols-[180px_1fr] sm:items-start sm:gap-4">
      <p className="flex items-center gap-1.5 pt-2 text-sm text-slate-500">
        {label}
        {help && <HelpCircle className="h-3.5 w-3.5 text-slate-300" title={help} />}
      </p>
      <div>{children}</div>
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

const inputClass = 'w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100';
const prefixInputClass = 'min-w-0 flex-1 rounded-r-lg border border-l-0 border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100';
const prefixClass = 'flex items-center rounded-l-lg border border-r-0 border-slate-200 bg-slate-50 px-3 text-xs text-slate-400';

export default function ContributorPublicProfile() {
  const { updateUser } = useAuth();
  const fileInputRef = useRef(null);
  const [profile, setProfile] = useState(EMPTY);
  const [saved, setSaved] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/profile/settings');
      const next = { ...EMPTY, ...data.user };
      setProfile(next);
      setSaved(next);
    } catch (error) {
      console.error('Failed to load public profile', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProfile(); }, []);

  const set = (key) => (event) => {
    setProfile((current) => ({ ...current, [key]: event.target.value }));
  };

  const cancel = () => setProfile(saved);

  const save = async () => {
    setSaving(true);
    try {
      const { data } = await api.put('/profile/public-profile', {
        display_name: profile.display_name || null,
        portfolio_slug: profile.portfolio_slug || null,
        website: profile.website || null,
        tagline: profile.tagline || null,
        public_location: profile.public_location || null,
        contributor_type: profile.contributor_type || null,
        styles: profile.styles || null,
        subjects: profile.subjects || null,
        equipment: profile.equipment || null,
        biography: profile.biography || null,
        social_facebook: profile.social_facebook || null,
        social_instagram: profile.social_instagram || null,
        social_linkedin: profile.social_linkedin || null,
        social_twitter: profile.social_twitter || null,
      });
      const next = { ...EMPTY, ...data.user };
      setProfile(next);
      setSaved(next);
      setToast({ visible: true, type: 'success', message: data.message });
    } catch (error) {
      setToast({ visible: true, type: 'error', message: error.response?.data?.message || Object.values(error.response?.data?.errors || {})[0]?.[0] || 'Failed to save profile.' });
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('avatar', file);
      const { data } = await api.post('/profile/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setProfile((current) => ({ ...current, avatar_url: data.avatar_url }));
      setSaved((current) => ({ ...current, avatar_url: data.avatar_url }));
      updateUser({ avatar_url: data.avatar_url });
      setToast({ visible: true, type: 'success', message: data.message });
    } catch (error) {
      setToast({ visible: true, type: 'error', message: error.response?.data?.message || 'Failed to upload profile picture.' });
    } finally {
      setUploadingAvatar(false);
      event.target.value = '';
    }
  };

  const portfolioUrl = `${window.location.origin}/g/${profile.portfolio_slug || ''}`;

  return (
    <div className="contributor-dashboard">
      <div className="page-shell">
        <ContributorSidebar />

        <div className="main-content">
          <ContributorHeader />

          <main className="content-area">
            <div className="mb-6 flex items-center justify-between">
              <h1 className="text-2xl font-bold text-slate-900">Public profile</h1>
              <div className="flex items-center gap-4">
                <button type="button" onClick={cancel} disabled={saving || loading} className="text-sm font-semibold text-slate-500 hover:text-slate-700">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={save}
                  disabled={saving || loading}
                  className="rounded-full bg-rose-600 px-6 py-2 text-sm font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>

            {loading ? (
              <div className="space-y-4">
                {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-40 animate-pulse rounded-2xl bg-slate-100" />)}
              </div>
            ) : (
              <>
                <Section title="Basic information">
                  <Field label="Profile Picture">
                    <div className="flex items-center gap-3">
                      <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-slate-400">
                        {profile.avatar_url ? (
                          <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <UserIcon className="h-6 w-6" />
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingAvatar}
                        className="text-sm font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-50"
                      >
                        {uploadingAvatar ? 'Uploading…' : 'Upload'}
                      </button>
                      <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handleAvatarChange} />
                    </div>
                  </Field>

                  <Field label="Display name">
                    <input className={inputClass} value={profile.display_name || ''} onChange={set('display_name')} placeholder="e.g. yourname001" />
                  </Field>

                  <Field label="Portfolio URL" help="The public link to your storefront on nexora">
                    <div className="flex">
                      <span className={prefixClass}>{window.location.origin}/g/</span>
                      <input className={prefixInputClass} value={profile.portfolio_slug || ''} onChange={set('portfolio_slug')} placeholder="yourname001" />
                      <a
                        href={profile.portfolio_slug ? portfolioUrl : undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`ml-2 flex items-center rounded-lg border border-slate-200 px-2.5 text-slate-400 transition ${profile.portfolio_slug ? 'hover:bg-slate-50 hover:text-slate-700' : 'pointer-events-none opacity-40'}`}
                        aria-label="Open portfolio"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    </div>
                  </Field>

                  <Field label="Website">
                    <div className="flex">
                      <span className={prefixClass}>https://</span>
                      <input className={prefixInputClass} value={profile.website || ''} onChange={set('website')} placeholder="yoursite.com" />
                    </div>
                  </Field>

                  <Field label="Tagline">
                    <textarea
                      rows={2}
                      maxLength={150}
                      className={`${inputClass} resize-none`}
                      value={profile.tagline || ''}
                      onChange={set('tagline')}
                    />
                    <p className="mt-1 text-right text-xs text-slate-400">{(profile.tagline || '').length}/150</p>
                  </Field>

                  <Field label="Location">
                    <select className={inputClass} value={profile.public_location || ''} onChange={set('public_location')}>
                      <option value="">Select a Location</option>
                      {COUNTRIES.map((country) => <option key={country} value={country}>{country}</option>)}
                    </select>
                  </Field>
                </Section>

                <Section title="About">
                  <Field label="Contributor Type">
                    <select className={inputClass} value={profile.contributor_type || ''} onChange={set('contributor_type')}>
                      <option value="">Select</option>
                      {CONTRIBUTOR_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                    </select>
                  </Field>

                  <Field label="Styles" help="Styles that best describe your work">
                    <select className={inputClass} value={profile.styles || ''} onChange={set('styles')}>
                      <option value="">Select</option>
                      {STYLES.map((style) => <option key={style} value={style}>{style}</option>)}
                    </select>
                  </Field>

                  <Field label="Subjects" help="Subjects you shoot or create most often">
                    <select className={inputClass} value={profile.subjects || ''} onChange={set('subjects')}>
                      <option value="">Select</option>
                      {SUBJECTS.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
                    </select>
                  </Field>

                  <Field label="Equipment" help="Camera, lenses, or software you use">
                    <input className={inputClass} value={profile.equipment || ''} onChange={set('equipment')} />
                  </Field>

                  <Field label="Biography">
                    <textarea
                      rows={4}
                      maxLength={2000}
                      className={`${inputClass} resize-none`}
                      value={profile.biography || ''}
                      onChange={set('biography')}
                    />
                    <p className="mt-1 text-right text-xs text-slate-400">{(profile.biography || '').length}/2000</p>
                  </Field>
                </Section>

                <div className="mb-8">
                  <h2 className="mb-3 text-sm font-bold text-slate-900">Social Media</h2>
                  <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                    {[
                      { key: 'social_facebook', label: 'Facebook', icon: FacebookGlyph, prefix: 'facebook.com/' },
                      { key: 'social_instagram', label: 'Instagram', icon: InstagramGlyph, prefix: 'instagram.com/' },
                      { key: 'social_linkedin', label: 'Linkedin', icon: LinkedInGlyph, prefix: 'linkedin.com/in/' },
                      { key: 'social_twitter', label: 'Twitter', icon: XGlyph, prefix: 'twitter.com/' },
                    ].map(({ key, label, icon: Icon, prefix }) => (
                      <div key={key} className="grid grid-cols-1 gap-2 border-b border-slate-100 px-5 py-4 last:border-b-0 sm:grid-cols-[180px_1fr] sm:items-center sm:gap-4">
                        <p className="flex items-center gap-2 text-sm text-slate-700">
                          <Icon className="h-4 w-4 text-slate-500" />
                          {label}
                        </p>
                        <div className="flex">
                          <span className={prefixClass}>{prefix}</span>
                          <input className={prefixInputClass} value={profile[key] || ''} onChange={set(key)} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mb-8">
                  <h2 className="mb-3 text-sm font-bold text-slate-900">My public collections</h2>
                  <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
                    <p className="font-semibold text-slate-700">You haven't made any of your collections public.</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Go to the Collections page to create and manage all your collections.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end gap-4">
                  <button type="button" onClick={cancel} disabled={saving} className="text-sm font-semibold text-slate-500 hover:text-slate-700">
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={save}
                    disabled={saving}
                    className="rounded-full bg-rose-600 px-6 py-2 text-sm font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
                  >
                    {saving ? 'Saving…' : 'Save'}
                  </button>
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
