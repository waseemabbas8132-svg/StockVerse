import { Globe2, Receipt, LifeBuoy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import './ContributorDashboard.css';

const RELEASE_FORMS = [
  {
    title: 'Model release',
    description: 'For adult models who are 18 and older.',
    file: '/legal-forms/model-release-template.html',
  },
  {
    title: 'Minor release',
    description: 'For models who are under 18 — signed by a parent or legal guardian.',
    file: '/legal-forms/minor-release-template.html',
  },
  {
    title: 'Property release',
    description: 'For copyrighted and restricted properties that appear in your images and videos.',
    file: '/legal-forms/property-release-template.html',
  },
];

/**
 * Shutterstock's "Legal forms and information" page: downloadable release
 * form templates plus links to tax and support resources. The templates
 * themselves are generic industry-boilerplate (see each file's own
 * disclaimer) — not a substitute for the client's own legal review.
 */
export default function ContributorLegalForms() {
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
                <h1>Legal forms and information</h1>
                <p className="mt-1 max-w-2xl text-sm text-slate-500">
                  Looking for information on submission requirements, terms of service and submission guidelines?
                  Find the forms and information you need to get your content approved and understand your taxes.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
              <section>
                <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-slate-500">Release forms</h2>
                <div className="space-y-4">
                  {RELEASE_FORMS.map((form) => (
                    <div key={form.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <h3 className="text-base font-bold text-slate-900">{form.title}</h3>
                      <p className="mt-1 text-xs text-slate-500">{form.description}</p>
                      <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <Globe2 className="h-3.5 w-3.5" /> English
                      </div>
                      <a
                        href={form.file}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-3 block w-full rounded-full bg-slate-900 px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-slate-700"
                      >
                        View / Download
                      </a>
                    </div>
                  ))}
                </div>
              </section>

              <div className="space-y-10">
                <section>
                  <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-slate-500">Tax forms</h2>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center gap-2">
                      <Receipt className="h-4 w-4 text-slate-400" />
                      <h3 className="text-base font-bold text-slate-900">Tax center</h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">All documents, files, and guidance to correctly declare your earnings.</p>
                    <button
                      type="button"
                      onClick={() => navigate('/contributor/tax-center')}
                      className="mt-3 w-full rounded-full border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      View
                    </button>
                  </div>
                </section>

                <section>
                  <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-slate-500">Questions</h2>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center gap-2">
                      <LifeBuoy className="h-4 w-4 text-slate-400" />
                      <h3 className="text-base font-bold text-slate-900">Support Center</h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">Information about uploading content, managing your account, and earnings.</p>
                    <button
                      type="button"
                      onClick={() => navigate('/contributor/support')}
                      className="mt-3 w-full rounded-full border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      View
                    </button>
                  </div>
                </section>
              </div>
            </div>
          </main>

          <ContributorFooter />
        </div>
      </div>
    </div>
  );
}
