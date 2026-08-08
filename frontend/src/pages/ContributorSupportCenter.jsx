import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import './ContributorDashboard.css';

const FAQ_SECTIONS = [
  {
    title: 'Uploading content',
    items: [
      {
        q: 'What happens after I upload a file?',
        a: 'Your upload is saved as a draft. Add a title, description, category, and at least 7 keywords, then click Submit to send it for AI review — nothing is reviewed or published until you submit it.',
      },
      {
        q: 'How long does review take?',
        a: 'Most images are reviewed within a couple of minutes of submitting. Videos can take longer since more checks run. You can track live progress on the Pending tab.',
      },
      {
        q: 'Why was my content rejected?',
        a: 'Open the item from the Recently reviewed tab to see the AI\'s specific reasons and suggestions. Common causes are missing/blurry focus, low resolution, or policy violations (e.g. explicit content, visible logos/trademarks without a release).',
      },
      {
        q: 'My content needs a model or property release — what do I do?',
        a: 'Go to Manage releases from the Portfolio menu, or Legal forms and information for downloadable release templates. Attach the signed release to the relevant asset before it can be approved.',
      },
    ],
  },
  {
    title: 'Managing your account',
    items: [
      {
        q: 'How do I update my public profile?',
        a: 'Go to Account → Public profile to edit your display name, avatar, bio, and location shown on your contributor page.',
      },
      {
        q: 'Can I change my content after it\'s published?',
        a: 'Use the Catalog manager to edit title, description, category, and keywords on already-submitted content.',
      },
      {
        q: 'My account was restricted — why?',
        a: 'Restrictions are either applied by an admin for a policy violation, or automatically by our content-safety system if an upload is flagged as inappropriate. Check your email and in-app notifications for the specific reason — you can still log in and browse, but uploading is disabled until it\'s resolved.',
      },
    ],
  },
  {
    title: 'Earnings & payouts',
    items: [
      {
        q: 'When do I earn money?',
        a: 'You earn a share of the price whenever a customer downloads your published content. Check Earnings summary for a running total, and Tax center for tax documents.',
      },
      {
        q: 'What determines my contributor level?',
        a: 'Your level is based on your total paid downloads and updates automatically. Higher levels get better placement in search and browse — see Insights → Levels for the current thresholds.',
      },
    ],
  },
];

function FaqItem({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-slate-100 last:border-0">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 py-3.5 text-left text-sm font-semibold text-slate-800"
        aria-expanded={open}
      >
        {q}
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <p className="pb-4 text-sm text-slate-500">{a}</p>}
    </div>
  );
}

/** Minimal contributor FAQ/support page, linked from Legal forms and information. */
export default function ContributorSupportCenter() {
  const navigate = useNavigate();

  return (
    <div className="contributor-dashboard">
      <div className="page-shell">
        <ContributorSidebar onPortfolioClick={() => navigate('/contributor/portfolio')} />

        <div className="main-content">
          <ContributorHeader onUploadClick={() => {}} onProfileClick={() => {}} />

          <main className="content-area">
            <div className="portfolio-header-row">
              <div>
                <h1>Support Center</h1>
                <p className="mt-1 text-sm text-slate-500">Information about uploading content, managing your account, and earnings.</p>
              </div>
            </div>

            <div className="max-w-3xl space-y-8">
              {FAQ_SECTIONS.map((section) => (
                <section key={section.title}>
                  <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">{section.title}</h2>
                  <div className="rounded-2xl border border-slate-200 bg-white px-5 shadow-sm">
                    {section.items.map((item) => <FaqItem key={item.q} {...item} />)}
                  </div>
                </section>
              ))}
            </div>
          </main>

          <ContributorFooter />
        </div>
      </div>
    </div>
  );
}
