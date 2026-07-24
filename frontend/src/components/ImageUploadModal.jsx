import { useCallback, useRef, useState } from 'react';
import api from '../services/api';
import {
  CONTENT_PROFILES,
  IMAGE_MAX_SIZE_MB,
  formatBytes,
  formatEta,
  validateImageFile,
} from '../utils/imageValidation';
import {
  VIDEO_ACCEPT,
  VIDEO_MAX_DURATION_S,
  VIDEO_MAX_SIZE_MB,
  formatDuration,
  isVideoFile,
  validateVideoFile,
} from '../utils/videoValidation';

/**
 * Professional upload modal — one single button for every asset type a
 * contributor can submit: Photo/Illustration/Vector *and* Video, all in the
 * same drag-and-drop/browse flow with live progress %, speed, remaining
 * time, cancel and retry. Which validator runs (and what the server is told)
 * depends on the file itself:
 *  - Video (MP4/MOV/AVI/WEBM/MKV) — always unambiguous from the extension,
 *    validated against the 4K/duration/size rules and uploaded immediately.
 *  - Vector (EPS/AI/SVG) — also unambiguous from the extension, uploads
 *    immediately.
 *  - An ordinary JPG/PNG/WebP can't be told apart from a Photo by the file
 *    alone (pixel-statistics heuristics were tried and proved unreliable
 *    against real studio-style stock photos), so those pause for one inline
 *    Photo/Illustration click before uploading.
 */

let nextItemId = 1;

// Only these need the Photo/Illustration confirm step — Vector formats are
// always unambiguous from the extension alone.
const RASTER_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
const needsTypeConfirm = (filename) => RASTER_EXTENSIONS.includes((filename.split('.').pop() || '').toLowerCase());

const STATUS_META = {
  validating: { label: 'Checking…', tone: 'text-slate-500' },
  invalid: { label: 'Rejected', tone: 'text-rose-600' },
  confirm: { label: 'Choose a type', tone: 'text-amber-600' },
  queued: { label: 'Waiting…', tone: 'text-slate-500' },
  uploading: { label: 'Uploading', tone: 'text-blue-600' },
  done: { label: 'Uploaded — add details to submit', tone: 'text-emerald-600' },
  error: { label: 'Failed', tone: 'text-rose-600' },
  canceled: { label: 'Canceled', tone: 'text-slate-500' },
};

const MODAL_TITLES = {
  photo: 'Upload Content',
  illustration: 'Upload Illustrations',
  vector: 'Upload Vectors',
};

const DRAG_LABELS = {
  photo: 'photos, illustrations, vectors or videos',
  illustration: 'illustrations',
  vector: 'vector files',
};

