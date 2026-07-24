import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, X } from 'lucide-react';

// lucide-react ships no brand/logo icons (removed upstream) — small inline
// glyphs instead of pulling in a dedicated icon-pack dependency for three uses.
const FacebookGlyph = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M22 12.06C22 6.51 17.52 2 12 2S2 6.51 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.51 1.49-3.9 3.77-3.9 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.44 2.91h-2.34V22c4.78-.76 8.44-4.92 8.44-9.94z" /></svg>
);
const TwitterGlyph = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M22.46 6c-.77.34-1.6.58-2.46.68.88-.53 1.56-1.37 1.88-2.38-.83.49-1.75.85-2.72 1.04A4.28 4.28 0 0016.11 4c-2.37 0-4.29 1.92-4.29 4.29 0 .34.04.67.11.98A12.16 12.16 0 013 4.9a4.27 4.27 0 001.33 5.72 4.26 4.26 0 01-1.94-.54v.05c0 2.08 1.48 3.82 3.44 4.21a4.3 4.3 0 01-1.94.07 4.29 4.29 0 004 2.98A8.6 8.6 0 012 18.58a12.13 12.13 0 006.56 1.92c7.87 0 12.18-6.52 12.18-12.18l-.01-.55A8.7 8.7 0 0022.46 6z" /></svg>
);
const InstagramGlyph = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M12 2c2.72 0 3.06.01 4.12.06 1.06.05 1.79.22 2.43.47.66.26 1.21.6 1.76 1.15.5.5.9 1.1 1.15 1.76.25.64.42 1.37.47 2.43.05 1.06.06 1.4.06 4.12s-.01 3.06-.06 4.12c-.05 1.06-.22 1.79-.47 2.43-.26.66-.6 1.21-1.15 1.76-.5.5-1.1.9-1.76 1.15-.64.25-1.37.42-2.43.47-1.06.05-1.4.06-4.12.06s-3.06-.01-4.12-.06c-1.06-.05-1.79-.22-2.43-.47-.66-.26-1.21-.6-1.76-1.15-.5-.5-.9-1.1-1.15-1.76-.25-.64-.42-1.37-.47-2.43C2.01 15.06 2 14.72 2 12s.01-3.06.06-4.12c.05-1.06.22-1.79.47-2.43.26-.66.6-1.21 1.15-1.76.5-.5 1.1-.9 1.76-1.15.64-.25 1.37-.42 2.43-.47C8.94 2.01 9.28 2 12 2zm0 5a5 5 0 100 10 5 5 0 000-10zm0 8.2a3.2 3.2 0 110-6.4 3.2 3.2 0 010 6.4zm5.4-8.4a1.2 1.2 0 100 2.4 1.2 1.2 0 000-2.4z" /></svg>
);

const flag = (code) => `https://flagcdn.com/w40/${code}.png`;

// Verbatim from the reference footer.html's country modal (3 region columns).
const COUNTRY_COLUMNS = [
  [
    { title: 'North and South America', countries: [
      { code: 'br', name: 'Brasil' },
      { code: 'ca', name: 'Canada' },
      { code: 'mx', name: 'Latinoamérica' },
      { code: 'us', name: 'United States' },
    ] },
    { title: 'Africa and Middle East', countries: [
      { code: 'ae', name: 'UAE' },
      { code: 'pk', name: 'Pakistan' },
      { code: 'za', name: 'South Africa' },
    ] },
  ],
  [
    { title: 'Europe', countries: [
      { code: 'be', name: 'Belgique' },
      { code: 'cz', name: 'Česká republika' },
      { code: 'dk', name: 'Denmark' },
      { code: 'de', name: 'Deutschland' },
      { code: 'es', name: 'España' },
      { code: 'fr', name: 'France' },
      { code: 'ie', name: 'Ireland' },
      { code: 'it', name: 'Italia' },
      { code: 'nl', name: 'Nederland' },
    ] },
  ],
  [
    { title: 'Asia Pacific', countries: [
      { code: 'au', name: 'Australia' },
      { code: 'hk', name: '香港特別行政區' },
      { code: 'id', name: 'Indonesia' },
      { code: 'in', name: 'India' },
      { code: 'jp', name: '日本' },
      { code: 'kr', name: '대한민국' },
      { code: 'my', name: 'Malaysia' },
      { code: 'nz', name: 'New Zealand' },
      { code: 'sg', name: 'Singapore' },
    ] },
  ],
];

