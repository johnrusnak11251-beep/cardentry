const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildPaymentIntentParams,
  isValidCardNumber,
  isValidExpiry,
  parseAmountToCents
} = require('../api/charge');

test('converts dollar amounts to cents within $0.50 and $1,000.00', () => {
  assert.equal(parseAmountToCents('0.50'), 50);
  assert.equal(parseAmountToCents('1'), 100);
  assert.equal(parseAmountToCents('1000.00'), 100000);
});

test('rejects invalid dollar amounts and values outside the allowed range', () => {
  for (const amount of ['0.49', '1000.01', '1.001', '-1', '1e2', '', 100]) {
    assert.equal(parseAmountToCents(amount), null, `expected ${String(amount)} to be rejected`);
  }
});

test('validates card numbers and unexpired card expiries', () => {
  assert.equal(isValidCardNumber('4242424242424242'), true);
  assert.equal(isValidCardNumber('4242424242424241'), false);
  assert.equal(isValidCardNumber('123456789012345'), false);
  assert.equal(isValidExpiry(12, 2027, new Date('2026-12-01T00:00:00Z')), true);
  assert.equal(isValidExpiry(11, 2026, new Date('2026-12-01T00:00:00Z')), false);
  assert.equal(isValidExpiry(13, 2027, new Date('2026-12-01T00:00:00Z')), false);
});

test('confirms a card PaymentIntent with raw card and billing details', () => {
  assert.deepEqual(buildPaymentIntentParams(100, {
    number: '4242424242424242',
    expMonth: 12,
    expYear: 2027,
    name: 'Test User',
    line1: '1 Test St',
    city: 'Testville',
    state: 'CA',
    zip: '90210',
    country: 'us'
  }), {
    amount: 100,
    currency: 'usd',
    payment_method_data: {
      type: 'card',
      card: {
        number: '4242424242424242',
        exp_month: 12,
        exp_year: 2027
      },
      billing_details: {
        name: 'Test User',
        address: {
          line1: '1 Test St',
          city: 'Testville',
          state: 'CA',
          postal_code: '90210',
          country: 'US'
        }
      }
    },
    confirm: true,
    automatic_payment_methods: {
      enabled: true,
      allow_redirects: 'never'
    },
    return_url: 'https://cardentry-peach.vercel.app/'
  });
});

test('includes CVC only when provided', () => {
  const params = buildPaymentIntentParams(100, {
    number: '4242424242424242',
    expMonth: 12,
    expYear: 2027,
    cvc: '123',
    zip: '90210',
    country: 'US'
  });
  assert.equal(params.payment_method_data.card.cvc, '123');

  const withoutCvc = buildPaymentIntentParams(100, {
    number: '4242424242424242',
    expMonth: 12,
    expYear: 2027,
    zip: '90210',
    country: 'US'
  });
  assert.equal(Object.hasOwn(withoutCvc.payment_method_data.card, 'cvc'), false);
});
