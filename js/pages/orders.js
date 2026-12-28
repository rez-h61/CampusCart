import { isSupabaseConfigured } from '../config.js';
import { formatRM, escapeHtml } from '../core.js';
import { requireAuth, runAutoCompleteSweep } from '../supabase-client.js';
import { initNav } from '../nav.js';

let authCtx = null;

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

async function loadOrders() {
  const container = document.getElementById('orders-list');
  container.innerHTML = `
    <div class="state-box">
      <h3>Loading orders</h3>
      <p>Fetching your recent shopping requests.</p>
    </div>
  `;

  try {
    await runAutoCompleteSweep(authCtx.supabase);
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

async function init() {
  await initNav('orders');

  const pageState = document.getElementById('orders-page-state');
  const content = document.getElementById('orders-content');

  if (!isSupabaseConfigured()) {
    pageState.className = 'state-box';
    pageState.innerHTML = `
      <h3>Supabase setup required</h3>
      <p>Connect your Supabase project in <code>js/config.js</code> to view your orders. Read <a href="docs/SUPABASE_SETUP.md">docs/SUPABASE_SETUP.md</a>.</p>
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

  pageState.classList.add('hidden');
  content.classList.remove('hidden');
  await loadOrders();
}

init();
