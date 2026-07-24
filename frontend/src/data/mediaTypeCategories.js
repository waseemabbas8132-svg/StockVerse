// Per-content-type category taxonomies — separate from the shared 20-category
// CATEGORY_TAXONOMY (data/categoryTaxonomy.js), which is Photo-specific.
// Illustration/Vector/Video each get their own flat category list (no
// Category 2 / subcategory drill-down — the reference itself doesn't nest
// these any further), used by:
//   - the contributor upload form (useAssetMetadataForm.js picks the right
//     list based on the upload's content_type)
//   - the guest category browse pages (AllCategoriesPage.jsx's
//     /categories/illustrations, /categories/vectors, /categories/video)
//
// Video replaces the shared photo taxonomy entirely for video uploads
// (rather than adding these alongside the 20 photo categories) — a video
// contributor picks from this list instead.

export const ILLUSTRATION_CATEGORIES = [
  'Fashion illustrations',
  'Education illustrations',
  'Background illustrations',
  'Technology illustrations',
  'Fitness illustrations',
  'Animal illustrations',
  'Healthcare illustrations',
  'Textures and patterns',
  'Family illustrations',
  'Infographics',
  'Food illustrations',
  'Special occasion illustrations',
  'Business illustrations',
  'Vintage illustrations',
  'Sport illustrations',
  'Career illustrations',
  'Flags',
  'Banners',
  'User interface elements',
  'Product mockups',
  'Frames and borders',
  'Silhouettes',
  'Tattoos',
  'Cartoons',
  'Lifestyle illustrations',
];

export const VECTOR_CATEGORIES = [
  'Heart vectors',
  'Star vectors',
  'Arrow vectors',
  'Flower vectors',
  'Cloud vectors',
  'House vectors',
  'Background vectors',
  'Hand vectors',
  'Pattern vectors',
  'Icon vectors',
  'Map vectors',
  'Texture vectors',
  'Travel vectors',
  'Infographic vectors',
  'Symbol vectors',
  'Logo vectors',
  'Geometric vectors',
  'Business vectors',
  'Finance vectors',
  'Medical vectors',
];

export const VIDEO_CATEGORIES = [
  'Timelapse',
  'Establishing shots',
  'Backgrounds',
  'Close-ups',
  'Aerials',
  'Nature and wildlife',
  'Business and finance',
  'Lifestyle',
  'Sustainability',
  'Portraits',
  'Healthcare and medicine',
  'Vertical format',
  'Abstract',
  'Adventure',
  'Animation and motion graphics',
  'Architecture',
  'Drone footage',
  'Education',
  'Family',
  'Fashion and beauty',
  'Fitness and wellness',
  'Food and drink',
  'Holiday and seasonal',
  'Jobs and careers',
  'Moods and feelings',
  'Pets and animals',
  'Retro and vintage',
  'Science and technology',
  'Slow-motion',
  'Special occasions',
  'Sports and recreation',
  'Transportation',
];

export const CATEGORIES_BY_CONTENT_TYPE = {
  image: null, // null = use the shared CATEGORY_TAXONOMY (CATEGORIES) instead
  video: VIDEO_CATEGORIES,
  illustration: ILLUSTRATION_CATEGORIES,
  vector: VECTOR_CATEGORIES,
};
