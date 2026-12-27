import { isSupabaseConfigured } from '../config.js';
import { formatRM, escapeHtml, parseMapLocation, validateQrFile } from '../core.js';
import { requireAuth, getCurrentProfile } from '../supabase-client.js';
import { initNav } from '../nav.js';

let authCtx = null;
let allStores = [];
let allColleges = [];
let collegesTableMissing = false;
let allMessages = [];
let messagesTableMissing = false;
let storePreviewObjectUrl = null;
let usePresetOverride = false;

function revokeStorePreviewUrl() {
  if (storePreviewObjectUrl) {
    URL.revokeObjectURL(storePreviewObjectUrl);
    storePreviewObjectUrl = null;
  }
}

function updateStorePreview(src, label) {
  const img = document.getElementById('store-image-preview');
  const txt = document.getElementById('store-image-preview-label');
  if (img && src) img.src = src;
  if (txt && label) txt.textContent = label;
}

function showFeedback(id, type, message) {
  const el = document.getElementById(id);
  el.className = type === 'error' ? 'form-error mt-sm' : 'form-success mt-sm';
  el.textContent = message;
  el.classList.remove('hidden');
}

function setupTabs() {
  const tabs = [...document.querySelectorAll('.admin-tab')];
  const activate = (selectedTab) => {
    tabs.forEach((tab) => {
      const isSelected = tab === selectedTab;
      tab.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      tab.tabIndex = isSelected ? 0 : -1;
      const panel = document.getElementById(tab.getAttribute('aria-controls'));
      if (panel) panel.classList.toggle('hidden', !isSelected);
    });
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') {
        const next = tabs[(index + 1) % tabs.length];
        next.focus();
        activate(next);
      } else if (event.key === 'ArrowLeft') {
        const prev = tabs[(index - 1 + tabs.length) % tabs.length];
        prev.focus();
        activate(prev);
      }
    });
  });

  activate(tabs[0]);

  const requestedTab = new URLSearchParams(window.location.search).get('tab');
  if (requestedTab) {
    const match = tabs.find((t) => t.id === `tab-${requestedTab}`);
    if (match) activate(match);
  }
}

function resetStoreForm() {
  revokeStorePreviewUrl();
  usePresetOverride = false;
  document.getElementById('store-edit-id').value = '';
  document.getElementById('store-current-image-url').value = '';
  document.getElementById('store-form').reset();
  document.getElementById('store-form-heading').textContent = 'Add new store';
  document.getElementById('store-save-btn').textContent = 'Add Store';
  document.getElementById('store-cancel-edit').classList.add('hidden');
  updateStorePreview('assets/images/store-minimart.svg', 'Preview: preset icon selected.');
}

function resetCollegeForm() {
  document.getElementById('college-edit-id').value = '';
  document.getElementById('college-form').reset();
  document.getElementById('college-form-heading').textContent = 'Add new college / delivery location';
  document.getElementById('college-save-btn').textContent = 'Add College';
  document.getElementById('college-cancel-edit').classList.add('hidden');
}

