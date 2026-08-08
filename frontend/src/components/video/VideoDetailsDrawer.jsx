import { useEffect, useState } from 'react';
import api from '../../services/api';
import useAssetMetadataForm, { ASSET_LICENSES } from '../../hooks/useAssetMetadataForm';
import AIReviewCard from '../ai/AIReviewCard';
import KeywordMenuButton from '../KeywordMenuButton';
import { formatBytes, formatDuration } from '../../utils/videoValidation';

/**
 * Right-side sliding sidebar for a video — same shape and same
 * useAssetMetadataForm/endpoints as ImageDetailsDrawer (a video is just an
 * Upload with content_type=video, so title/description/category/keywords/etc.
 * save and submit through the identical /contributor/uploads + /submit
 * routes). This is where the contributor actually enters that information;
 * VideoPreviewModal stays the read-only quick-look from the portfolio grid.
 */

const TOGGLE_FIELDS = [
  { name: 'commercial', label: 'Commercial' },
  { name: 'editorial', label: 'Editorial' },
  { name: 'ai_generated', label: 'AI Generated' },
  { name: 'people_visible', label: 'People Visible' },
  { name: 'property_release', label: 'Property Release' },
  { name: 'model_release', label: 'Model Release' },
];

const underline = (required) => `w-full border-0 border-b bg-transparent px-0 py-2 text-[15px] text-slate-900 outline-none transition focus:border-slate-900 ${
  required ? 'border-slate-300 border-solid' : 'border-slate-300 border-dashed'
}`;

function Field({ label, required, hint, counter, children }) {
  return (
    <div className="border-b border-slate-100 pb-4">
      <span className="mb-1 block text-[15px] text-slate-500">
        {label}
        {!required && <span className="text-slate-400"> (optional)</span>}
      </span>
      {children}
      {(hint || counter) && (
        <div className="mt-1.5 flex items-center justify-between text-xs">
          <span className="text-sky-600">{hint}</span>
          <span className="text-slate-400">{counter}</span>
        </div>
      )}
    </div>
  );
}

