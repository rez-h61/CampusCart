import assert from 'node:assert/strict';
import {
  ORDER_STEPS,
  getOrderStepIndex,
  calculateShoppingFee,
  calculateShopperEarnings,
  formatRM,
  validateOrderPayload,
  escapeHtml,
  validateQrFile,
  validateReceiptInput,
  sanitizeNextPage,
  parseMapLocation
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

// Order step progression
assert.equal(ORDER_STEPS.length, 6);
assert.equal(getOrderStepIndex('Pending'), 0);
assert.equal(getOrderStepIndex('Completed'), 5);
assert.equal(getOrderStepIndex('Cancelled'), -1);

// Shopper confirmed earnings (Completed + Paid only)
assert.equal(calculateShopperEarnings([
  { order_status: 'Completed', payment_status: 'Paid', shopping_fee: 8.00 },
  { order_status: 'Completed', payment_status: 'Unpaid', shopping_fee: 6.00 },
  { order_status: 'Delivered', payment_status: 'Paid', shopping_fee: 7.00 },
  { order_status: 'Completed', payment_status: 'Paid', shopping_fee: 5.20 },
  { order_status: 'Cancelled', payment_status: 'Paid', shopping_fee: 4.00 }
]), 13.20);
assert.equal(calculateShopperEarnings(null), 0);

// Order payload validation
assert.equal(validateOrderPayload({ storeId: '', deliveryCollege: 'Kolej A', items: [] }).ok, false);
assert.equal(validateOrderPayload({
  storeId: 'store-1',
  deliveryCollege: 'Kolej A',
  deliveryNotes: '',
  items: [{ item_name: 'Bread', quantity: 1, unavailable_action: 'skip' }]
}).ok, false);
assert.equal(validateOrderPayload({
  storeId: 'store-1',
  deliveryCollege: 'Kolej A',
  deliveryNotes: 'A1',
  items: [{ item_name: 'Bread', quantity: 1, unavailable_action: 'skip' }]
}).ok, false);
assert.equal(validateOrderPayload({
  storeId: 'store-1',
  deliveryCollege: 'Kolej A',
  deliveryNotes: 'Block A, Room 204',
  items: [{ item_name: 'Bread', quantity: 0, unavailable_action: 'skip' }]
}).ok, false);
assert.equal(validateOrderPayload({
  storeId: 'store-1',
  deliveryCollege: 'Kolej A',
  deliveryNotes: 'Block A, Room 204',
  items: [{ item_name: 'Chicken', quantity: 1, unavailable_action: 'invalid' }]
}).ok, false);
assert.equal(validateOrderPayload({
  storeId: 'store-1',
  deliveryCollege: 'Kolej A',
  deliveryNotes: 'Block A, Room 204',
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

// Receipt input validation (photo OR no-receipt note)
assert.equal(validateReceiptInput({ actualCost: '27.50', file: { type: 'image/png', size: 1000 }, noReceiptNote: '' }).ok, true);
assert.equal(validateReceiptInput({ actualCost: '15.00', file: null, noReceiptNote: 'Market stall has no receipt' }).ok, true);
assert.equal(validateReceiptInput({ actualCost: '15.00', file: null, noReceiptNote: '' }).ok, false);
assert.equal(validateReceiptInput({ actualCost: '-5', file: null, noReceiptNote: 'Test note' }).ok, false);

// Safe redirect whitelist
assert.equal(sanitizeNextPage('create-order.html'), 'create-order.html');
assert.equal(sanitizeNextPage('account.html'), 'account.html');
assert.equal(sanitizeNextPage('notifications.html'), 'notifications.html');
assert.equal(sanitizeNextPage('shopper-jobs.html'), 'shopper-jobs.html');
assert.equal(sanitizeNextPage('my-jobs.html'), 'my-jobs.html');
assert.equal(sanitizeNextPage('admin.html'), 'admin.html');
assert.equal(sanitizeNextPage('https://evil.example'), 'orders.html');
assert.equal(sanitizeNextPage('//evil.example'), 'orders.html');

// Google Maps link and coordinate parsing
const pinUrl = parseMapLocation('https://www.google.com/maps/place/99+Speedmart/@1.8600,103.0700,17z/data=!3m1!4b1!8m2!3d1.864812!4d103.073541');
assert.equal(pinUrl.ok, true);
assert.equal(pinUrl.lat, 1.864812);
assert.equal(pinUrl.lng, 103.073541);

const atUrl = parseMapLocation('https://www.google.com/maps/place/Mini+Mart/@1.8586,103.0846,16z');
assert.equal(atUrl.ok, true);
assert.equal(atUrl.lat, 1.8586);
assert.equal(atUrl.lng, 103.0846);

const qUrl = parseMapLocation('https://maps.google.com/?q=1.8562,103.0861');
assert.equal(qUrl.ok, true);
assert.equal(qUrl.lat, 1.8562);
assert.equal(qUrl.lng, 103.0861);

const plain = parseMapLocation('1.8599, 103.0853');
assert.equal(plain.ok, true);
assert.equal(plain.lat, 1.8599);
assert.equal(plain.lng, 103.0853);

const shortUrl = parseMapLocation('https://maps.app.goo.gl/abc123');
assert.equal(shortUrl.ok, false);
assert.match(shortUrl.error, /Short Google Maps links/i);

assert.equal(parseMapLocation('999, 103.0').ok, false);
assert.equal(parseMapLocation('not a map link').ok, false);

console.log('ALL_CORE_TESTS_PASSED');
