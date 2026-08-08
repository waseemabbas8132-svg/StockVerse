import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Film, Image as ImageIcon, Music, Sparkles } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LandingHeader from '../components/landing/LandingHeader';
import LandingFooter from '../components/landing/LandingFooter';
import Toast from '../components/Toast';
import { purchaseAndRedirect } from '../utils/purchase';

const ROLE_REDIRECT = {
  customer: '/customer/dashboard',
  contributor: '/contributor/dashboard',
  admin: '/admin/dashboard',
};

const BILLING_TABS = ['Yearly', 'Monthly', 'No contract'];

const COMPARISON_ROWS = [
  { section: 'Licensing' },
  { label: 'Number of team members', packs: '1', subscriptions: '1', teams: '2-20', enterprise: '20+' },
  { label: 'Standard License', packs: 'check', subscriptions: 'check', teams: 'check', enterprise: 'check' },
  { label: 'Enhanced License', packs: 'check', subscriptions: 'Add-on available', teams: 'Add-on available', enterprise: 'check' },
  { section: 'GenAI' },
  { label: 'AI generated content', packs: 'Add-on available', subscriptions: 'Included in select plans', teams: 'Add-on available', enterprise: 'Add-on available' },
  { label: 'AI review on every upload', packs: 'check', subscriptions: 'check', teams: 'check', enterprise: 'check' },
  { section: 'Additional Features' },
  { label: 'Image editing tools', packs: '', subscriptions: 'check', teams: 'check', enterprise: 'check' },
  { label: 'Priority support', packs: '', subscriptions: '', teams: 'check', enterprise: 'check' },
  { label: 'API access', packs: '', subscriptions: '', teams: 'Add-on available', enterprise: 'check' },
];

const FAQ_ITEMS = [
  {
    q: 'What is the difference between Standard and Enhanced Licenses?',
    a: 'A Standard License covers most creative and digital uses — social media, websites, apps, and print up to 500,000 copies. An Enhanced License adds coverage for unlimited print runs, merchandise for resale, and use in templates/products you sell to others.',
  },
  {
    q: 'How do nexora subscription plans work?',
    a: 'A subscription gives you a set number of downloads (or unlimited, on the Unlimited plans) every billing period. Unused downloads on the Yearly plans do not roll over; the pool refreshes each month of your term.',
  },
  {
    q: 'What is the difference between an Individual and a Team or Enterprise account?',
    a: 'Individual plans are for a single seat. Team and Enterprise plans add 2 or more seats under one billing account, centralized content management, and admin controls — reach out and our team will help set that up.',
  },
  {
    q: 'Should I purchase a subscription plan or an on-demand pack?',
    a: 'If you download regularly, a subscription works out cheaper per download. If you only need a handful of images for a one-off project, an on-demand pack has no recurring commitment.',
  },
  {
    q: 'Do on-demand or monthly downloads expire?',
    a: 'On-demand pack downloads must be used within 1 year of purchase. Monthly subscription downloads reset at the start of each new billing cycle and do not carry over.',
  },
  {
    q: 'Can I cancel my plan?',
    a: 'Yes — you can cancel anytime from your account settings. Yearly plans are billed annually up front; cancelling stops the next renewal but does not refund the current term.',
  },
];

function formatMoney(value) {
  const num = Number(value) || 0;
  return num % 1 === 0 ? num.toLocaleString() : num.toFixed(2);
}

