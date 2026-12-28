import { ITEM_UNITS, isSupabaseConfigured } from '../config.js';
import { calculateShoppingFee, formatRM, validateOrderPayload, escapeHtml, isOffCampusArea } from '../core.js';
import { requireAuth, fetchStoresAndFees, fetchColleges, getCurrentProfile } from '../supabase-client.js';
import { getRoadRoute, renderRouteMap } from '../routing.js';
import { initNav } from '../nav.js';

let stores = [];
let colleges = [];
let feeSettings = { base_fee: 4.0, rate_per_km: 0.8 };
let rowCounter = 0;
let activeRoute = null;
let routeSeq = 0;

function showFeedback(type, message) {
  const box = document.getElementById('order-feedback');
  box.className = type === 'error' ? 'form-error' : 'form-success';
  box.textContent = message;
}

function updateDeliveryFields(collegeName) {
  const notesEl = document.getElementById('order-notes');
  const mapField = document.getElementById('order-map-field');
  const mapInput = document.getElementById('order-map-url');
  const isOffCampus = isOffCampusArea(collegeName);

  if (notesEl) {
    notesEl.placeholder = isOffCampus
      ? 'Full house/unit number, street name, and nearby landmark'
      : 'Block, room number, or preferred college drop-off point';
  }
  if (mapField) {
    mapField.classList.toggle('hidden', !isOffCampus);
  }
  if (mapInput) {
    mapInput.required = isOffCampus;
  }
}

async function updateSummary() {
  const storeSelect = document.getElementById('order-store');
  const college = document.getElementById('order-college').value;
  updateDeliveryFields(college);
  const store = stores.find((s) => String(s.id) === storeSelect.value);
  if (!store) return;

  const seq = ++routeSeq;
  document.getElementById('summary-target').textContent = `${store.name} to ${college}`;
  document.getElementById('summary-distance-value').textContent = 'Calculating...';

  const collegeObj = colleges.find((c) => c.name === college) || college;
  const route = await getRoadRoute(store, collegeObj);
  if (seq !== routeSeq) return;
  activeRoute = route;

  const fee = calculateShoppingFee(feeSettings.base_fee, route.distanceKm, feeSettings.rate_per_km);
  document.getElementById('summary-distance-label').textContent = route.source === 'osrm' ? 'Road distance (OSRM)' : 'Sample road distance (fallback)';
  document.getElementById('summary-distance-value').textContent = `${fee.distanceKm.toFixed(1)} km`;
  document.getElementById('summary-base-value').textContent = formatRM(fee.baseFee);
  document.getElementById('summary-rate-label').textContent = `Distance charge (${fee.distanceKm.toFixed(1)} km x ${formatRM(fee.ratePerKm)})`;
  document.getElementById('summary-distance-charge').textContent = formatRM(fee.distanceCharge);
  document.getElementById('summary-total-value').textContent = formatRM(fee.shoppingFee);

  renderRouteMap(document.getElementById('summary-route-map'), store.name, college, route);
}

function refreshRowLabels() {
  const rows = [...document.querySelectorAll('#items-container .item-row')];
  rows.forEach((row, index) => {
    row.querySelector('.item-row-title').textContent = `Item ${index + 1}`;
    const removeBtn = row.querySelector('.remove-item-btn');
    removeBtn.disabled = rows.length === 1;
  });
}

function addItemRow(initialName = '') {
  rowCounter += 1;
  const id = rowCounter;
  const container = document.getElementById('items-container');

  const row = document.createElement('div');
  row.className = 'item-row';
  row.innerHTML = `
    <div class="item-row-header">
      <span class="item-row-title">Item</span>
      <button type="button" class="btn btn-danger btn-sm remove-item-btn">Remove</button>
    </div>
    <div class="item-row-grid">
      <div class="field">
        <label for="item-name-${id}">Item name</label>
        <input id="item-name-${id}" class="input item-name" type="text" required maxlength="120" value="${escapeHtml(initialName)}" placeholder="e.g. Gardenia Original bread">
      </div>
      <div class="field">
        <label for="item-qty-${id}">Qty</label>
        <input id="item-qty-${id}" class="input item-qty" type="number" required min="0.1" step="0.1" value="1">
      </div>
      <div class="field">
        <label for="item-unit-${id}">Unit</label>
        <select id="item-unit-${id}" class="select item-unit">
          ${ITEM_UNITS.map((u) => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="item-row-grid-secondary">
      <div class="field">
        <label for="item-notes-${id}">Brand or notes (optional)</label>
        <input id="item-notes-${id}" class="input item-notes" type="text" maxlength="240" placeholder="Preferred brand, size, or ripeness">
      </div>
      <div class="field">
        <label for="item-action-${id}">If unavailable</label>
        <select id="item-action-${id}" class="select item-action">
          <option value="ask_replacement">Ask me for a replacement</option>
          <option value="skip">Skip this item</option>
        </select>
      </div>
    </div>
  `;

  row.querySelector('.remove-item-btn').addEventListener('click', () => {
    row.remove();
    refreshRowLabels();
  });

  container.appendChild(row);
  refreshRowLabels();
}

