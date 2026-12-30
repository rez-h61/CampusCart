// Shared helpers for fee calculation, input validation, and map link parsing.

const ALLOWED_UNAVAILABLE_ACTIONS = new Set(['skip', 'ask_replacement']);
const ALLOWED_QR_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_QR_BYTES = 2 * 1024 * 1024;
const ALLOWED_NEXT_PAGES = new Set([
  'index.html',
  'create-order.html',
  'orders.html',
  'account.html',
  'notifications.html',
  'contact.html',
  'shopper-jobs.html',
  'my-jobs.html',
  'admin.html'
]);

export const ORDER_STEPS = ['Pending', 'Accepted', 'Shopping', 'Delivering', 'Delivered', 'Completed'];
export const AUTO_COMPLETE_HOURS = 3;

export function getAutoCompleteInfo(order, nowMs = Date.now()) {
  if (order?.order_status !== 'Delivered') return null;
  const rawTs = order.delivered_at || order.updated_at;
  if (!rawTs) return null;
  const deliveredMs = Date.parse(rawTs);
  if (!Number.isFinite(deliveredMs)) return null;

  const deadlineMs = deliveredMs + AUTO_COMPLETE_HOURS * 60 * 60 * 1000;
  const remainingMs = Math.max(0, deadlineMs - nowMs);
  const isDue = remainingMs === 0;

  let remainingText = 'shortly';
  if (!isDue) {
    const totalMinutes = Math.ceil(remainingMs / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours > 0 && minutes > 0) {
      remainingText = `${hours}h ${minutes}m`;
    } else if (hours > 0) {
      remainingText = `${hours}h`;
    } else {
      remainingText = `${minutes}m`;
    }
  }

  return { deadlineMs, remainingMs, isDue, remainingText };
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateShoppingFee(baseFee, distanceKm, ratePerKm) {
  const base = Number(baseFee);
  const dist = Number(distanceKm);
  const rate = Number(ratePerKm);

  if (!Number.isFinite(base) || base < 0) {
    throw new Error('Base fee must be a non-negative number.');
  }
  if (!Number.isFinite(dist) || dist < 0) {
    throw new Error('Distance must be a non-negative number.');
  }
  if (!Number.isFinite(rate) || rate < 0) {
    throw new Error('Rate per km must be a non-negative number.');
  }

  const distanceCharge = roundMoney(dist * rate);
  const shoppingFee = roundMoney(base + distanceCharge);

  return {
    baseFee: roundMoney(base),
    distanceKm: roundMoney(dist),
    ratePerKm: roundMoney(rate),
    distanceCharge,
    shoppingFee
  };
}

export function formatRM(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 'RM 0.00';
  return `RM ${num.toFixed(2)}`;
}

export function getOrderStepIndex(status) {
  return ORDER_STEPS.indexOf(status);
}

export function calculateShopperEarnings(orders) {
  if (!Array.isArray(orders)) return 0;
  const total = orders.reduce((sum, order) => {
    if (order?.order_status === 'Completed' && order?.payment_status === 'Paid') {
      const fee = Number(order.shopping_fee);
      return Number.isFinite(fee) && fee >= 0 ? sum + fee : sum;
    }
    return sum;
  }, 0);
  return roundMoney(total);
}

export function isOffCampusArea(collegeName) {
  return String(collegeName || '').toLowerCase().includes('off-campus');
}

export function validateGoogleMapsLink(rawUrl) {
  const text = String(rawUrl || '').trim();
  if (!text) {
    return {
      ok: false,
      url: '',
      error: 'Please paste a Google Maps share link for off-campus delivery.'
    };
  }
  if (text.length > 500) {
    return {
      ok: false,
      url: '',
      error: 'Google Maps link must be 500 characters or fewer.'
    };
  }

  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    return {
      ok: false,
      url: '',
      error: 'Please paste a valid https:// Google Maps link (e.g. from Google Maps Share > Copy link).'
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      url: '',
      error: 'Please paste a valid https:// Google Maps link (e.g. from Google Maps Share > Copy link).'
    };
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;
  const isAllowed =
    (host === 'maps.app.goo.gl' && path.length > 1) ||
    (host === 'goo.gl' && path.toLowerCase().startsWith('/maps/') && path.length > 6) ||
    /^maps\.google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(host) ||
    (/^(?:www\.|m\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(host) && /^\/maps(?:\/|$)/i.test(path));

  if (!isAllowed) {
    return {
      ok: false,
      url: '',
      error: 'Please paste a valid https:// Google Maps link (e.g. from Google Maps Share > Copy link).'
    };
  }

  return { ok: true, url: parsed.toString(), error: '' };
}

export function buildGoogleMapsNavigateUrl(rawUrl) {
  const check = validateGoogleMapsLink(rawUrl);
  if (!check.ok) return null;

  const parsed = parseMapLocation(check.url);
  if (parsed.ok) {
    return `https://www.google.com/maps/dir/?api=1&destination=${parsed.lat},${parsed.lng}&travelmode=driving`;
  }

  return check.url;
}

export function buildGoogleMapsCoordsUrl(lat, lng, fallbackQuery = '') {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (
    lat !== null &&
    lat !== undefined &&
    lat !== '' &&
    lng !== null &&
    lng !== undefined &&
    lng !== '' &&
    validLatLng(latNum, lngNum) &&
    !(latNum === 0 && lngNum === 0)
  ) {
    return `https://www.google.com/maps/dir/?api=1&destination=${roundCoord(latNum)},${roundCoord(lngNum)}&travelmode=driving`;
  }

  const query = String(fallbackQuery || '').trim();
  if (query) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}&travelmode=driving`;
  }

  return null;
}

export function validateOrderPayload(payload) {
  const errors = [];
  const storeId = String(payload?.storeId || '').trim();
  const deliveryCollege = String(payload?.deliveryCollege || '').trim();
  const deliveryNotes = String(payload?.deliveryNotes || '').trim();
  const deliveryMapUrl = String(payload?.deliveryMapUrl || '').trim();
  const items = Array.isArray(payload?.items) ? payload.items : [];

  if (!storeId) errors.push('Please select a preferred store.');
  if (!deliveryCollege) errors.push('Please select a delivery college or area.');
  if (deliveryNotes.length < 3 || deliveryNotes.length > 300) {
    errors.push('Please enter your block/room or off-campus house address (3 to 300 characters).');
  }
  if (isOffCampusArea(deliveryCollege)) {
    const mapCheck = validateGoogleMapsLink(deliveryMapUrl);
    if (!mapCheck.ok) {
      errors.push(mapCheck.error);
    }
  } else if (deliveryMapUrl) {
    const mapCheck = validateGoogleMapsLink(deliveryMapUrl);
    if (!mapCheck.ok) {
      errors.push(mapCheck.error);
    }
  }
  if (items.length === 0) {
    errors.push('Add at least one item to your shopping list.');
    return { ok: false, errors };
  }

  items.forEach((item, index) => {
    const row = index + 1;
    const name = String(item?.item_name || '').trim();
    const qty = Number(item?.quantity);
    const action = String(item?.unavailable_action || 'ask_replacement').trim();

    if (name.length < 1 || name.length > 120) {
      errors.push(`Item ${row}: name must be between 1 and 120 characters.`);
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      errors.push(`Item ${row}: quantity must be greater than zero.`);
    }
    if (!ALLOWED_UNAVAILABLE_ACTIONS.has(action)) {
      errors.push(`Item ${row}: choose a valid unavailable-item instruction.`);
    }
  });

  return { ok: errors.length === 0, errors };
}

export function validateUthmEmail(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  const pattern = /^[a-z0-9][a-z0-9._-]{0,63}@(?:student\.uthm\.edu\.my|uthm\.edu\.my)$/;
  if (!pattern.test(email)) {
    return {
      ok: false,
      email,
      error: 'Only @student.uthm.edu.my and @uthm.edu.my email addresses are allowed to register.'
    };
  }
  return { ok: true, email, error: '' };
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function validateQrFile(file) {
  if (!file) {
    return { ok: false, error: 'Please select a QR code image file.' };
  }
  if (!ALLOWED_QR_TYPES.has(file.type)) {
    return { ok: false, error: 'Image must be PNG, JPEG, or WEBP.' };
  }
  if (file.size <= 0 || file.size > MAX_QR_BYTES) {
    return { ok: false, error: 'Image must be 2 MB or smaller.' };
  }
  return { ok: true, error: '' };
}

export function validateReceiptInput({ actualCost, file, noReceiptNote }) {
  const cost = Number(actualCost);
  if (actualCost === '' || actualCost === null || actualCost === undefined || !Number.isFinite(cost) || cost < 0) {
    return { ok: false, error: 'Actual item cost must be zero or greater.' };
  }
  const cleanNote = String(noReceiptNote || '').trim();
  if (file) {
    const fileCheck = validateQrFile(file);
    if (!fileCheck.ok) return fileCheck;
    return { ok: true, error: '' };
  }
  if (cleanNote.length < 3) {
    return { ok: false, error: 'Upload a receipt image or write a short no-receipt explanation.' };
  }
  return { ok: true, error: '' };
}

export function sanitizeNextPage(rawNext) {
  const candidate = String(rawNext || '').trim();
  return ALLOWED_NEXT_PAGES.has(candidate) ? candidate : 'orders.html';
}

function roundCoord(value) {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function validLatLng(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function parseMapLocation(rawInput) {
  const text = String(rawInput || '').trim();
  if (!text) {
    return { ok: false, error: 'Paste a Google Maps URL or latitude, longitude.' };
  }

  if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(text)) {
    return {
      ok: false,
      error: 'Short Google Maps links cannot be read directly by the browser. Open the link first, then copy the full URL from the address bar or right-click the pin to copy coordinates (e.g. 1.8586, 103.0846).'
    };
  }

  // Exact place pin inside Google Maps URL (!3d<lat>!4d<lng>) takes priority over viewport center
  const pinMatch = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pinMatch) {
    const lat = Number(pinMatch[1]);
    const lng = Number(pinMatch[2]);
    if (validLatLng(lat, lng)) {
      return { ok: true, lat: roundCoord(lat), lng: roundCoord(lng), error: '' };
    }
  }

  // Google Maps viewport coordinate (@lat,lng)
  const atMatch = text.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (validLatLng(lat, lng)) {
      return { ok: true, lat: roundCoord(lat), lng: roundCoord(lng), error: '' };
    }
  }

  // Query parameters (?q=lat,lng, ?query=lat,lng, ?ll=lat,lng)
  const queryMatch = text.match(/[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?)(?:%2C|,\s*)(-?\d+(?:\.\d+)?)/i);
  if (queryMatch) {
    const lat = Number(queryMatch[1]);
    const lng = Number(queryMatch[2]);
    if (validLatLng(lat, lng)) {
      return { ok: true, lat: roundCoord(lat), lng: roundCoord(lng), error: '' };
    }
  }

  // Plain coordinates (e.g. "1.8586, 103.0846")
  const plainMatch = text.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (plainMatch) {
    const lat = Number(plainMatch[1]);
    const lng = Number(plainMatch[2]);
    if (validLatLng(lat, lng)) {
      return { ok: true, lat: roundCoord(lat), lng: roundCoord(lng), error: '' };
    }
  }

  return {
    ok: false,
    error: 'Could not find coordinates. Use a full Google Maps URL or format like 1.8586, 103.0846.'
  };
}
