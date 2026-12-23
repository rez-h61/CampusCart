import assert from 'node:assert/strict';
import {
  calculateShoppingFee,
  formatRM,
  validateOrderPayload,
  escapeHtml,
  validateQrFile,
  sanitizeNextPage
} from '../js/core.js';

// Fee calculation: standard example from project brief
const fee5 = calculateShoppingFee(4, 5, 0.8);
assert.equal(fee5.baseFee, 4.00);
assert.equal(fee5.distanceCharge, 4.00);
assert.equal(fee5.shoppingFee, 8.00);
assert.equal(formatRM(fee5.shoppingFee), 'RM 8.00');

// Fee calculation: decimal rounding edge case
const fee24 = calculateShoppingFee(4, 2.4, 0.8);
assert.equal(fee24.distanceCharge, 1.92);
assert.equal(fee24.shoppingFee, 5.92);
assert.equal(formatRM(fee24.shoppingFee), 'RM 5.92');

// Invalid fee inputs must throw
assert.throws(() => calculateShoppingFee(-1, 5, 0.8));
assert.throws(() => calculateShoppingFee(4, -2, 0.8));
assert.throws(() => calculateShoppingFee(4, NaN, 0.8));

// Order payload validation
assert.equal(validateOrderPayload({ storeId: '', deliveryCollege: 'Kolej A', items: [] }).ok, false);
assert.equal(validateOrderPayload({
  storeId: 'store-1',
  deliveryCollege: 'Kolej A',
  items: [{ item_name: 'Bread', quantity: 0, unavailable_action: 'skip' }]
}).ok, false);
assert.equal(validateOrderPayload({
  storeId: 'store-1',
  deliveryCollege: 'Kolej A',
  items: [{ item_name: 'Chicken', quantity: 1, unavailable_action: 'invalid' }]
}).ok, false);
assert.equal(validateOrderPayload({
  storeId: 'store-1',
  deliveryCollege: 'Kolej A',
  items: [
    { item_name: 'Gardenia Original bread', quantity: 1, unavailable_action: 'ask_replacement' },
    { item_name: 'Chicken', quantity: 1.5, unavailable_action: 'skip' }
  ]
}).ok, true);

// XSS escaping
assert.equal(
  escapeHtml('<script>alert("x")</script>&\''),
  '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;&#39;'
);

// QR file validation
assert.equal(validateQrFile({ type: 'image/png', size: 1024 }).ok, true);
assert.equal(validateQrFile({ type: 'application/pdf', size: 1024 }).ok, false);
assert.equal(validateQrFile({ type: 'image/jpeg', size: 3 * 1024 * 1024 }).ok, false);
assert.equal(validateQrFile(null).ok, false);

// Safe redirect whitelist
assert.equal(sanitizeNextPage('create-order.html'), 'create-order.html');
assert.equal(sanitizeNextPage('https://evil.example'), 'orders.html');
assert.equal(sanitizeNextPage('//evil.example'), 'orders.html');

console.log('ALL_CORE_TESTS_PASSED');
