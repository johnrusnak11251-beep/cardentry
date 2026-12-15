const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildPaymentIntentParams,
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

test('confirms a card PaymentIntent using the client-created PaymentMethod', () => {
  assert.deepEqual(buildPaymentIntentParams(100, 'pm_test123'), {
    amount: 100,
    currency: 'usd',
    payment_method: 'pm_test123',
    confirm: true,
    automatic_payment_methods: {
      enabled: true,
      allow_redirects: 'never'
    },
    return_url: 'https://cardentry-peach.vercel.app/'
  });
});
