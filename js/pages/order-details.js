import { isSupabaseConfigured, STORE_FALLBACK_COORDS, COLLEGE_COORDS } from '../config.js';
import {
  ORDER_STEPS,
  getOrderStepIndex,
  getAutoCompleteInfo,
  formatRM,
  validateReceiptInput,
  escapeHtml,
  isOffCampusArea,
  parseMapLocation,
  buildGoogleMapsNavigateUrl,
  buildGoogleMapsCoordsUrl
} from '../core.js';
import { requireAuth, getCurrentProfile, fetchColleges, runAutoCompleteSweep } from '../supabase-client.js';
import { getRoadRoute, renderRouteMap } from '../routing.js';
import { initNav, setActiveNav } from '../nav.js';

let authCtx = null;
let myProfile = null;
let orderId = null;
let currentOrder = null;
let colleges = [];

function pinIconSvg() {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 1 1 13 0C18.5 15.4 12 21 12 21Z"></path>
    <circle cx="12" cy="10.5" r="2.5"></circle>
  </svg>`;
}

function showFeedback(type, message) {
  const el = document.getElementById('detail-feedback');
  el.className = type === 'error' ? 'form-error mb-sm' : 'form-success mb-sm';
  el.style.marginBottom = '1rem';
  el.textContent = message;
  el.classList.remove('hidden');
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function itemStatusBadge(status) {
  if (status === 'purchased') return '<span class="badge badge-ok">Purchased</span>';
  if (status === 'replaced') return '<span class="badge badge-ok">Replaced</span>';
  if (status === 'unavailable') return '<span class="badge badge-err">Unavailable</span>';
  return '<span class="badge badge-info">Pending</span>';
}

function orderBadgeClass(status) {
  if (status === 'Completed') return 'badge-ok';
  if (status === 'Cancelled') return 'badge-err';
  if (status === 'Pending' || status === 'Shopping' || status === 'Delivering') return 'badge-warn';
  return 'badge-info';
}

function paymentBadgeClass(status) {
  if (status === 'Paid') return 'badge-ok';
  if (status === 'CustomerMarkedPaid') return 'badge-warn';
  return 'badge-info';
}

async function fetchSignedImage(bucket, path) {
  if (!path) return null;
  const { data, error } = await authCtx.supabase.storage
    .from(bucket)
    .createSignedUrl(path, 3600);
  if (error) return null;
  return data?.signedUrl || null;
}

async function loadOrder() {
  const stateBox = document.getElementById('detail-state');
  const content = document.getElementById('detail-content');

  stateBox.className = 'state-box';
  stateBox.innerHTML = '<h3>Loading order</h3><p>Fetching latest status, items, payment details, and receipt evidence.</p>';
  stateBox.classList.remove('hidden');
  content.classList.add('hidden');

  try {
    await runAutoCompleteSweep(authCtx.supabase);
    let orderRes = await authCtx.supabase
      .from('orders')
      .select(`
        *,
        stores ( name, category, address, lat, lng ),
        order_items ( * ),
        receipts ( id, storage_path, note, created_at )
      `)
      .eq('id', orderId)
      .single();

    if (orderRes.error && /lat|lng|column/i.test(orderRes.error.message || '')) {
      orderRes = await authCtx.supabase
        .from('orders')
        .select(`
          *,
          stores ( name, category, address ),
          order_items ( * ),
          receipts ( id, storage_path, note, created_at )
        `)
        .eq('id', orderId)
        .single();
    }

    if (orderRes.error) throw orderRes.error;
    const order = orderRes.data;
    currentOrder = order;

    const isCustomer = authCtx.user.id === order.customer_id;
    const isShopper = authCtx.user.id === order.shopper_id;

    const backLink = document.getElementById('detail-back-link');
    let headingLabel = `Order ${order.order_code}`;
    if (isShopper) {
      backLink.href = 'my-jobs.html';
      backLink.textContent = 'Back to My Jobs';
      setActiveNav('my-jobs');
      headingLabel = `Job ${order.order_code}`;
    } else if (myProfile?.role === 'admin' && !isCustomer) {
      backLink.href = 'admin.html';
      backLink.textContent = 'Back to Admin';
      setActiveNav('admin');
    } else {
      backLink.href = 'orders.html';
      backLink.textContent = 'Back to My Orders';
      setActiveNav('orders');
    }
    document.title = `${headingLabel} | CampusCart`;

    // Fetch counterpart profile if allowed by RLS
    let customerProfile = null;
    let shopperProfile = null;
    const profileIds = [order.customer_id, order.shopper_id].filter(Boolean);
    if (profileIds.length > 0) {
      const { data: profiles } = await authCtx.supabase
        .from('profiles')
        .select('id, full_name, phone, shopper_bank_name, shopper_qr_path')
        .in('id', profileIds);
      (profiles || []).forEach((p) => {
        if (p.id === order.customer_id) customerProfile = p;
        if (p.id === order.shopper_id) shopperProfile = p;
      });
    }

    const latestReceipt = (order.receipts || [])
      .slice()
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0] || null;

    const [receiptUrl, shopperQrUrl] = await Promise.all([
      latestReceipt?.storage_path ? fetchSignedImage('order-receipts', latestReceipt.storage_path) : null,
      (isCustomer && shopperProfile?.shopper_qr_path) ? fetchSignedImage('shopper-qr', shopperProfile.shopper_qr_path) : null
    ]);

    document.getElementById('detail-heading').textContent = headingLabel;
    document.getElementById('detail-subheading').textContent =
      `${order.stores?.name || 'Selected store'} to ${order.delivery_college}`;

    const stepIndex = getOrderStepIndex(order.order_status);
    const stepperHtml = order.order_status === 'Cancelled'
      ? `<div class="state-box is-error"><h3>Order Cancelled</h3><p>${escapeHtml(order.cancel_reason || 'No cancellation reason recorded.')}</p></div>`
      : `<ol class="stepper" aria-label="Order progress">
          ${ORDER_STEPS.map((step, idx) => {
            const cls = idx < stepIndex ? 'is-done' : idx === stepIndex ? 'is-current' : '';
            const marker = idx < stepIndex ? 'OK' : String(idx + 1);
            return `<li class="${cls}"><span class="step-dot" aria-hidden="true">${marker}</span><span>${escapeHtml(step)}</span></li>`;
          }).join('')}
        </ol>`;

    const canShopperEditItems = isShopper && (order.order_status === 'Accepted' || order.order_status === 'Shopping');
    const itemsHtml = (order.order_items || []).map((item) => {
      const pendingReplacement = item.replacement_suggestion && item.replacement_approved === null;
      const replacementInfo = item.replacement_suggestion
        ? `<div class="order-meta">Suggested replacement: <strong>${escapeHtml(item.replacement_suggestion)}</strong>${
            item.replacement_approved === true
              ? ' (Approved by customer)'
              : item.replacement_approved === false
                ? ' (Rejected, skip item)'
                : ' (Waiting for customer decision)'
          }</div>`
        : '';

      const shopperItemControls = canShopperEditItems
        ? `<div class="action-row">
            <button type="button" class="btn btn-secondary btn-sm mark-item-btn" data-item-id="${escapeHtml(item.id)}" data-status="purchased">Mark Purchased</button>
            <button type="button" class="btn btn-danger btn-sm toggle-unavail-btn" data-item-id="${escapeHtml(item.id)}">Unavailable / Replace</button>
          </div>
          <form class="form-grid unavail-form hidden" data-item-id="${escapeHtml(item.id)}">
            <div class="field">
              <label for="rep-${escapeHtml(item.id)}">Replacement suggestion (optional, leave empty to mark unavailable)</label>
              <input id="rep-${escapeHtml(item.id)}" class="input rep-input" type="text" maxlength="160" placeholder="e.g. Massimo White Bread RM 4.50">
            </div>
            <div class="action-row">
              <button type="submit" class="btn btn-primary btn-sm">Save Update</button>
            </div>
          </form>`
        : '';

      const customerReplacementControls = (isCustomer && pendingReplacement && (order.order_status === 'Accepted' || order.order_status === 'Shopping'))
        ? `<div class="action-row">
            <button type="button" class="btn btn-cobalt btn-sm respond-rep-btn" data-item-id="${escapeHtml(item.id)}" data-approved="true">Approve Replacement</button>
            <button type="button" class="btn btn-danger btn-sm respond-rep-btn" data-item-id="${escapeHtml(item.id)}" data-approved="false">Reject (Skip)</button>
          </div>`
        : '';

      return `
        <div class="detail-item-card">
          <div class="order-card-top">
            <div>
              <strong>${escapeHtml(item.item_name)}</strong>
              <div class="order-meta">${escapeHtml(item.quantity)} ${escapeHtml(item.unit)}${item.brand_notes ? ` | ${escapeHtml(item.brand_notes)}` : ''}</div>
              <div class="order-meta">If unavailable: ${item.unavailable_action === 'skip' ? 'Skip item' : 'Ask for replacement'}</div>
            </div>
            ${itemStatusBadge(item.availability_status)}
          </div>
          ${replacementInfo}
          ${shopperItemControls}
          ${customerReplacementControls}
        </div>
      `;
    }).join('');

    const hasActualCost = order.actual_item_cost !== null;
    const autoCompleteInfo = getAutoCompleteInfo(order);
    const offCampus = isOffCampusArea(order.delivery_college);
    const sharedMapUrl = buildGoogleMapsNavigateUrl(order.delivery_map_url);
    const storeFallback = STORE_FALLBACK_COORDS[order.stores?.name] || null;
    const storeLat = Number(order.stores?.lat);
    const storeLng = Number(order.stores?.lng);
    const hasStoreCoords = Number.isFinite(storeLat) && Number.isFinite(storeLng) && storeLat !== 0 && storeLng !== 0;
    const storeCoords = hasStoreCoords ? { lat: storeLat, lng: storeLng } : storeFallback;

    const collegeObj = colleges.find((c) => c.name === order.delivery_college) || null;
    const collegeFallback = COLLEGE_COORDS[order.delivery_college] || null;
    const colLat = Number(collegeObj?.lat);
    const colLng = Number(collegeObj?.lng);
    const hasCollegeCoords = Number.isFinite(colLat) && Number.isFinite(colLng) && colLat !== 0 && colLng !== 0;
    const collegeCoords = hasCollegeCoords ? { lat: colLat, lng: colLng } : collegeFallback;

    const storeNavUrl = buildGoogleMapsCoordsUrl(
      storeCoords?.lat,
      storeCoords?.lng,
      [order.stores?.name, order.stores?.address].filter(Boolean).join(', ')
    );
    const dropoffNavUrl = sharedMapUrl || buildGoogleMapsCoordsUrl(
      collegeCoords?.lat,
      collegeCoords?.lng,
      `${order.delivery_college}, UTHM Parit Raja`
    );
    const dropoffPinLabel = sharedMapUrl
      ? "Customer's shared Google Maps pin"
      : (offCampus ? 'Estimated off-campus area pin' : 'Preset college location pin');

    const finalTotalText = order.order_status === 'Cancelled'
      ? 'Cancelled'
      : hasActualCost
        ? formatRM(Number(order.actual_item_cost) + Number(order.shopping_fee))
        : 'Waiting for receipt';

    const receiptSectionHtml = latestReceipt
      ? `<div class="detail-stack">
          ${receiptUrl ? `<img src="${escapeHtml(receiptUrl)}" class="receipt-preview" alt="Uploaded purchase receipt for order ${escapeHtml(order.order_code)}" width="320" height="400">` : ''}
          ${latestReceipt.note ? `<p class="inline-note">Receipt note: <strong>${escapeHtml(latestReceipt.note)}</strong></p>` : ''}
        </div>`
      : '<p class="inline-note">No receipt uploaded yet.</p>';

    // Shopper control panel
    let shopperPanelHtml = '';
    if (isShopper) {
      let nextStepBtnHtml = '';
      if (order.order_status === 'Accepted') {
        nextStepBtnHtml = '<button type="button" id="btn-start-shopping" class="btn btn-cobalt w-full">Start Shopping</button>';
      } else if (order.order_status === 'Shopping') {
        nextStepBtnHtml = `<button type="button" id="btn-start-delivery" class="btn btn-cobalt w-full"${hasActualCost ? '' : ' disabled'}>Start Delivery</button>
          ${hasActualCost ? '' : '<p class="field-hint">Record actual item cost and receipt first to unlock delivery.</p>'}`;
      } else if (order.order_status === 'Delivering') {
        nextStepBtnHtml = '<button type="button" id="btn-mark-delivered" class="btn btn-primary w-full">Mark as Delivered</button>';
      } else if (order.order_status === 'Delivered') {
        nextStepBtnHtml = `<p class="field-hint" style="margin:0;">Waiting for customer confirmation.${autoCompleteInfo ? ` Auto-completes in ${autoCompleteInfo.remainingText} if no action is taken.` : ' Auto-completes 3 hours after delivery.'}</p>`;
      }

      const canRecordCost = ['Accepted', 'Shopping', 'Delivering'].includes(order.order_status);
      const recordCostFormHtml = canRecordCost
        ? `<form id="receipt-form" class="form-grid mt-md" novalidate>
            <h3 style="margin:0;">Record Actual Cost &amp; Receipt</h3>
            <div class="field">
              <label for="actual-cost-input">Actual item cost (RM)</label>
              <input id="actual-cost-input" class="input tabular" type="number" min="0" step="0.01" required value="${hasActualCost ? escapeHtml(order.actual_item_cost) : ''}" placeholder="e.g. 27.50">
            </div>
            <div class="field">
              <label for="receipt-file-input">Receipt photo (PNG, JPG, or WEBP, max 2 MB)</label>
              <input id="receipt-file-input" class="input" type="file" accept="image/png,image/jpeg,image/webp">
            </div>
            <div class="field">
              <label for="receipt-note-input">Note or no-receipt explanation (required if no photo)</label>
              <input id="receipt-note-input" class="input" type="text" maxlength="200" placeholder="e.g. Wet market stall did not issue receipt">
            </div>
            <button type="submit" id="receipt-submit-btn" class="btn btn-primary">${hasActualCost ? 'Update Cost & Receipt' : 'Save Cost & Receipt'}</button>
          </form>`
        : '';

      const canConfirmPayment = hasActualCost && order.payment_status !== 'Paid';
      const confirmPayHtml = canConfirmPayment
        ? `<div class="mt-md">
            <button type="button" id="btn-confirm-paid" class="btn btn-cobalt w-full">Confirm Payment Received</button>
            <p class="field-hint mt-sm">${order.payment_status === 'CustomerMarkedPaid' ? 'Customer reported they have transferred via QR. Check your bank app before confirming.' : 'Confirm once you verify the customer payment in your bank account.'}</p>
          </div>`
        : '';

      const canShopperCancel = order.order_status === 'Accepted' || order.order_status === 'Shopping';
      const cancelCollapseHtml = canShopperCancel
        ? `<details class="danger-collapse mt-md">
            <summary>Report store closed or cancel job</summary>
            <form id="shopper-cancel-form" class="form-grid mt-sm" novalidate>
              <div class="field">
                <label for="shopper-cancel-reason">Cancellation reason</label>
                <input id="shopper-cancel-reason" class="input" type="text" required maxlength="200" placeholder="e.g. Store is closed">
              </div>
              <button type="submit" class="btn btn-danger btn-sm">Cancel This Job</button>
            </form>
          </details>`
        : '';

      const isStoreStage = order.order_status === 'Accepted' || (order.order_status === 'Shopping' && !hasActualCost);
      const isReadyForNav = (order.order_status === 'Shopping' && hasActualCost) || order.order_status === 'Delivering';

      const storeNavBtnHtml = storeNavUrl
        ? `<a href="${escapeHtml(storeNavUrl)}" target="_blank" rel="noopener noreferrer" class="btn ${isStoreStage ? 'btn-cobalt' : 'btn-secondary'} w-full">
            ${pinIconSvg()}
            <span>Open Store in Google Maps</span>
          </a>`
        : '';

      const dropoffNavBtnHtml = dropoffNavUrl
        ? `<div class="detail-stack" style="gap:0.35rem;">
            <a href="${escapeHtml(dropoffNavUrl)}" target="_blank" rel="noopener noreferrer" class="btn ${isReadyForNav ? 'btn-cobalt' : 'btn-secondary'} w-full">
              ${pinIconSvg()}
              <span>Open Drop-off in Google Maps</span>
            </a>
            ${isReadyForNav ? '<p class="field-hint" style="margin:0;">Opens pin in Google Maps so you can tap Start.</p>' : ''}
          </div>`
        : '';

      shopperPanelHtml = `
        <div class="card">
          <h2 class="section-heading">Shopper Controls</h2>
          <div class="detail-stack">
            <div id="shopper-route-map" class="route-map-box" style="margin-bottom:0;" aria-label="Route from store to drop-off location">
              <div class="route-map-fallback">Loading route preview...</div>
            </div>
            <div class="detail-item-card">
              <div class="route-stop-label">Stop 1: Store pickup</div>
              <strong>${escapeHtml(order.stores?.name || 'Selected store')}</strong>
              <div class="order-meta">${escapeHtml(order.stores?.address || 'Address not set')}</div>
              ${storeNavBtnHtml}
            </div>
            <div class="detail-item-card">
              <div class="route-stop-label">Stop 2: Customer delivery details</div>
              <div class="order-meta">Name: ${escapeHtml(customerProfile?.full_name || 'Student')}</div>
              <div class="order-meta">Phone: ${escapeHtml(customerProfile?.phone || 'Not provided')}</div>
              <div class="order-meta">Area: ${escapeHtml(order.delivery_college)}${offCampus ? '' : ' (On-Campus)'}</div>
              <div class="order-meta">Notes: ${escapeHtml(order.delivery_notes || 'None')}</div>
              <div class="order-meta">Pin: ${escapeHtml(dropoffPinLabel)}</div>
              ${dropoffNavBtnHtml}
            </div>
          </div>
          <div class="detail-stack mt-md">
            ${nextStepBtnHtml}
            ${confirmPayHtml}
          </div>
          ${recordCostFormHtml}
          ${cancelCollapseHtml}
        </div>
      `;
    }

    // Customer payment & completion panel
    let customerPanelHtml = '';
    if (isCustomer) {
      const qrBoxHtml = (shopperProfile && hasActualCost && order.order_status !== 'Cancelled')
        ? `<div class="qr-payment-box mt-md">
            <strong>Pay Assigned Shopper via QR</strong>
            <div class="order-meta">Shopper: ${escapeHtml(shopperProfile.full_name || 'Shopper')}</div>
            <div class="order-meta">Bank: ${escapeHtml(shopperProfile.shopper_bank_name || 'Not set')}</div>
            <div class="order-meta tabular">Amount to pay: <strong>${escapeHtml(finalTotalText)}</strong></div>
            ${shopperQrUrl
              ? `<img src="${escapeHtml(shopperQrUrl)}" class="qr-preview" alt="Shopper bank QR code for payment" width="220" height="220">`
              : '<p class="inline-note">Shopper QR image is not available yet.</p>'}
            ${order.payment_status === 'Unpaid'
              ? '<button type="button" id="btn-mark-paid" class="btn btn-primary">I Have Paid</button>'
              : order.payment_status === 'CustomerMarkedPaid'
                ? '<span class="badge badge-warn">Waiting for shopper to confirm payment</span>'
                : '<span class="badge badge-ok">Payment confirmed by shopper</span>'}
          </div>`
        : '';

      const confirmReceivedHtml = order.order_status === 'Delivered'
        ? `<div class="mt-md">
            <button type="button" id="btn-confirm-received" class="btn btn-primary w-full">Order Received (Complete Order)</button>
            <p class="field-hint mt-sm">Press once the items are physically in your hand.${autoCompleteInfo ? ` Auto-completes in ${autoCompleteInfo.remainingText} if no action is taken.` : ' Auto-completes 3 hours after delivery if no action is taken.'}</p>
          </div>`
        : '';

      const pendingCancelHtml = order.order_status === 'Pending'
        ? '<button type="button" id="btn-customer-cancel" class="btn btn-danger w-full mt-md">Cancel Pending Request</button>'
        : '';

      customerPanelHtml = `
        <div class="card">
          <h2 class="section-heading">Payment &amp; Handover</h2>
          ${shopperProfile ? `<p class="inline-note">Assigned shopper: <strong>${escapeHtml(shopperProfile.full_name)}</strong></p>` : '<p class="inline-note">Waiting for a student shopper to accept this request.</p>'}
          ${sharedMapUrl ? `<p class="inline-note mt-sm">Delivery map pin: <a href="${escapeHtml(sharedMapUrl)}" target="_blank" rel="noopener noreferrer">Open saved Google Maps link</a></p>` : ''}
          ${qrBoxHtml}
          ${confirmReceivedHtml}
          ${pendingCancelHtml}
        </div>
      `;
    }

    content.innerHTML = `
      <div class="card">
        <div class="order-card-top" style="margin-bottom:0.875rem;">
          <div class="badges">
            <span class="badge ${orderBadgeClass(order.order_status)}">Status: ${escapeHtml(order.order_status)}</span>
            <span class="badge ${paymentBadgeClass(order.payment_status)}">Payment: ${escapeHtml(order.payment_status)}</span>
            <span class="badge ${offCampus ? 'badge-info' : 'badge-ok'}">${offCampus ? 'Off-Campus' : 'On-Campus'}</span>
          </div>
          <span class="order-meta tabular">Est. ${Number(order.distance_km).toFixed(1)} km (store to drop-off)</span>
        </div>
        ${stepperHtml}
      </div>

      <div class="detail-grid">
        <div class="detail-stack">
          <div class="card">
            <h2 class="section-heading">Shopping List</h2>
            <div class="detail-stack">${itemsHtml}</div>
          </div>

          <div class="card">
            <h2 class="section-heading">Receipt Evidence</h2>
            ${receiptSectionHtml}
          </div>
        </div>

        <div class="detail-stack">
          <div class="card fee-card">
            <h2 style="margin:0 0 0.75rem;">Cost Breakdown</h2>
            <dl class="fee-rows">
              <div class="fee-row">
                <dt>Base charge snapshot</dt>
                <dd>${formatRM(order.base_fee_snapshot)}</dd>
              </div>
              <div class="fee-row">
                <dt>Distance (${Number(order.distance_km).toFixed(1)} km x ${formatRM(order.rate_per_km_snapshot)})</dt>
                <dd>${formatRM(Number(order.shopping_fee) - Number(order.base_fee_snapshot))}</dd>
              </div>
              <div class="fee-row">
                <dt>Agreed Shopping Fee</dt>
                <dd>${formatRM(order.shopping_fee)}</dd>
              </div>
              <div class="fee-row">
                <dt>Actual Item Cost</dt>
                <dd>${hasActualCost ? formatRM(order.actual_item_cost) : 'Not recorded'}</dd>
              </div>
            </dl>
            <div class="fee-total">
              <span class="fee-total-label">Final Total</span>
              <span class="fee-total-value">${escapeHtml(finalTotalText)}</span>
            </div>
          </div>

          ${shopperPanelHtml}
          ${customerPanelHtml}
        </div>
      </div>
    `;

    stateBox.classList.add('hidden');
    content.classList.remove('hidden');

    if (isShopper) {
      const mapEl = document.getElementById('shopper-route-map');
      if (mapEl) {
        const parsedPin = order.delivery_map_url ? parseMapLocation(order.delivery_map_url) : { ok: false };
        const storeTarget = {
          name: order.stores?.name || 'Selected store',
          sample_distance_km: order.distance_km,
          lat: storeCoords?.lat,
          lng: storeCoords?.lng
        };
        const dropoffTarget = parsedPin.ok
          ? { name: order.delivery_college, lat: parsedPin.lat, lng: parsedPin.lng }
          : (collegeCoords ? { name: order.delivery_college, lat: collegeCoords.lat, lng: collegeCoords.lng } : order.delivery_college);

        getRoadRoute(storeTarget, dropoffTarget).then((route) => {
          if (currentOrder?.id !== order.id) return;
          renderRouteMap(mapEl, storeTarget.name, order.delivery_college, route);
        });
      }
    }

    bindOrderActions();
  } catch (err) {
    stateBox.className = 'state-box is-error';
    stateBox.setAttribute('role', 'alert');
    stateBox.innerHTML = `<h3>Could not load order</h3><p>${escapeHtml(err.message || 'You may not have permission to view this order.')}</p>`;
  }
}

function bindOrderActions() {
  // Shopper item actions
  document.querySelectorAll('.mark-item-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const { error } = await authCtx.supabase.rpc('update_item_availability', {
          p_item_id: btn.dataset.itemId,
          p_status: btn.dataset.status,
          p_replacement: null
        });
        if (error) throw error;
        showFeedback('success', 'Item marked as purchased.');
        await loadOrder();
      } catch (err) {
        btn.disabled = false;
        showFeedback('error', err.message || 'Could not update item.');
      }
    });
  });

  document.querySelectorAll('.toggle-unavail-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const form = document.querySelector(`.unavail-form[data-item-id="${btn.dataset.itemId}"]`);
      if (form) form.classList.toggle('hidden');
    });
  });

  document.querySelectorAll('.unavail-form').forEach((form) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const suggestion = form.querySelector('.rep-input').value.trim();
      const submitBtn = form.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      try {
        const { error } = await authCtx.supabase.rpc('update_item_availability', {
          p_item_id: form.dataset.itemId,
          p_status: 'unavailable',
          p_replacement: suggestion || null
        });
        if (error) throw error;
        showFeedback('success', suggestion ? 'Replacement suggestion sent to customer.' : 'Item marked unavailable.');
        await loadOrder();
      } catch (err) {
        submitBtn.disabled = false;
        showFeedback('error', err.message || 'Could not update item.');
      }
    });
  });

  // Customer replacement response
  document.querySelectorAll('.respond-rep-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      const approved = btn.dataset.approved === 'true';
      try {
        const { error } = await authCtx.supabase.rpc('respond_to_replacement', {
          p_item_id: btn.dataset.itemId,
          p_approved: approved
        });
        if (error) throw error;
        showFeedback('success', approved ? 'Replacement approved.' : 'Replacement rejected. Item will be skipped.');
        await loadOrder();
      } catch (err) {
        btn.disabled = false;
        showFeedback('error', err.message || 'Could not submit your response.');
      }
    });
  });

  // Shopper status buttons
  const statusButtons = [
    ['btn-start-shopping', 'Shopping', 'Order moved to Shopping.'],
    ['btn-start-delivery', 'Delivering', 'Order moved to Delivering.'],
    ['btn-mark-delivered', 'Delivered', 'Order marked Delivered. Waiting for customer confirmation.']
  ];
  statusButtons.forEach(([id, nextStatus, msg]) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const { error } = await authCtx.supabase.rpc('update_order_status_shopper', {
          p_order_id: currentOrder.id,
          p_new_status: nextStatus,
          p_reason: null
        });
        if (error) throw error;
        showFeedback('success', msg);
        await loadOrder();
      } catch (err) {
        btn.disabled = false;
        showFeedback('error', err.message || 'Could not update status.');
      }
    });
  });

  // Shopper receipt upload & actual cost
  const receiptForm = document.getElementById('receipt-form');
  if (receiptForm) {
    receiptForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const actualCost = document.getElementById('actual-cost-input').value;
      const file = document.getElementById('receipt-file-input').files?.[0] || null;
      const note = document.getElementById('receipt-note-input').value.trim();

      const check = validateReceiptInput({ actualCost, file, noReceiptNote: note });
      if (!check.ok) {
        showFeedback('error', check.error);
        return;
      }

      const submitBtn = document.getElementById('receipt-submit-btn');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';

      try {
        let storagePath = '';
        if (file) {
          const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
          storagePath = `${authCtx.user.id}/${currentOrder.id}-${Date.now()}.${ext}`;
          const { error: uploadErr } = await authCtx.supabase.storage
            .from('order-receipts')
            .upload(storagePath, file, { upsert: true, contentType: file.type });
          if (uploadErr) throw uploadErr;
        }

        const { error: rpcErr } = await authCtx.supabase.rpc('record_purchase_and_receipt', {
          p_order_id: currentOrder.id,
          p_actual_item_cost: Number(actualCost),
          p_storage_path: storagePath,
          p_note: note || null
        });
        if (rpcErr) throw rpcErr;

        showFeedback('success', 'Actual item cost and receipt saved.');
        await loadOrder();
      } catch (err) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Save Cost & Receipt';
        showFeedback('error', err.message || 'Could not save cost and receipt.');
      }
    });
  }

  // Shopper confirm payment
  const confirmPaidBtn = document.getElementById('btn-confirm-paid');
  if (confirmPaidBtn) {
    confirmPaidBtn.addEventListener('click', async () => {
      if (!window.confirm('Confirm that you have received the full payment in your bank account?')) return;
      confirmPaidBtn.disabled = true;
      try {
        const { error } = await authCtx.supabase.rpc('shopper_confirm_payment', {
          p_order_id: currentOrder.id
        });
        if (error) throw error;
        showFeedback('success', 'Payment marked as Paid.');
        await loadOrder();
      } catch (err) {
        confirmPaidBtn.disabled = false;
        showFeedback('error', err.message || 'Could not confirm payment.');
      }
    });
  }

  // Shopper cancel job
  const cancelForm = document.getElementById('shopper-cancel-form');
  if (cancelForm) {
    cancelForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const reason = document.getElementById('shopper-cancel-reason').value.trim();
      if (!reason) {
        showFeedback('error', 'Please enter a cancellation reason.');
        return;
      }
      if (!window.confirm(`Cancel order ${currentOrder.order_code}?`)) return;
      try {
        const { error } = await authCtx.supabase.rpc('update_order_status_shopper', {
          p_order_id: currentOrder.id,
          p_new_status: 'Cancelled',
          p_reason: reason
        });
        if (error) throw error;
        showFeedback('success', 'Job cancelled.');
        await loadOrder();
      } catch (err) {
        showFeedback('error', err.message || 'Could not cancel job.');
      }
    });
  }

  // Customer mark paid
  const markPaidBtn = document.getElementById('btn-mark-paid');
  if (markPaidBtn) {
    markPaidBtn.addEventListener('click', async () => {
      if (!window.confirm('Have you completed the bank QR transfer to the shopper?')) return;
      markPaidBtn.disabled = true;
      try {
        const { error } = await authCtx.supabase.rpc('customer_mark_paid', {
          p_order_id: currentOrder.id
        });
        if (error) throw error;
        showFeedback('success', 'Marked as paid. Waiting for the shopper to verify receipt in their bank app.');
        await loadOrder();
      } catch (err) {
        markPaidBtn.disabled = false;
        showFeedback('error', err.message || 'Could not update payment status.');
      }
    });
  }

  // Customer confirm received
  const confirmReceivedBtn = document.getElementById('btn-confirm-received');
  if (confirmReceivedBtn) {
    confirmReceivedBtn.addEventListener('click', async () => {
      if (!window.confirm('Confirm that you have received all delivered items?')) return;
      confirmReceivedBtn.disabled = true;
      try {
        const { error } = await authCtx.supabase.rpc('customer_confirm_received', {
          p_order_id: currentOrder.id
        });
        if (error) throw error;
        showFeedback('success', 'Order completed. Thank you for using CampusCart.');
        await loadOrder();
      } catch (err) {
        confirmReceivedBtn.disabled = false;
        showFeedback('error', err.message || 'Could not complete this order.');
      }
    });
  }

  // Customer cancel pending
  const customerCancelBtn = document.getElementById('btn-customer-cancel');
  if (customerCancelBtn) {
    customerCancelBtn.addEventListener('click', async () => {
      if (!window.confirm(`Cancel request ${currentOrder.order_code}?`)) return;
      customerCancelBtn.disabled = true;
      try {
        const { error } = await authCtx.supabase.rpc('cancel_pending_order', {
          p_order_id: currentOrder.id,
          p_reason: 'Cancelled by customer before shopper acceptance'
        });
        if (error) throw error;
        showFeedback('success', 'Request cancelled.');
        await loadOrder();
      } catch (err) {
        customerCancelBtn.disabled = false;
        showFeedback('error', err.message || 'Could not cancel request.');
      }
    });
  }
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  const from = params.get('from');
  const initialNav = from === 'my-jobs' ? 'my-jobs' : from === 'admin' ? 'admin' : 'orders';
  await initNav(initialNav);
  const stateBox = document.getElementById('detail-state');

  if (!isSupabaseConfigured()) {
    stateBox.className = 'state-box';
    stateBox.innerHTML = '<h3>Supabase setup required</h3><p>Connect your Supabase project in <code>js/config.js</code>.</p>';
    return;
  }

  orderId = params.get('id');
  if (!orderId) {
    stateBox.className = 'state-box is-error';
    stateBox.innerHTML = '<h3>Missing order ID</h3><p>Open an order from <a href="orders.html">My Orders</a> or <a href="my-jobs.html">My Jobs</a>.</p>';
    return;
  }

  authCtx = await requireAuth('orders.html');
  if (!authCtx.user) return;

  const [profileRes, collegesRes] = await Promise.all([
    getCurrentProfile(authCtx.user.id).catch(() => null),
    fetchColleges().catch(() => ({ colleges: [] }))
  ]);
  myProfile = profileRes;
  colleges = collegesRes.colleges || [];
  document.getElementById('detail-refresh-btn').addEventListener('click', loadOrder);
  await loadOrder();
}

init();
