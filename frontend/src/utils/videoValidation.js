// Client-side video validation — instant feedback before any byte is uploaded.
// The Laravel backend and the AI service re-validate everything server-side;
// this only exists so contributors see problems immediately.

export const VIDEO_EXTENSIONS = ['mp4', 'mov', 'avi', 'webm', 'mkv'];
export const VIDEO_ACCEPT = '.mp4,.mov,.avi,.webm,.mkv,video/mp4,video/quicktime,video/x-msvideo,video/webm,video/x-matroska';
export const VIDEO_MAX_SIZE_MB = 500;
export const VIDEO_MIN_SIZE_MB = 2;
export const VIDEO_MAX_DURATION_S = 120;
export const VIDEO_MIN_WIDTH = 3840;
export const VIDEO_MIN_HEIGHT = 2160;

export const isVideoFile = (file) => {
  if ((file.type || '').startsWith('video/')) return true;
  const extension = (file.name.split('.').pop() || '').toLowerCase();
  return VIDEO_EXTENSIONS.includes(extension);
};

/**
 * Read duration + resolution through a detached <video> element.
 * AVI/MKV are often not decodable by browsers — resolve with nulls in that
 * case and let the server-side pipeline enforce the limits instead.
 */
export const readVideoMetadata = (file) => new Promise((resolve) => {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;

  const finish = (meta) => {
    URL.revokeObjectURL(url);
    video.removeAttribute('src');
    video.load();
    resolve(meta);
  };

  const timer = window.setTimeout(() => finish({ duration: null, width: null, height: null }), 8000);

  video.onloadedmetadata = () => {
    window.clearTimeout(timer);
    finish({
      duration: Number.isFinite(video.duration) ? video.duration : null,
      width: video.videoWidth || null,
      height: video.videoHeight || null,
    });
  };
  video.onerror = () => {
    window.clearTimeout(timer);
    finish({ duration: null, width: null, height: null });
  };

  video.src = url;
});

/**
 * Full pre-upload validation. Returns { errors: string[], meta }.
 * Messages mirror the marketplace review wording exactly.
 */
export const validateVideoFile = async (file) => {
  const errors = [];

  if (!isVideoFile(file)) {
    errors.push('Unsupported format. Allowed: MP4, MOV, AVI, WEBM, MKV.');
    return { errors, meta: null };
  }

  const sizeMb = file.size / (1024 * 1024);
  if (sizeMb > VIDEO_MAX_SIZE_MB) {
    errors.push(`Maximum file size is ${VIDEO_MAX_SIZE_MB} MB.`);
  }
  if (sizeMb < VIDEO_MIN_SIZE_MB) {
    errors.push(`Videos must be at least ${VIDEO_MIN_SIZE_MB} MB.`);
  }

  const meta = await readVideoMetadata(file);

  if (meta.duration != null && meta.duration > VIDEO_MAX_DURATION_S) {
    errors.push('Video exceeds maximum duration.');
  }
  if (meta.width != null && meta.height != null
    && (meta.width < VIDEO_MIN_WIDTH || meta.height < VIDEO_MIN_HEIGHT)) {
    errors.push('Minimum required resolution is 4K.');
  }

  return { errors, meta };
};

export const formatDuration = (seconds) => {
  if (seconds == null || Number.isNaN(Number(seconds))) return '—';
  const total = Math.round(Number(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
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
