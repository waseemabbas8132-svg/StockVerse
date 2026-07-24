import { memo, useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import ScoreProgress from './ScoreProgress';
import QualityChecklist from './QualityChecklist';
import SuggestionCard from './SuggestionCard';
import Timeline from './Timeline';
import KeywordChip from './KeywordChip';
import ObjectChip from './ObjectChip';

/* ---------- derived scores (client-side; backend provides overall + technical) ---------- */

/** Completeness of contributor-entered metadata, 0-100. */
function computeMetadataScore(formState, keywords) {
  let score = 0;
  if (formState.title?.trim()) score += 20;
  if (formState.description?.trim()) score += 20;
  if (formState.category) score += 15;
  score += Math.min(keywords.length, 7) / 7 * 30;
  if (formState.license) score += 15;
  return Math.round(score);
}

/** Licensing/commercial readiness: watermark-free, original, releases in order. */
function computeCommercialScore(review, formState) {
  const ocr = review?.checks?.ocr?.score ?? 100;
  const duplicate = review?.checks?.duplicate?.score ?? 100;
  let score = Math.round(ocr * 0.5 + duplicate * 0.5);
  // People visible without a model release caps commercial readiness.
  if (formState.people_visible && !formState.model_release) score = Math.min(score, 60);
  return score;
}

/* ---------- marketplace status ---------- */

const MARKETPLACE = {
  approved: { label: 'Eligible', className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  rejected: { label: 'Not Eligible', className: 'bg-rose-50 text-rose-700 ring-rose-200' },
  published: { label: 'Published', className: 'bg-blue-50 text-blue-700 ring-blue-200' },
  reviewing: { label: 'Pending Review', className: 'bg-amber-50 text-amber-700 ring-amber-200' },
  submitted: { label: 'Pending Review', className: 'bg-amber-50 text-amber-700 ring-amber-200' },
  manual_review: { label: 'Manual Review', className: 'bg-violet-50 text-violet-700 ring-violet-200' },
  draft: { label: 'Not Submitted', className: 'bg-slate-100 text-slate-600 ring-slate-200' },
};

/* ---------- AI text suggestions (derived from detected objects / scene tags) ---------- */

const titleCase = (value) => value.replace(/\b\w/g, (char) => char.toUpperCase());

function buildSuggestions(review) {
  // Prefer the AI engine's server-generated metadata (engine >= 1.2.0).
  const ai = review?.ai_metadata;
  if (ai && (ai.title || ai.keywords?.length)) {
    return {
      title: ai.title || '',
      description: ai.description || '',
      keywords: ai.keywords || [],
    };
  }

  // Fallback for older reports: derive from detected objects / scene tags.
  const objects = review?.detected_objects ?? [];
  const scenes = review?.scene_tags ?? [];
  const subjects = [...new Set([...objects, ...scenes])];
  if (subjects.length === 0) return { title: '', description: '', keywords: [] };

  const main = subjects.slice(0, 3).join(', ');
  return {
    title: titleCase(`${main} — high quality stock photo`),
    description: `High-quality image featuring ${subjects.slice(0, 5).join(', ')}. Suitable for commercial and editorial projects, websites, and marketing materials.`,
    keywords: subjects.slice(0, 15),
  };
}

function SectionTitle({ children }) {
  return <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{children}</h4>;
}

/** Keyword chips + suggested title/description "Use" blocks — shared by the
 * post-review suggestions (from the real AI review) and the pre-submit
 * draft suggestions (from the fast /suggest endpoint, before any review
 * has run). Same shape, same interactions, two different data sources. */
function SuggestedMetadataBlocks({
  keywords: suggestedKeywords, title, description,
  existingKeywords, dismissed, onDismiss, onAcceptKeyword, onApplyTitle, onApplyDescription,
}) {
  const visibleKeywords = suggestedKeywords.filter(
    (keyword) => !dismissed.includes(keyword) && !existingKeywords.includes(keyword)
  );

  return (
    <>
      {visibleKeywords.length > 0 && (
        <div>
          <SectionTitle>AI Suggested Keywords</SectionTitle>
          <div className="flex flex-wrap gap-1.5">
            {visibleKeywords.map((keyword) => (
              <KeywordChip key={keyword} label={keyword} onAccept={onAcceptKeyword} onRemove={onDismiss} />
            ))}
          </div>
          <button
            type="button"
            onClick={() => visibleKeywords.forEach(onAcceptKeyword)}
            className="mt-2 text-xs font-semibold text-sky-600 hover:text-sky-800"
          >
            Accept all
          </button>
        </div>
      )}

      {title && (
        <div>
          <SectionTitle>AI Suggested Title</SectionTitle>
          <div className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
            <p className="text-xs text-slate-600">{title}</p>
            <button
              type="button"
              onClick={() => onApplyTitle(title)}
              className="shrink-0 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-slate-700"
            >
              Use
            </button>
          </div>
        </div>
      )}

      {description && (
        <div>
          <SectionTitle>AI Suggested Description</SectionTitle>
          <div className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
            <p className="text-xs text-slate-600">{description}</p>
            <button
              type="button"
              onClick={() => onApplyDescription(description)}
              className="shrink-0 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-slate-700"
            >
              Use
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------- status banner cards ---------- */

function StatusCard({ reviewStatus }) {
  if (reviewStatus === 'approved') {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-emerald-800">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white">✓</span>
          Approved
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-emerald-700">
          Your image passed all AI quality checks. This image is eligible for marketplace publishing.
        </p>
      </div>
    );
  }
  if (reviewStatus === 'published') {
    return (
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-blue-800">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-500 text-white">✓</span>
          Published
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-blue-700">
          Your image passed all AI quality checks and is now live in the marketplace catalog.
        </p>
      </div>
    );
  }
  if (reviewStatus === 'submitted') {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-amber-800">
          <svg className="h-4 w-4 animate-spin text-amber-600" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
          Queued for AI Review
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-amber-700">
          Your submission is queued — the automated review starts momentarily.
        </p>
      </div>
    );
  }
  if (reviewStatus === 'reviewing') {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-amber-800">
          <svg className="h-4 w-4 animate-spin text-amber-600" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
          Review in Progress
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-amber-700">
          Your image is currently being analyzed. Please wait…
        </p>
      </div>
    );
  }
  if (reviewStatus === 'pending_ai') {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm font-bold text-slate-700">Review Could Not Be Completed</p>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
          The AI review service was unavailable. Your image is stored safely — it will be reviewed
          once the service is back, or you can re-submit it.
        </p>
      </div>
    );
  }
  if (reviewStatus === 'manual_review') {
    return (
      <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-violet-800">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-violet-500 text-white">i</span>
          Needs Manual Review
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-violet-700">
          The AI score was close to the approval threshold — a member of our team will make the final call.
        </p>
      </div>
    );
  }
  if (reviewStatus === 'rejected') {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-rose-800">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-white">✕</span>
          Image Rejected
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-rose-700">
          The issues below must be fixed before this image can be published. Expand each one for the fix.
        </p>
      </div>
    );
  }
  return null;
}

/* ---------- main card ---------- */

function AIReviewCard({ image, formState, keywords, onAcceptKeyword, onApplyTitle, onApplyDescription }) {
  const review = image?.review;
  const reviewStatus = (image?.review_status || 'draft').toLowerCase();
  const [dismissed, setDismissed] = useState([]);

  // Fast, non-judgmental suggestions for a draft that hasn't been through
  // real AI review yet (review only runs on Submit now — see
  // backend/app/Observers/UploadObserver.php). Auto-fetched once per image,
  // cached server-side after the first call (Upload.ai_suggestions) so
  // re-opening the drawer doesn't re-hit the AI service every time. A video
  // needs its first-frame thumbnail first (ExtractVideoMetadataJob grabs
  // this at upload time) since the suggest model only analyzes still images.
  const [draftSuggestions, setDraftSuggestions] = useState(image?.ai_suggestions ?? null);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestFailed, setSuggestFailed] = useState(false);
  const needsDraftSuggestions = !review && reviewStatus === 'draft'
    && (image?.content_type !== 'video' || Boolean(image?.thumbnail_url));

  useEffect(() => {
    setDraftSuggestions(image?.ai_suggestions ?? null);
    setSuggestFailed(false);
  }, [image?.id]);

  useEffect(() => {
    // Deliberately NOT depending on draftSuggestions/suggestLoading here —
    // both are set BY this same effect, so including them would make React
    // treat the effect's own state transition as "dependencies changed",
    // run the cleanup (marking the in-flight request `cancelled`) and
    // silently discard the real response before it ever rendered. Reading
    // them once via closure (not as reactive deps) is intentional.
    if (!needsDraftSuggestions || draftSuggestions || !image?.id) return undefined;
    let cancelled = false;
    setSuggestLoading(true);
    api.post(`/contributor/uploads/${image.id}/suggest`)
      .then((response) => { if (!cancelled) setDraftSuggestions(response.data.suggestions); })
      .catch(() => { if (!cancelled) setSuggestFailed(true); })
      .finally(() => { if (!cancelled) setSuggestLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsDraftSuggestions, image?.id]);

  const suggestions = useMemo(() => buildSuggestions(review), [review]);

  const metadataScore = computeMetadataScore(formState, keywords);
  const commercialScore = computeCommercialScore(review, formState);
  const marketplace = MARKETPLACE[reviewStatus] || MARKETPLACE.draft;

  const reasons = review?.reasons ?? [];
  const suggestionTexts = review?.suggestions ?? [];
  const warnings = review?.warnings ?? [];
  const warningSuggestions = review?.warning_suggestions ?? [];
  const detectedObjects = [...new Set([...(review?.detected_objects ?? []), ...(review?.scene_tags ?? [])])];

  const timelineEvents = [
    { label: 'Uploaded', at: image?.created_at || image?.uploaded_at, done: true },
    { label: 'AI Review Started', at: image?.review_started_at, done: Boolean(image?.review_started_at), active: reviewStatus === 'reviewing' },
    { label: 'AI Review Completed', at: image?.review_completed_at, done: Boolean(image?.review_completed_at) },
    { label: 'Published', at: null, done: reviewStatus === 'published' },
  ];

  // Nothing reviewed yet and not in progress → compact "awaiting" panel,
  // plus fast pre-submit keyword/title/description suggestions (video
  // included, once its first-frame thumbnail is ready — see needsDraftSuggestions).
  if (!review && reviewStatus === 'draft') {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <SectionTitle>AI Review</SectionTitle>
          <p className="text-xs text-slate-500">
            AI review hasn't started yet — it only runs once you finish the details below and click Submit.
          </p>
        </div>

        {suggestLoading && (
          <p className="flex items-center gap-2 text-xs text-slate-400">
            <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
            Generating AI keyword suggestions…
          </p>
        )}

        {!suggestLoading && suggestFailed && (
          <p className="text-xs text-slate-400">AI suggestions aren't available right now — you can still fill in details manually.</p>
        )}

        {!suggestLoading && draftSuggestions && (
          <SuggestedMetadataBlocks
            keywords={draftSuggestions.keywords || []}
            title={draftSuggestions.title}
            description={draftSuggestions.description}
            existingKeywords={keywords}
            dismissed={dismissed}
            onDismiss={(value) => setDismissed((current) => [...current, value])}
            onAcceptKeyword={onAcceptKeyword}
            onApplyTitle={onApplyTitle}
            onApplyDescription={onApplyDescription}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <SectionTitle>AI Review</SectionTitle>
          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${marketplace.className}`}>
            {marketplace.label}
          </span>
        </div>
        <StatusCard reviewStatus={reviewStatus} />
      </div>

      {!['reviewing', 'submitted'].includes(reviewStatus) && review && (
        <>
          <div className="space-y-3 rounded-xl border border-slate-100 bg-white p-4">
            <ScoreProgress label="Overall Score" value={image.overall_score ?? review.overall_score} />
            <ScoreProgress label="Technical" value={image.technical_score ?? review.technical_score} />
            <ScoreProgress label="Metadata" value={metadataScore} />
            <ScoreProgress label="Commercial" value={commercialScore} />
            <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
              {review.category?.category && (
                <span>
                  AI Category: <span className="font-semibold text-slate-700">
                    {review.category.category}{review.category.subcategory ? ` › ${review.category.subcategory}` : ''}
                  </span>
                </span>
              )}
              {(image.confidence ?? review.confidence) != null && (
                <span>Confidence: <span className="font-semibold text-slate-700">{image.confidence ?? review.confidence}%</span></span>
              )}
            </div>
          </div>

          {reviewStatus === 'rejected' && reasons.length > 0 && (
            <div>
              <SectionTitle>Reasons &amp; Fixes</SectionTitle>
              <div className="space-y-2">
                {reasons.map((reason, index) => (
                  <SuggestionCard
                    key={reason}
                    reason={reason}
                    suggestion={suggestionTexts[index]}
                    defaultOpen={index === 0}
                  />
                ))}
              </div>
            </div>
          )}

          {reviewStatus !== 'rejected' && warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-amber-800">
                Passed with warnings
              </p>
              <ul className="space-y-1.5 text-xs text-amber-800">
                {warnings.map((warning, index) => (
                  <li key={warning} className="leading-relaxed">
                    <span className="font-semibold">• {warning}</span>
                    {warningSuggestions[index] && (
                      <span className="block pl-3 text-amber-700">{warningSuggestions[index]}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <SectionTitle>Image Quality Summary</SectionTitle>
            <QualityChecklist checks={review.checks} />
          </div>

          {detectedObjects.length > 0 && (
            <div>
              <SectionTitle>Detected Objects</SectionTitle>
              <div className="flex flex-wrap gap-1.5">
                {detectedObjects.map((object) => <ObjectChip key={object} label={object} />)}
              </div>
            </div>
          )}

          <SuggestedMetadataBlocks
            keywords={suggestions.keywords}
            title={suggestions.title}
            description={suggestions.description}
            existingKeywords={keywords}
            dismissed={dismissed}
            onDismiss={(value) => setDismissed((current) => [...current, value])}
            onAcceptKeyword={onAcceptKeyword}
            onApplyTitle={onApplyTitle}
            onApplyDescription={onApplyDescription}
          />
        </>
      )}

      <div>
        <SectionTitle>Timeline</SectionTitle>
        <Timeline events={timelineEvents} />
      </div>
    </div>
  );
}

export default memo(AIReviewCard);