async function refreshData() {
  const [usersRes, storesRes, feesRes, ordersRes, collegesRes, messagesRes] = await Promise.all([
    authCtx.supabase.from('profiles').select('id, full_name, phone, default_college, role, is_shopper, is_active, created_at').order('created_at', { ascending: false }),
    authCtx.supabase.from('stores').select('*').order('name', { ascending: true }),
    authCtx.supabase.from('fee_settings').select('base_fee, rate_per_km').eq('id', 1).single(),
    authCtx.supabase.from('orders').select('id, order_code, delivery_college, shopping_fee, actual_item_cost, order_status, payment_status, created_at, stores ( name )').order('created_at', { ascending: false }).limit(50),
    authCtx.supabase.from('colleges').select('*').order('name', { ascending: true }),
    authCtx.supabase.from('support_messages').select('*').order('created_at', { ascending: false }).limit(50)
  ]);

  if (usersRes.error) throw usersRes.error;
  if (storesRes.error) throw storesRes.error;
  if (feesRes.error) throw feesRes.error;
  if (ordersRes.error) throw ordersRes.error;

  if (collegesRes.error) {
    if (/colleges|does not exist|schema cache|relation/i.test(collegesRes.error.message || '')) {
      collegesTableMissing = true;
      allColleges = [];
    } else {
      throw collegesRes.error;
    }
  } else {
    collegesTableMissing = false;
    allColleges = collegesRes.data || [];
  }

  if (messagesRes.error) {
    if (/support_messages|does not exist|schema cache|relation/i.test(messagesRes.error.message || '')) {
      messagesTableMissing = true;
      allMessages = [];
    } else {
      throw messagesRes.error;
    }
  } else {
    messagesTableMissing = false;
    allMessages = messagesRes.data || [];
  }

  const users = usersRes.data || [];
  allStores = storesRes.data || [];
  const orders = ordersRes.data || [];

  document.getElementById('adm-stat-users').textContent = String(users.length);
  document.getElementById('adm-stat-shoppers').textContent = String(users.filter((u) => u.is_shopper && u.is_active).length);
  document.getElementById('adm-stat-orders').textContent = String(orders.length);
  document.getElementById('adm-stat-completed').textContent = String(orders.filter((o) => o.order_status === 'Completed').length);

  document.getElementById('fee-base-input').value = Number(feesRes.data.base_fee).toFixed(2);
  document.getElementById('fee-rate-input').value = Number(feesRes.data.rate_per_km).toFixed(2);

  renderStoresTable();
  renderCollegesTable();
  renderUsersTable(users);
  renderOrdersTable(orders);
  renderMessagesList();
}

function renderMessagesList() {
  const wrap = document.getElementById('admin-messages-wrap');
  if (!wrap) return;
  if (messagesTableMissing) {
    wrap.innerHTML = '<div class="state-box"><h3>Migration required</h3><p>Run <code>supabase/migrations/006_notifications_and_messages.sql</code> in Supabase SQL Editor to receive and reply to student messages.</p></div>';
    return;
  }
  if (allMessages.length === 0) {
    wrap.innerHTML = '<div class="state-box is-empty"><h3>No support messages yet</h3><p>Inquiries submitted from Contact &amp; Help will appear here.</p></div>';
    return;
  }

  wrap.innerHTML = allMessages.map((m) => {
    const created = new Date(m.created_at).toLocaleString('en-MY', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
    return `
      <article class="card order-card">
        <div class="order-card-top">
          <div>
            <strong>${escapeHtml(m.topic)}: ${escapeHtml(m.sender_name)}</strong>
            <div class="order-meta">${escapeHtml(m.sender_email)} (${created})</div>
          </div>
          <span class="badge ${m.status === 'Resolved' ? 'badge-ok' : 'badge-warn'}">${escapeHtml(m.status)}</span>
        </div>
        <p class="inline-note">${escapeHtml(m.message)}</p>
        <form class="form-grid admin-reply-form" data-id="${escapeHtml(m.id)}" novalidate>
          <div class="field">
            <label for="reply-${escapeHtml(m.id)}">Admin reply</label>
            <textarea id="reply-${escapeHtml(m.id)}" class="textarea reply-input" maxlength="800" placeholder="Write a short reply for the student">${escapeHtml(m.admin_reply || '')}</textarea>
          </div>
          <div class="action-row">
            <button type="submit" class="btn btn-primary btn-sm">Send Reply &amp; Resolve</button>
            ${m.status === 'Resolved'
              ? `<button type="button" class="btn btn-secondary btn-sm reopen-msg-btn" data-id="${escapeHtml(m.id)}">Reopen</button>`
              : ''}
          </div>
        </form>
      </article>
    `;
  }).join('');

  wrap.querySelectorAll('.admin-reply-form').forEach((form) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const replyText = form.querySelector('.reply-input').value.trim();
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const { error } = await authCtx.supabase
          .from('support_messages')
          .update({
            admin_reply: replyText || null,
            status: 'Resolved'
          })
          .eq('id', form.dataset.id);
        if (error) throw error;
        showFeedback('messages-feedback', 'success', 'Reply saved and inquiry marked Resolved.');
        await refreshData();
      } catch (err) {
        btn.disabled = false;
        showFeedback('messages-feedback', 'error', err.message || 'Could not save reply.');
      }
    });
  });

  wrap.querySelectorAll('.reopen-msg-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const { error } = await authCtx.supabase
          .from('support_messages')
          .update({ status: 'Open' })
          .eq('id', btn.dataset.id);
        if (error) throw error;
        showFeedback('messages-feedback', 'success', 'Inquiry reopened.');
        await refreshData();
      } catch (err) {
        btn.disabled = false;
        showFeedback('messages-feedback', 'error', err.message || 'Could not reopen inquiry.');
      }
    });
  });
}