export default function ImageUploadModal({ open, onClose, onUploaded, profile = 'photo' }) {
  const contentProfile = CONTENT_PROFILES[profile] || CONTENT_PROFILES.photo;
  const [items, setItems] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);
  const controllersRef = useRef(new Map());

  const patchItem = useCallback((id, patch) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const uploadItem = useCallback(async (item) => {
    const controller = new AbortController();
    controllersRef.current.set(item.id, controller);
    patchItem(item.id, { status: 'uploading', progress: 0, error: null, eta: null });

    const formData = new FormData();
    formData.append('files[]', item.file);
    if (item.contentType === 'illustration') formData.append('content_type', 'illustration');

    const startedAt = Date.now();
    try {
      const response = await api.post('/contributor/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        signal: controller.signal,
        onUploadProgress: (event) => {
          if (!event.total) return;
          const progress = Math.min(100, Math.round((event.loaded * 100) / event.total));
          const elapsedS = (Date.now() - startedAt) / 1000;
          const rate = event.loaded / Math.max(elapsedS, 0.1);
          const eta = rate > 0 ? (event.total - event.loaded) / rate : null;
          patchItem(item.id, { progress, eta });
        },
      });

      const uploads = response.data.uploads || (response.data.upload ? [response.data.upload] : []);
      patchItem(item.id, { status: 'done', progress: 100, eta: null, uploads });
      if (uploads.length > 0) onUploaded?.(uploads);
    } catch (error) {
      if (controller.signal.aborted) {
        patchItem(item.id, { status: 'canceled', eta: null });
      } else {
        const errors = error.response?.data?.errors;
        const firstError = errors ? Object.values(errors)[0]?.[0] : null;
        patchItem(item.id, {
          status: 'error',
          eta: null,
          error: firstError || error.response?.data?.message || 'Upload failed. Please try again.',
        });
      }
    } finally {
      controllersRef.current.delete(item.id);
    }
  }, [onUploaded, patchItem, profile]);

  const addFiles = useCallback(async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const newItems = files.map((file) => ({
      id: nextItemId++,
      file,
      name: file.name,
      size: file.size,
      status: 'validating',
      progress: 0,
      eta: null,
      errors: [],
      error: null,
      meta: null,
      contentType: null,
    }));
    setItems((current) => [...current, ...newItems]);

    // Validate sequentially (dimension/metadata reads are cheap). Video and
    // Vector are both unambiguous from their extension and upload
    // immediately; an ordinary JPG/PNG/WebP pauses on "confirm" until the
    // contributor picks Photo/Illustration (see the type-toggle buttons below).
    for (const item of newItems) {
      const isVideo = isVideoFile(item.file);
      // eslint-disable-next-line no-await-in-loop
      const { errors, meta } = isVideo
        ? await validateVideoFile(item.file)
        : await validateImageFile(item.file, profile);

      if (errors.length > 0) {
        patchItem(item.id, { status: 'invalid', errors, meta });
      } else if (!isVideo && needsTypeConfirm(item.name)) {
        patchItem(item.id, { status: 'confirm', meta });
      } else {
        patchItem(item.id, { status: 'queued', meta });
        uploadItem({ ...item, meta });
      }
    }
  }, [patchItem, uploadItem, profile]);

  const confirmItemType = (item, contentType) => {
    patchItem(item.id, { contentType, status: 'queued' });
    uploadItem({ ...item, contentType });
  };

  const cancelItem = (id) => controllersRef.current.get(id)?.abort();
  const removeItem = (id) => {
    controllersRef.current.get(id)?.abort();
    setItems((current) => current.filter((item) => item.id !== id));
  };
  const retryItem = (item) => uploadItem(item);

  const handleDrop = (event) => {
    event.preventDefault();
    setDragActive(false);
    addFiles(event.dataTransfer?.files);
  };

  const busy = items.some((item) => ['validating', 'uploading', 'queued'].includes(item.status));

  // Batch summary — how many of a multi-file selection are done vs. still
  // in flight, so a contributor uploading a big batch doesn't have to
  // count individual rows to know how much is left.
  const completedCount = items.filter((item) => item.status === 'done').length;
  const failedCount = items.filter((item) => ['error', 'invalid', 'canceled'].includes(item.status)).length;
  const remainingCount = items.length - completedCount - failedCount;
  const overallPercent = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;

  const handleClose = () => {
    if (busy && !window.confirm('Uploads are still in progress. Cancel them and close?')) return;
    controllersRef.current.forEach((controller) => controller.abort());
    setItems([]);
    onClose?.();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true" aria-label={MODAL_TITLES[profile] || MODAL_TITLES.photo}>
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={handleClose} />

      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-slate-200 animate-scaleIn">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{MODAL_TITLES[profile] || MODAL_TITLES.photo}</h2>
            <p className="text-xs text-slate-500">
              {contentProfile.formatLabel}
              {contentProfile.minWidth && contentProfile.minHeight ? ` — ${contentProfile.minWidth}×${contentProfile.minHeight} minimum, ` : ' — '}
              {contentProfile.minSizeKb} KB–{IMAGE_MAX_SIZE_MB} MB
              {profile === 'photo' && ` · Video: MP4/MOV/AVI/WEBM/MKV — 4K minimum, up to ${VIDEO_MAX_DURATION_S / 60} min, ${VIDEO_MAX_SIZE_MB} MB`}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5">
          <div
            onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
              dragActive
                ? 'border-blue-500 bg-blue-50/70'
                : 'border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/40'
            }`}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-600">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-7 w-7">
                <path fillRule="evenodd" d="M1.5 6a2.25 2.25 0 012.25-2.25h16.5A2.25 2.25 0 0122.5 6v12a2.25 2.25 0 01-2.25 2.25H3.75A2.25 2.25 0 011.5 18V6zm3.75.75a.75.75 0 100 1.5.75.75 0 000-1.5zm12.53 5.03a.75.75 0 00-1.06 0l-2.72 2.72-1.72-1.72a.75.75 0 00-1.06 0L5.47 18.53a.75.75 0 001.06 1.06L11 15.06l1.72 1.72a.75.75 0 001.06 0l3.25-3.25a.75.75 0 000-1.06l-.25-.25z" clipRule="evenodd" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">Drag & drop your {DRAG_LABELS[profile] || DRAG_LABELS.photo} here</p>
              <p className="mt-1 text-xs text-slate-500">or</p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-full bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
            >
              Browse files
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={profile === 'photo' ? `${contentProfile.accept},${VIDEO_ACCEPT}` : contentProfile.accept}
              multiple
              hidden
              onChange={(event) => { addFiles(event.target.files); event.target.value = null; }}
            />
          </div>

          {items.length > 1 && (
            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>{completedCount} of {items.length} completed</span>
                <span>{remainingCount > 0 ? `${remainingCount} remaining` : failedCount > 0 ? 'No files remaining' : 'All done'}</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div className="h-full rounded-full bg-emerald-500 transition-all duration-300" style={{ width: `${overallPercent}%` }} />
              </div>
              {failedCount > 0 && (
                <p className="mt-1.5 text-[11px] font-medium text-rose-600">{failedCount} failed or canceled</p>
              )}
            </div>
          )}

          {items.length > 0 && (
            <ul className="mt-5 space-y-3">
              {items.map((item) => {
                const statusMeta = STATUS_META[item.status] || STATUS_META.queued;
                return (
                  <li key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900" title={item.name}>{item.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatBytes(item.size)}
                          {item.meta?.duration != null && ` · ${formatDuration(item.meta.duration)}`}
                          {item.meta?.width != null && ` · ${item.meta.width}×${item.meta.height}`}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.status !== 'confirm' && (
                          <span className={`text-xs font-semibold ${statusMeta.tone}`}>{statusMeta.label}</span>
                        )}
                        {item.status === 'uploading' && (
                          <button
                            type="button"
                            onClick={() => cancelItem(item.id)}
                            className="rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        )}
                        {['error', 'canceled'].includes(item.status) && (
                          <button
                            type="button"
                            onClick={() => retryItem(item)}
                            className="rounded-full bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-blue-500"
                          >
                            Retry
                          </button>
                        )}
                        {item.status !== 'uploading' && (
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            className="rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                            aria-label={`Remove ${item.name}`}
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
                              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>

                    {(item.status === 'uploading' || item.status === 'done') && (
                      <div className="mt-3">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${item.status === 'done' ? 'bg-emerald-500' : 'bg-blue-600'}`}
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                          <span>{item.progress}%</span>
                          {item.status === 'uploading' && <span>{formatEta(item.eta)}</span>}
                        </div>
                      </div>
                    )}

                    {item.status === 'confirm' && (
                      <div className="mt-3 flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-500">This is a:</span>
                        <button
                          type="button"
                          onClick={() => confirmItemType(item, 'photo')}
                          className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 transition hover:border-blue-400 hover:text-blue-600"
                        >
                          📷 Photo
                        </button>
                        <button
                          type="button"
                          onClick={() => confirmItemType(item, 'illustration')}
                          className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 transition hover:border-blue-400 hover:text-blue-600"
                        >
                          🎨 Illustration
                        </button>
                      </div>
                    )}

                    {item.status === 'invalid' && (
                      <ul className="mt-2 space-y-1">
                        {item.errors.map((message) => (
                          <li key={message} className="flex items-center gap-1.5 text-xs font-medium text-rose-600">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5 shrink-0">
                              <path fillRule="evenodd" d="M18 10A8 8 0 11 2 10a8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
                            </svg>
                            {message}
                          </li>
                        ))}
                      </ul>
                    )}

                    {item.status === 'error' && item.error && (
                      <p className="mt-2 text-xs font-medium text-rose-600">{item.error}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4">
          <p className="text-xs text-slate-400">
            {profile === 'photo'
              ? 'Add details and click Submit on each file to send it for AI review.'
              : 'Add details and click Submit — a moderator will review it before it goes live.'}
          </p>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-full border border-slate-200 bg-white px-5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {busy ? 'Cancel & close' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
