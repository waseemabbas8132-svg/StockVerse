import { useEffect, useMemo } from 'react';
import useAssetMetadataForm, { ASSET_LICENSES } from '../hooks/useAssetMetadataForm';
import AIReviewCard from './ai/AIReviewCard';
import KeywordMenuButton from './KeywordMenuButton';
import ReleasesPanel from './ReleasesPanel';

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
      <select
        name={name}
        value={value}
        onChange={onChange}
        disabled={disabled}
        className={`${underline(required)} appearance-none pr-6 disabled:cursor-not-allowed disabled:opacity-50`}
      >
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

const DATE_FORMAT = { year: 'numeric', month: 'long', day: 'numeric' };

function formatDate(isoString) {
  return isoString ? new Date(isoString).toLocaleDateString('en-US', DATE_FORMAT) : '—';
}

/**
 * Read-only view for content that's already been through review (Recently
 * reviewed / Marketplace catalog tabs) — the metadata is locked in at that
 * point, so this shows what was submitted rather than an editable form with
 * Save/Submit actions that no longer apply.
 */
function ReadOnlyDetails({ image }) {
  const keywords = (image.metadata?.keywords || '')
    .split(',')
    .map((keyword) => keyword.trim())
    .filter(Boolean);
  const status = (image.review_status || '').toLowerCase();
  const reviewedLabel = status === 'approved' ? 'Date approved' : status === 'rejected' ? 'Date rejected' : 'Date reviewed';

  return (
    <div className="flex-1 overflow-y-auto px-5 py-4">
      <img src={image.image_url} alt={image.filename} className="mb-4 h-48 w-full rounded-xl object-cover" />
      <h3 className="mb-1 truncate text-lg font-bold text-slate-900" title={image.filename}>{image.filename}</h3>
      <p className="mb-4 text-sm text-slate-400">{image.id}</p>

      <div className="mb-4 space-y-2 border-b border-slate-100 pb-4 text-sm text-slate-600">
        <p className="flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 text-slate-400"><path d="M2.5 3A1.5 1.5 0 001 4.5v.793c.026.009.051.02.076.032L9.573 9.2a.75.75 0 00.855 0l8.497-3.875A.235.235 0 0119 5.293V4.5A1.5 1.5 0 0017.5 3h-15z" /><path d="M19 6.955l-7.917 3.614a2.25 2.25 0 01-1.866 0L1.3 6.955A.235.235 0 001 7.176V15.5A1.5 1.5 0 002.5 17h15a1.5 1.5 0 001.5-1.5V7.176a.235.235 0 00-.3-.221z" /></svg>
          Date submitted: {formatDate(image.created_at)}
        </p>
        <p className="flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 text-slate-400"><path d="M10 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" /><path fillRule="evenodd" d="M.664 10.59a1.651 1.651 0 010-1.186A10.004 10.004 0 0110 3c4.257 0 7.893 2.66 9.336 6.41.147.381.146.804 0 1.186A10.004 10.004 0 0110 17c-4.257 0-7.893-2.66-9.336-6.41zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd" /></svg>
          {reviewedLabel}: {formatDate(image.review_completed_at)}
        </p>
      </div>

      <div className="space-y-4">
        <div className="border-b border-slate-100 pb-4">
          <span className="mb-1 block text-[15px] text-slate-500">Description</span>
          <p className="text-[15px] text-slate-900">{image.metadata?.description || '—'}</p>
        </div>

        <div className="border-b border-slate-100 pb-4">
          <span className="mb-1 block text-[15px] text-slate-500">Category 1</span>
          <p className="text-[15px] text-slate-900">{image.metadata?.category || '—'}</p>
        </div>

        {image.metadata?.sub_category && (
          <div className="border-b border-slate-100 pb-4">
            <span className="mb-1 block text-[15px] text-slate-500">Category 2 <span className="text-slate-400">(optional)</span></span>
            <p className="text-[15px] text-slate-900">{image.metadata.sub_category}</p>
          </div>
        )}

        <div className="pb-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[15px] text-slate-500">Minimum 7 unique keywords</span>
            <span className="text-xs text-slate-400">{keywords.length}/50 Keywords</span>
          </div>
          {keywords.length === 0 ? (
            <p className="text-sm text-slate-400">There are no keywords added.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {keywords.map((keyword) => (
                <span key={keyword} className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
                  {keyword}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ImageDetailsDrawer({
  imageId,
  selectedIds = [],
  readOnly = false,
  onSaved,
  onSubmitted,
  onBulkSaved,
  onBulkSubmitted,
  refreshSignal = 0,
}) {
  const {
    image,
    loading,
    saving,
    submitting,
    formState,
    categoryOptions,
    subcategoryOptions,
    hasSubcategories,
    handleChange,
    applyValues,
    keywords,
    keywordInput,
    setKeywordInput,
    addKeyword,
    removeKeyword,
    handleKeywordKeyDown,
    save,
    submit,
    saveMany,
    submitMany,
    refresh,
    toast,
    setToast,
  } = useAssetMetadataForm(imageId, { onSaved, onSubmitted });

  // Parent bumps refreshSignal when polling detects this image's review finished.
  useEffect(() => {
    if (refreshSignal > 0) refresh();
  }, [refreshSignal, refresh]);

  // When more than one image is selected, Save/Submit apply the current form's
  // content to every selected image; otherwise they act on the open image only.
  const bulkIds = selectedIds.length > 1 ? selectedIds : [];
  const isBulk = bulkIds.length > 1;

  const handleSave = async () => {
    if (isBulk) {
      const done = await saveMany(bulkIds);
      if (done && done.length > 0) onBulkSaved?.(done);
    } else {
      await save();
    }
  };

  const handleSubmit = async () => {
    if (isBulk) {
      const done = await submitMany(bulkIds);
      if (done && done.length > 0) onBulkSubmitted?.(done);
    } else {
      await submit();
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
      // addKeyword handles dedup, the 50-keyword cap and English-only
      // stripping per entry — same rules as typing them one by one.
      parts.forEach((part) => addKeyword(part));
      setToast(`Added ${parts.length} keyword${parts.length === 1 ? '' : 's'} from the clipboard.`);
    } catch {
      setToast('Could not read the clipboard — allow clipboard access and try again.');
    }
  };

  const keywordChips = useMemo(() => keywords.map((keyword) => (
    <button
      key={keyword}
      type="button"
      onClick={() => removeKeyword(keyword)}
      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200"
    >
      {keyword}
      <span aria-hidden="true">×</span>
    </button>
  )), [keywords, removeKeyword]);

  return (
    <div className="flex h-full w-full flex-col bg-white" role="region" aria-label="Image details">
        {!image || loading ? (
          <div className="flex flex-1 items-center justify-center">
            <p className="text-sm text-slate-400">{loading ? 'Loading details…' : ''}</p>
          </div>
        ) : readOnly ? (
          <ReadOnlyDetails image={image} />
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {isBulk && (
                <div className="mb-4 rounded-xl bg-blue-50 px-4 py-3 text-xs font-medium text-blue-700">
                  Editing {bulkIds.length} images together — Save or Submit will apply this content to all of them.
                </div>
              )}
              <img src={image.image_url} alt={image.filename} className="mb-4 h-48 w-full rounded-xl object-cover" />
              <h3 className="mb-4 truncate text-lg font-bold text-slate-900" title={image.filename}>
                {image.filename}
              </h3>

              {!isBulk && (
                <div className="mb-6 border-b border-slate-100 pb-6">
                  <AIReviewCard
                    image={image}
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
                </div>
              )}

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

                {/* Shutterstock-style Releases panel replaces the old
                    Rights & Releases toggle chips — only while the upload is
                    still a draft (the submit flow). Once submitted it's on
                    the Pending/Recently reviewed tabs where releases can no
                    longer be edited, so the panel intentionally disappears.
                    Hidden in bulk mode too: a release is a per-asset legal
                    document, not something to blanket-apply to a selection. */}
                {!isBulk && image.status === 'draft' && (
                  <ReleasesPanel
                    uploadId={image.id}
                    attachedReleases={image.releases || []}
                  />
                )}

                <Field label="License" required>
                  <SelectField name="license" value={formState.license} onChange={handleChange} options={ASSET_LICENSES} required />
                </Field>
              </div>

              {toast && <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">{toast}</p>}
            </div>

            <div className="flex gap-3 border-t border-slate-100 p-4">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || submitting}
                className="flex-1 rounded-full border-2 border-slate-900 px-4 py-2.5 text-sm font-bold text-slate-900 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? 'Saving…' : isBulk ? `Save to ${bulkIds.length}` : 'Save'}
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={saving || submitting}
                className="flex-1 rounded-full bg-rose-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Submitting…' : isBulk ? `Submit ${bulkIds.length}` : 'Submit'}
              </button>
            </div>
          </>
        )}
    </div>
  );
}