/** Shared modal chrome — dark backdrop, centered white card, top-right close (X), matching the reference's Bootstrap modal-header/body structure. */
function FooterModal({ open, onClose, maxWidth, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm animate-fadeIn" onClick={onClose}>
      <div className={`w-full ${maxWidth} rounded-2xl bg-white shadow-2xl animate-scaleIn`} onClick={(event) => event.stopPropagation()}>
        <div className="flex justify-end p-3">
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 pb-8 pt-0 sm:px-10">{children}</div>
      </div>
    </div>
  );
}

/**
 * Marketing footer — structural clone of the reference footer.html, verbatim
 * (brand text left as "iStock"/"Getty Images"/"iStockphoto LP" per this
 * pass's explicit instruction: build the structure exactly as given, don't
 * reword anything yet). Promo bar + 4-column dark footer with language/
 * country picker modals (real modals, not just UI placeholders — the
 * reference wires them to actual Bootstrap modals) + social icon row +
 * bottom legal bar. Real routes wired where nexora genuinely has the page;
 * "#" left as a placeholder elsewhere, same as the reference does for its
 * own dead links.
 */
export default function LandingFooter() {
  const navigate = useNavigate();
  const [activeModal, setActiveModal] = useState(null); // 'language' | 'country' | null

  return (
    <footer className="bg-slate-950 text-slate-300">
      <div className="border-b border-slate-800 bg-black py-4 text-center text-fs-sm">
        <span className="text-white">Incredible stock. Flexible pricing. </span>
        <button type="button" onClick={() => navigate('/register')} className="font-semibold text-teal-400 hover:underline">
          Buy credits or subscribe today.
        </button>
      </div>

      <div className="mx-auto max-w-7xl px-4 pb-10 pt-12 sm:px-6">
        <div className="grid grid-cols-2 gap-8 lg:grid-cols-5">
          <div className="col-span-2 lg:col-span-1">
            <button type="button" onClick={() => navigate('/')} className="text-fs-xl font-bold italic leading-none text-white">
              iStock
            </button>
            <p className="mb-4 mt-1 text-fs-xs text-slate-500">by Getty Images</p>

            <button type="button" onClick={() => setActiveModal('language')} className="mb-2 flex w-40 items-center justify-between rounded border border-slate-700 px-3 py-2 text-fs-xs text-slate-300 hover:border-slate-500">
              English <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => setActiveModal('country')} className="flex w-40 items-center gap-2 rounded border border-slate-700 px-3 py-2 text-fs-xs text-slate-300 hover:border-slate-500">
              <img src={flag('us')} alt="US flag" className="h-4 w-6 rounded-sm object-cover" /> United States
            </button>
          </div>

          <div>
            <h6 className="mb-3 text-fs-xs font-semibold tracking-wide text-slate-500">Learn more</h6>
            <ul className="space-y-2.5 text-fs-sm">
              <li><button type="button" onClick={() => navigate('/register')} className="hover:text-white">Plans and pricing</button></li>
              <li><a href="#" className="hover:text-white">iStock promo codes</a></li>
              <li><a href="#" className="hover:text-white">Tips and tricks</a></li>
              <li><a href="#" className="hover:text-white">Search Guide</a></li>
              <li><button type="button" onClick={() => navigate('/search?type=image')} className="hover:text-white">Stock photos</button></li>
              <li><button type="button" onClick={() => navigate('/search?type=video')} className="hover:text-white">Stock videos</button></li>
              <li><button type="button" onClick={() => navigate('/register')} className="hover:text-white">Stock illustrations</button></li>
              <li><a href="#" className="hover:text-white">Plugins and apps</a></li>
              <li><a href="#" className="hover:text-white">License information</a></li>
              <li><a href="#" className="hover:text-white">Legal / Privacy</a></li>
            </ul>
          </div>

          <div>
            <h6 className="mb-3 text-fs-xs font-semibold tracking-wide text-slate-500">Company</h6>
            <ul className="space-y-2.5 text-fs-sm">
              <li><a href="#" className="hover:text-white">About us</a></li>
              <li><a href="#" className="hover:text-white">Newsroom</a></li>
              <li><a href="#" className="hover:text-white">Investor</a></li>
              <li><a href="#" className="hover:text-white">Careers</a></li>
              <li><a href="#" className="hover:text-white">Affiliates</a></li>
              <li><button type="button" onClick={() => navigate('/register')} className="hover:text-white">Sell stock</button></li>
              <li><a href="#" className="hover:text-white">Contributor support</a></li>
            </ul>
          </div>

          <div>
            <h6 className="mb-3 text-fs-xs font-semibold tracking-wide text-slate-500">Support</h6>
            <ul className="mb-4 space-y-2.5 text-fs-sm">
              <li><a href="#" className="hover:text-white">Contact us</a></li>
              <li><a href="#" className="hover:text-white">FAQ</a></li>
              <li><a href="#" className="hover:text-white">Site map</a></li>
            </ul>
          </div>

          <div className="col-span-2 flex items-start gap-2 lg:col-span-1 lg:justify-end">
            <a href="#" aria-label="Facebook" className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-800 text-slate-300 transition hover:bg-slate-700 hover:text-white"><FacebookGlyph className="h-4.5 w-4.5" /></a>
            <a href="#" aria-label="Twitter" className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-800 text-slate-300 transition hover:bg-slate-700 hover:text-white"><TwitterGlyph className="h-4.5 w-4.5" /></a>
            <a href="#" aria-label="Instagram" className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-800 text-slate-300 transition hover:bg-slate-700 hover:text-white"><InstagramGlyph className="h-4.5 w-4.5" /></a>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-800 bg-black py-5 text-center text-fs-xs text-slate-500">
        © {new Date().getFullYear()} iStockphoto LP. The iStock design is a trademark of iStockphoto LP. Browse millions of high-quality stock photos, illustrations, and videos.
      </div>

      <FooterModal open={activeModal === 'language'} onClose={() => setActiveModal(null)} maxWidth="max-w-md">
        <h4 className="mb-5 text-lg font-bold text-slate-900">Choose your language</h4>
        <div className="mb-6 grid grid-cols-2 gap-3">
          <button type="button" className="rounded-lg border border-slate-200 py-3 text-fs-sm font-medium text-slate-800 hover:border-teal-500 hover:text-teal-600">English</button>
          <button type="button" className="rounded-lg border border-slate-200 py-3 text-fs-sm font-medium text-slate-800 hover:border-teal-500 hover:text-teal-600">Español</button>
        </div>
        <button
          type="button"
          onClick={() => setActiveModal('country')}
          className="flex w-full items-center gap-3 rounded-lg border border-slate-200 p-3 text-left hover:border-teal-500"
        >
          <img src={flag('us')} alt="United States flag" className="h-6 w-9 rounded object-cover" />
          <span>
            <span className="block text-fs-sm font-semibold text-slate-900">United States</span>
            <span className="block text-fs-xs text-slate-500">Choose your country or region</span>
          </span>
        </button>
      </FooterModal>

      <FooterModal open={activeModal === 'country'} onClose={() => setActiveModal(null)} maxWidth="max-w-4xl">
        <h4 className="mb-6 text-lg font-bold text-slate-900">Choose your country or region</h4>
        <div className="grid gap-8 sm:grid-cols-3">
          {COUNTRY_COLUMNS.map((column, columnIndex) => (
            <div key={columnIndex} className="space-y-6">
              {column.map((region) => (
                <div key={region.title}>
                  <h6 className="mb-2 text-fs-xs font-semibold uppercase tracking-wide text-slate-400">{region.title}</h6>
                  <ul className="space-y-1.5">
                    {region.countries.map((country) => (
                      <li key={country.code}>
                        <a href="#" className="flex items-center gap-2 rounded px-1 py-1 text-fs-sm text-slate-700 hover:bg-slate-50 hover:text-teal-600">
                          <img src={flag(country.code)} alt={country.name} className="h-3.5 w-5 rounded-sm object-cover" />
                          {country.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ))}
        </div>
      </FooterModal>
    </footer>
  );
}
