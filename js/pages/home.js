import { COLLEGES, isSupabaseConfigured } from '../config.js';
import { calculateShoppingFee, formatRM, escapeHtml } from '../core.js';
import { fetchStoresAndFees, getCurrentUser } from '../supabase-client.js';
import { initNav } from '../nav.js';

let stores = [];
let feeSettings = { base_fee: 4.0, rate_per_km: 0.8, isSample: true };
let selectedStore = null;

function populateColleges() {
  const select = document.getElementById('hero-college');
  select.innerHTML = COLLEGES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
}

function updateFeeEstimate() {
  const college = document.getElementById('hero-college').value;
  const targetEl = document.getElementById('fee-target');
  const distLabel = document.getElementById('fee-distance-label');
  const distVal = document.getElementById('fee-distance-value');
  const baseVal = document.getElementById('fee-base-value');
  const rateLabel = document.getElementById('fee-rate-label');
  const distChargeVal = document.getElementById('fee-distance-charge-value');
  const totalVal = document.getElementById('fee-total-value');
  const startLink = document.getElementById('fee-start-link');

  if (!selectedStore) {
    targetEl.textContent = 'Select a store to view the sample shopping fee.';
    return;
  }

  const fee = calculateShoppingFee(feeSettings.base_fee, selectedStore.sample_distance_km, feeSettings.rate_per_km);
  targetEl.textContent = `${selectedStore.name} to ${college}`;
  distLabel.textContent = 'Sample road distance';
  distVal.textContent = `${fee.distanceKm.toFixed(1)} km`;
  baseVal.textContent = formatRM(fee.baseFee);
  rateLabel.textContent = `Distance charge (${fee.distanceKm.toFixed(1)} km x ${formatRM(fee.ratePerKm)})`;
  distChargeVal.textContent = formatRM(fee.distanceCharge);
  totalVal.textContent = formatRM(fee.shoppingFee);

  const params = new URLSearchParams({
    college,
    store: selectedStore.id
  });
  startLink.href = `create-order.html?${params.toString()}`;
}

function renderStores() {
  const container = document.getElementById('store-list-container');
  if (stores.length === 0) {
    container.innerHTML = `
      <div class="state-box is-empty">
        <h3>No stores available yet</h3>
        <p>Ask an admin to add active stores in Supabase before submitting requests.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = stores.map((store) => {
    const isSelected = selectedStore && selectedStore.id === store.id;
    const imgSrc = store.image_url || 'assets/images/store-minimart.svg';
    return `
      <button type="button" class="store-card" data-store-id="${escapeHtml(store.id)}" aria-pressed="${isSelected ? 'true' : 'false'}">
        <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(store.name)}" width="96" height="72" loading="lazy">
        <span class="store-meta">
          <span class="store-top-row">
            <span class="store-name">${escapeHtml(store.name)}</span>
            <span class="store-tag">${escapeHtml(store.category)}</span>
          </span>
          <span class="store-distance">${Number(store.sample_distance_km).toFixed(1)} km sample distance</span>
        </span>
      </button>
    `;
  }).join('');

  container.querySelectorAll('.store-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.storeId;
      selectedStore = stores.find((s) => String(s.id) === id) || null;
      container.querySelectorAll('.store-card').forEach((other) => {
        other.setAttribute('aria-pressed', other === btn ? 'true' : 'false');
      });
      updateFeeEstimate();
    });
  });
}

async function init() {
  populateColleges();
  await initNav('home');

  const shopperCta = document.getElementById('shopper-cta-link');
  if (isSupabaseConfigured()) {
    const user = await getCurrentUser().catch(() => null);
    if (user && shopperCta) shopperCta.href = 'orders.html#account';
  }

  try {
    const data = await fetchStoresAndFees();
    stores = data.stores;
    feeSettings = data.feeSettings;
    selectedStore = stores[1] || stores[0] || null;
    renderStores();
    updateFeeEstimate();
  } catch (err) {
    document.getElementById('store-list-container').innerHTML = `
      <div class="state-box is-error" role="alert">
        <h3>Could not load stores</h3>
        <p>${escapeHtml(err.message || 'Check your Supabase connection and refresh the page.')}</p>
      </div>
    `;
  }

  document.getElementById('hero-college').addEventListener('change', updateFeeEstimate);

  document.querySelectorAll('.category-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const input = document.getElementById('hero-item-input');
      input.value = chip.dataset.starter || '';
      input.focus();
    });
  });

  document.getElementById('quick-request-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    params.set('college', document.getElementById('hero-college').value);
    if (selectedStore) params.set('store', selectedStore.id);
    const item = document.getElementById('hero-item-input').value.trim();
    if (item) params.set('item', item);
    window.location.href = `create-order.html?${params.toString()}`;
  });
}

init();
