import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import api from '../../services/api';

const AUTO_ADVANCE_MS = 6000;

/**
 * Contributor dashboard hero: admin-managed posts (AdminDashboardPostsPage)
 * rendered twice from the same list — a rotating carousel banner on the
 * left, and a compact stacked feed on the right. Both share one fixed
 * height; the side feed scrolls internally as admin adds more posts rather
 * than growing the section.
 */
export default function HeroSection() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await api.get('/public/dashboard-posts');
        if (!cancelled) setPosts(response.data.items || []);
      } catch (error) {
        console.error('Failed to load dashboard posts', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (posts.length < 2) return undefined;
    const timer = setInterval(() => {
      setActiveIndex((current) => (current + 1) % posts.length);
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(timer);
  }, [posts.length]);

  if (loading || posts.length === 0) return null;

  const active = posts[Math.min(activeIndex, posts.length - 1)];
  const goPrev = () => setActiveIndex((current) => (current - 1 + posts.length) % posts.length);
  const goNext = () => setActiveIndex((current) => (current + 1) % posts.length);
  const openCta = (post) => {
    if (post.cta_url) window.open(post.cta_url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="relative h-[420px] overflow-hidden rounded-2xl bg-slate-900 shadow-sm lg:col-span-2">
        <img src={active.image_url} alt={active.title} className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />

        {posts.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous"
              className="absolute left-4 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-700 shadow-md transition hover:bg-slate-100"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next"
              className="absolute right-4 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-700 shadow-md transition hover:bg-slate-100"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}

        <div className="absolute inset-x-0 bottom-0 p-6">
          <h2 className="text-xl font-bold text-white">{active.title}</h2>
          <p className="mt-1 max-w-lg text-sm text-slate-200">{active.description}</p>
          {active.cta_url && (
            <button
              type="button"
              onClick={() => openCta(active)}
              className="mt-4 rounded-full bg-red-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-red-500"
            >
              {active.cta_label || 'Read more'}
            </button>
          )}

          {posts.length > 1 && (
            <div className="mt-4 flex gap-2">
              {posts.map((post, index) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-label={`Go to slide ${index + 1}`}
                  className={`h-2.5 w-2.5 rounded-full transition ${index === activeIndex ? 'bg-white' : 'bg-white/40 hover:bg-white/70'}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="h-[420px] overflow-y-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        <div className="divide-y divide-slate-100">
          {posts.map((post) => (
            <button
              key={post.id}
              type="button"
              onClick={() => openCta(post)}
              className={`block w-full p-4 text-left transition hover:bg-slate-50 ${post.cta_url ? 'cursor-pointer' : 'cursor-default'}`}
            >
              {post.is_video_style ? (
                <div>
                  <div className="relative overflow-hidden rounded-xl">
                    <img src={post.image_url} alt={post.title} className="h-28 w-full object-cover" />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/10">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow">
                        <Play className="h-4 w-4 fill-current" />
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-sm font-bold text-slate-900">{post.title}</p>
                </div>
              ) : (
                <div className="flex gap-3">
                  <img src={post.image_url} alt={post.title} className="h-16 w-24 shrink-0 rounded-lg object-cover" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">{post.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{post.description}</p>
                  </div>
                </div>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
