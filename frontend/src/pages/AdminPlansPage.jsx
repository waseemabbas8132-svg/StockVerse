import { useCallback, useEffect, useState } from 'react';
import { Check, Coins, Gift, Layers, Pencil, Plus, Power, ShoppingBag, Trash2, UploadCloud, X } from 'lucide-react';
import api from '../services/api';
import AdminLayout from '../components/admin/AdminLayout';

const EMPTY_FORM = { name: '', price: '', download_limit: '', image_limit: '', video_limit: '', license: 'Standard', plan_type: 'subscription', tier_group: '', tier_label: '', features: '', is_featured: false };

function toForm(plan) {
  return {
    name: plan.name,
    price: String(plan.price),
    download_limit: plan.download_limit == null ? '' : String(plan.download_limit),
    image_limit: plan.image_limit == null ? '' : String(plan.image_limit),
    video_limit: plan.video_limit == null ? '' : String(plan.video_limit),
    license: plan.license,
    plan_type: plan.plan_type || 'subscription',
    tier_group: plan.tier_group || '',
    tier_label: plan.tier_label || '',
    features: (plan.features || []).join('\n'),
    is_featured: Boolean(plan.is_featured),
  };
}

/** Admin console: add, edit, retire, or delete the subscription/download plans customers choose at checkout. */
export default function AdminPlansPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [editing, setEditing] = useState(null); // plan being edited, or 'new'
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [limits, setLimits] = useState({
    free_image_limit: '', free_video_limit: '', contributor_earning_per_download: '',
    contributor_daily_upload_limit: '', contributor_weekly_upload_limit: '',
    portfolio_page_size: '',
  });
  const [limitsLoading, setLimitsLoading] = useState(true);
  const [limitsSaving, setLimitsSaving] = useState(false);

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get('/admin/plans');
      setItems(response.data.items || []);
    } catch (error) {
      console.error('Failed to load plans', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchLimits = useCallback(async () => {
    setLimitsLoading(true);
    try {
      const response = await api.get('/admin/settings');
      setLimits({
        free_image_limit: String(response.data.free_image_limit),
        free_video_limit: String(response.data.free_video_limit),
        contributor_earning_per_download: String(response.data.contributor_earning_per_download),
        contributor_daily_upload_limit: String(response.data.contributor_daily_upload_limit),
        contributor_weekly_upload_limit: String(response.data.contributor_weekly_upload_limit),
        portfolio_page_size: String(response.data.portfolio_page_size),
      });
    } catch (error) {
      console.error('Failed to load free-trial limits', error);
    } finally {
      setLimitsLoading(false);
    }
  }, []);

  useEffect(() => { fetchPlans(); }, [fetchPlans]);
  useEffect(() => { fetchLimits(); }, [fetchLimits]);

  const saveLimits = async () => {
    setLimitsSaving(true);
    try {
      const { data } = await api.put('/admin/settings', {
        free_image_limit: Number(limits.free_image_limit),
        free_video_limit: Number(limits.free_video_limit),
        contributor_earning_per_download: Number(limits.contributor_earning_per_download),
        contributor_daily_upload_limit: Number(limits.contributor_daily_upload_limit),
        contributor_weekly_upload_limit: Number(limits.contributor_weekly_upload_limit),
        portfolio_page_size: Number(limits.portfolio_page_size),
      });
      setBanner({ type: 'success', text: data.message });
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Failed to save limits.' });
    } finally {
      setLimitsSaving(false);
    }
  };

  const openCreate = () => { setEditing('new'); setForm(EMPTY_FORM); };
  const openEdit = (plan) => { setEditing(plan); setForm(toForm(plan)); };

  const submit = async () => {
    if (!form.name.trim() || !form.price) return;
    setSubmitting(true);
    const payload = {
      name: form.name.trim(),
      price: Number(form.price),
      download_limit: form.download_limit === '' ? null : Number(form.download_limit),
      image_limit: form.image_limit === '' ? null : Number(form.image_limit),
      video_limit: form.video_limit === '' ? null : Number(form.video_limit),
      license: form.license.trim() || 'Standard',
      plan_type: form.plan_type,
      tier_group: form.tier_group.trim() || null,
      tier_label: form.tier_label.trim() || null,
      features: form.features.split('\n').map((line) => line.trim()).filter(Boolean),
      is_featured: form.is_featured,
    };
    try {
      const { data } = editing === 'new'
        ? await api.post('/admin/plans', payload)
        : await api.put(`/admin/plans/${editing.id}`, payload);
      setBanner({ type: 'success', text: data.message });
      setEditing(null);
      await fetchPlans();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Save failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const toggle = async (plan) => {
    try {
      const { data } = await api.post(`/admin/plans/${plan.id}/toggle`);
      setBanner({ type: 'success', text: data.message });
      await fetchPlans();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Action failed.' });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      const { data } = await api.delete(`/admin/plans/${deleteTarget.id}`);
      setBanner({ type: 'success', text: data.message });
      setDeleteTarget(null);
      await fetchPlans();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Delete failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminLayout
      title="Subscription Plans"
      subtitle={`${items.length} plan${items.length === 1 ? '' : 's'} · shown to customers at checkout`}
      actions={(
        <button
          type="button"
          onClick={openCreate}
          className="flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" /> New Plan
        </button>
      )}
    >
      <div className="mx-auto max-w-6xl">
        {banner && (
          <div className={`mt-4 rounded-xl px-4 py-3 text-sm font-medium ${banner.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
            {banner.text}
            <button type="button" className="float-right font-bold" onClick={() => setBanner(null)}>×</button>
          </div>
        )}

        {/* Free trial limits */}
        <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Gift className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Free Trial Limits</h2>
              <p className="text-xs text-slate-400">How many free downloads a brand-new customer gets before they must buy a plan.</p>
            </div>
          </div>
          {limitsLoading ? (
            <div className="mt-4 h-10 animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Free images</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={limits.free_image_limit}
                  onChange={(event) => setLimits((current) => ({ ...current, free_image_limit: event.target.value }))}
                  className="w-28 rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Free videos</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={limits.free_video_limit}
                  onChange={(event) => setLimits((current) => ({ ...current, free_video_limit: event.target.value }))}
                  className="w-28 rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <button
                type="button"
                onClick={saveLimits}
                disabled={limitsSaving || limits.free_image_limit === '' || limits.free_video_limit === ''}
                className="rounded-full bg-emerald-600 px-5 py-2 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {limitsSaving ? 'Saving…' : 'Save Limits'}
              </button>
            </div>
          )}
        </div>

        {/* Contributor earnings */}
        <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Coins className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Contributor Earnings</h2>
              <p className="text-xs text-slate-400">Flat amount a contributor earns each time one of their images or videos is downloaded from a paid plan.</p>
            </div>
          </div>
          {limitsLoading ? (
            <div className="mt-4 h-10 animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Earning per download (Rs.)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={limits.contributor_earning_per_download}
                  onChange={(event) => setLimits((current) => ({ ...current, contributor_earning_per_download: event.target.value }))}
                  className="w-32 rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <button
                type="button"
                onClick={saveLimits}
                disabled={limitsSaving || limits.contributor_earning_per_download === ''}
                className="rounded-full bg-amber-600 px-5 py-2 text-sm font-bold text-white transition hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {limitsSaving ? 'Saving…' : 'Save Earning Rate'}
              </button>
            </div>
          )}
        </div>

        {/* Contributor upload limits */}
        <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <UploadCloud className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Contributor Upload Limits</h2>
              <p className="text-xs text-slate-400">Site-wide cap on how much a contributor can upload per day and per week. Override for an individual contributor from their profile page.</p>
            </div>
          </div>
          {limitsLoading ? (
            <div className="mt-4 h-10 animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Daily limit</label>
                <input
                  type="number"
                  min="1"
                  value={limits.contributor_daily_upload_limit}
                  onChange={(event) => setLimits((current) => ({ ...current, contributor_daily_upload_limit: event.target.value }))}
                  className="w-28 rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Weekly limit</label>
                <input
                  type="number"
                  min="1"
                  value={limits.contributor_weekly_upload_limit}
                  onChange={(event) => setLimits((current) => ({ ...current, contributor_weekly_upload_limit: event.target.value }))}
                  className="w-28 rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Portfolio page size</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={limits.portfolio_page_size}
                  onChange={(event) => setLimits((current) => ({ ...current, portfolio_page_size: event.target.value }))}
                  className="w-28 rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <button
                type="button"
                onClick={saveLimits}
                disabled={limitsSaving || limits.contributor_daily_upload_limit === '' || limits.contributor_weekly_upload_limit === '' || limits.portfolio_page_size === ''}
                className="rounded-full bg-blue-600 px-5 py-2 text-sm font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {limitsSaving ? 'Saving…' : 'Save Upload Limits'}
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-72 animate-pulse rounded-2xl bg-white ring-1 ring-slate-100" />)}
          </div>
        ) : items.length === 0 ? (
          <div className="mt-16 text-center">
            <Layers className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm text-slate-400">No plans yet. Create one to let customers check out.</p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {items.map((plan) => (
              <div
                key={plan.id}
                className={`relative flex flex-col rounded-2xl bg-white p-5 shadow-sm ring-1 transition ${
                  plan.active ? 'ring-slate-200' : 'opacity-60 ring-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{plan.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-400">{plan.license} license</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ring-1 ring-inset ${
                    plan.active ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-500 ring-slate-200'
                  }`}>
                    {plan.active ? 'Enabled' : 'Disabled'}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className={`inline-flex w-fit items-center rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ring-1 ring-inset ${
                    plan.plan_type === 'on_demand' ? 'bg-violet-50 text-violet-700 ring-violet-200' : 'bg-blue-50 text-blue-700 ring-blue-200'
                  }`}>
                    {plan.plan_type === 'on_demand' ? 'On-Demand Pack' : 'Subscription'}
                  </span>
                  {plan.tier_group && (
                    <span className="inline-flex w-fit items-center rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase text-slate-500 ring-1 ring-inset ring-slate-200">
                      Tier: {plan.tier_group}
                    </span>
                  )}
                  {plan.is_featured && (
                    <span className="inline-flex w-fit items-center rounded-full bg-fuchsia-50 px-2.5 py-1 text-[10px] font-bold uppercase text-fuchsia-700 ring-1 ring-inset ring-fuchsia-200">
                      Best Value
                    </span>
                  )}
                </div>

                <p className="mt-4 text-3xl font-extrabold text-slate-900">
                  Rs. {plan.price.toLocaleString()}
                </p>
                <p className="text-xs text-slate-400">
                  {plan.image_limit == null ? 'Unlimited images' : `${plan.image_limit} image${plan.image_limit === 1 ? '' : 's'}`}
                  {' · '}
                  {plan.video_limit == null ? 'Unlimited videos' : `${plan.video_limit} video${plan.video_limit === 1 ? '' : 's'}`}
                </p>

                <ul className="mt-4 flex-1 space-y-1.5">
                  {(plan.features || []).map((feature) => (
                    <li key={feature} className="flex items-start gap-1.5 text-xs text-slate-600">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> {feature}
                    </li>
                  ))}
                </ul>

                <p className="mt-4 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <ShoppingBag className="h-3.5 w-3.5" /> {plan.orders_count} order{plan.orders_count === 1 ? '' : 's'} placed
                </p>

                <div className="mt-4 flex gap-1.5 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => openEdit(plan)}
                    className="flex flex-1 items-center justify-center gap-1 rounded-full border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => toggle(plan)}
                    className={`flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-2 text-xs font-semibold transition ${
                      plan.active ? 'bg-amber-50 text-amber-700 hover:bg-amber-100' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" /> {plan.active ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(plan)}
                    className="flex items-center justify-center rounded-full border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                    aria-label={`Delete ${plan.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / edit modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => !submitting && setEditing(null)} />
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">{editing === 'new' ? 'New Plan' : `Edit ${editing.name}`}</h2>
              <button type="button" onClick={() => setEditing(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Name</label>
                <input
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="e.g. Premium"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Plan Type</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, plan_type: 'subscription' }))}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      form.plan_type === 'subscription'
                        ? 'border-blue-300 bg-blue-50 text-blue-700 ring-2 ring-blue-100'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Subscription
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, plan_type: 'on_demand' }))}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      form.plan_type === 'on_demand'
                        ? 'border-violet-300 bg-violet-50 text-violet-700 ring-2 ring-violet-100'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    On-Demand Pack
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  On-demand packs are shown as a no-commitment, one-time option on the customer's plan picker — same checkout, just labelled differently.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Price (Rs.)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.price}
                    onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))}
                    placeholder="1500"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Re-download limit</label>
                  <input
                    type="number"
                    min="1"
                    value={form.download_limit}
                    onChange={(event) => setForm((current) => ({ ...current, download_limit: event.target.value }))}
                    placeholder="Blank = unlimited"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3">
                <p className="mb-2 text-xs font-semibold text-slate-700">Included in this plan (sitewide download pool)</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-500">Images</label>
                    <input
                      type="number"
                      min="0"
                      value={form.image_limit}
                      onChange={(event) => setForm((current) => ({ ...current, image_limit: event.target.value }))}
                      placeholder="Blank = unlimited"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-500">Videos</label>
                    <input
                      type="number"
                      min="0"
                      value={form.video_limit}
                      onChange={(event) => setForm((current) => ({ ...current, video_limit: event.target.value }))}
                      placeholder="Blank = unlimited"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  How many different images/videos a customer can download anywhere on the marketplace after buying this plan — added on top of any plan they already have.
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3">
                <p className="mb-2 text-xs font-semibold text-slate-700">Tier group (optional)</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-500">Group key</label>
                    <input
                      value={form.tier_group}
                      onChange={(event) => setForm((current) => ({ ...current, tier_group: event.target.value }))}
                      placeholder="e.g. image_downloads"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-500">Tier button label</label>
                    <input
                      value={form.tier_label}
                      onChange={(event) => setForm((current) => ({ ...current, tier_label: event.target.value }))}
                      placeholder="e.g. 10"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  Plans sharing the same group key render as ONE card with a tier-selector on the public pricing page (/pricing) instead of separate cards — leave blank for a standalone plan like "Unlimited Plus".
                </p>
              </div>

              <label className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.is_featured}
                  onChange={(event) => setForm((current) => ({ ...current, is_featured: event.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Mark as "Best Value" on the public pricing page
              </label>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">License</label>
                <input
                  value={form.license}
                  onChange={(event) => setForm((current) => ({ ...current, license: event.target.value }))}
                  placeholder="Standard / Extended"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Features (one per line)</label>
                <textarea
                  value={form.features}
                  onChange={(event) => setForm((current) => ({ ...current, features: event.target.value }))}
                  rows={4}
                  placeholder={'Commercial use\nFull resolution\nEmail support'}
                  className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                disabled={submitting}
                className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={submitting || !form.name.trim() || !form.price}
                className="flex-1 rounded-full bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Saving…' : editing === 'new' ? 'Create Plan' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => !submitting && setDeleteTarget(null)} />
          <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <h2 className="text-lg font-bold text-slate-900">Delete "{deleteTarget.name}"?</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              This can't be undone. If this plan has any existing orders, deletion will be blocked — disable it instead.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={submitting}
                className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={submitting}
                className="flex-1 rounded-full bg-rose-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
              >
                {submitting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
