export const formatPlanPrice = (price, currency) => `${currency === 'PKR' ? 'Rs. ' : '$'}${Number(price).toLocaleString()}`;

/** How many units (images or videos, whichever this content is) a plan includes — null means unlimited. */
export function unitsFor(plan, contentType) {
  return contentType === 'video' ? plan.video_limit : plan.image_limit;
}

/**
 * The two options the compact widget shows, Shutterstock-style: the cheapest
 * on-demand pack + the subscription with the best per-unit rate (falling back
 * sensibly when either kind is missing).
 */
export function pickCompactPlans(plans, contentType) {
  const onDemand = plans
    .filter((plan) => plan.plan_type === 'on_demand')
    .sort((a, b) => a.price - b.price)[0] || null;

  const subscriptions = plans.filter((plan) => plan.plan_type !== 'on_demand');
  let subscription = null;
  let bestRate = Infinity;
  subscriptions.forEach((plan) => {
    const units = unitsFor(plan, contentType);
    if (!units) return;
    const rate = plan.price / units;
    if (rate < bestRate) {
      bestRate = rate;
      subscription = plan;
    }
  });
  if (!subscription) subscription = subscriptions.sort((a, b) => a.price - b.price)[0] || null;

  return { onDemand, subscription };
}

function PriceSide({ plan, contentType, currency }) {
  const units = unitsFor(plan, contentType);
  const noun = contentType === 'video' ? 'video' : 'image';
  const perUnit = units == null || units === 0 ? null : plan.price / units;

  return (
    <div className="shrink-0 text-right">
      <p className="text-lg font-black leading-tight text-slate-900">
        {perUnit != null ? formatPlanPrice(perUnit, currency) : formatPlanPrice(plan.price, currency)}
      </p>
      <p className="text-xs text-slate-500">{perUnit != null ? `per ${noun}` : 'total'}</p>
    </div>
  );
}

/**
 * Exact Shutterstock-style purchase widget: two plain radio rows — an
 * on-demand pack ("N on demand images") and a subscription ("N images
 * subscription" with the blue Subscribe & Save pill) — no card borders,
 * price-per-unit on the right.
 */
export default function PlanPicker({ plans, contentType, currency, selectedPlanId, onSelect }) {
  const { onDemand, subscription } = pickCompactPlans(plans, contentType);
  const noun = contentType === 'video' ? 'video' : 'image';

  if (!onDemand && !subscription) {
    return <p className="text-sm text-slate-400">No plans are available right now — please check back later.</p>;
  }

  const unitsLabel = (plan) => {
    const units = unitsFor(plan, contentType);
    return units == null ? `Unlimited ${noun}s` : `${units}`;
  };

  return (
    <div className="space-y-5">
      {onDemand && (
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="radio"
            name="plan"
            checked={selectedPlanId === onDemand.id}
            onChange={() => onSelect(onDemand.id)}
            className="mt-1 h-5 w-5 shrink-0 accent-blue-600"
          />
          <div className="flex flex-1 items-start justify-between gap-3">
            <div>
              <p className="text-[15px] font-bold leading-snug text-slate-900">
                {unitsFor(onDemand, contentType) == null ? `Unlimited on demand ${noun}s` : `${unitsLabel(onDemand)} on demand ${noun}s`}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{formatPlanPrice(onDemand.price, currency)} no commitment</p>
            </div>
            <PriceSide plan={onDemand} contentType={contentType} currency={currency} />
          </div>
        </label>
      )}

      {subscription && (
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="radio"
            name="plan"
            checked={selectedPlanId === subscription.id}
            onChange={() => onSelect(subscription.id)}
            className="mt-1 h-5 w-5 shrink-0 accent-blue-600"
          />
          <div className="flex flex-1 items-start justify-between gap-3">
            <div>
              <span className="mb-1 inline-block rounded-md bg-blue-600 px-2.5 py-1 text-xs font-bold text-white">
                Subscribe &amp; Save
              </span>
              <p className="text-[15px] font-bold leading-snug text-slate-900">
                {unitsFor(subscription, contentType) == null ? `Unlimited ${noun}s subscription` : `${unitsLabel(subscription)} ${noun}s subscription`}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{formatPlanPrice(subscription.price, currency)}*</p>
            </div>
            <PriceSide plan={subscription} contentType={contentType} currency={currency} />
          </div>
        </label>
      )}
    </div>
  );
}
