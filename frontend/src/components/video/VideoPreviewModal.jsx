import { useEffect, useState } from 'react';
import api from '../../services/api';
import ReviewStatusBadge from '../ReviewStatusBadge';
import { formatBytes, formatDuration } from '../../utils/videoValidation';

/**
 * Professional video preview modal: HTML5 player on the left, full metadata +
 * AI review panel on the right (title, keywords, resolution, FPS, codec,
 * bitrate, AI score, verdict, reasons). Fetches the full detail record on
 * open so the portfolio list can stay lightweight.
 */
export default function VideoPreviewModal({ videoId, open, onClose, onRetryReview }) {
  const [video, setVideo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!open || !videoId) return;
    let ignore = false;
    setLoading(true);
    api.get(`/contributor/videos/${videoId}`)
      .then((response) => { if (!ignore) setVideo(response.data); })
      .catch(() => { if (!ignore) setVideo(null); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [open, videoId]);

  if (!open) return null;

  const review = video?.review || {};
  const reasons = review.reasons || [];
  const suggestions = review.suggestions || [];
  const keywords = (video?.metadata?.keywords || video?.keywords || '')
    .split(',')
    .map((keyword) => keyword.trim())
    .filter(Boolean);

  const specs = video ? [
    ['Resolution', video.width && video.height ? `${video.width} × ${video.height}` : '—'],
    ['FPS', video.fps != null ? Math.round(video.fps) : '—'],
    ['Duration', formatDuration(video.duration)],
    ['Codec', (video.codec || '—').toUpperCase()],
    ['Bitrate', video.bitrate ? `${(video.bitrate / 1_000_000).toFixed(1)} Mbps` : '—'],
    ['File size', formatBytes(video.size)],
    ['Aspect ratio', video.aspect_ratio || '—'],
    ['Audio', video.has_audio == null ? '—' : (video.has_audio ? 'Detected ⚠' : 'Silent ✓')],
  ] : [];

  const canRetry = video && ['pending_ai', 'rejected'].includes((video.review_status || '').toLowerCase());

  const handleRetry = async () => {
    if (!video) return;
    setRetrying(true);
    try {
      await api.post(`/contributor/videos/${video.id}/retry-review`);
      onRetryReview?.(video.id);
      onClose?.();
    } catch {
      // Surfaced by the portfolio toast on next poll; keep the modal calm.
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true" aria-label="Video preview">
      <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={onClose} />

      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-slate-200 animate-scaleIn dark:bg-slate-900 dark:ring-slate-700 lg:flex-row">
        {/* Player */}
        <div className="flex min-h-[240px] flex-1 items-center justify-center bg-slate-950 lg:min-h-[420px]">
          {loading ? (
            <svg className="h-8 w-8 animate-spin text-slate-500" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
          ) : video ? (
            <video
              key={video.id}
              className="max-h-[92vh] w-full lg:max-h-[80vh]"
              src={video.video_url}
              poster={video.preview_image_url || video.thumbnail_url || undefined}
              controls
              muted
              playsInline
              preload="metadata"
            />
          ) : (
            <p className="p-8 text-sm text-slate-400">Could not load this video.</p>
          )}
        </div>

        {/* Details panel */}
        <div className="w-full shrink-0 overflow-y-auto border-t border-slate-100 lg:w-96 lg:border-l lg:border-t-0 dark:border-slate-800">
          <div className="flex items-start justify-between gap-3 px-5 pt-5">
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-white" title={video?.filename}>
                {video?.metadata?.title || video?.title || video?.filename || 'Video'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{video?.filename}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              aria-label="Close preview"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
              </svg>
            </button>
          </div>

          {video && (
            <div className="space-y-5 px-5 pb-6 pt-4">
              {/* AI verdict */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60">
                <div className="flex items-center justify-between">
                  <ReviewStatusBadge status={video.review_status} score={video.overall_score} />
                  {video.overall_score != null && (
                    <div className="text-right">
                      <p className="text-xl font-extrabold text-slate-900 dark:text-white">{video.overall_score}<span className="text-xs font-semibold text-slate-400">/100</span></p>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">AI Score</p>
                    </div>
                  )}
                </div>
                {video.overall_score != null && (
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className={`h-full rounded-full ${video.overall_score >= 90 ? 'bg-emerald-500' : video.overall_score >= 70 ? 'bg-amber-500' : 'bg-rose-500'}`}
                      style={{ width: `${video.overall_score}%` }}
                    />
                  </div>
                )}
                {reasons.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {reasons.map((reason, index) => (
                      <li key={reason} className="text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-semibold text-rose-600 dark:text-rose-400">• {reason}</span>
                        {suggestions[index] && <span className="block pl-3 text-slate-400">{suggestions[index]}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {canRetry && (
                  <button
                    type="button"
                    onClick={handleRetry}
                    disabled={retrying}
                    className="mt-3 w-full rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    {retrying ? 'Re-queuing…' : 'Retry AI review'}
                  </button>
                )}
              </div>

              {/* Description */}
              {(video.metadata?.description) && (
                <div>
                  <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-400">Description</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{video.metadata.description}</p>
                </div>
              )}

              {/* Specs grid */}
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Technical details</h3>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                  {specs.map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
                      <dd className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-white">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Keywords */}
              {keywords.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Keywords</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {keywords.map((keyword) => (
                      <span key={keyword} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {keyword}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
