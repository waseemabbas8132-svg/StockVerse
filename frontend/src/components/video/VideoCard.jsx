import { memo } from 'react';
import BlurImage from '../BlurImage';
import ReviewStatusBadge from '../ReviewStatusBadge';
import useVideoProgress from '../../hooks/useVideoProgress';
import { formatDuration } from '../../utils/videoValidation';

/**
 * Portfolio card for a video upload: cover thumbnail, duration chip,
 * resolution chip, review status badge and a hover play overlay.
 * While the background pipeline runs (no thumbnail yet) a shimmer
 * placeholder shows the LIVE pipeline stage (Metadata → Frame Sampling →
 * AI Review → …) instead of a bare spinner.
 */
function VideoCard({ video, checked, hasSelection, onToggleSelect, onPreview }) {
  // processing_status is set to "queued" at upload time regardless of
  // submission — the background pipeline (metadata, frame sampling, AI
  // review) only actually starts once the contributor clicks Submit (see
  // UploadObserver), so without also checking status the card would show a
  // "processing…" spinner forever on a video that was never submitted.
  const processing = video.status === 'submitted'
    && ['queued', 'processing'].includes((video.processing_status || '').toLowerCase())
    && !video.thumbnail_url;
  const { label: progressLabel } = useVideoProgress(video.id, processing);

  return (
    <div
      className={`portfolio-card group cursor-pointer transition ${checked ? '!border-blue-500 !bg-blue-50/60 ring-2 ring-blue-200' : ''}`}
      role="button"
      tabIndex={0}
      onClick={() => onPreview?.(video)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onPreview?.(video);
        }
      }}
      aria-label={`Preview ${video.filename}`}
    >
      <div className="portfolio-card-header">
        <ReviewStatusBadge status={video.review_status} score={video.overall_score} hasMetadata={Boolean(video.title)} />
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-3 w-3">
            <path d="M4.5 4.5a3 3 0 00-3 3v9a3 3 0 003 3h8.25a3 3 0 003-3v-9a3 3 0 00-3-3H4.5zM19.94 18.75l-2.69-2.69V7.94l2.69-2.69c.944-.945 2.56-.276 2.56 1.06v11.38c0 1.336-1.616 2.005-2.56 1.06z" />
          </svg>
          Video
        </span>
      </div>

      <div className="portfolio-image-wrapper relative">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onToggleSelect?.(video.id);
          }}
          aria-label={checked ? `Deselect ${video.filename}` : `Select ${video.filename}`}
          aria-pressed={checked}
          className={`absolute left-3 top-3 z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 shadow-md transition-all duration-150 ease-out ${
            checked
              ? 'scale-100 border-blue-600 bg-blue-600 opacity-100'
              : hasSelection
                ? 'scale-100 border-slate-300 bg-white/90 opacity-100'
                : 'scale-90 border-slate-300 bg-white/90 opacity-0 group-hover:scale-100 group-hover:opacity-100 focus-visible:scale-100 focus-visible:opacity-100'
          }`}
        >
          {checked && (
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5 text-white">
              <path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 111.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" />
            </svg>
          )}
        </button>

        {processing ? (
          <div className="flex h-full min-h-[13rem] w-full animate-pulse flex-col items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800">
            <svg className="h-6 w-6 animate-spin text-slate-400" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
            <span className="text-xs font-medium text-slate-500">{progressLabel}</span>
          </div>
        ) : !video.thumbnail_url && !video.preview_image_url && !video.image_url ? (
          // Not submitted yet, so the background pipeline hasn't run and
          // there's genuinely no preview to show — a static placeholder
          // instead of a spinner (nothing is "in progress") or a broken <img>.
          <div className="flex h-full min-h-[13rem] w-full flex-col items-center justify-center gap-2 bg-slate-50 dark:bg-slate-800">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-8 w-8 text-slate-300">
              <path d="M4.5 4.5a3 3 0 00-3 3v9a3 3 0 003 3h8.25a3 3 0 003-3v-9a3 3 0 00-3-3H4.5zM19.94 18.75l-2.69-2.69V7.94l2.69-2.69c.944-.945 2.56-.276 2.56 1.06v11.38c0 1.336-1.616 2.005-2.56 1.06z" />
            </svg>
            <span className="text-xs font-medium text-slate-400">Add details &amp; Submit to generate a preview</span>
          </div>
        ) : (
          <>
            <BlurImage
              src={video.thumbnail_url || video.preview_image_url || video.image_url}
              blurDataUri={video.thumbnail_blur}
              alt={video.filename}
              className="h-[220px]"
            />
            {/* Hover play overlay */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-900/0 transition duration-200 group-hover:bg-slate-900/30">
              <span className="flex h-12 w-12 scale-75 items-center justify-center rounded-full bg-white/90 text-slate-900 opacity-0 shadow-lg transition duration-200 group-hover:scale-100 group-hover:opacity-100">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="ml-0.5 h-6 w-6">
                  <path d="M8 5.14v13.72c0 .86.94 1.39 1.68.94l10.8-6.86a1.1 1.1 0 000-1.88L9.68 4.2A1.1 1.1 0 008 5.14z" />
                </svg>
              </span>
            </div>
          </>
        )}

        {/* Duration + resolution chips */}
        <div className="absolute bottom-2 right-2 z-10 flex items-center gap-1.5">
          {video.width != null && video.height != null && (
            <span className="rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {video.height >= 2160 ? '4K' : `${video.width}×${video.height}`}
            </span>
          )}
          {video.duration != null && (
            <span className="rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {formatDuration(video.duration)}
            </span>
          )}
        </div>
      </div>

      <div className="portfolio-meta">
        <strong>{video.filename}</strong>
        <span className="secondary-badge">
          {processing ? 'AI processing in progress' : (video.title || (video.status === 'submitted' ? 'Video footage' : 'Not submitted yet'))}
        </span>
      </div>
    </div>
  );
}

export default memo(VideoCard);
