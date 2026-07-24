import { useState } from 'react';

/**
 * Blur-up image, two modes depending on whether `className` (a fixed-size
 * wrapper class, e.g. a fixed-height card style) is passed:
 *  - Natural/masonry (no `className`): the blur placeholder renders IN-FLOW
 *    so it reserves roughly the right card height immediately, using the
 *    SAME aspect-preserving source as the real thumbnail (both come from
 *    ImageThumbnailService/VideoMetadataService, so their ratios are always
 *    near-identical). The real image layers on top once loaded.
 *  - Fixed-size (`className` given, e.g. a contributor-dashboard grid that
 *    intentionally crops to a fixed height): both blur and real image fill
 *    that box via `absolute inset-0 object-cover`.
 * Either way the real image fades in over the blur once it finishes loading.
 * `extraClassName` is for cosmetic/behavior classes only (transitions,
 * hover transforms) on the real image — never sizing/object-fit.
 */
export default function BlurImage({ src, blurDataUri, alt, className = '', extraClassName = '', loading = 'lazy', onError }) {
  const [loaded, setLoaded] = useState(false);
  const fixedSize = Boolean(className);

  return (
    <div className={`relative w-full overflow-hidden ${className}`}>
      {blurDataUri && (
        <img
          src={blurDataUri}
          alt=""
          aria-hidden="true"
          className={fixedSize
            ? 'absolute inset-0 h-full w-full scale-105 object-cover blur-md'
            : 'w-full scale-105 blur-md'}
        />
      )}
      <img
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={onError}
        className={`h-full w-full object-cover transition-opacity duration-300 ${blurDataUri ? 'absolute inset-0' : ''} ${blurDataUri && !loaded ? 'opacity-0' : 'opacity-100'} ${extraClassName}`}
      />
    </div>
  );
}
