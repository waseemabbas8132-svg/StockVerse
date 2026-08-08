import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Clock, Loader2, XCircle } from 'lucide-react';
import api from '../services/api';

const POLL_MS = 4000;
const MAX_POLLS = 30; // stop after ~2 minutes; pending page remains.

/**
 * Payment status screen for pending/processing/failed payments only — a
 * SUCCESSFUL payment never lingers here; it bounces the customer straight
 * back to the marketplace dashboard with their plan credits ready.
 */
export default function OrderStatusPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [searchParams] = useSearchParams();
  const [order, setOrder] = useState(null);
  const [polls, setPolls] = useState(0);

  // Stripe Checkout redirects here with ?session_id=... after payment.
  // Confirm it directly via the API — works without a public webhook URL.
  // The polling effect below just picks up the resulting status afterward.
  useEffect(() => {
    const sessionId = searchParams.get('session_id');
    if (!sessionId) return;

    api.post(`/customer/orders/${orderId}/stripe/confirm`, { session_id: sessionId })
      .catch((error) => console.error('Stripe session confirmation failed', error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer;

    const fetchOrder = async () => {
      try {
        const response = await api.get(`/customer/orders/${orderId}`);
        if (cancelled) return;
        const fresh = response.data.order;

        // Success needs no ceremony — the customer lands back on the
        // image they just bought (not the generic dashboard), so they can
        // download it right away. A plan bought straight from the public
        // pricing page has no image at all — that one goes to the landing
        // page instead.
        if (fresh.payment_status === 'paid') {
          const imageId = fresh.image?.id;
          navigate(imageId ? `/photo/${imageId}?purchased=1` : '/', { replace: true, state: { paymentSuccess: true } });
          return;
        }

        setOrder(fresh);
        const settled = ['failed', 'cancelled', 'refunded'].includes(fresh.payment_status);
        if (!settled && polls < MAX_POLLS) {
          timer = window.setTimeout(() => setPolls((count) => count + 1), POLL_MS);
        }
      } catch (error) {
        console.error('Failed to load order', error);
      }
    };

    fetchOrder();
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [orderId, polls, navigate]);

  if (!order) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  const status = order.payment_status;

  const view = {
    failed: {
      icon: <XCircle className="h-16 w-16 text-rose-500" />,
      title: 'Payment Failed',
      body: 'The payment could not be completed. No money was captured — you can retry from checkout.',
      tone: 'ring-rose-100',
    },
    cancelled: {
      icon: <XCircle className="h-16 w-16 text-slate-400" />,
      title: 'Payment Cancelled',
      body: 'This payment was cancelled. You can retry whenever you are ready.',
      tone: 'ring-slate-100',
    },
    processing: {
      icon: <Loader2 className="h-16 w-16 animate-spin text-amber-500" />,
      title: 'Processing Payment…',
      body: 'We are confirming your payment with Stripe. This page updates automatically.',
      tone: 'ring-amber-100',
    },
    pending: {
      icon: <Clock className="h-16 w-16 text-amber-500" />,
      title: 'Payment Pending',
      body: state?.devMessage
        ? state.devMessage
        : 'Your order is created and awaiting payment confirmation.',
      tone: 'ring-amber-100',
    },
  }[status] || null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className={`w-full max-w-lg rounded-3xl bg-white p-10 text-center shadow-sm ring-2 ${view?.tone || 'ring-slate-100'}`}>
        <div className="flex justify-center">{view?.icon}</div>
        <h1 className="mt-5 text-2xl font-black text-slate-900">{view?.title || status}</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-500">{view?.body}</p>

        {state?.devMessage && status === 'pending' && (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
            Stripe is running in Development Mode.
          </p>
        )}

        <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-left text-xs text-slate-500">
          <p>Order ref: <span className="font-mono font-semibold text-slate-700">{order.merchant_reference}</span></p>
          <p className="mt-1">Total: <span className="font-semibold text-slate-700">{order.currency === 'PKR' ? 'Rs. ' : '$'}{Number(order.total).toLocaleString()}</span></p>
          {order.transaction_id && <p className="mt-1">Transaction: <span className="font-mono font-semibold text-slate-700">{order.transaction_id}</span></p>}
        </div>

        <div className="mt-4 flex justify-center gap-3">
          <button type="button" onClick={() => navigate('/customer/orders')} className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700">
            My Orders
          </button>
          <button type="button" onClick={() => navigate('/customer/dashboard')} className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100">
            Keep browsing
          </button>
        </div>
      </div>
    </div>
  );
}