/** Groups plans that share a tier_group into one entry `{ key, planType, isFeatured, tiers: [plan,...] }`; standalone plans (no tier_group) become a single-tier entry of their own. */
function groupPlans(plans) {
  const groups = new Map();
  plans.forEach((plan) => {
    const key = plan.tier_group ? `group:${plan.tier_group}` : `single:${plan.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(plan);
  });
  return Array.from(groups.values()).map((tiers) => {
    const sorted = [...tiers].sort((a, b) => a.price - b.price);
    return {
      key: sorted[0].tier_group || `plan-${sorted[0].id}`,
      planType: sorted[0].plan_type,
      isFeatured: sorted.some((plan) => plan.is_featured),
      tiers: sorted,
    };
  });
}

function TierButtons({ tiers, activeIndex, onSelect }) {
  if (tiers.length < 2) return null;
  return (
    <div className="mb-3">
      <p className="mb-1.5 text-xs text-slate-500">Downloads per month</p>
      <div className="inline-flex flex-wrap gap-1.5">
        {tiers.map((plan, index) => (
          <button
            key={plan.id}
            type="button"
            onClick={() => onSelect(index)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              index === activeIndex
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {plan.tier_label || plan.image_limit || plan.download_limit || plan.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function PlanCard({ group, billingTab, onChoose, purchasingPlanId }) {
  const [tierIndex, setTierIndex] = useState(0);
  const plan = group.tiers[Math.min(tierIndex, group.tiers.length - 1)];
  const yearly = billingTab !== 'Monthly';
  const yearlyTotal = plan.price * 12;
  const isPurchasing = purchasingPlanId === plan.id;
  const disabled = purchasingPlanId != null && !isPurchasing;

  return (
    <div
      className={`relative flex flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 transition ${
        group.isFeatured ? 'ring-2 ring-rose-400' : 'ring-slate-200'
      }`}
    >
      {group.isFeatured && (
        <span className="absolute -top-3 left-6 rounded-full bg-fuchsia-100 px-3 py-1 text-xs font-bold text-fuchsia-900">
          Best Value
        </span>
      )}
      {group.planType === 'on_demand' && (
        <span className="absolute -top-3 left-6 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
          No contract
        </span>
      )}

      {group.isFeatured && (
        <div className="mb-2 flex gap-2 self-end text-slate-400">
          <ImageIcon className="h-4 w-4" />
          <Film className="h-4 w-4" />
          <Music className="h-4 w-4" />
          <Sparkles className="h-4 w-4" />
        </div>
      )}

      <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
      <p className="mt-1 text-sm text-slate-500">
        {plan.image_limit == null && plan.video_limit == null
          ? 'For unlimited downloads across images and AI generations.'
          : `For projects needing ${plan.image_limit ?? plan.video_limit} downloads a month.`}
      </p>

      <ul className="mt-4 space-y-2">
        {(plan.features || []).map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-sm text-slate-700">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {feature}
          </li>
        ))}
        <li className="flex items-start gap-2 text-sm text-slate-700">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {plan.license} license
        </li>
        <li className="flex items-start gap-2 text-sm text-slate-700">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> Single seat
        </li>
      </ul>

      <div className="mt-5">
        <TierButtons tiers={group.tiers} activeIndex={tierIndex} onSelect={setTierIndex} />

        <p className="text-3xl font-black tracking-tight text-slate-900">
          US${formatMoney(plan.price)}<span className="text-base font-medium text-slate-400">/month</span>
        </p>
        {group.planType === 'subscription' && (
          <p className="text-xs text-slate-400">
            {yearly ? `Billed yearly at US$${formatMoney(yearlyTotal)}` : 'Billed monthly'}
          </p>
        )}

        <button
          type="button"
          onClick={() => onChoose(plan)}
          disabled={disabled || isPurchasing}
          className={`mt-4 w-full rounded-full px-4 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
            group.isFeatured
              ? 'bg-slate-900 text-white hover:bg-slate-700'
              : 'border-2 border-slate-900 text-slate-900 hover:bg-slate-50'
          }`}
        >
          {isPurchasing ? 'Redirecting to payment…' : group.planType === 'on_demand' ? 'Buy now' : group.isFeatured ? 'Subscribe & Save' : 'Subscribe'}
        </button>
        <p className="mt-2 text-[11px] text-slate-400">
          <a href="#" className="underline">Terms and conditions</a> apply.
        </p>
      </div>
    </div>
  );
}

function FaqItem({ item }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-slate-200 py-4">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between text-left text-sm font-semibold text-slate-900"
      >
        {item.q}
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <p className="mt-2 text-sm text-slate-600">{item.a}</p>}
    </div>
  );
}

export default function PricingPage() {
  const navigate = useNavigate();
  const { role } = useAuth();
  const dashboardPath = role && ROLE_REDIRECT[role];

  const [plans, setPlans] = useState([]);
  const [currency, setCurrency] = useState('USD');
  const [loading, setLoading] = useState(true);
  const [billingTab, setBillingTab] = useState('Yearly');
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });
  const [purchasingPlanId, setPurchasingPlanId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await api.get('/public/plans');
        if (!cancelled) {
          setPlans((response.data.plans || []).filter((plan) => plan.active));
          setCurrency(response.data.currency || 'USD');
        }
      } catch (error) {
        console.error('Failed to load plans', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const subscriptionGroups = useMemo(
    () => groupPlans(plans.filter((plan) => plan.plan_type !== 'on_demand')),
    [plans]
  );
  const packGroups = useMemo(
    () => groupPlans(plans.filter((plan) => plan.plan_type === 'on_demand')),
    [plans]
  );

  const choosePlan = async (plan) => {
    if (purchasingPlanId) return;

    // Not signed in (or signed in as a non-customer role) — remember the
    // chosen plan so Login.jsx can resume straight into Stripe once
    // they've actually got a customer session. Same pending_checkout
    // mechanism PhotoDetailPage's "Continue with purchase" uses, just
    // without an imageId since no image is involved here.
    if (role !== 'customer') {
      localStorage.setItem('pending_checkout', JSON.stringify({ planId: plan.id }));
      navigate('/register');
      return;
    }

    setPurchasingPlanId(plan.id);
    try {
      await purchaseAndRedirect({ planId: plan.id, navigate });
    } catch (error) {
      setToast({ visible: true, type: 'error', message: error.response?.data?.message || 'Could not start the payment. Please try again.' });
      setPurchasingPlanId(null);
    }
  };

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900">
      <LandingHeader dashboardPath={dashboardPath} role={role} />

      <section className="bg-[#fdf3e7] px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-6xl text-center">
          <h1 className="text-3xl font-bold text-slate-900 sm:text-4xl">Unlock your perfect image plan</h1>

          <div className="mt-6 inline-flex rounded-full border border-slate-300 bg-white p-1">
            {BILLING_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setBillingTab(tab)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                  billingTab === tab ? 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-96 animate-pulse rounded-2xl bg-white/70" />)}
            </div>
          ) : subscriptionGroups.length === 0 ? (
            <p className="mt-10 text-sm text-slate-400">No plans have been published yet — check back soon.</p>
          ) : (
            <div className="mt-10 grid grid-cols-1 gap-6 text-left md:grid-cols-3">
              {subscriptionGroups.map((group) => (
                <PlanCard key={group.key} group={group} billingTab={billingTab} onChoose={choosePlan} purchasingPlanId={purchasingPlanId} />
              ))}
            </div>
          )}

          <p className="mt-6 text-xs text-slate-400">Prices shown in US Dollars. Taxes may apply.</p>
        </div>

        <div className="mx-auto mt-10 max-w-6xl rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200 sm:flex sm:items-center sm:justify-between sm:gap-8">
          <div className="sm:max-w-xs">
            <h2 className="text-lg font-bold text-slate-900">Teams and Enterprise</h2>
            <p className="mt-1 text-sm text-slate-500">
              Empower your entire team with advanced controls and personalized support.
            </p>
            <a
              href="mailto:admin@gmail.com?subject=Teams%20and%20Enterprise%20inquiry"
              className="mt-4 inline-block rounded-full border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50"
            >
              Talk to us
            </a>
          </div>
          <div className="mt-6 grid flex-1 grid-cols-1 gap-x-8 gap-y-2 text-sm text-slate-600 sm:mt-0 sm:grid-cols-2">
            {[
              'Comprehensive licensing options',
              'Add or remove members at any time',
              'Added members can license, download and use content',
              'Ability to store content on company DAM',
              'Human review of every upload',
              'Private team libraries',
              'Expert support and onboarding',
              'Access to content research and unwatermarked previews',
            ].map((line) => (
              <p key={line} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> {line}
              </p>
            ))}
          </div>
        </div>
      </section>

      {/* Packs */}
      <section className="bg-slate-950 px-4 py-16 text-white sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-10 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-md">
            <h2 className="text-2xl font-bold sm:text-3xl">Need images on your terms?</h2>
            <p className="mt-2 text-slate-300">Buy image packs for one-off projects and flexible usage — no commitment.</p>
          </div>

          {packGroups.length > 0 ? (
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-slate-900 shadow-xl">
              {packGroups.map((group) => (
                <PlanCard key={group.key} group={group} billingTab="No contract" onChoose={choosePlan} purchasingPlanId={purchasingPlanId} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400">No on-demand packs published yet.</p>
          )}
        </div>
      </section>

      {/* Comparison table */}
      <section className="bg-[#fdf9f4] px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <h2 className="mb-6 text-2xl font-bold text-slate-900">Flexible plans that meet your needs</h2>
          <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="p-4 text-left font-semibold text-slate-500"> </th>
                  {['Packs', 'Subscriptions', 'Teams', 'Enterprise'].map((col) => (
                    <th key={col} className="p-4 text-left">
                      <p className="font-bold text-slate-900">{col}</p>
                      <button type="button" onClick={() => (col === 'Teams' || col === 'Enterprise' ? (window.location.href = 'mailto:admin@gmail.com') : navigate(dashboardPath || '/register'))} className="mt-1 text-xs font-semibold text-blue-600 hover:underline">
                        {col === 'Teams' || col === 'Enterprise' ? 'Talk to us' : 'Get started'}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row, index) => row.section ? (
                  <tr key={`section-${index}`} className="bg-slate-50">
                    <td colSpan={5} className="px-4 py-2 text-xs font-bold uppercase tracking-wide text-slate-500">{row.section}</td>
                  </tr>
                ) : (
                  <tr key={row.label} className="border-b border-slate-100 last:border-0">
                    <td className="p-4 text-slate-600">{row.label}</td>
                    {['packs', 'subscriptions', 'teams', 'enterprise'].map((col) => (
                      <td key={col} className="p-4 text-slate-600">
                        {row[col] === 'check' ? <Check className="h-4 w-4 text-emerald-600" /> : row[col] || <span className="text-slate-300">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 className="mb-4 mt-14 text-2xl font-bold text-slate-900">Frequently asked questions</h2>
          <div className="rounded-2xl bg-white px-6 shadow-sm ring-1 ring-slate-200">
            {FAQ_ITEMS.map((item) => <FaqItem key={item.q} item={item} />)}
          </div>
        </div>
      </section>

      <LandingFooter />

      <Toast
        type={toast.type}
        message={toast.message}
        visible={toast.visible}
        onClose={() => setToast((current) => ({ ...current, visible: false }))}
      />
    </div>
  );
}
