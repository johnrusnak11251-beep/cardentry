const Stripe = require('stripe');

const MIN_AMOUNT_CENTS = 50;
const MAX_AMOUNT_CENTS = 100000;
const IDEMPOTENCY_KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

function isValidCardNumber(number) {
  if (typeof number !== 'string' || !/^\d{15,19}$/.test(number)) return false;

  let sum = 0;
  let doubleDigit = false;
  for (let index = number.length - 1; index >= 0; index -= 1) {
    let digit = Number(number[index]);
    if (doubleDigit) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    doubleDigit = !doubleDigit;
  }
  return sum % 10 === 0;
}

function isValidExpiry(expMonth, expYear, now = new Date()) {
  if (!Number.isInteger(expMonth) || expMonth < 1 || expMonth > 12) return false;
  if (!Number.isInteger(expYear) || String(expYear).length !== 4) return false;
  return expYear > now.getUTCFullYear() ||
    (expYear === now.getUTCFullYear() && expMonth >= now.getUTCMonth() + 1);
}

function buildPaymentIntentParams(amount, cardDetails) {
  const card = {
    number: cardDetails.number,
    exp_month: cardDetails.expMonth,
    exp_year: cardDetails.expYear,
    ...(cardDetails.cvc ? { cvc: cardDetails.cvc } : {})
  };

  return {
    amount,
    currency: 'usd',
    payment_method_data: {
      type: 'card',
      card,
      billing_details: {
        name: cardDetails.name || undefined,
        address: {
          line1: cardDetails.line1 || undefined,
          city: cardDetails.city || undefined,
          state: cardDetails.state || undefined,
          postal_code: cardDetails.zip,
          country: cardDetails.country.toUpperCase()
        }
      }
    },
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

  const { number, expMonth, expYear, cvc, name, line1, city, state, zip, country } = req.body || {};
  if (!isValidCardNumber(number)) {
    return res.status(400).json({ error: 'Enter a valid card number.' });
  }
  if (!isValidExpiry(expMonth, expYear)) {
    return res.status(400).json({ error: 'Enter a valid, unexpired card expiry.' });
  }
  if (cvc !== undefined && cvc !== '' && (typeof cvc !== 'string' || !/^\d{3,4}$/.test(cvc))) {
    return res.status(400).json({ error: 'CVC must contain 3 or 4 digits when provided.' });
  }
  if (typeof zip !== 'string' || zip.trim().length < 3 ||
      typeof country !== 'string' || !/^[A-Za-z]{2}$/.test(country.trim())) {
    return res.status(400).json({ error: 'Enter a valid ZIP and two-letter country code.' });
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
      buildPaymentIntentParams(amount, {
        number,
        expMonth,
        expYear,
        cvc: typeof cvc === 'string' ? cvc.trim() : undefined,
        name: typeof name === 'string' ? name.trim() : '',
        line1: typeof line1 === 'string' ? line1.trim() : '',
        city: typeof city === 'string' ? city.trim() : '',
        state: typeof state === 'string' ? state.trim() : '',
        zip: zip.trim(),
        country: country.trim()
      }),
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
module.exports.isValidCardNumber = isValidCardNumber;
module.exports.isValidExpiry = isValidExpiry;
module.exports.buildPaymentIntentParams = buildPaymentIntentParams;
