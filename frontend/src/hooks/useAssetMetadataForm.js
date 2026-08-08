import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import { CATEGORIES, SUBCATEGORIES_BY_CATEGORY } from '../data/categoryTaxonomy';
import { CATEGORIES_BY_CONTENT_TYPE } from '../data/mediaTypeCategories';

// Same 20-category taxonomy customers browse on the guest site
// (CategoryPage.jsx) — a contributor picking "Jobs and careers" here is
// picking the exact category a customer can search/browse to. Kept under
// the original export name (ASSET_CATEGORIES) so every existing consumer
// (ImageDetailsDrawer, VideoDetailsDrawer, ContributorContentDetail) picks
// up the wider list with no import changes. This is the Photo taxonomy —
// Video/Illustration/Vector each get their own flat list instead (see
// categoryOptionsFor() below), since a contributor uploading through one of
// those flows shouldn't be picking from photo-oriented categories.
export const ASSET_CATEGORIES = CATEGORIES;

// Sub-category options for the Category 2 / Subcategory field, keyed by the
// selected main category — 24 per category, same list CategoryPage.jsx
// shows as browsable tiles. Only the Photo taxonomy has a Category 2 at all;
// Video/Illustration/Vector are flat lists (see hasSubcategoriesFor() below).
export { SUBCATEGORIES_BY_CATEGORY };

/** The right flat category list for this content type, or null for Photo (which uses ASSET_CATEGORIES + real Category 2 drill-down instead). */
export function categoryOptionsFor(contentType) {
  return CATEGORIES_BY_CONTENT_TYPE[contentType] || ASSET_CATEGORIES;
}

/** Only Photo has a genuine Category 2 (sub-category) concept. */
export function hasSubcategoriesFor(contentType) {
  return !contentType || contentType === 'image';
}

export const ASSET_LICENSES = ['Standard', 'Extended'];

// Rights & Releases is a single mutually-exclusive choice, not independent
// checkboxes — exactly one of these must be set before Submit (see
// setRightsRelease() and the required check in submit()/submitMany()).
export const RIGHTS_RELEASE_FIELDS = ['commercial', 'editorial', 'ai_generated', 'people_visible', 'property_release', 'model_release'];

const EMPTY_FORM_STATE = {
  title: '',
  description: '',
  category: '',
  sub_category: '',
  keywords: '',
  image_type: '',
  commercial: false,
  editorial: false,
  ai_generated: false,
  people_visible: false,
  property_release: false,
  model_release: false,
  // Standard is the overwhelmingly common choice — pre-selected so a
  // contributor only touches this field to upgrade to Extended.
  license: 'Standard',
};

const firstErrorMessage = (error, fallback) => {
  const backendErrors = error.response?.data?.errors;
  const firstFieldError = backendErrors ? Object.values(backendErrors)[0]?.[0] : null;
  return firstFieldError || error.response?.data?.message || fallback;
};

// Live (admin-managed) taxonomy from /public/categories, fetched once per
// session and shared across every form instance — every content type
// (image/video/illustration/vector) is independently admin-managed now, not
// just Photo. Grouped by content_type client-side from the one response.
// The hardcoded categoryTaxonomy.js / mediaTypeCategories.js lists stay as
// the fallback when the fetch fails (or hasn't resolved yet), so the form
// is never left with empty dropdowns.
let liveTaxonomyPromise = null;

const fetchLiveTaxonomy = () => {
  if (!liveTaxonomyPromise) {
    liveTaxonomyPromise = api.get('/public/categories')
      .then((response) => {
        const items = response.data.items || [];
        if (items.length === 0) return null;

        const byType = {};
        items.forEach((item) => {
          const type = item.content_type || 'image';
          if (!byType[type]) byType[type] = { categories: [], subcategoriesByCategory: {} };
          byType[type].categories.push(item.name);
          byType[type].subcategoriesByCategory[item.name] = item.sub_categories || [];
        });
        return byType;
      })
      .catch(() => {
        // Allow a retry on the next form mount instead of caching failure.
        liveTaxonomyPromise = null;
        return null;
      });
  }
  return liveTaxonomyPromise;
};

// Title/description/keywords are contributor-facing catalog text — kept to
// the plain-ASCII range (English letters, digits, standard punctuation) so
// the marketplace's search/keyword-matching stays consistent across every
// listing. Anything outside that range (Urdu, Arabic, CJK, Cyrillic, etc.)
// is stripped as the contributor types, rather than silently accepted and
// rejected later at Submit.
const ENGLISH_ONLY_FIELDS = new Set(['title', 'description']);
const stripNonEnglish = (text) => text.replace(/[^\x20-\x7E\n]/g, '');

