import { useState } from 'react';
import { Check, ChevronDown, Copy } from 'lucide-react';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import { useAuth } from '../context/AuthContext';
import './ContributorDashboard.css';

// lucide-react ships no brand/logo icons (removed upstream) — small inline
// glyphs instead of pulling in a dedicated icon-pack dependency for three uses.
const FacebookGlyph = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M22 12.06C22 6.51 17.52 2 12 2S2 6.51 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.51 1.49-3.9 3.77-3.9 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.44 2.91h-2.34V22c4.78-.76 8.44-4.92 8.44-9.94z" /></svg>
);
const XGlyph = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24H16.2l-5.21-6.82-5.96 6.82H1.71l7.73-8.84L1.3 2.25h7.36l4.71 6.23 4.87-6.23zm-1.16 17.4h1.83L7.02 4.13H5.06l12.02 15.52z" /></svg>
);
const LinkedInGlyph = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 110-4.12 2.06 2.06 0 010 4.12zM7.11 20.45H3.56V9h3.55v11.45z" /></svg>
);

function ShareIcons({ url }) {
  const encoded = encodeURIComponent(url);
  return (
    <div className="mt-3 flex items-center gap-3 text-slate-400">
      <a href={`https://www.facebook.com/sharer/sharer.php?u=${encoded}`} target="_blank" rel="noopener noreferrer" aria-label="Share on Facebook" className="transition hover:text-blue-600">
        <FacebookGlyph className="h-4 w-4" />
      </a>
      <a href={`https://twitter.com/intent/tweet?url=${encoded}`} target="_blank" rel="noopener noreferrer" aria-label="Share on X" className="transition hover:text-slate-900">
        <XGlyph className="h-4 w-4" />
      </a>
      <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${encoded}`} target="_blank" rel="noopener noreferrer" aria-label="Share on LinkedIn" className="transition hover:text-blue-700">
        <LinkedInGlyph className="h-4 w-4" />
      </a>
    </div>
  );
}

function CopyField({ value, dark }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable (non-HTTPS/older browser) — nothing to fall back to safely.
    }
  };

  return (
    <div className={`flex items-stretch overflow-hidden rounded-lg border ${dark ? 'border-white/20 bg-white/10' : 'border-slate-200 bg-white'}`}>
      <input
        readOnly
        value={value}
        onFocus={(event) => event.target.select()}
        className={`min-w-0 flex-1 truncate bg-transparent px-3.5 py-2.5 text-sm outline-none ${dark ? 'text-white placeholder:text-white/50' : 'text-slate-700'}`}
      />
      <button
        type="button"
        onClick={copy}
        className={`flex shrink-0 items-center gap-1.5 border-l px-4 text-xs font-bold uppercase tracking-wide transition ${
          dark ? 'border-white/20 text-white hover:bg-white/10' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
        }`}
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

function SummaryCard({ title, rows }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
        <span className="text-sm font-semibold text-slate-500">{title}</span>
        <span className="text-sm font-black text-slate-900">{rows[0].value}</span>
      </div>
      {rows.slice(1).map((row) => (
        <div key={row.label} className="flex items-center justify-between px-5 py-3 text-sm">
          <span className="text-slate-500">{row.label}</span>
          <span className="font-semibold text-slate-700">{row.value}</span>
        </div>
      ))}
    </div>
  );
}

function EmptyTable({ columns, message, shareUrl }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-400">
          <tr>{columns.map((column) => <th key={column} className="px-5 py-3">{column}</th>)}</tr>
        </thead>
      </table>
      <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
        <p className="text-sm font-semibold text-blue-600">{message}</p>
        <ShareIcons url={shareUrl} />
      </div>
    </div>
  );
}

function TermsAccordion({ items }) {
  const [openKey, setOpenKey] = useState(null);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {items.map((item, index) => {
        const open = openKey === item.key;
        return (
          <div key={item.key} className={index > 0 ? 'border-t border-slate-100' : ''}>
            <button
              type="button"
              onClick={() => setOpenKey(open ? null : item.key)}
              className="flex w-full items-center justify-between px-5 py-3.5 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              {item.title}
              <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
              <div className="px-5 pb-4 text-sm leading-relaxed text-slate-500">
                {item.body}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function ContributorReferrals() {
  const { user } = useAuth();
  const origin = window.location.origin;
  const contributorLink = `${origin}/register?role=contributor&ref=${user?.id ?? ''}`;
  const customerLink = `${origin}/register?role=customer&ref=${user?.id ?? ''}`;

  return (
    <div className="contributor-dashboard">
      <div className="page-shell">
        <ContributorSidebar />

        <div className="main-content">
          <ContributorHeader />

          <main className="content-area">
            <h1 className="text-2xl font-bold text-slate-900">My Referrals</h1>

            {/* Hero */}
            <div className="relative mt-4 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-rose-950 p-8">
              <div
                className="absolute inset-0 opacity-40"
                style={{ backgroundImage: 'radial-gradient(circle at 15% 20%, rgba(244,63,94,0.35), transparent 45%), radial-gradient(circle at 85% 75%, rgba(245,158,11,0.25), transparent 45%)' }}
              />
              <div className="relative max-w-2xl">
                <h2 className="text-2xl font-black leading-tight text-white sm:text-3xl">
                  Earn more by referring contributors and customers
                </h2>
                <p className="mt-2 text-sm text-slate-300">
                  Earn a flat payout every time a contributor you referred gets their work downloaded, and a share of a customer's first purchase when they sign up with your link.
                </p>
                <div className="mt-5 max-w-md">
                  <CopyField value={contributorLink} dark />
                </div>
                <ShareIcons url={contributorLink} />
              </div>
            </div>

            {/* Summary */}
            <h3 className="mb-3 mt-8 text-sm font-bold uppercase tracking-wide text-slate-400">Summary</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SummaryCard
                title="Total referral earnings"
                rows={[
                  { label: 'Total', value: 'Rs. 0.00' },
                  { label: 'Contributor', value: 'Rs. 0.00' },
                  { label: 'Customer', value: 'Rs. 0.00' },
                ]}
              />
              <SummaryCard
                title="Total referrals"
                rows={[
                  { label: 'Total', value: '0' },
                  { label: 'Contributor', value: '0' },
                  { label: 'Customer', value: '0' },
                ]}
              />
            </div>

            {/* How it works */}
            <h3 className="mb-3 mt-8 text-sm font-bold uppercase tracking-wide text-slate-400">How it works</h3>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-bold text-slate-900">Invite fellow artists</p>
                <p className="mt-1.5 text-sm text-slate-500">
                  Earn a payout when a contributor signs up with your link and their work is downloaded.
                </p>
                <div className="mt-4">
                  <CopyField value={contributorLink} />
                </div>
                <ShareIcons url={contributorLink} />
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-bold text-slate-900">Share your work with buyers</p>
                <p className="mt-1.5 text-sm text-slate-500">
                  Earn a share of a customer's first purchase when they use your link to sign up.
                </p>
                <div className="mt-4">
                  <CopyField value={customerLink} />
                </div>
                <ShareIcons url={customerLink} />
              </div>
            </div>

            {/* Referred contributors */}
            <h3 className="mb-3 mt-8 text-sm font-bold uppercase tracking-wide text-slate-400">Referred contributors</h3>
            <EmptyTable
              columns={['Display name', 'Referral date', 'Approved items']}
              message="Start referring contributors today"
              shareUrl={contributorLink}
            />

            {/* Customer referral earnings */}
            <h3 className="mb-3 mt-8 text-sm font-bold uppercase tracking-wide text-slate-400">Customer referral earnings</h3>
            <EmptyTable
              columns={['Post date', 'Purchase date', 'Status', 'Referral earnings']}
              message="Start referring customers today"
              shareUrl={customerLink}
            />
            <p className="mt-3 text-xs text-slate-400">
              Pending customer referral earnings will be included in your total referral earnings after a 90-day waiting period. See terms and conditions below.
            </p>

            {/* Terms */}
            <h3 className="mb-3 mt-8 text-sm font-bold uppercase tracking-wide text-slate-400">Terms and conditions</h3>
            <TermsAccordion
              items={[
                {
                  key: 'contributors',
                  title: 'Referring contributors',
                  body: 'Share your contributor link with other creators. When someone signs up through your link and later has content approved and downloaded, you earn a payout on that download — separate from and in addition to the standard contributor earning rate.',
                },
                {
                  key: 'customers',
                  title: 'Referring customers',
                  body: "Share your customer link with buyers. When someone signs up through your link and makes their first purchase, you earn a share of that purchase. Earnings are held as pending for 90 days before being added to your total.",
                },
                {
                  key: 'payment',
                  title: 'Delivery of payment',
                  body: 'Confirmed referral earnings are added to your account balance and paid out on the same schedule as your regular contributor earnings, once they clear the applicable waiting period.',
                },
              ]}
            />
          </main>

          <ContributorFooter />
        </div>
      </div>
    </div>
  );
}
