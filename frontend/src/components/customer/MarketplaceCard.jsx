import { memo, useState } from 'react';
import { ArrowUpCircle, Download, Film, Heart, ImageOff, Search, ShoppingCart, Sparkles } from 'lucide-react';
import BlurImage from '../BlurImage';

const formatDuration = (seconds) => {
  if (seconds == null) return null;
  const total = Math.round(Number(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/**
 * Marketplace image card: dark overlay + heart (top-right), Similar
 * (bottom-left) and Buy Now (bottom-right) slide in on hover; image zooms
 * to 1.05 and the whole card lifts — all 300ms transitions.
 */
function MarketplaceCard({ image, isFavorite, onToggleFavorite, onOpen, onSimilar, onBuy, onContributorClick, isFreeEligible, isPoolEligible, hasPlan }) {
  const [imageBroken, setImageBroken] = useState(false);
  // Grid tiles use the small 400px thumbnail (not the 1200px detail-page
  // preview) — a page can render dozens of these at once.
  const cardImageUrl = image.thumbnail_url || image.image_url;
  const showPlaceholder = !cardImageUrl || imageBroken;
  // Priority: free quota → "Free Download"; plan pool → "Download" (repeat
  // downloads allowed — every one counts against the plan); nothing left →
  // "Upgrade" for customers who had a plan, "Buy Plan" for first-timers.
  const buttonLabel = isFreeEligible
    ? 'Free Download'
    : isPoolEligible
      ? 'Download'
      : hasPlan
        ? 'Upgrade'
        : 'Buy Plan';
  const buttonTone = isFreeEligible
    ? 'bg-emerald-500 hover:bg-emerald-600'
    : isPoolEligible
      ? 'bg-blue-600 hover:bg-blue-700'
      : hasPlan
        ? 'bg-amber-500 hover:bg-amber-600'
        : 'bg-rose-500 hover:bg-rose-600';

  return (
    <article className="group overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] ring-1 ring-slate-100 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-12px_rgba(15,23,42,0.18)] hover:ring-slate-200">
      <button
        type="button"
        onClick={() => onOpen(image)}
        className="relative block w-full cursor-pointer overflow-hidden text-left"
        aria-label={`View ${image.title}`}
      >
        {showPlaceholder ? (
          <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 to-slate-200 text-slate-400">
            {image.content_type === 'video' ? <Film className="h-8 w-8" /> : <ImageOff className="h-8 w-8" />}
            <span className="text-[10px] font-semibold uppercase tracking-wide">Preview unavailable</span>
          </div>
        ) : (
          <BlurImage
            src={cardImageUrl}
            blurDataUri={image.thumbnail_blur}
            alt={image.title}
            onError={() => setImageBroken(true)}
            extraClassName="transition-transform duration-500 ease-out group-hover:scale-[1.07]"
          />
        )}

        {image.content_type === 'video' && (
          <span className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded-full bg-slate-900/75 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
            <Film className="h-3 w-3" /> Video
          </span>
        )}
        {isFreeEligible && (
          <span className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded-full bg-emerald-500/90 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
            <Sparkles className="h-3 w-3" /> Free
          </span>
        )}
        {!isFreeEligible && isPoolEligible && (
          <span className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded-full bg-blue-600/90 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
            <Download className="h-3 w-3" /> Included
          </span>
        )}
        {image.content_type === 'video' && image.duration != null && (
          <span className="absolute bottom-2.5 left-2.5 z-10 rounded-full bg-slate-900/75 px-2 py-1 text-[10px] font-bold text-white opacity-100 backdrop-blur-sm transition-opacity duration-300 group-hover:opacity-0">
            {formatDuration(image.duration)}
          </span>
        )}

        {/* Gradient scrim — richer at the bottom for legible overlay controls */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/0 to-black/0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

        {/* Heart — top right */}
        <span
          role="button"
          tabIndex={0}
          onClick={(event) => {
            event.stopPropagation();
            onToggleFavorite(image.id);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              event.stopPropagation();
              onToggleFavorite(image.id);
            }
          }}
          aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          className={`absolute right-2.5 top-2.5 flex h-9 w-9 -translate-y-2 items-center justify-center rounded-full bg-white/95 opacity-0 shadow-md backdrop-blur-sm transition-all duration-300 hover:scale-110 hover:bg-white group-hover:translate-y-0 group-hover:opacity-100 ${
            isFavorite ? '!opacity-100 !translate-y-0' : ''
          }`}
        >
          <Heart className={`h-4 w-4 transition-colors ${isFavorite ? 'fill-rose-500 text-rose-500' : 'text-slate-700'}`} />
        </span>

        {/* Similar — bottom left */}
        <span
          role="button"
          tabIndex={0}
          onClick={(event) => {
            event.stopPropagation();
            onSimilar(image);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              event.stopPropagation();
              onSimilar(image);
            }
          }}
          className="absolute bottom-2.5 left-2.5 flex translate-y-2 items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 opacity-0 shadow-md backdrop-blur-sm transition-all duration-300 hover:bg-white group-hover:translate-y-0 group-hover:opacity-100"
        >
          <Search className="h-3.5 w-3.5" />
          Similar
        </span>

        {/* Buy Now — bottom right */}
        <span
          role="button"
          tabIndex={0}
          onClick={(event) => {
            event.stopPropagation();
            onBuy(image);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              event.stopPropagation();
              onBuy(image);
            }
          }}
          className={`absolute bottom-2.5 right-2.5 flex translate-y-2 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold text-white opacity-0 shadow-md transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 ${buttonTone}`}
        >
          {isFreeEligible || isPoolEligible ? <Download className="h-3.5 w-3.5" /> : hasPlan ? <ArrowUpCircle className="h-3.5 w-3.5" /> : <ShoppingCart className="h-3.5 w-3.5" />}
          {buttonLabel}
        </span>
      </button>

      <div className="space-y-1.5 p-4">
        <h3 className="truncate text-[13.5px] font-bold capitalize leading-snug text-slate-900" title={image.title}>
          {image.title}
        </h3>
        <p className="truncate text-xs text-slate-400">
          by{' '}
          {onContributorClick && image.contributor?.id ? (
            <button
              type="button"
              onClick={(event) => { event.stopPropagation(); onContributorClick(image.contributor.id); }}
              className="font-medium text-slate-500 hover:text-rose-600 hover:underline"
            >
              {image.contributor?.name}
            </button>
          ) : (
            <span className="font-medium text-slate-500">{image.contributor?.name}</span>
          )}
        </p>
        <div className="flex flex-wrap gap-1 pt-1.5">
          <span className="truncate rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            {image.category}
          </span>
          {image.sub_category && (
            <span className="truncate rounded-full bg-slate-50 px-2.5 py-1 text-[10px] font-medium text-slate-400 ring-1 ring-inset ring-slate-200">
              {image.sub_category}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export default memo(MarketplaceCard);


export function MarketplaceCardSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] ring-1 ring-slate-100">
      <div className="aspect-[4/3] bg-slate-100" />
      <div className="space-y-2.5 p-4">
        <div className="h-4 w-3/4 rounded-full bg-slate-100" />
        <div className="h-3 w-1/2 rounded-full bg-slate-100" />
        <div className="flex justify-between pt-1.5">
          <div className="h-5 w-16 rounded-full bg-slate-100" />
          <div className="h-4 w-12 rounded-full bg-slate-100" />
        </div>
      </div>
    </div>
  );
}
