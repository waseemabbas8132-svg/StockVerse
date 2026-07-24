import { Link } from 'react-router-dom';

const COLUMNS = [
  {
    title: 'Marketplace',
    links: [
      { label: 'Browse all', to: '/customer/dashboard' },
      { label: 'Favorites', to: '/customer/favorites' },
      { label: 'My orders', to: '/customer/orders' },
    ],
  },
  {
    title: 'For creators',
    links: [
      { label: 'Sell your content', to: '/register' },
      { label: 'Contributor login', to: '/login' },
    ],
  },
  {
    title: 'Support',
    links: [
      { label: 'Help center', href: 'mailto:support@nexora.com' },
      { label: 'Contact us', href: 'mailto:support@nexora.com' },
    ],
  },
];

const LEGAL = ['Terms of service', 'Privacy policy', 'Licensing'];

export default function CustomerFooter() {
  return (
    <footer className="border-t border-slate-900 bg-slate-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:grid-cols-5">
          <div className="col-span-2 lg:col-span-2">
            <span className="text-xl font-black tracking-tight text-white">
              nexora<span className="text-rose-500">.</span>
            </span>
            <p className="mt-3 max-w-xs text-sm text-slate-400">
              Premium photos and videos, priced and owned by the contributors who create them.
            </p>
          </div>

          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h3 className="text-sm font-bold text-white">{column.title}</h3>
              <ul className="mt-3 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    {link.to ? (
                      <Link to={link.to} className="text-sm text-slate-400 transition hover:text-white">
                        {link.label}
                      </Link>
                    ) : (
                      <a href={link.href} className="text-sm text-slate-400 transition hover:text-white">
                        {link.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <h3 className="text-sm font-bold text-white">Legal</h3>
            <ul className="mt-3 space-y-2.5">
              {LEGAL.map((item) => (
                <li key={item} className="text-sm text-slate-500">{item}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-slate-800 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>&copy; {new Date().getFullYear()} nexora. All rights reserved.</p>
          <p>Made for contributors and creators everywhere.</p>
        </div>
      </div>
    </footer>
  );
}
