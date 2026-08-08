import api from '../services/api';

/**
 * Creates the order and hands off straight to Stripe — the same three-way
 * branch CheckoutPage's "Pay with Card" button already uses, extracted so
 * the direct-purchase entry points (PhotoDetailPage's "Continue with
 * purchase", PricingPage's Subscribe/Buy now, the post-login
 * pending-checkout resume in Login.jsx) don't duplicate it and can skip the
 * manual checkout-summary click entirely.
 *
 * uploadId is optional — omit it to buy a plan with no specific image
 * involved (PricingPage.jsx), which the backend treats as a standalone
 * subscription purchase (see OrderService::createSubscriptionOrder()).
 */
export async function purchaseAndRedirect({ uploadId, planId, navigate }) {
  const response = await api.post('/customer/orders', {
    ...(uploadId ? { upload_id: Number(uploadId) } : {}),
    plan_id: Number(planId),
  });
  const { order, payment } = response.data;

  if (payment.already_paid) {
    navigate('/customer/dashboard', { replace: true, state: { paymentSuccess: true } });
    return;
  }

  if (payment.redirect_url) {
    window.location.href = payment.redirect_url;
    return;
  }

  // Dev mode (placeholder gateway credentials): no real Stripe URL to send
  // them to, fall back to the status page with the notice.
  navigate(`/customer/orders/${order.id}/status`, { state: { devMessage: payment.message } });
}
