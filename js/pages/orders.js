import { MALAYSIAN_BANKS, isSupabaseConfigured } from '../config.js';
import { formatRM, validateQrFile, escapeHtml } from '../core.js';
import { requireAuth, getCurrentProfile, fetchColleges } from '../supabase-client.js';
import { initNav } from '../nav.js';

let authCtx = null;
let currentProfile = null;
let activeColleges = [];

function orderBadgeClass(status) {
  if (status === 'Completed') return 'badge-ok';
  if (status === 'Cancelled') return 'badge-err';
  if (status === 'Pending' || status === 'Shopping') return 'badge-warn';
  return 'badge-info';
}

function paymentBadgeClass(status) {
  if (status === 'Paid') return 'badge-ok';
  if (status === 'CustomerMarkedPaid') return 'badge-warn';
  return 'badge-info';
}

function showInlineFeedback(id, type, message) {
  const el = document.getElementById(id);
  el.className = type === 'error' ? 'form-error' : 'form-success';
  el.textContent = message;
}

async function loadOrders() {
  const container = document.getElementById('orders-list');
  container.innerHTML = `
    <div class="state-box">
      <h3>Loading orders</h3>
      <p>Fetching your recent shopping requests.</p>
    </div>
  `;

  try {
    const { data: orders, error } = await authCtx.supabase
      .from('orders')
      .select(`
        id,
        order_code,
        delivery_college,
        distance_km,
        shopping_fee,
        actual_item_cost,
        order_status,
        payment_status,
        cancel_reason,
        created_at,
        stores ( name ),
        order_items ( item_name, quantity, unit, unavailable_action )
      `)
      .eq('customer_id', authCtx.user.id)
      .order('created_at', { ascending: false })
      .limit(15);

    if (error) throw error;

    if (!orders || orders.length === 0) {
      container.innerHTML = `
        <div class="state-box is-empty">
          <h3>No shopping requests yet</h3>
          <p>Submit your first shopping list to see it tracked here.</p>
          <a href="create-order.html" class="btn btn-primary">Create Your First Request</a>
        </div>
      `;
      return;
    }

    container.innerHTML = orders.map((order) => {
      const storeName = order.stores?.name || 'Selected store';
      const created = new Date(order.created_at).toLocaleDateString('en-MY', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
      const itemsHtml = (order.order_items || []).map((item) => `
        <li>
          <span>${escapeHtml(item.item_name)} (${escapeHtml(item.quantity)} ${escapeHtml(item.unit)})</span>
          <span class="order-meta">${item.unavailable_action === 'skip' ? 'Skip if unavailable' : 'Ask replacement'}</span>
        </li>
      `).join('');

      const canCancel = order.order_status === 'Pending';
      const finalTotal = order.order_status === 'Cancelled'
        ? 'Cancelled'
        : order.actual_item_cost !== null
          ? formatRM(Number(order.actual_item_cost) + Number(order.shopping_fee))
          : 'Pending receipt';

      return `
        <article class="card order-card">
          <div class="order-card-top">
            <div>
              <div class="order-code">${escapeHtml(order.order_code)}</div>
              <div class="order-meta">${escapeHtml(storeName)} to ${escapeHtml(order.delivery_college)} (${created})</div>
            </div>
            <div class="badges">
              <span class="badge ${orderBadgeClass(order.order_status)}">${escapeHtml(order.order_status)}</span>
              <span class="badge ${paymentBadgeClass(order.payment_status)}">Payment: ${escapeHtml(order.payment_status)}</span>
            </div>
          </div>

          <ul class="order-items-table">${itemsHtml}</ul>

          <div class="order-card-footer">
            <div class="order-meta tabular">
              Shopping Fee: <strong>${formatRM(order.shopping_fee)}</strong>
              | Final Total: <strong>${escapeHtml(finalTotal)}</strong>
              ${order.cancel_reason ? `<div>Reason: ${escapeHtml(order.cancel_reason)}</div>` : ''}
            </div>
            <div class="action-row">
              <a href="order-details.html?id=${encodeURIComponent(order.id)}" class="btn btn-cobalt btn-sm">View Details</a>
              ${canCancel
                ? `<button type="button" class="btn btn-danger btn-sm cancel-order-btn" data-order-id="${escapeHtml(order.id)}" data-order-code="${escapeHtml(order.order_code)}">Cancel Request</button>`
                : ''}
            </div>
          </div>
        </article>
      `;
    }).join('');

    container.querySelectorAll('.cancel-order-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const orderId = btn.dataset.orderId;
        const orderCode = btn.dataset.orderCode;
        const confirmed = window.confirm(`Cancel request ${orderCode}? This can only be done before a shopper accepts.`);
        if (!confirmed) return;

        btn.disabled = true;
        btn.textContent = 'Cancelling...';
        try {
          const { error: cancelErr } = await authCtx.supabase.rpc('cancel_pending_order', {
            p_order_id: orderId,
            p_reason: 'Cancelled by customer before shopper acceptance'
          });
          if (cancelErr) throw cancelErr;
          await loadOrders();
        } catch (err) {
          btn.disabled = false;
          btn.textContent = 'Cancel Request';
          window.alert(err.message || 'Could not cancel this request.');
        }
      });
    });
  } catch (err) {
    container.innerHTML = `
      <div class="state-box is-error" role="alert">
        <h3>Could not load orders</h3>
        <p>${escapeHtml(err.message || 'Please refresh the page and try again.')}</p>
      </div>
    `;
  }
}

