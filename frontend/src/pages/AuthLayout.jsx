export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-4xl overflow-hidden rounded-[32px] bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="grid grid-cols-1 lg:grid-cols-2">
          <div className="hidden lg:block bg-gradient-to-br from-slate-900 via-indigo-700 to-sky-600 p-10 text-white">
            <div className="space-y-6">
              <p className="font-semibold uppercase tracking-[0.4em] text-sky-200">StockAI Marketplace</p>
              <h2 className="text-4xl font-semibold leading-tight">AI-powered stock image marketplace</h2>
              <p className="max-w-md text-slate-200">Secure access for customers and contributors with passwordless OTP verification for password recovery.</p>
              <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <p className="text-sm text-slate-300">Use the auth module to manage access, protect dashboards, and scale later with admin, contributor, and customer roles.</p>
              </div>
            </div>
          </div>

          <div className="px-6 py-10 sm:px-14 sm:py-14">
            <div className="mx-auto max-w-xl">
              <div className="mb-10">
                <p className="text-sm font-semibold uppercase tracking-[0.3em] text-sky-500">{title}</p>
                <h1 className="mt-4 text-3xl font-semibold text-slate-900">{subtitle}</h1>
              </div>
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
