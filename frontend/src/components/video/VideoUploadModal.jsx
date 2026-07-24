import { useCallback, useRef, useState } from 'react';
import api from '../../services/api';
import {
  VIDEO_ACCEPT,
  VIDEO_MAX_DURATION_S,
  VIDEO_MAX_SIZE_MB,
  formatBytes,
  formatDuration,
  formatEta,
  validateVideoFile,
} from '../../utils/videoValidation';

/**
 * Professional video upload modal — Shutterstock-style flow:
 * drag & drop (or browse) → instant client validation (format, size,
 * duration, resolution) → per-file upload with live progress %, speed,
 * remaining time, cancel and retry. Valid uploads enter the AI pipeline
 * automatically; this modal only needs to hand the files to the API.
 */

let nextItemId = 1;

const STATUS_META = {
  validating: { label: 'Checking…', tone: 'text-slate-500 dark:text-slate-400' },
  invalid: { label: 'Rejected', tone: 'text-rose-600 dark:text-rose-400' },
  queued: { label: 'Waiting…', tone: 'text-slate-500 dark:text-slate-400' },
  uploading: { label: 'Uploading', tone: 'text-blue-600 dark:text-blue-400' },
  done: { label: 'Uploaded — add details to submit', tone: 'text-emerald-600 dark:text-emerald-400' },
  error: { label: 'Failed', tone: 'text-rose-600 dark:text-rose-400' },
  canceled: { label: 'Canceled', tone: 'text-slate-500 dark:text-slate-400' },
};

export default function VideoUploadModal({ open, onClose, onUploaded }) {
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
  }, [onUploaded, patchItem]);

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
    }));
    setItems((current) => [...current, ...newItems]);

    // Validate sequentially-ish (metadata reads are cheap) then auto-start valid ones.
    for (const item of newItems) {
      // eslint-disable-next-line no-await-in-loop
      const { errors, meta } = await validateVideoFile(item.file);
      if (errors.length > 0) {
        patchItem(item.id, { status: 'invalid', errors, meta });
      } else {
        patchItem(item.id, { status: 'queued', meta });
        uploadItem({ ...item, meta });
      }
    }
  }, [patchItem, uploadItem]);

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true" aria-label="Upload videos">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={handleClose} />

      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-slate-200 animate-scaleIn dark:bg-slate-900 dark:ring-slate-700">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Upload Videos</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              MP4 · MOV · AVI · WEBM · MKV — 4K minimum, up to {VIDEO_MAX_DURATION_S / 60} minutes, {VIDEO_MAX_SIZE_MB} MB, silent (no audio)
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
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
                ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                : 'border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-800/50'
            }`}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-600 dark:text-blue-400">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-7 w-7">
                <path d="M4.5 4.5a3 3 0 00-3 3v9a3 3 0 003 3h8.25a3 3 0 003-3v-9a3 3 0 00-3-3H4.5zM19.94 18.75l-2.69-2.69V7.94l2.69-2.69c.944-.945 2.56-.276 2.56 1.06v11.38c0 1.336-1.616 2.005-2.56 1.06z" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Drag & drop your videos here</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">or</p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-full bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Browse files
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={VIDEO_ACCEPT}
              multiple
              hidden
              onChange={(event) => { addFiles(event.target.files); event.target.value = null; }}
            />
          </div>

          {items.length > 1 && (
            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/60">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span>{completedCount} of {items.length} completed</span>
                <span>{remainingCount > 0 ? `${remainingCount} remaining` : failedCount > 0 ? 'No files remaining' : 'All done'}</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div className="h-full rounded-full bg-emerald-500 transition-all duration-300" style={{ width: `${overallPercent}%` }} />
              </div>
              {failedCount > 0 && (
                <p className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">{failedCount} failed or canceled</p>
              )}
            </div>
          )}

          {items.length > 0 && (
            <ul className="mt-5 space-y-3">
              {items.map((item) => {
                const statusMeta = STATUS_META[item.status] || STATUS_META.queued;
                return (
                  <li key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white" title={item.name}>{item.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {formatBytes(item.size)}
                          {item.meta?.duration != null && ` · ${formatDuration(item.meta.duration)}`}
                          {item.meta?.width != null && ` · ${item.meta.width}×${item.meta.height}`}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className={`text-xs font-semibold ${statusMeta.tone}`}>{statusMeta.label}</span>
                        {item.status === 'uploading' && (
                          <button
                            type="button"
                            onClick={() => cancelItem(item.id)}
                            className="rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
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
                            className="rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700"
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
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${item.status === 'done' ? 'bg-emerald-500' : 'bg-blue-600'}`}
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{item.progress}%</span>
                          {item.status === 'uploading' && <span>{formatEta(item.eta)}</span>}
                        </div>
                      </div>
                    )}

                    {item.status === 'invalid' && (
                      <ul className="mt-2 space-y-1">
                        {item.errors.map((message) => (
                          <li key={message} className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5 shrink-0">
                              <path fillRule="evenodd" d="M18 10A8 8 0 11 2 10a8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
                            </svg>
                            {message}
                          </li>
                        ))}
                      </ul>
                    )}

                    {item.status === 'error' && item.error && (
                      <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">{item.error}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <p className="text-xs text-slate-400 dark:text-slate-500">
            Add details and click Submit on each video to start processing &amp; AI review.
          </p>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-full border border-slate-200 bg-white px-5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {busy ? 'Cancel & close' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