function SelectField({ name, value, onChange, options, required, disabled }) {
  return (
    <div className="relative">
      <select name={name} value={value} onChange={onChange} disabled={disabled} className={`${underline(required)} appearance-none pr-6 disabled:cursor-not-allowed disabled:opacity-50`}>
        <option value="">Select</option>
        {options.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400">
        <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
      </svg>
    </div>
  );
}

/** Radio-style chip — Rights & Releases is a single mutually-exclusive choice, not independent checkboxes. */
function ToggleChip({ name, label, checked, onChange }) {
  return (
    <label className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
      checked ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
    }`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      {label}
    </label>
  );
}

export default function VideoDetailsDrawer({ videoId, onSaved, onSubmitted, refreshSignal = 0 }) {
  const {
    image: video,
    loading,
    saving,
    submitting,
    formState,
    categoryOptions,
    subcategoryOptions,
    hasSubcategories,
    handleChange,
    setRightsRelease,
    applyValues,
    keywords,
    keywordInput,
    setKeywordInput,
    addKeyword,
    removeKeyword,
    handleKeywordKeyDown,
    save,
    submit,
    refresh,
    toast,
    setToast,
  } = useAssetMetadataForm(videoId, { onSaved, onSubmitted });

  const [retrying, setRetrying] = useState(false);

  // Parent bumps refreshSignal when polling detects this video's review finished.
  useEffect(() => {
    if (refreshSignal > 0) refresh();
  }, [refreshSignal, refresh]);

  const canRetry = video && ['pending_ai', 'rejected'].includes((video.review_status || '').toLowerCase());

  const handleRetry = async () => {
    if (!video) return;
    setRetrying(true);
    try {
      await api.post(`/contributor/videos/${video.id}/retry-review`);
      setToast('AI review restarted.');
      refresh();
    } catch {
      setToast('Could not restart the review — please try again.');
    } finally {
      setRetrying(false);
    }
  };

  const clearAllKeywords = () => keywords.forEach((keyword) => removeKeyword(keyword));

  const copyKeywords = async () => {
    try {
      await navigator.clipboard.writeText(keywords.join(', '));
      setToast(`Copied ${keywords.length} keyword${keywords.length === 1 ? '' : 's'} to the clipboard.`);
    } catch {
      setToast('Could not access the clipboard.');
    }
  };

  const pasteKeywords = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const parts = text.split(',').map((part) => part.trim()).filter(Boolean);
      if (parts.length === 0) {
        setToast('The clipboard has no comma-separated keywords.');
        return;
      }
      parts.forEach((part) => addKeyword(part));
      setToast(`Added ${parts.length} keyword${parts.length === 1 ? '' : 's'} from the clipboard.`);
    } catch {
      setToast('Could not read the clipboard — allow clipboard access and try again.');
    }
  };
  const keywordChips = keywords.map((keyword) => (
    <button
      key={keyword}
      type="button"
      onClick={() => removeKeyword(keyword)}
      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200"
    >
      {keyword}
      <span aria-hidden="true">×</span>
    </button>
  ));

  const specs = video ? [
    ['Resolution', video.resolution || '—'],
    ['FPS', video.fps != null ? video.fps.toFixed(1) : '—'],
    ['Duration', formatDuration(video.duration)],
    ['Codec', (video.codec || '—').toUpperCase()],
    ['Bitrate', video.bitrate ? `${(video.bitrate / 1_000_000).toFixed(1)} Mbps` : '—'],
    ['File size', formatBytes(video.file_size)],
  ] : [];

  return (
    <div className="flex h-full w-full flex-col bg-white" role="region" aria-label="Video details">
        {!video || loading ? (
          <div className="flex flex-1 items-center justify-center">
            <p className="text-sm text-slate-400">{loading ? 'Loading details…' : ''}</p>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <video
                src={video.video_url}
                poster={video.preview_image_url || video.thumbnail_url || undefined}
                controls
                muted
                playsInline
                preload="metadata"
                className="mb-4 h-48 w-full rounded-xl bg-slate-950 object-cover"
              />
              <h3 className="mb-4 truncate text-lg font-bold text-slate-900" title={video.filename}>
                {video.filename}
              </h3>

              {/* AI review — same card as images (scores, quality checklist,
                  detected objects, keyword/title/description suggestions,
                  timeline); AIReviewCard already knows videos have no
                  pre-submit frame to suggest from, so it skips straight to
                  the real post-review suggestions once one exists. */}
              <div className="mb-6 border-b border-slate-100 pb-6">
                <AIReviewCard
                  image={video}
                  formState={formState}
                  keywords={keywords}
                  onAcceptKeyword={(keyword) => {
                    addKeyword(keyword);
                    setToast('Keywords updated.');
                  }}
                  onApplyTitle={(title) => {
                    applyValues({ title });
                    setToast('AI title applied — you can still edit it.');
                  }}
                  onApplyDescription={(description) => {
                    applyValues({ description });
                    setToast('AI description applied — you can still edit it.');
                  }}
                />
                {canRetry && (
                  <button
                    type="button"
                    onClick={handleRetry}
                    disabled={retrying}
                    className="mt-3 w-full rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
                  >
                    {retrying ? 'Re-queuing…' : 'Retry AI review'}
                  </button>
                )}
              </div>

              {/* Technical specs */}
              <div className="mb-6 grid grid-cols-2 gap-2">
                {specs.map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-slate-50 px-3 py-2">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
                    <dd className="mt-0.5 truncate text-sm font-semibold text-slate-900">{value}</dd>
                  </div>
                ))}
              </div>

              <div className="space-y-4">
                <Field label="Title" required>
                  <input name="title" type="text" value={formState.title} onChange={handleChange} className={underline(true)} />
                </Field>

                <Field label="Description" required hint="Minimum 5 words" counter={`${formState.description.length}/2048`}>
                  <textarea name="description" rows={2} value={formState.description} onChange={handleChange} className={`${underline(true)} resize-none`} />
                </Field>

                <Field label={hasSubcategories ? 'Category 1' : 'Category'} required>
                  <SelectField name="category" value={formState.category} onChange={handleChange} options={categoryOptions} required />
                </Field>

                {hasSubcategories && (
                  <Field label="Category 2">
                    <SelectField
                      name="sub_category"
                      value={formState.sub_category}
                      onChange={handleChange}
                      options={subcategoryOptions}
                    />
                  </Field>
                )}

                <div className="border-b border-slate-100 pb-4">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[15px] text-slate-500">Keywords</span>
                    <KeywordMenuButton
                      keywordCount={keywords.length}
                      onCopy={copyKeywords}
                      onPaste={pasteKeywords}
                      onClear={clearAllKeywords}
                    />
                  </div>
                  <input
                    type="text"
                    value={keywordInput}
                    onChange={(event) => setKeywordInput(event.target.value)}
                    onKeyDown={handleKeywordKeyDown}
                    placeholder="Press Enter to add"
                    className={underline(true)}
                  />
                  <div className="mt-1.5 flex items-center justify-between text-xs">
                    <span className="text-sky-600">Minimum 7 unique keywords</span>
                    <span className="text-slate-400">{keywords.length}/50 Keywords</span>
                  </div>
                  {keywords.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-400">There are no keywords added.</p>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-1.5">{keywordChips}</div>
                  )}
                </div>

                <div className="border-b border-slate-100 pb-4">
                  <p className="mb-2 text-[15px] text-slate-500">Rights &amp; Releases</p>
                  <div className="flex flex-wrap gap-2">
                    {TOGGLE_FIELDS.map((field) => (
                      <ToggleChip
                        key={field.name}
                        name="rights_release"
                        label={field.label}
                        checked={!!formState[field.name]}
                        onChange={() => setRightsRelease(field.name)}
                      />
                    ))}
                  </div>
                </div>

                <Field label="License" required>
                  <SelectField name="license" value={formState.license} onChange={handleChange} options={ASSET_LICENSES} required />
                </Field>
              </div>

              {toast && <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">{toast}</p>}
            </div>

            <div className="flex gap-3 border-t border-slate-100 p-4">
              <button
                type="button"
                onClick={save}
                disabled={saving || submitting}
                className="flex-1 rounded-full border-2 border-slate-900 px-4 py-2.5 text-sm font-bold text-slate-900 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={saving || submitting}
                className="flex-1 rounded-full bg-rose-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Submitting…' : 'Submit'}
              </button>
            </div>
          </>
        )}
    </div>
  );
}
