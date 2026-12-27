import { isSupabaseConfigured } from '../config.js';
import { calculateShoppingFee, formatRM, escapeHtml } from '../core.js';
import { fetchStoresAndFees, fetchColleges } from '../supabase-client.js';
import { getRoadRoute, renderRouteMap } from '../routing.js';
import { initNav } from '../nav.js';

const WALKTHROUGH_NOTES = [
  'Step 1 of 4: Choose your delivery college, select one preferred store, and add items by quantity (for example: Chicken, approx. 1 kg). You can cancel freely while the order is Pending.',
  'Step 2 of 4: One shopper accepts your job atomically, buys the items, asks approval if an item needs replacement, and records actual cost plus receipt photo (or a no-receipt explanation).',
  'Step 3 of 4: Once the receipt is saved, you see your assigned shopper bank QR privately. Transfer the final total (actual item cost + agreed shopping fee) and click I Have Paid.',
  'Step 4 of 4: Your shopper checks their bank account and confirms Payment Received, hands over your items (Delivered), and you click Order Received to complete the order.'
];

let stores = [];
let colleges = [];
let feeSettings = { base_fee: 4.0, rate_per_km: 0.8, isSample: true };
let selectedStore = null;
let routeRequestSeq = 0;

function populateColleges() {
  const select = document.getElementById('hero-college');
  if (colleges.length === 0) {
    select.innerHTML = '<option value="">No active colleges</option>';
    select.disabled = true;
    return;
  }
  select.disabled = false;
  select.innerHTML = colleges.map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');
  updateDeliveringNote();
}

function getSelectedCollegeObject() {
  const name = document.getElementById('hero-college').value;
  return colleges.find((c) => c.name === name) || name;
}

function updateDeliveringNote() {
  const college = document.getElementById('hero-college').value;
  const note = document.getElementById('hero-delivering-note');
  if (note) note.textContent = college ? `Delivering to ${college}` : 'No delivery college available yet';
}

async function updateFeeEstimate() {
  updateDeliveringNote();
  const college = document.getElementById('hero-college').value;
  const targetEl = document.getElementById('fee-target');
  const distLabel = document.getElementById('fee-distance-label');
  const distVal = document.getElementById('fee-distance-value');
  const baseVal = document.getElementById('fee-base-value');
  const rateLabel = document.getElementById('fee-rate-label');
  const distChargeVal = document.getElementById('fee-distance-charge-value');
  const totalVal = document.getElementById('fee-total-value');
  const startLink = document.getElementById('fee-start-link');
  const mapEl = document.getElementById('home-route-map');
  const baseFact = document.getElementById('hero-base-fee-fact');

  if (baseFact) baseFact.textContent = `${formatRM(feeSettings.base_fee)} base service fee`;

  if (!selectedStore) {
    targetEl.textContent = 'Select a store to view the shopping fee estimate.';
    return;
  }

  const seq = ++routeRequestSeq;
  targetEl.textContent = `${selectedStore.name} to ${college}`;
  distVal.textContent = 'Calculating...';

  const params = new URLSearchParams({ college, store: selectedStore.id });
  startLink.href = `create-order.html?${params.toString()}`;

  const route = await getRoadRoute(selectedStore, getSelectedCollegeObject());
  if (seq !== routeRequestSeq) return;

  const fee = calculateShoppingFee(feeSettings.base_fee, route.distanceKm, feeSettings.rate_per_km);
  distLabel.textContent = route.source === 'osrm' ? 'Road distance (OSRM)' : 'Sample road distance (fallback)';
  distVal.textContent = `${fee.distanceKm.toFixed(1)} km`;
  baseVal.textContent = formatRM(fee.baseFee);
  rateLabel.textContent = `Distance charge (${fee.distanceKm.toFixed(1)} km x ${formatRM(fee.ratePerKm)})`;
  distChargeVal.textContent = formatRM(fee.distanceCharge);
  totalVal.textContent = formatRM(fee.shoppingFee);

  renderRouteMap(mapEl, selectedStore.name, college, route);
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
        <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(store.name)}" width="64" height="48" loading="lazy">
        <span class="store-meta">
          <span class="store-top-row">
            <span class="store-name">${escapeHtml(store.name)}</span>
            <span class="store-tag">${isSelected ? 'Selected' : escapeHtml(store.category)}</span>
          </span>
          <span class="store-distance">${escapeHtml(store.address || store.category)}</span>
        </span>
      </button>
    `;
  }).join('');

  container.querySelectorAll('.store-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.storeId;
      selectedStore = stores.find((s) => String(s.id) === id) || null;
      container.querySelectorAll('.store-card').forEach((other) => {
        const active = other === btn;
        other.setAttribute('aria-pressed', active ? 'true' : 'false');
        const otherStore = stores.find((s) => String(s.id) === other.dataset.storeId);
        const tag = other.querySelector('.store-tag');
        if (tag && otherStore) tag.textContent = active ? 'Selected' : otherStore.category;
      });
      updateFeeEstimate();
    });
  });
}

function setupWalkthrough() {
  const steps = [...document.querySelectorAll('.walkthrough-step')];
  const fill = document.getElementById('walkthrough-fill');
  const detail = document.getElementById('walkthrough-detail');
  const toggleBtn = document.getElementById('walkthrough-toggle');
  if (steps.length === 0 || !fill || !detail || !toggleBtn) return;

  let activeIdx = 0;
  let timerId = null;

  const setStep = (idx) => {
    activeIdx = idx;
    steps.forEach((step, i) => step.setAttribute('aria-pressed', i === idx ? 'true' : 'false'));
    fill.style.width = `${((idx + 1) / steps.length) * 100}%`;
    detail.textContent = WALKTHROUGH_NOTES[idx] || '';
  };

  const stopAuto = () => {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
    toggleBtn.setAttribute('aria-pressed', 'false');
    toggleBtn.textContent = 'Play Walkthrough';
  };

  steps.forEach((step, idx) => {
    step.addEventListener('click', () => {
      stopAuto();
      setStep(idx);
    });
  });

  toggleBtn.addEventListener('click', () => {
    if (timerId !== null) {
      stopAuto();
      return;
    }
    toggleBtn.setAttribute('aria-pressed', 'true');
    toggleBtn.textContent = 'Pause Walkthrough';
    timerId = setInterval(() => {
      setStep((activeIdx + 1) % steps.length);
    }, 3200);
  });

  setStep(0);
}

async function init() {
  setupWalkthrough();
  const { user, profile } = await initNav('home');

  const shopperCallout = document.getElementById('shopper-callout');
  const shopperCta = document.getElementById('shopper-cta-link');
  if (profile?.is_shopper === true && shopperCallout) {
    shopperCallout.classList.add('hidden');
  } else if (user && shopperCta) {
    shopperCta.href = 'account.html?join=shopper';
  }

  try {
    const [data, collegeData] = await Promise.all([
      fetchStoresAndFees(),
      fetchColleges().catch(() => ({ colleges: [], source: 'error' }))
    ]);
    colleges = collegeData.colleges;
    populateColleges();
    stores = data.stores;
    feeSettings = data.feeSettings;
    selectedStore = stores[0] || null;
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

  document.querySelectorAll('.category-photo-card').forEach((chip) => {
    chip.addEventListener('click', () => {
      const input = document.getElementById('hero-item-input');
      input.value = chip.dataset.starter || '';
      input.focus();
      input.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