function renderCollegesTable() {
  const wrap = document.getElementById('colleges-table-wrap');
  if (collegesTableMissing) {
    wrap.innerHTML = '<div class="state-box"><h3>Migration required</h3><p>Run <code>supabase/migrations/004_colleges_table.sql</code> in Supabase SQL Editor to enable Admin college management.</p></div>';
    return;
  }
  if (allColleges.length === 0) {
    wrap.innerHTML = '<div class="state-box is-empty"><h3>No colleges yet</h3><p>Add your first residential college using the form above.</p></div>';
    return;
  }

  wrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>College / location</th>
          <th>Coordinates</th>
          <th>Status</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${allColleges.map((c) => {
          const hasPin = c.lat !== null && c.lat !== undefined && c.lng !== null && c.lng !== undefined;
          return `
            <tr>
              <td><strong>${escapeHtml(c.name)}</strong></td>
              <td class="tabular">
                ${hasPin ? `${Number(c.lat).toFixed(5)}, ${Number(c.lng).toFixed(5)}` : 'Not set'}
                <div class="mt-sm">
                  <span class="badge ${hasPin ? 'badge-ok' : 'badge-info'}">${hasPin ? 'Map pin set' : 'No pin'}</span>
                </div>
              </td>
              <td><span class="badge ${c.is_active ? 'badge-ok' : 'badge-err'}">${c.is_active ? 'Active' : 'Inactive'}</span></td>
              <td>
                <div class="action-row">
                  <button type="button" class="btn btn-secondary btn-sm edit-college-btn" data-id="${escapeHtml(c.id)}">Edit</button>
                  <button type="button" class="btn btn-secondary btn-sm toggle-college-btn" data-id="${escapeHtml(c.id)}" data-active="${c.is_active ? 'true' : 'false'}">${c.is_active ? 'Deactivate' : 'Activate'}</button>
                  <button type="button" class="btn btn-danger btn-sm delete-college-btn" data-id="${escapeHtml(c.id)}" data-name="${escapeHtml(c.name)}">Delete</button>
                </div>
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;

  wrap.querySelectorAll('.edit-college-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const college = allColleges.find((c) => c.id === btn.dataset.id);
      if (!college) return;
      document.getElementById('college-edit-id').value = college.id;
      document.getElementById('college-name-input').value = college.name;
      document.getElementById('college-map-link').value = '';
      document.getElementById('college-lat-input').value = (college.lat !== null && college.lat !== undefined) ? String(college.lat) : '';
      document.getElementById('college-lng-input').value = (college.lng !== null && college.lng !== undefined) ? String(college.lng) : '';
      document.getElementById('college-form-heading').textContent = `Edit college: ${college.name}`;
      document.getElementById('college-save-btn').textContent = 'Save Changes';
      document.getElementById('college-cancel-edit').classList.remove('hidden');
      document.getElementById('college-name-input').focus();
    });
  });

  wrap.querySelectorAll('.toggle-college-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextActive = btn.dataset.active !== 'true';
      btn.disabled = true;
      try {
        const { error } = await authCtx.supabase
          .from('colleges')
          .update({ is_active: nextActive })
          .eq('id', btn.dataset.id);
        if (error) throw error;
        showFeedback('college-feedback', 'success', nextActive ? 'College activated.' : 'College deactivated.');
        await refreshData();
      } catch (err) {
        btn.disabled = false;
        showFeedback('college-feedback', 'error', err.message || 'Could not update college status.');
      }
    });
  });

  wrap.querySelectorAll('.delete-college-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!window.confirm(`Delete college "${btn.dataset.name}"? Existing orders keep their saved college name snapshot.`)) return;
      btn.disabled = true;
      try {
        const { error } = await authCtx.supabase
          .from('colleges')
          .delete()
          .eq('id', btn.dataset.id);
        if (error) throw error;
        showFeedback('college-feedback', 'success', 'College deleted.');
        await refreshData();
      } catch (err) {
        btn.disabled = false;
        showFeedback('college-feedback', 'error', err.message || 'Could not delete college.');
      }
    });
  });
}

function renderStoresTable() {
  const wrap = document.getElementById('stores-table-wrap');
  if (allStores.length === 0) {
    wrap.innerHTML = '<div class="state-box is-empty"><h3>No stores yet</h3><p>Add your first campus store using the form above.</p></div>';
    return;
  }

  wrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Store</th>
          <th>Category</th>
          <th>Sample distance</th>
          <th>Status</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${allStores.map((s) => `
          <tr>
            <td>
              <div style="display:flex; align-items:center; gap:0.6rem;">
                <img src="${escapeHtml(s.image_url || 'assets/images/store-minimart.svg')}" alt="" class="store-thumb-sm" width="48" height="36">
                <div>
                  <strong>${escapeHtml(s.name)}</strong>
                  <div class="order-meta">${escapeHtml(s.address)}</div>
                </div>
              </div>
            </td>
            <td>${escapeHtml(s.category)}</td>
            <td class="tabular">
              ${Number(s.sample_distance_km).toFixed(1)} km
              <div class="mt-sm">
                <span class="badge ${s.lat !== null && s.lat !== undefined && s.lng !== null && s.lng !== undefined ? 'badge-ok' : 'badge-info'}">${s.lat !== null && s.lat !== undefined && s.lng !== null && s.lng !== undefined ? 'Map pin set' : 'Sample only'}</span>
              </div>
            </td>
            <td><span class="badge ${s.is_active ? 'badge-ok' : 'badge-err'}">${s.is_active ? 'Active' : 'Inactive'}</span></td>
            <td>
              <div class="action-row">
                <button type="button" class="btn btn-secondary btn-sm edit-store-btn" data-id="${escapeHtml(s.id)}">Edit</button>
                <button type="button" class="btn btn-secondary btn-sm toggle-store-btn" data-id="${escapeHtml(s.id)}" data-active="${s.is_active ? 'true' : 'false'}">${s.is_active ? 'Deactivate' : 'Activate'}</button>
                <button type="button" class="btn btn-danger btn-sm delete-store-btn" data-id="${escapeHtml(s.id)}" data-name="${escapeHtml(s.name)}">Delete</button>
              </div>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  wrap.querySelectorAll('.edit-store-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const store = allStores.find((s) => s.id === btn.dataset.id);
      if (!store) return;
      document.getElementById('store-edit-id').value = store.id;
      document.getElementById('store-name-input').value = store.name;
      document.getElementById('store-category-input').value = store.category;
      document.getElementById('store-address-input').value = store.address;
      revokeStorePreviewUrl();
      usePresetOverride = false;
      document.getElementById('store-distance-input').value = Number(store.sample_distance_km).toFixed(2);
      const imageSelect = document.getElementById('store-image-select');
      const currentUrl = store.image_url || 'assets/images/store-minimart.svg';
      document.getElementById('store-current-image-url').value = currentUrl;
      document.getElementById('store-image-file').value = '';
      const hasPreset = [...imageSelect.options].some((opt) => opt.value === currentUrl);
      if (hasPreset) {
        imageSelect.value = currentUrl;
        updateStorePreview(currentUrl, 'Preview: preset icon selected.');
      } else {
        updateStorePreview(currentUrl, 'Preview: custom uploaded photo (kept unless you replace it).');
      }
      document.getElementById('store-map-link').value = '';
      document.getElementById('store-lat-input').value = (store.lat !== null && store.lat !== undefined) ? String(store.lat) : '';
      document.getElementById('store-lng-input').value = (store.lng !== null && store.lng !== undefined) ? String(store.lng) : '';
      document.getElementById('store-form-heading').textContent = `Edit store: ${store.name}`;
      document.getElementById('store-save-btn').textContent = 'Save Changes';
      document.getElementById('store-cancel-edit').classList.remove('hidden');
      document.getElementById('store-name-input').focus();
    });
  });

  wrap.querySelectorAll('.toggle-store-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextActive = btn.dataset.active !== 'true';
      btn.disabled = true;
      try {
        const { error } = await authCtx.supabase
          .from('stores')
          .update({ is_active: nextActive })
          .eq('id', btn.dataset.id);
        if (error) throw error;
        showFeedback('store-feedback', 'success', nextActive ? 'Store activated.' : 'Store deactivated.');
        await refreshData();
      } catch (err) {
        btn.disabled = false;
        showFeedback('store-feedback', 'error', err.message || 'Could not update store status.');
      }
    });
  });

  wrap.querySelectorAll('.delete-store-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!window.confirm(`Delete store "${btn.dataset.name}"? Only unused stores can be deleted.`)) return;
      btn.disabled = true;
      try {
        const { error } = await authCtx.supabase
          .from('stores')
          .delete()
          .eq('id', btn.dataset.id);
        if (error) throw error;
        showFeedback('store-feedback', 'success', 'Store deleted.');
        await refreshData();
      } catch (err) {
        btn.disabled = false;
        showFeedback('store-feedback', 'error', 'Cannot delete a store that is linked to existing orders. Deactivate it instead.');
      }
    });
  });
}

