import { useEffect, useRef } from 'react';
import api from '../services/api';

const POLL_INTERVAL_MS = 2500;

/**
 * Poll while any image is in the AI pipeline and live-update review fields in
 * place. Pending = "submitted"/"reviewing", or a video whose background
 * pipeline (metadata extraction, thumbnails, frame review) is still running.
 * AI review only ever starts on Submit (see backend/app/Observers/UploadObserver.php)
 * — a plain "draft" never transitions on its own, so it's never pending here;
 * Submit's own response already carries the immediate status change, no
 * polling window needed for that transition.
 * Polling stops automatically once nothing is pending. Fires
 * `onStatusChange(image)` whenever a review finishes so the page can toast
 * ("Image Published", "Image Rejected") without a refresh.
 */
const isPending = (image) => {
  const status = (image.review_status || '').toLowerCase();
  if (['submitted', 'reviewing'].includes(status)) return true;
  // Videos keep polling while the background pipeline (metadata extraction,
  // thumbnails, frame review) is still running.
  if (['queued', 'processing'].includes((image.processing_status || '').toLowerCase())) return true;
  return false;
};

export default function useReviewStatusPolling(images, setImages, onStatusChange) {
  // Keep latest callback/images in refs so the interval never goes stale.
  const imagesRef = useRef(images);
  const callbackRef = useRef(onStatusChange);
  imagesRef.current = images;
  callbackRef.current = onStatusChange;

  const hasPending = images.some(isPending);

  useEffect(() => {
    if (!hasPending) return undefined;

    const interval = window.setInterval(async () => {
      try {
        const response = await api.get('/contributor/images');
        const payload = response.data;
        const fresh = Array.isArray(payload) ? payload : payload.uploads || payload.images || [];
        const freshById = new Map(fresh.map((image) => [image.id, image]));

        const previousById = new Map(imagesRef.current.map((image) => [image.id, image]));

        setImages((current) => current.map((image) => {
          const updated = freshById.get(image.id);
          if (!updated) return image;
          return {
            ...image,
            review_status: updated.review_status,
            overall_score: updated.overall_score,
            status: updated.status,
            // Video pipeline output lands mid-poll: thumbnails + extracted metadata.
            processing_status: updated.processing_status,
            thumbnail_url: updated.thumbnail_url ?? image.thumbnail_url,
            preview_image_url: updated.preview_image_url ?? image.preview_image_url,
            duration: updated.duration ?? image.duration,
            fps: updated.fps ?? image.fps,
            width: updated.width ?? image.width,
            height: updated.height ?? image.height,
          };
        }));

        fresh.forEach((updated) => {
          const previous = previousById.get(updated.id);
          if (!previous) return;
          const before = (previous.review_status || '').toLowerCase();
          const after = (updated.review_status || '').toLowerCase();
          if (before !== after && ['approved', 'rejected', 'published', 'manual_review', 'removed'].includes(after)) {
            callbackRef.current?.(updated, before);
          }
        });
      } catch {
        // Network hiccup — silently retry on the next tick.
      }
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(interval);
  }, [hasPending, setImages]);
}