export default function useAssetMetadataForm(imageId, { onSaved, onSubmitted } = {}) {
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(Boolean(imageId));
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState(EMPTY_FORM_STATE);
  const [keywords, setKeywords] = useState([]);
  const [keywordInput, setKeywordInputState] = useState('');
  const setKeywordInput = useCallback((value) => setKeywordInputState(stripNonEnglish(value)), []);
  const [toast, setToast] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [liveTaxonomy, setLiveTaxonomy] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchLiveTaxonomy().then((taxonomy) => {
      if (!cancelled && taxonomy) setLiveTaxonomy(taxonomy);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!imageId) {
      setImage(null);
      setLoading(false);
      setFormState(EMPTY_FORM_STATE);
      setKeywords([]);
      setKeywordInput('');
      setToast('');
      return undefined;
    }

    let cancelled = false;

    const fetchImage = async () => {
      setLoading(true);
      setToast('');
      try {
        const response = await api.get(`/contributor/images/${imageId}`);
        if (cancelled) return;

        const data = response.data;
        const initialKeywords = data.metadata?.keywords
          ? data.metadata.keywords.split(',').map((keyword) => keyword.trim()).filter(Boolean)
          : [];

        setImage(data);
        setFormState({
          title: data.metadata?.title || '',
          description: data.metadata?.description || '',
          category: data.metadata?.category || '',
          sub_category: data.metadata?.sub_category || '',
          keywords: initialKeywords,
          image_type: data.metadata?.image_type || '',
          commercial: data.metadata?.commercial ?? false,
          editorial: data.metadata?.editorial ?? false,
          ai_generated: data.metadata?.ai_generated ?? false,
          people_visible: data.metadata?.people_visible ?? false,
          property_release: data.metadata?.property_release ?? false,
          model_release: data.metadata?.model_release ?? false,
          license: data.metadata?.license || 'Standard',
        });
        setKeywords(initialKeywords);
      } catch (error) {
        console.error('Failed to load image details', error);
        if (!cancelled) setToast('Failed to load image details.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchImage();
    return () => {
      cancelled = true;
    };
  }, [imageId, refreshTick]);

  /** Re-fetch the current image (e.g. after its AI review completes). */
  const refresh = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  /** Merge partial values into the form (used by AI "Use suggestion" actions). */
  const applyValues = useCallback((partial) => {
    setFormState((current) => ({ ...current, ...partial }));
  }, []);

  // Comma-separated input ("cd,bs") adds every part as its own keyword —
  // same whether it arrives from typing + Enter, a clipboard paste, or an
  // AI-suggested keyword (a single word/phrase with no comma is just the
  // one-element case of this, so every caller can use this uniformly).
  const addKeyword = useCallback((input) => {
    const parts = input.split(',').map((part) => stripNonEnglish(part).trim()).filter(Boolean);
    setKeywords((current) => {
      let next = current;
      for (const part of parts) {
        if (next.length >= 50) break;
        if (!next.includes(part)) next = [...next, part];
      }
      return next;
    });
    setKeywordInput('');
  }, []);

  const removeKeyword = useCallback((value) => {
    setKeywords((current) => current.filter((keyword) => keyword !== value));
  }, []);

  const handleKeywordKeyDown = useCallback((event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addKeyword(keywordInput);
    }
  }, [addKeyword, keywordInput]);

  const handleChange = useCallback((event) => {
    const { name, value, type, checked } = event.target;
    let parsedValue = type === 'checkbox'
      ? checked
      : type === 'radio'
        ? value === 'true'
        : value;

    if (typeof parsedValue === 'string' && ENGLISH_ONLY_FIELDS.has(name)) {
      parsedValue = stripNonEnglish(parsedValue);
    }

    setFormState((current) => {
      // Changing the main category invalidates whatever sub_category was
      // picked under the OLD category (Category 2's options are dependent
      // on Category 1 — see SUBCATEGORIES_BY_CATEGORY) — clear it so the
      // form never silently submits a subcategory that doesn't belong to
      // the newly-selected category.
      if (name === 'category' && parsedValue !== current.category) {
        return { ...current, category: parsedValue, sub_category: '' };
      }
      return { ...current, [name]: parsedValue };
    });
  }, []);

  /**
   * Rights & Releases is a single mutually-exclusive choice (see
   * RIGHTS_RELEASE_FIELDS) — picking one clears every other flag in the
   * group, so exactly one (or none, before the contributor has chosen yet)
   * is ever true.
   */
  const setRightsRelease = useCallback((fieldName) => {
    setFormState((current) => {
      const next = { ...current };
      RIGHTS_RELEASE_FIELDS.forEach((field) => { next[field] = field === fieldName; });
      return next;
    });
  }, []);

  const buildPayload = useCallback(() => ({
    ...formState,
    keywords: keywords.join(', '),
  }), [formState, keywords]);

  /** Mirrors the backend's Submit-only required checks (see AuthController::submitContent) — same message either way, checked client-side first so a contributor isn't sent to the server just to be told to pick a license. The old "exactly one Rights & Releases option" rule is gone on both sides: that section was replaced by the Releases panel (attach a real signed release document), enforced by the review pipeline's model-release gate rather than a form toggle. */
  const submitValidationError = useCallback(() => {
    if (keywords.length === 0) return 'Please add at least one keyword before submitting.';
    if (!formState.license) return 'Please choose a license before submitting.';
    return null;
  }, [formState, keywords]);

  const save = useCallback(async () => {
    if (!image) return null;

    setSaving(true);
    setToast('');
    try {
      const response = await api.patch(`/contributor/uploads/${image.id}`, buildPayload());
      setToast('Saved.');
      onSaved?.(response.data.upload);
      return response.data.upload;
    } catch (error) {
      console.error('Save failed', error);
      setToast(firstErrorMessage(error, 'Save failed. Please try again.'));
      return null;
    } finally {
      setSaving(false);
    }
  }, [image, buildPayload, onSaved]);

  const submit = useCallback(async () => {
    if (!image) return null;

    const validationError = submitValidationError();
    if (validationError) {
      setToast(validationError);
      return null;
    }

    setSubmitting(true);
    setToast('');
    try {
      const response = await api.post(`/contributor/content/${image.id}/submit`, buildPayload());
      setToast('Content submitted successfully.');
      onSubmitted?.(response.data.upload);
      return response.data.upload;
    } catch (error) {
      console.error('Submit failed', error);
      setToast(firstErrorMessage(error, 'Submission failed. Please check your fields and try again.'));
      return null;
    } finally {
      setSubmitting(false);
    }
  }, [image, submitValidationError, buildPayload, onSubmitted]);

  // Applies the CURRENT form payload to every id in `ids` (bulk apply-to-all).
  // Returns the array of ids that succeeded, or null on a hard failure.
  const saveMany = useCallback(async (ids) => {
    if (!ids || ids.length === 0) return null;

    setSaving(true);
    setToast('');
    try {
      const payload = buildPayload();
      const results = await Promise.allSettled(
        ids.map((id) => api.patch(`/contributor/uploads/${id}`, payload))
      );
      const succeeded = ids.filter((_, index) => results[index].status === 'fulfilled');
      setToast(succeeded.length === ids.length ? 'Saved.' : `Saved ${succeeded.length}/${ids.length}.`);
      return succeeded;
    } catch (error) {
      console.error('Bulk save failed', error);
      setToast(firstErrorMessage(error, 'Save failed. Please try again.'));
      return null;
    } finally {
      setSaving(false);
    }
  }, [buildPayload]);

  const submitMany = useCallback(async (ids) => {
    if (!ids || ids.length === 0) return null;

    const validationError = submitValidationError();
    if (validationError) {
      setToast(validationError);
      return null;
    }

    setSubmitting(true);
    setToast('');
    try {
      const payload = buildPayload();
      const results = await Promise.allSettled(
        ids.map((id) => api.post(`/contributor/content/${id}/submit`, payload))
      );
      const succeeded = ids.filter((_, index) => results[index].status === 'fulfilled');
      setToast(succeeded.length === ids.length ? 'Content submitted successfully.' : `Submitted ${succeeded.length}/${ids.length}.`);
      return succeeded;
    } catch (error) {
      console.error('Bulk submit failed', error);
      setToast(firstErrorMessage(error, 'Submission failed. Please check your fields and try again.'));
      return null;
    } finally {
      setSubmitting(false);
    }
  }, [submitValidationError, buildPayload]);

  // Every content type is independently admin-managed now (image/video/
  // illustration/vector each have their own taxonomy — see AdminCategoriesPage),
  // not just Photo. liveGroup is this asset's slice of the /public/categories
  // response; falls back to the hardcoded static lists until that resolves
  // (or if it fails). Admins can add subcategories to SOME categories in a
  // content type and not others (unlike the old hardcoded Photo taxonomy,
  // where all 20 categories uniformly had 24 subcategories each) — so
  // hasSubcategories checks the SPECIFIC selected category, not "does this
  // content type have subcategories anywhere". A category with none never
  // shows an empty Category 2 dropdown; one that has them shows it as soon
  // as it's selected.
  const contentType = image?.content_type || 'image';
  const liveGroup = liveTaxonomy?.[contentType];
  const categoryOptions = liveGroup ? liveGroup.categories : categoryOptionsFor(contentType);
  const subcategoryOptions = liveGroup
    ? (liveGroup.subcategoriesByCategory[formState.category] || [])
    : (hasSubcategoriesFor(contentType) ? (SUBCATEGORIES_BY_CATEGORY[formState.category] || []) : []);
  const hasSubcategories = subcategoryOptions.length > 0;

  return {
    image,
    setImage,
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
    saveMany,
    submitMany,
    refresh,
    toast,
    setToast,
  };
}
