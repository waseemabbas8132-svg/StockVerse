// Client-side image validation — instant feedback before any byte is
// uploaded, same purpose as videoValidation.js. The Laravel backend and the
// AI service re-validate everything server-side; this only exists so
// contributors see problems immediately.
//
// One upload button, every static-asset format — Photo, Illustration and
// Vector are no longer separate entry points; the server auto-detects which
// one a file actually is (extension for Vector/EPS/AI/SVG, a color-histogram
// heuristic for ordinary JPG/PNG/WebP — see ContentTypeClassifier). The
// floor here is intentionally the most permissive across all three so a
// valid Illustration/Vector never gets blocked client-side; the server's
// per-type re-validation (assetSizeRule) is the authoritative gate.

export const CONTENT_PROFILES = {
  photo: {
    extensions: ['jpg', 'jpeg', 'png', 'webp', 'eps', 'ai', 'svg'],
    accept: '.jpg,.jpeg,.png,.webp,.eps,.ai,.svg,image/jpeg,image/png,image/webp,image/svg+xml',
    formatLabel: 'JPG · PNG · WEBP · EPS · AI · SVG',
    minSizeKb: 1,
    minWidth: 800,
    minHeight: 800,
  },
};

// Formats no browser can decode into a raster preview — dimension checks
// (and thumbnail previews) are skipped for these, same as EPS always was.
const UNDECODABLE_EXTENSIONS = ['eps', 'ai', 'svg'];

export const IMAGE_EXTENSIONS = CONTENT_PROFILES.photo.extensions;
export const IMAGE_ACCEPT = CONTENT_PROFILES.photo.accept;
export const IMAGE_MAX_SIZE_MB = 20;
export const IMAGE_MIN_SIZE_KB = CONTENT_PROFILES.photo.minSizeKb;
export const IMAGE_MIN_WIDTH = CONTENT_PROFILES.photo.minWidth;
export const IMAGE_MIN_HEIGHT = CONTENT_PROFILES.photo.minHeight;

export const isImageFile = (file, profileKey = 'photo') => {
  const extension = (file.name.split('.').pop() || '').toLowerCase();
  return (CONTENT_PROFILES[profileKey] || CONTENT_PROFILES.photo).extensions.includes(extension);
};

/**
 * Read pixel dimensions through a detached <img> element. EPS/AI/SVG aren't
 * reliably browser-decodable — resolves with nulls and lets the server-side
 * pipeline enforce (or skip) the resolution floor instead.
 */
export const readImageDimensions = (file) => new Promise((resolve) => {
  const extension = (file.name.split('.').pop() || '').toLowerCase();
  if (UNDECODABLE_EXTENSIONS.includes(extension)) {
    resolve({ width: null, height: null });
    return;
  }

  const url = URL.createObjectURL(file);
  const img = new Image();

  const finish = (dims) => {
    URL.revokeObjectURL(url);
    resolve(dims);
  };

  const timer = window.setTimeout(() => finish({ width: null, height: null }), 8000);

  img.onload = () => {
    window.clearTimeout(timer);
    finish({ width: img.naturalWidth || null, height: img.naturalHeight || null });
  };
  img.onerror = () => {
    window.clearTimeout(timer);
    finish({ width: null, height: null });
  };

  img.src = url;
});

/**
 * Full pre-upload validation. Returns { errors: string[], meta }.
 * Bounds mirror backend/config/ai.php's upload limits and
 * ai-review/config.py's MIN_WIDTH/MIN_HEIGHT (Photo profile only —
 * Illustration/Vector aren't run through that pipeline at all).
 */
export const validateImageFile = async (file, profileKey = 'photo') => {
  const profile = CONTENT_PROFILES[profileKey] || CONTENT_PROFILES.photo;
  const errors = [];

  if (!isImageFile(file, profileKey)) {
    errors.push(`Unsupported format. Allowed: ${profile.formatLabel}.`);
    return { errors, meta: null };
  }

  const sizeKb = file.size / 1024;
  if (sizeKb > IMAGE_MAX_SIZE_MB * 1024) {
    errors.push(`Maximum file size is ${IMAGE_MAX_SIZE_MB} MB.`);
  }
  if (sizeKb < profile.minSizeKb) {
    errors.push(`Files must be at least ${profile.minSizeKb} KB.`);
  }

  const meta = await readImageDimensions(file);
  if (profile.minWidth && profile.minHeight && meta.width != null && meta.height != null
    && (meta.width < profile.minWidth || meta.height < profile.minHeight)) {
    errors.push(`Minimum required resolution is ${profile.minWidth}x${profile.minHeight}.`);
  }

  return { errors, meta };
};

export const formatBytes = (bytes) => {
  if (bytes == null || Number.isNaN(Number(bytes))) return '—';
  const mb = Number(bytes) / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(mb * 1024))} KB`;
};

export const formatEta = (seconds) => {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '';
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s left`;
  return `${Math.round(seconds / 60)}m ${Math.round(seconds % 60)}s left`;
};