async function renderAccount() {
  document.getElementById('prof-email').value = authCtx.user.email || '';
  document.getElementById('prof-name').value = currentProfile.full_name || '';
  document.getElementById('prof-phone').value = currentProfile.phone || '';

  const collegeSelect = document.getElementById('prof-college');
  const names = activeColleges.map((c) => c.name);
  if (currentProfile.default_college && !names.includes(currentProfile.default_college)) {
    names.push(currentProfile.default_college);
  }
  if (names.length === 0) {
    collegeSelect.innerHTML = '<option value="">No active colleges</option>';
  } else {
    collegeSelect.innerHTML = names.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (currentProfile.default_college && names.includes(currentProfile.default_college)) {
      collegeSelect.value = currentProfile.default_college;
    }
  }

  const bankSelect = document.getElementById('shopper-bank');
  bankSelect.innerHTML = MALAYSIAN_BANKS.map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`).join('');
  if (currentProfile.shopper_bank_name && MALAYSIAN_BANKS.includes(currentProfile.shopper_bank_name)) {
    bankSelect.value = currentProfile.shopper_bank_name;
  }

  const badge = document.getElementById('shopper-status-badge');
  const submitBtn = document.getElementById('shopper-submit-btn');
  const qrWrap = document.getElementById('current-qr-wrap');
  const qrImg = document.getElementById('current-qr-img');
  const shopperLinksWrap = document.getElementById('shopper-links-wrap');
  const adminLinkWrap = document.getElementById('admin-link-wrap');

  if (adminLinkWrap) {
    adminLinkWrap.classList.toggle('hidden', currentProfile.role !== 'admin');
  }

  if (currentProfile.is_shopper) {
    badge.className = 'badge badge-ok';
    badge.textContent = 'Shopper Active';
    submitBtn.textContent = 'Update Bank & QR';
    shopperLinksWrap?.classList.remove('hidden');
    document.getElementById('current-bank-name').textContent = currentProfile.shopper_bank_name || 'Not set';

    if (currentProfile.shopper_qr_path) {
      const { data: signed, error: signErr } = await authCtx.supabase.storage
        .from('shopper-qr')
        .createSignedUrl(currentProfile.shopper_qr_path, 3600);
      if (!signErr && signed?.signedUrl) {
        qrImg.src = signed.signedUrl;
        qrWrap.classList.remove('hidden');
      }
    }
  } else {
    badge.className = 'badge badge-info';
    badge.textContent = 'Customer only';
    submitBtn.textContent = 'Join as Shopper';
    shopperLinksWrap?.classList.add('hidden');
    qrWrap.classList.add('hidden');
  }
}

async function init() {
  const activeKey = window.location.hash === '#account' ? 'account' : 'orders';
  await initNav(activeKey);

  const pageState = document.getElementById('orders-page-state');
  const content = document.getElementById('orders-content');

  if (!isSupabaseConfigured()) {
    pageState.className = 'state-box';
    pageState.innerHTML = `
      <h3>Supabase setup required</h3>
      <p>Connect your Supabase project in <code>js/config.js</code> to view orders, update your profile, and activate Shopper mode. Read <a href="docs/SUPABASE_SETUP.md">docs/SUPABASE_SETUP.md</a>.</p>
    `;
    return;
  }

  authCtx = await requireAuth('orders.html');
  if (!authCtx.user) return;

  const params = new URLSearchParams(window.location.search);
  const createdCode = params.get('created');
  if (createdCode) {
    const banner = document.getElementById('created-banner');
    banner.textContent = `Request ${createdCode} submitted. It is now waiting for a shopper.`;
    banner.classList.remove('hidden');
  }

  try {
    const [profile, collegeData] = await Promise.all([
      getCurrentProfile(authCtx.user.id),
      fetchColleges().catch(() => ({ colleges: [] }))
    ]);
    currentProfile = profile;
    activeColleges = collegeData.colleges || [];
    pageState.classList.add('hidden');
    content.classList.remove('hidden');

    await Promise.all([loadOrders(), renderAccount()]);

    document.getElementById('profile-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const saveBtn = document.getElementById('profile-save-btn');
      const fullName = document.getElementById('prof-name').value.trim();
      const phone = document.getElementById('prof-phone').value.trim();
      const defaultCollege = document.getElementById('prof-college').value;

      if (fullName.length < 2) {
        showInlineFeedback('profile-feedback', 'error', 'Full name must be at least 2 characters.');
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
      try {
        const { error } = await authCtx.supabase
          .from('profiles')
          .update({
            full_name: fullName,
            phone: phone || null,
            default_college: defaultCollege
          })
          .eq('id', authCtx.user.id);
        if (error) throw error;
        currentProfile.full_name = fullName;
        currentProfile.phone = phone;
        currentProfile.default_college = defaultCollege;
        showInlineFeedback('profile-feedback', 'success', 'Profile updated.');
      } catch (err) {
        showInlineFeedback('profile-feedback', 'error', err.message || 'Could not update profile.');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Profile';
      }
    });

    document.getElementById('shopper-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const submitBtn = document.getElementById('shopper-submit-btn');
      const bankName = document.getElementById('shopper-bank').value;
      const fileInput = document.getElementById('shopper-qr-file');
      const file = fileInput.files?.[0] || null;

      if (!currentProfile.is_shopper && !file) {
        showInlineFeedback('shopper-feedback', 'error', 'Upload your bank QR code image to activate Shopper mode.');
        return;
      }

      let qrPath = currentProfile.shopper_qr_path;
      if (file) {
        const fileCheck = validateQrFile(file);
        if (!fileCheck.ok) {
          showInlineFeedback('shopper-feedback', 'error', fileCheck.error);
          return;
        }
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';

      try {
        if (file) {
          const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
          qrPath = `${authCtx.user.id}/qr.${ext}`;
          const { error: uploadErr } = await authCtx.supabase.storage
            .from('shopper-qr')
            .upload(qrPath, file, { upsert: true, contentType: file.type });
          if (uploadErr) throw uploadErr;
        }

        const { error: updateErr } = await authCtx.supabase
          .from('profiles')
          .update({
            is_shopper: true,
            shopper_bank_name: bankName,
            shopper_qr_path: qrPath
          })
          .eq('id', authCtx.user.id);
        if (updateErr) throw updateErr;

        currentProfile.is_shopper = true;
        currentProfile.shopper_bank_name = bankName;
        currentProfile.shopper_qr_path = qrPath;
        fileInput.value = '';
        await Promise.all([renderAccount(), initNav(activeKey)]);
        showInlineFeedback('shopper-feedback', 'success', 'Shopper mode is active. Use Shopper Jobs in the menu to accept requests.');
      } catch (err) {
        showInlineFeedback('shopper-feedback', 'error', err.message || 'Could not save Shopper settings.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = currentProfile.is_shopper ? 'Update Bank & QR' : 'Join as Shopper';
      }
    });
  } catch (err) {
    pageState.className = 'state-box is-error';
    pageState.setAttribute('role', 'alert');
    pageState.innerHTML = `
      <h3>Could not load account</h3>
      <p>${escapeHtml(err.message || 'Please refresh the page and try again.')}</p>
    `;
  }
}

init();