function renderUsersTable(users) {
  const wrap = document.getElementById('users-table-wrap');
  if (users.length === 0) {
    wrap.innerHTML = '<div class="state-box is-empty"><h3>No users found</h3></div>';
    return;
  }

  wrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Name</th>
          <th>College</th>
          <th>Role</th>
          <th>Shopper</th>
          <th>Status</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${users.map((u) => {
          const isSelf = u.id === authCtx.user.id;
          return `
            <tr>
              <td>
                <strong>${escapeHtml(u.full_name)}</strong>
                <div class="order-meta">${escapeHtml(u.phone || 'No phone')}</div>
              </td>
              <td>${escapeHtml(u.default_college || 'Not set')}</td>
              <td><span class="badge ${u.role === 'admin' ? 'badge-warn' : 'badge-info'}">${escapeHtml(u.role)}</span></td>
              <td>${u.is_shopper ? '<span class="badge badge-ok">Yes</span>' : 'No'}</td>
              <td><span class="badge ${u.is_active ? 'badge-ok' : 'badge-err'}">${u.is_active ? 'Active' : 'Deactivated'}</span></td>
              <td>
                ${isSelf
                  ? '<span class="order-meta">Your account</span>'
                  : `<button type="button" class="btn btn-sm ${u.is_active ? 'btn-danger' : 'btn-cobalt'} toggle-user-btn" data-id="${escapeHtml(u.id)}" data-active="${u.is_active ? 'true' : 'false'}">${u.is_active ? 'Deactivate' : 'Activate'}</button>`}
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;

  wrap.querySelectorAll('.toggle-user-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextActive = btn.dataset.active !== 'true';
      btn.disabled = true;
      try {
        const { error } = await authCtx.supabase
          .from('profiles')
          .update({ is_active: nextActive })
          .eq('id', btn.dataset.id);
        if (error) throw error;
        showFeedback('users-feedback', 'success', nextActive ? 'Account activated.' : 'Account deactivated.');
        await refreshData();
      } catch (err) {
        btn.disabled = false;
        showFeedback('users-feedback', 'error', err.message || 'Could not update account status.');
      }
    });
  });
}

function renderOrdersTable(orders) {
  const wrap = document.getElementById('admin-orders-table-wrap');
  if (orders.length === 0) {
    wrap.innerHTML = '<div class="state-box is-empty"><h3>No orders yet</h3><p>Orders submitted by students will appear here.</p></div>';
    return;
  }

  wrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Order</th>
          <th>Store &amp; college</th>
          <th>Order status</th>
          <th>Payment</th>
          <th>Shopping fee</th>
          <th>Details</th>
        </tr>
      </thead>
      <tbody>
        ${orders.map((o) => `
          <tr>
            <td class="tabular"><strong>${escapeHtml(o.order_code)}</strong></td>
            <td>${escapeHtml(o.stores?.name || 'Store')}<div class="order-meta">${escapeHtml(o.delivery_college)}</div></td>
            <td><span class="badge ${o.order_status === 'Completed' ? 'badge-ok' : o.order_status === 'Cancelled' ? 'badge-err' : 'badge-warn'}">${escapeHtml(o.order_status)}</span></td>
            <td><span class="badge ${o.payment_status === 'Paid' ? 'badge-ok' : 'badge-info'}">${escapeHtml(o.payment_status)}</span></td>
            <td class="tabular">${formatRM(o.shopping_fee)}</td>
            <td><a href="order-details.html?id=${encodeURIComponent(o.id)}" class="btn btn-secondary btn-sm">Open</a></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

async function init() {
  await initNav('admin');
  const stateBox = document.getElementById('admin-state');
  const content = document.getElementById('admin-content');

  if (!isSupabaseConfigured()) {
    stateBox.className = 'state-box';
    stateBox.innerHTML = '<h3>Supabase setup required</h3><p>Connect your Supabase project in <code>js/config.js</code>.</p>';
    return;
  }

  authCtx = await requireAuth('admin.html');
  if (!authCtx.user) return;

  try {
    const profile = await getCurrentProfile(authCtx.user.id);
    if (profile?.role !== 'admin') {
      stateBox.className = 'state-box is-error';
      stateBox.setAttribute('role', 'alert');
      stateBox.innerHTML = `
        <h3>Admin access required</h3>
        <p>This page is restricted to platform administrators. Regular student accounts cannot assign themselves admin privileges.</p>
      `;
      return;
    }

    setupTabs();
    await refreshData();
    stateBox.classList.add('hidden');
    content.classList.remove('hidden');

    document.getElementById('fees-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const baseFee = Number(document.getElementById('fee-base-input').value);
      const ratePerKm = Number(document.getElementById('fee-rate-input').value);
      if (!Number.isFinite(baseFee) || baseFee < 0 || !Number.isFinite(ratePerKm) || ratePerKm < 0) {
        showFeedback('fees-feedback', 'error', 'Base fee and rate per km must be non-negative numbers.');
        return;
      }

      const btn = document.getElementById('fees-save-btn');
      btn.disabled = true;
      try {
        const { error } = await authCtx.supabase
          .from('fee_settings')
          .update({ base_fee: baseFee, rate_per_km: ratePerKm, updated_at: new Date().toISOString() })
          .eq('id', 1);
        if (error) throw error;
        showFeedback('fees-feedback', 'success', 'Fee settings updated for future orders.');
      } catch (err) {
        showFeedback('fees-feedback', 'error', err.message || 'Could not update fee settings.');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('store-cancel-edit').addEventListener('click', resetStoreForm);

    const storeImageSelect = document.getElementById('store-image-select');
    const storeImageFile = document.getElementById('store-image-file');
    storeImageSelect.addEventListener('change', () => {
      revokeStorePreviewUrl();
      storeImageFile.value = '';
      usePresetOverride = true;
      updateStorePreview(storeImageSelect.value, 'Preview: preset icon selected.');
    });
    storeImageFile.addEventListener('change', () => {
      revokeStorePreviewUrl();
      const file = storeImageFile.files?.[0] || null;
      if (!file) {
        const saved = document.getElementById('store-current-image-url').value;
        updateStorePreview(saved || storeImageSelect.value, saved && !usePresetOverride ? 'Preview: current saved image.' : 'Preview: preset icon selected.');
        return;
      }
      const check = validateQrFile(file);
      if (!check.ok) {
        showFeedback('store-feedback', 'error', check.error);
        storeImageFile.value = '';
        return;
      }
      storePreviewObjectUrl = URL.createObjectURL(file);
      updateStorePreview(storePreviewObjectUrl, `Preview: ${file.name} (will upload on save).`);
    });

    const mapLinkInput = document.getElementById('store-map-link');
    const handleMapLinkInput = () => {
      const raw = mapLinkInput.value.trim();
      if (!raw) return;
      const parsed = parseMapLocation(raw);
      if (parsed.ok) {
        document.getElementById('store-lat-input').value = String(parsed.lat);
        document.getElementById('store-lng-input').value = String(parsed.lng);
        showFeedback('store-feedback', 'success', `Coordinates extracted: ${parsed.lat}, ${parsed.lng}`);
      } else {
        showFeedback('store-feedback', 'error', parsed.error);
      }
    };
    mapLinkInput.addEventListener('change', handleMapLinkInput);
    mapLinkInput.addEventListener('input', handleMapLinkInput);

    document.getElementById('store-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const editId = document.getElementById('store-edit-id').value;
      const latRaw = document.getElementById('store-lat-input').value.trim();
      const lngRaw = document.getElementById('store-lng-input').value.trim();
      const imageFile = document.getElementById('store-image-file').files?.[0] || null;
      const currentImageUrl = document.getElementById('store-current-image-url').value;
      const selectedPreset = document.getElementById('store-image-select').value;
      const payload = {
        name: document.getElementById('store-name-input').value.trim(),
        category: document.getElementById('store-category-input').value.trim(),
        address: document.getElementById('store-address-input').value.trim(),
        sample_distance_km: Number(document.getElementById('store-distance-input').value),
        image_url: (editId && currentImageUrl && !usePresetOverride) ? currentImageUrl : selectedPreset,
        lat: latRaw === '' ? null : Number(latRaw),
        lng: lngRaw === '' ? null : Number(lngRaw)
      };

      if (!payload.name || !payload.category || !payload.address || !Number.isFinite(payload.sample_distance_km) || payload.sample_distance_km < 0) {
        showFeedback('store-feedback', 'error', 'Fill in store name, category, address, and a valid distance.');
        return;
      }
      if ((payload.lat !== null && (!Number.isFinite(payload.lat) || payload.lat < -90 || payload.lat > 90)) ||
          (payload.lng !== null && (!Number.isFinite(payload.lng) || payload.lng < -180 || payload.lng > 180))) {
        showFeedback('store-feedback', 'error', 'Enter valid Latitude (-90 to 90) and Longitude (-180 to 180).');
        return;
      }
      if (imageFile) {
        const check = validateQrFile(imageFile);
        if (!check.ok) {
          showFeedback('store-feedback', 'error', check.error);
          return;
        }
      }

      const btn = document.getElementById('store-save-btn');
      btn.disabled = true;
      try {
        if (imageFile) {
          const ext = imageFile.type === 'image/png' ? 'png' : imageFile.type === 'image/webp' ? 'webp' : 'jpg';
          const slug = payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'store';
          const storagePath = `stores/${Date.now()}-${slug}.${ext}`;
          const { error: uploadErr } = await authCtx.supabase.storage
            .from('store-images')
            .upload(storagePath, imageFile, { upsert: true, contentType: imageFile.type });
          if (uploadErr) {
            throw new Error(`Photo upload failed (${uploadErr.message}). Run supabase/migrations/005_store_images_bucket.sql first, or choose one of the 8 preset icons.`);
          }
          const { data: pubData } = authCtx.supabase.storage.from('store-images').getPublicUrl(storagePath);
          payload.image_url = pubData.publicUrl;
        }
        const writeStore = async (data) => (
          editId
            ? authCtx.supabase.from('stores').update(data).eq('id', editId)
            : authCtx.supabase.from('stores').insert({ ...data, is_active: true })
        );
        let { error } = await writeStore(payload);
        // Backwards compatible fallback if migration 003 (lat/lng) has not been run yet
        if (error && /lat|lng|column/i.test(error.message || '')) {
          const fallbackPayload = { ...payload };
          delete fallbackPayload.lat;
          delete fallbackPayload.lng;
          ({ error } = await writeStore(fallbackPayload));
        }
        if (error) throw error;
        showFeedback('store-feedback', 'success', editId ? 'Store updated.' : 'New store added.');
        resetStoreForm();
        await refreshData();
      } catch (err) {
        showFeedback('store-feedback', 'error', err.message || 'Could not save store.');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('college-cancel-edit').addEventListener('click', resetCollegeForm);

    const collegeMapLink = document.getElementById('college-map-link');
    const handleCollegeMapLink = () => {
      const raw = collegeMapLink.value.trim();
      if (!raw) return;
      const parsed = parseMapLocation(raw);
      if (parsed.ok) {
        document.getElementById('college-lat-input').value = String(parsed.lat);
        document.getElementById('college-lng-input').value = String(parsed.lng);
        showFeedback('college-feedback', 'success', `Coordinates extracted: ${parsed.lat}, ${parsed.lng}`);
      } else {
        showFeedback('college-feedback', 'error', parsed.error);
      }
    };
    collegeMapLink.addEventListener('change', handleCollegeMapLink);
    collegeMapLink.addEventListener('input', handleCollegeMapLink);

    document.getElementById('college-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      if (collegesTableMissing) {
        showFeedback('college-feedback', 'error', 'Run supabase/migrations/004_colleges_table.sql in Supabase SQL Editor first.');
        return;
      }
      const editId = document.getElementById('college-edit-id').value;
      const latRaw = document.getElementById('college-lat-input').value.trim();
      const lngRaw = document.getElementById('college-lng-input').value.trim();
      const payload = {
        name: document.getElementById('college-name-input').value.trim(),
        lat: latRaw === '' ? null : Number(latRaw),
        lng: lngRaw === '' ? null : Number(lngRaw)
      };

      if (!payload.name) {
        showFeedback('college-feedback', 'error', 'Please enter a college or delivery location name.');
        return;
      }
      if ((payload.lat !== null && (!Number.isFinite(payload.lat) || payload.lat < -90 || payload.lat > 90)) ||
          (payload.lng !== null && (!Number.isFinite(payload.lng) || payload.lng < -180 || payload.lng > 180))) {
        showFeedback('college-feedback', 'error', 'Enter valid Latitude (-90 to 90) and Longitude (-180 to 180).');
        return;
      }

      const btn = document.getElementById('college-save-btn');
      btn.disabled = true;
      try {
        const { error } = editId
          ? await authCtx.supabase.from('colleges').update(payload).eq('id', editId)
          : await authCtx.supabase.from('colleges').insert({ ...payload, is_active: true });
        if (error) throw error;
        showFeedback('college-feedback', 'success', editId ? 'College updated.' : 'New college added.');
        resetCollegeForm();
        await refreshData();
      } catch (err) {
        showFeedback('college-feedback', 'error', err.message || 'Could not save college.');
      } finally {
        btn.disabled = false;
      }
    });
  } catch (err) {
    stateBox.className = 'state-box is-error';
    stateBox.setAttribute('role', 'alert');
    stateBox.innerHTML = `<h3>Could not load admin dashboard</h3><p>${escapeHtml(err.message || 'Please refresh and try again.')}</p>`;
  }
}

init();
