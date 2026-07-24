import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import api from '../services/api';
import CustomerSidebar from '../components/customer/CustomerSidebar';
import CustomerFooter from '../components/customer/CustomerFooter';
import { formatPlanPrice, unitsFor } from '../components/customer/PlanPicker';

/**
 * Full pricing page ("Unlock your perfect plan") reached from the image
 * page's "See all pricing plans" link — every active plan as a card, with
 * the best-per-unit subscription highlighted as Best Value. Selecting one
 * goes straight to checkout for the content being licensed.
 */
export default function PlansPage() {
  const { imageId } = useParams();
  const navigate = useNavigate();
  const [plans, setPlans] = useState([]);
  const [currency, setCurrency] = useState('PKR');
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.get('/plans'),
      api.get(`/customer/images/${imageId}`),
    ])
      .then(([plansResponse, imageResponse]) => {
        if (cancelled) return;
        setPlans(plansResponse.data.plans || []);
        setCurrency(plansResponse.data.currency || 'PKR');
        setImage(imageResponse.data.image);
      })
      .catch((error) => console.error('Failed to load plans', error))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [imageId]);

  const contentType = image?.content_type === 'video' ? 'video' : 'image';
  const noun = contentType === 'video' ? 'video' : 'image';

  // On-demand packs first (no commitment), then subscriptions by price —
  // and the subscription with the cheapest per-unit rate wears Best Value.
  const orderedPlans = useMemo(() => {
    const onDemand = plans.filter((plan) => plan.plan_type === 'on_demand').sort((a, b) => a.price - b.price);
    const subscriptions = plans.filter((plan) => plan.plan_type !== 'on_demand').sort((a, b) => a.price - b.price);
    return [...onDemand, ...subscriptions];
  }, [plans]);

  const bestValueId = useMemo(() => {
    let best = null;
    let bestRate = Infinity;
    plans.filter((plan) => plan.plan_type !== 'on_demand').forEach((plan) => {
      const units = unitsFor(plan, contentType);
      if (!units) return;
      const rate = plan.price / units;
      if (rate < bestRate) {
        bestRate = rate;
        best = plan.id;
      }
    });
    return best;
  }, [plans, contentType]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fdf6ee] px-4 py-10 md:pl-[calc(76px+1rem)]">
        <CustomerSidebar />
        <div className="mx-auto grid max-w-5xl animate-pulse gap-6 md:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-96 rounded-2xl bg-slate-200" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-[#fdf3e7] to-[#fdf9f4] md:pl-[76px]">
      <CustomerSidebar />
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-100"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>

        <div className="mt-8 text-center">
          <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
            Unlock your perfect {noun} plan
          </h1>
          {image && (
            <p className="mt-2 text-sm text-slate-500">Licensing "{image.title}" by {image.contributor?.name}</p>
          )}
        </div>

        {orderedPlans.length === 0 ? (
          <p className="mt-12 text-center text-sm text-slate-400">No plans are available right now — please check back later.</p>
        ) : (
          <div className="mx-auto mt-10 grid max-w-5xl gap-5 md:grid-cols-3">
            {orderedPlans.map((plan) => {
              const isBestValue = plan.id === bestValueId;
              const isOnDemand = plan.plan_type === 'on_demand';
              const units = unitsFor(plan, contentType);
              const unitsLabel = units == null ? `Unlimited ${noun} downloads` : `${units} ${noun} download${units === 1 ? '' : 's'}`;

              return (
                <div
                  key={plan.id}
                  className={`relative flex flex-col rounded-2xl bg-white p-6 shadow-sm transition hover:shadow-lg ${
                    isBestValue ? 'ring-2 ring-[#e8555f]' : 'ring-1 ring-slate-200'
                  }`}
                >
                  {isBestValue && (
                    <span className="absolute left-5 top-5 rounded-full bg-fuchsia-100 px-3 py-1 text-xs font-bold text-fuchsia-900">
                      Best Value
                    </span>
                  )}
                  {isOnDemand && (
                    <span className="absolute left-5 top-5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                      No contract
                    </span>
                  )}

                  <h2 className="mt-9 text-xl font-black tracking-tight text-slate-900">{plan.name}</h2>
                  <p className="mt-1.5 text-sm text-slate-500">
                    {isOnDemand
                      ? `A one-time pack of ${noun} downloads — no subscription needed.`
                      : `${unitsLabel} with a ${plan.license} license.`}
                  </p>

                  <ul className="mt-5 flex-1 space-y-2.5">
                    <li className="flex items-start gap-2 text-sm text-slate-700">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-slate-900" />
                      {unitsLabel}
                    </li>
                    {(plan.features || []).map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-sm text-slate-700">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-slate-900" />
                        {feature}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-6">
                    <p className="text-3xl font-black tracking-tight text-slate-900">
                      {formatPlanPrice(plan.price, currency)}
                    </p>
                    <p className="text-xs text-slate-400">
                      {isOnDemand ? 'One-time payment' : 'Per plan purchase'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/customer/checkout/${imageId}/${plan.id}`)}
                    className={`mt-5 h-12 w-full rounded-lg text-[15px] font-bold transition ${
                      isBestValue
                        ? 'bg-slate-900 text-white hover:bg-slate-700'
                        : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    {isBestValue ? 'Subscribe & Save' : isOnDemand ? 'Buy Pack' : 'Subscribe'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <p className="mt-8 text-center text-xs text-slate-400">
          Prices shown in {currency === 'PKR' ? 'Pakistani Rupees' : currency}. Taxes may apply.
        </p>
      </div>

      <CustomerFooter />
    </div>
  );
}
