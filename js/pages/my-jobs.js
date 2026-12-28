import { isSupabaseConfigured } from '../config.js';
import { formatRM, calculateShopperEarnings, escapeHtml, isOffCampusArea } from '../core.js';
import { requireAuth, getCurrentProfile, runAutoCompleteSweep } from '../supabase-client.js';
import { initNav } from '../nav.js';

function statusBadgeClass(status) {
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

async function init() {
  await initNav('my-jobs');
  const stateBox = document.getElementById('my-jobs-state');
  const content = document.getElementById('my-jobs-content');

  if (!isSupabaseConfigured()) {
    stateBox.className = 'state-box';
    stateBox.innerHTML = '<h3>Supabase setup required</h3><p>Connect your Supabase project in <code>js/config.js</code>. Read <a href="docs/SUPABASE_SETUP.md">docs/SUPABASE_SETUP.md</a>.</p>';
    return;
  }

  const authCtx = await requireAuth('my-jobs.html');
  if (!authCtx.user) return;

  try {
    const profile = await getCurrentProfile(authCtx.user.id);
    if (!profile?.is_shopper) {
      stateBox.className = 'state-box is-empty';
      stateBox.innerHTML = `
        <h3>Shopper mode is not active yet</h3>
        <p>Activate Shopper mode inside your account to accept and manage shopping jobs.</p>
        <a href="account.html?join=shopper" class="btn btn-primary">Activate Shopper Mode</a>
      `;
      return;
    }

    await runAutoCompleteSweep(authCtx.supabase);

    const { data: jobs, error } = await authCtx.supabase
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
        created_at,
        stores ( name ),
        order_items ( item_name, quantity, unit )
      `)
      .eq('shopper_id', authCtx.user.id)
      .order('created_at', { ascending: false })
      .limit(30);

    if (error) throw error;

    const allJobs = jobs || [];
    const activeStatuses = new Set(['Accepted', 'Shopping', 'Delivering', 'Delivered']);
    const activeJobs = allJobs.filter((j) => activeStatuses.has(j.order_status));
    const completedJobs = allJobs.filter((j) => j.order_status === 'Completed');
    const paidCompleted = completedJobs.filter((j) => j.payment_status === 'Paid');

    document.getElementById('stat-active').textContent = String(activeJobs.length);
    document.getElementById('stat-completed').textContent = String(completedJobs.length);
    document.getElementById('stat-paid').textContent = String(paidCompleted.length);
    document.getElementById('stat-earnings').textContent = formatRM(calculateShopperEarnings(allJobs));

    const sorted = [
      ...activeJobs,
      ...allJobs.filter((j) => !activeStatuses.has(j.order_status))
    ];

    stateBox.classList.add('hidden');
    content.classList.remove('hidden');

    const listEl = document.getElementById('my-jobs-list');
    if (sorted.length === 0) {
      listEl.innerHTML = `
        <div class="state-box is-empty">
          <h3>No assigned jobs yet</h3>
          <p>Browse available student requests and accept a suitable job to start earning.</p>
          <a href="shopper-jobs.html" class="btn btn-primary">Browse Available Jobs</a>
        </div>
      `;
      return;
    }

    listEl.innerHTML = sorted.map((job) => {
      const storeName = job.stores?.name || 'Selected store';
      const offCampus = isOffCampusArea(job.delivery_college);
      const distanceText = Number(job.distance_km).toFixed(1);
      const itemCount = (job.order_items || []).length;
      const created = new Date(job.created_at).toLocaleDateString('en-MY', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
      const finalTotal = job.order_status === 'Cancelled'
        ? 'Cancelled'
        : job.actual_item_cost !== null
          ? formatRM(Number(job.actual_item_cost) + Number(job.shopping_fee))
          : 'Cost not recorded yet';

      return `
        <article class="card order-card">
          <div class="order-card-top">
            <div>
              <div class="order-code">${escapeHtml(job.order_code)}</div>
              <div class="order-meta">${escapeHtml(storeName)} to ${escapeHtml(job.delivery_college)} (Est. ${distanceText} km, ${itemCount} item${itemCount === 1 ? '' : 's'}, ${created})</div>
            </div>
            <div class="badges">
              <span class="badge ${offCampus ? 'badge-info' : 'badge-ok'}">${offCampus ? 'Off-Campus' : 'On-Campus'}</span>
              <span class="badge ${statusBadgeClass(job.order_status)}">${escapeHtml(job.order_status)}</span>
              <span class="badge ${paymentBadgeClass(job.payment_status)}">Payment: ${escapeHtml(job.payment_status)}</span>
            </div>
          </div>

          <div class="order-card-footer">
            <div class="order-meta tabular">
              Shopping Fee: <strong>${formatRM(job.shopping_fee)}</strong>
              | Total: <strong>${escapeHtml(finalTotal)}</strong>
            </div>
            <a href="order-details.html?id=${encodeURIComponent(job.id)}&from=my-jobs" class="btn btn-cobalt btn-sm">Open Job Details</a>
          </div>
        </article>
      `;
    }).join('');
  } catch (err) {
    stateBox.className = 'state-box is-error';
    stateBox.setAttribute('role', 'alert');
    stateBox.innerHTML = `<h3>Could not load your jobs</h3><p>${escapeHtml(err.message || 'Please refresh and try again.')}</p>`;
  }
}

init();
