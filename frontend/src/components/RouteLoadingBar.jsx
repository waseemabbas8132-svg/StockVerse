/**
 * Suspense fallback for lazy-loaded routes — a slim animated bar pinned to
 * the top of the viewport (YouTube/GitHub-style), not a "Loading…" screen.
 * The neutral background matches the app's own page background so this
 * reads as "the next page is arriving" rather than a jarring blank flash.
 */
export default function RouteLoadingBar() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="fixed inset-x-0 top-0 z-[100] h-1 overflow-hidden bg-slate-200/60" role="progressbar" aria-label="Loading page">
        <div className="h-full w-2/5 animate-routeBar rounded-full bg-gradient-to-r from-rose-500 to-amber-500" />
      </div>
    </div>
  );
}
