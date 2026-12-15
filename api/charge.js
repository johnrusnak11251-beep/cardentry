const Stripe = require('stripe');

const MIN_AMOUNT_CENTS = 50;
const MAX_AMOUNT_CENTS = 100000;
const IDEMPOTENCY_KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAYMENT_METHOD_ID_PATTERN = /^pm_[A-Za-z0-9]+$/;

function isSameOriginRequest(req) {
  if (!req.headers.origin || !req.headers.host) return false;

  try {
    const origin = new URL(req.headers.origin);
    const isLocalDevelopment = ['localhost', '127.0.0.1'].includes(origin.hostname);
    const secureOrigin = origin.protocol === 'https:' || (isLocalDevelopment && origin.protocol === 'http:');
    return secureOrigin && origin.host === req.headers.host.toLowerCase();
  } catch {
    return false;
  }
}

function parseAmountToCents(amount) {
  if (typeof amount !== 'string') return null;

  const match = /^\s*(\d+)(?:\.(\d{1,2}))?\s*$/.exec(amount);
  if (!match) return null;

  const cents = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
  return Number.isSafeInteger(cents) &&
    cents >= MIN_AMOUNT_CENTS &&
    cents <= MAX_AMOUNT_CENTS
    ? cents
    : null;
}

function buildPaymentIntentParams(amount, paymentMethodId) {
  return {
    amount,
    currency: 'usd',
    payment_method: paymentMethodId,
    confirm: true,
    automatic_payment_methods: {
      enabled: true,
      allow_redirects: 'never'
    },
    return_url: 'https://cardentry-peach.vercel.app/'
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  res.setHeader('Cache-Control', 'no-store');

  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ error: 'Same-origin requests only.' });
  }

  if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) {
    return res.status(415).json({ error: 'Expected a JSON request body.' });
  }

  const amount = parseAmountToCents(req.body?.amount);
  if (amount === null) {
    return res.status(400).json({ error: 'Amount must be between $0.50 and $1,000.00 USD.' });
  }

  const paymentMethodId = req.body?.paymentMethodId;
  if (typeof paymentMethodId !== 'string' || !PAYMENT_METHOD_ID_PATTERN.test(paymentMethodId)) {
    return res.status(400).json({ error: 'A valid Stripe PaymentMethod ID is required.' });
  }

  const idempotencyKey = req.headers['idempotency-key'];
  if (typeof idempotencyKey !== 'string' || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
    return res.status(400).json({ error: 'A valid idempotency key is required.' });
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    console.error('STRIPE_SECRET_KEY is not configured.');
    return res.status(500).json({ error: 'Payments are not configured.' });
  }

  try {
    const stripe = new Stripe(secretKey);
    const paymentIntent = await stripe.paymentIntents.create(
      buildPaymentIntentParams(amount, paymentMethodId),
      {
        idempotencyKey
      }
    );

    return res.status(200).json({
      status: paymentIntent.status,
      client_secret: paymentIntent.client_secret,
      error: paymentIntent.last_payment_error?.message
    });
  } catch (error) {
    console.error('Unable to create Stripe PaymentIntent:', {
      type: error.type,
      code: error.code,
      message: error.message
    });
    return res.status(502).json({
      error: error.message,
      ...(error.code ? { code: error.code } : {})
    });
  }
};

module.exports.parseAmountToCents = parseAmountToCents;
module.exports.buildPaymentIntentParams = buildPaymentIntentParams;
