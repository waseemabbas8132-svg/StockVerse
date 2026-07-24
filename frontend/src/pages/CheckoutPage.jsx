import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CreditCard, Loader2, ShieldCheck } from 'lucide-react';
import api from '../services/api';
import CustomerSidebar from '../components/customer/CustomerSidebar';
import CustomerFooter from '../components/customer/CustomerFooter';
import Toast from '../components/Toast';
import { purchaseAndRedirect } from '../utils/purchase';

const money = (value, currency) => `${currency === 'PKR' ? 'Rs. ' : '$'}${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;

export default function CheckoutPage() {
  const { imageId, planId } = useParams();
  const navigate = useNavigate();
  const [image, setImage] = useState(null);
  const [plan, setPlan] = useState(null);
  const [rates, setRates] = useState({ platform_fee_percent: 0, tax_percent: 0, currency: 'PKR' });
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get('/plans'), api.get(`/customer/images/${imageId}`)])
      .then(([plansResponse, imageResponse]) => {
        if (cancelled) return;
        const found = (plansResponse.data.plans || []).find((entry) => String(entry.id) === String(planId));
        setPlan(found || null);
        setRates({
          platform_fee_percent: plansResponse.data.platform_fee_percent ?? 0,
          tax_percent: plansResponse.data.tax_percent ?? 0,
          currency: plansResponse.data.currency || 'PKR',
        });
        setImage(imageResponse.data.image);
      })
      .catch((error) => console.error('Failed to load checkout', error))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [imageId, planId]);

  const totals = useMemo(() => {
    if (!plan) return null;
    const amount = Number(plan.price);
    const fee = +(amount * rates.platform_fee_percent / 100).toFixed(2);
    const tax = +(amount * rates.tax_percent / 100).toFixed(2);
    return { amount, fee, tax, total: +(amount + fee + tax).toFixed(2) };
  }, [plan, rates]);

  const payWithCard = async () => {
    setPaying(true);
    try {
      await purchaseAndRedirect({ uploadId: imageId, planId, navigate });
    } catch (error) {
      console.error('Checkout failed', error);
      setToast({
        visible: true,
        type: 'error',
        message: error.response?.data?.message || 'Could not start the payment. Please try again.',
      });
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-10 md:pl-[calc(76px+1rem)]">
        <CustomerSidebar />
        <div className="mx-auto grid max-w-4xl animate-pulse gap-6 lg:grid-cols-2">
          <div className="h-80 rounded-3xl bg-slate-200" />
          <div className="h-80 rounded-3xl bg-slate-200" />
        </div>
      </div>
    );
  }

  if (!image || !plan || !totals) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 md:pl-[76px]">
        <CustomerSidebar />
        <div className="rounded-3xl bg-white p-10 text-center shadow-sm ring-1 ring-slate-100">
          <p className="font-semibold text-slate-800">Checkout details unavailable.</p>
          <button type="button" onClick={() => navigate('/customer/dashboard')} className="mt-4 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">
            Back to marketplace
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:pl-[76px]">
      <CustomerSidebar />
      <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
        <button type="button" onClick={() => navigate(-1)} className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-100">
          <ArrowLeft className="h-4 w-4" /> Back to plans
        </button>

        {/* Progress */}
        <div className="mt-6 flex items-center justify-center gap-2 text-xs font-semibold">
          <span className="rounded-full bg-slate-900 px-3 py-1 text-white">1 · Plan</span>
          <span className="h-px w-8 bg-slate-300" />
          <span className="rounded-full bg-rose-500 px-3 py-1 text-white">2 · Checkout</span>
          <span className="h-px w-8 bg-slate-300" />
          <span className="rounded-full bg-white px-3 py-1 text-slate-400 ring-1 ring-slate-200">3 · Payment</span>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          {/* Image summary */}
          <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-100">
            <img src={image.image_url} alt={image.title} className="h-64 w-full object-cover" />
            <div className="p-5">
              <h2 className="text-lg font-bold capitalize text-slate-900">{image.title}</h2>
              <p className="text-sm text-slate-500">by {image.contributor?.name}</p>
              <div className="mt-3 flex gap-2">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{plan.name} Plan</span>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{plan.license} License</span>
              </div>
            </div>
          </div>

          {/* Order summary + pay */}
          <div className="flex flex-col rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <h3 className="text-sm font-bold uppercase tracking-wide text-slate-400">Order Summary</h3>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">{plan.name} plan</dt><dd className="font-semibold text-slate-800">{money(totals.amount, rates.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Platform fee ({rates.platform_fee_percent}%)</dt><dd className="font-semibold text-slate-800">{money(totals.fee, rates.currency)}</dd></div>
              {rates.tax_percent > 0 && (
                <div className="flex justify-between"><dt className="text-slate-500">Tax ({rates.tax_percent}%)</dt><dd className="font-semibold text-slate-800">{money(totals.tax, rates.currency)}</dd></div>
              )}
              <div className="flex justify-between border-t border-slate-100 pt-3 text-base">
                <dt className="font-bold text-slate-900">Grand Total</dt>
                <dd className="font-black text-slate-900">{money(totals.total, rates.currency)}</dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={payWithCard}
              disabled={paying}
              className="mt-6 flex items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              {paying ? 'Starting payment…' : 'Pay with Card'}
            </button>

            <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Secured checkout · powered by Stripe
            </p>
          </div>
        </div>
      </div>

      <CustomerFooter />

      <Toast type={toast.type} message={toast.message} visible={toast.visible} onClose={() => setToast((c) => ({ ...c, visible: false }))} />
    </div>
  );
}