function collectItems() {
  return [...document.querySelectorAll('#items-container .item-row')].map((row) => ({
    item_name: row.querySelector('.item-name').value.trim(),
    quantity: Number(row.querySelector('.item-qty').value),
    unit: row.querySelector('.item-unit').value,
    brand_notes: row.querySelector('.item-notes').value.trim(),
    unavailable_action: row.querySelector('.item-action').value
  }));
}

async function init() {
  await initNav('request');
  const pageState = document.getElementById('page-state');
  const layout = document.getElementById('create-order-layout');

  if (!isSupabaseConfigured()) {
    pageState.className = 'state-box';
    pageState.innerHTML = `
      <h3>Supabase setup required</h3>
      <p>Connect your Supabase project in <code>js/config.js</code> before submitting real shopping requests. Read <a href="docs/SUPABASE_SETUP.md">docs/SUPABASE_SETUP.md</a> for step-by-step instructions.</p>
    `;
    return;
  }

  const auth = await requireAuth('create-order.html');
  if (!auth.user) return;

  try {
    const [data, collegeData, profile] = await Promise.all([
      fetchStoresAndFees(),
      fetchColleges(),
      getCurrentProfile(auth.user.id).catch(() => null)
    ]);

    stores = data.stores;
    colleges = collegeData.colleges;
    feeSettings = data.feeSettings;

    if (stores.length === 0) {
      pageState.className = 'state-box is-empty';
      pageState.innerHTML = `
        <h3>No active stores found</h3>
        <p>Ask an admin to add stores in Supabase before creating a request.</p>
      `;
      return;
    }

    if (colleges.length === 0) {
      pageState.className = 'state-box is-empty';
      pageState.innerHTML = `
        <h3>No active colleges found</h3>
        <p>Ask an admin to add residential colleges in the Admin dashboard before creating a request.</p>
      `;
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const collegeSelect = document.getElementById('order-college');
    const collegeNames = colleges.map((c) => c.name);
    collegeSelect.innerHTML = collegeNames.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    const requestedCollege = params.get('college') || profile?.default_college;
    if (requestedCollege && collegeNames.includes(requestedCollege)) {
      collegeSelect.value = requestedCollege;
    }

    const storeSelect = document.getElementById('order-store');
    storeSelect.innerHTML = stores.map((s) => (
      `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${Number(s.sample_distance_km).toFixed(1)} km sample)</option>`
    )).join('');
    const requestedStore = params.get('store');
    if (requestedStore && stores.some((s) => String(s.id) === requestedStore)) {
      storeSelect.value = requestedStore;
    }

    addItemRow(params.get('item') || '');
    updateSummary();

    pageState.classList.add('hidden');
    layout.classList.remove('hidden');

    collegeSelect.addEventListener('change', updateSummary);
    storeSelect.addEventListener('change', updateSummary);
    document.getElementById('add-item-btn').addEventListener('click', () => addItemRow(''));

    const form = document.getElementById('create-order-form');
    const submitBtn = document.getElementById('submit-order-btn');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const payload = {
        storeId: storeSelect.value,
        deliveryCollege: collegeSelect.value,
        deliveryNotes: document.getElementById('order-notes').value.trim(),
        deliveryMapUrl: isOffCampusArea(collegeSelect.value)
          ? document.getElementById('order-map-url').value.trim()
          : '',
        items: collectItems()
      };

      const check = validateOrderPayload(payload);
      if (!check.ok) {
        showFeedback('error', check.errors.join(' '));
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting request...';

      try {
        const rpcArgs = {
          p_store_id: payload.storeId,
          p_delivery_college: payload.deliveryCollege,
          p_delivery_notes: payload.deliveryNotes,
          p_items: payload.items,
          p_delivery_map_url: payload.deliveryMapUrl || null
        };
        if (activeRoute?.source === 'osrm') {
          rpcArgs.p_distance_km = activeRoute.distanceKm;
        }
        let { data: result, error } = await auth.supabase.rpc('create_order_with_items', rpcArgs);
        // Backwards compatible fallback if migration 008 has not been run in Supabase yet
        if (error && /p_delivery_map_url|could not find the function/i.test(error.message || '')) {
          if (payload.deliveryMapUrl) {
            throw new Error('Database update required for off-campus Google Maps links. Please run supabase/migrations/008_offcampus_map_link.sql in Supabase SQL Editor.');
          }
          delete rpcArgs.p_delivery_map_url;
          ({ data: result, error } = await auth.supabase.rpc('create_order_with_items', rpcArgs));
        }
        // Backwards compatible fallback if migration 003 has not been run in Supabase yet
        if (error && rpcArgs.p_distance_km !== undefined && /p_distance_km|could not find the function/i.test(error.message || '')) {
          delete rpcArgs.p_distance_km;
          ({ data: result, error } = await auth.supabase.rpc('create_order_with_items', rpcArgs));
        }
        if (error) throw error;
        window.location.href = `orders.html?created=${encodeURIComponent(result.order_code)}`;
      } catch (err) {
        showFeedback('error', err.message || 'Could not submit your request. Please try again.');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Shopping Request';
      }
    });
  } catch (err) {
    pageState.className = 'state-box is-error';
    pageState.setAttribute('role', 'alert');
    pageState.innerHTML = `
      <h3>Could not load request form</h3>
      <p>${escapeHtml(err.message || 'Please refresh the page and try again.')}</p>
    `;
  }
}

init();
