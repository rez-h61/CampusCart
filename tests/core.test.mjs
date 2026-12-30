import assert from 'node:assert/strict';
import {
  ORDER_STEPS,
  AUTO_COMPLETE_HOURS,
  getAutoCompleteInfo,
  getOrderStepIndex,
  calculateShoppingFee,
  calculateShopperEarnings,
  formatRM,
  validateOrderPayload,
  validateUthmEmail,
  escapeHtml,
  validateQrFile,
  validateReceiptInput,
  sanitizeNextPage,
  parseMapLocation,
  isOffCampusArea,
  validateGoogleMapsLink,
  buildGoogleMapsNavigateUrl,
  buildGoogleMapsCoordsUrl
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

// 3-hour auto-complete helper
assert.equal(AUTO_COMPLETE_HOURS, 3);
const fixedNow = Date.parse('2026-12-28T10:00:00Z');
assert.equal(getAutoCompleteInfo({ order_status: 'Delivering', delivered_at: '2026-12-28T09:00:00Z' }, fixedNow), null);
const ac15m = getAutoCompleteInfo({ order_status: 'Delivered', delivered_at: '2026-12-28T09:45:00Z' }, fixedNow);
assert.equal(ac15m.isDue, false);
assert.equal(ac15m.remainingText, '2h 45m');
const ac2h30m = getAutoCompleteInfo({ order_status: 'Delivered', delivered_at: '2026-12-28T07:30:00Z' }, fixedNow);
assert.equal(ac2h30m.isDue, false);
assert.equal(ac2h30m.remainingText, '30m');
const acDue = getAutoCompleteInfo({ order_status: 'Delivered', delivered_at: '2026-12-28T06:59:00Z' }, fixedNow);
assert.equal(acDue.isDue, true);
assert.equal(acDue.remainingText, 'shortly');
const acFallback = getAutoCompleteInfo({ order_status: 'Delivered', delivered_at: null, updated_at: '2026-12-28T09:00:00Z' }, fixedNow);
assert.equal(acFallback.isDue, false);
assert.equal(acFallback.remainingText, '2h');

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
assert.equal(sanitizeNextPage(''), 'index.html');
assert.equal(sanitizeNextPage('https://evil.example'), 'index.html');
assert.equal(sanitizeNextPage('//evil.example'), 'index.html');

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

// Off-campus area detection
assert.equal(isOffCampusArea('Taman Manis (Off-Campus)'), true);
assert.equal(isOffCampusArea('Pekan Parit Raja (off-campus)'), true);
assert.equal(isOffCampusArea('Kolej Kediaman Tun Dr. Ismail'), false);
assert.equal(isOffCampusArea(''), false);

// Google Maps share link validation
assert.equal(validateGoogleMapsLink('').ok, false);
assert.equal(validateGoogleMapsLink('https://maps.app.goo.gl/abc123XYZ').ok, true);
assert.equal(validateGoogleMapsLink('https://goo.gl/maps/abc123XYZ').ok, true);
assert.equal(validateGoogleMapsLink('https://www.google.com/maps/place/Taman+Manis/@1.8698,103.1197,17z').ok, true);
assert.equal(validateGoogleMapsLink('https://maps.google.com/?q=1.8698,103.1197').ok, true);
assert.equal(validateGoogleMapsLink('https://maps.google.com.my/?q=1.8698,103.1197').ok, true);
assert.equal(validateGoogleMapsLink('https://m.google.com/maps/search/?api=1&query=1.8698,103.1197').ok, true);
assert.equal(validateGoogleMapsLink('http://maps.app.goo.gl/abc123XYZ').ok, false);
assert.equal(validateGoogleMapsLink('javascript:alert(1)').ok, false);
assert.equal(validateGoogleMapsLink('https://evil.example/maps/place/foo').ok, false);
assert.equal(validateGoogleMapsLink('https://www.google.com/search?q=parit+raja').ok, false);
assert.equal(validateGoogleMapsLink('https://maps.app.goo.gl/').ok, false);
assert.equal(validateGoogleMapsLink('https://maps.app.goo.gl/' + 'a'.repeat(500)).ok, false);

// Google Maps navigation URL builder
assert.equal(
  buildGoogleMapsNavigateUrl('https://www.google.com/maps/place/Taman+Manis/@1.8600,103.0700,17z/data=!3m1!4b1!8m2!3d1.869812!4d103.119745'),
  'https://www.google.com/maps/dir/?api=1&destination=1.869812,103.119745&travelmode=driving'
);
assert.equal(
  buildGoogleMapsNavigateUrl('https://maps.app.goo.gl/abc123XYZ'),
  'https://maps.app.goo.gl/abc123XYZ'
);
assert.equal(buildGoogleMapsNavigateUrl('javascript:alert(1)'), null);
assert.equal(buildGoogleMapsNavigateUrl('https://evil.example/maps'), null);

// Coordinate-based Google Maps navigation URL builder
assert.equal(
  buildGoogleMapsCoordsUrl(1.8648123, 103.0735419),
  'https://www.google.com/maps/dir/?api=1&destination=1.864812,103.073542&travelmode=driving'
);
assert.equal(
  buildGoogleMapsCoordsUrl(0, 0, '99 Speedmart, Taman Universiti'),
  'https://www.google.com/maps/dir/?api=1&destination=99%20Speedmart%2C%20Taman%20Universiti&travelmode=driving'
);
assert.equal(
  buildGoogleMapsCoordsUrl(null, undefined, 'Kolej Kediaman Perwira, UTHM Parit Raja'),
  'https://www.google.com/maps/dir/?api=1&destination=Kolej%20Kediaman%20Perwira%2C%20UTHM%20Parit%20Raja&travelmode=driving'
);
assert.equal(
  buildGoogleMapsCoordsUrl('invalid', 'coords', 'Mini Mart Siswa'),
  'https://www.google.com/maps/dir/?api=1&destination=Mini%20Mart%20Siswa&travelmode=driving'
);
assert.equal(buildGoogleMapsCoordsUrl(999, 103.0, ''), null);
assert.equal(buildGoogleMapsCoordsUrl(null, null, '   '), null);

// Off-campus order payload requires valid Google Maps link
assert.equal(validateOrderPayload({
  storeId: 'store-1',
  deliveryCollege: 'Taman Manis (Off-Campus)',
  deliveryNotes: 'No 12, Jalan Manis 3',
  deliveryMapUrl: '',
  items: [{ item_name: 'Bread', quantity: 1, unavailable_action: 'skip' }]
}).ok, false);
assert.equal(validateOrderPayload({
  storeId: 'store-1',
  deliveryCollege: 'Taman Manis (Off-Campus)',
  deliveryNotes: 'No 12, Jalan Manis 3',
  deliveryMapUrl: 'https://evil.example/fake',
  items: [{ item_name: 'Bread', quantity: 1, unavailable_action: 'skip' }]
}).ok, false);
assert.equal(validateOrderPayload({
  storeId: 'store-1',
  deliveryCollege: 'Taman Manis (Off-Campus)',
  deliveryNotes: 'No 12, Jalan Manis 3',
  deliveryMapUrl: 'https://maps.app.goo.gl/abc123XYZ',
  items: [{ item_name: 'Bread', quantity: 1, unavailable_action: 'skip' }]
}).ok, true);
assert.equal(validateOrderPayload({
  storeId: 'store-1',
  deliveryCollege: 'Kolej Kediaman Tun Dr. Ismail',
  deliveryNotes: 'Block A, Room 204',
  deliveryMapUrl: 'https://evil.example/not-maps',
  items: [{ item_name: 'Bread', quantity: 1, unavailable_action: 'skip' }]
}).ok, false);

// UTHM email domain restriction (new registrations)
assert.equal(validateUthmEmail('ai250163@student.uthm.edu.my').ok, true);
assert.equal(validateUthmEmail('AI250163@STUDENT.UTHM.EDU.MY').email, 'ai250163@student.uthm.edu.my');
assert.equal(validateUthmEmail('zanes@uthm.edu.my').ok, true);
assert.equal(validateUthmEmail('mohd.zanes@uthm.edu.my').ok, true);
assert.equal(validateUthmEmail('user@gmail.com').ok, false);
assert.equal(validateUthmEmail('user@fake.student.uthm.edu.my').ok, false);
assert.equal(validateUthmEmail('user@uthm.edu.my.evil.com').ok, false);
assert.equal(validateUthmEmail('@student.uthm.edu.my').ok, false);
assert.equal(validateUthmEmail('bad user@student.uthm.edu.my').ok, false);
assert.equal(validateUthmEmail('').ok, false);

console.log('ALL_CORE_TESTS_PASSED');
