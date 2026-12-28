import { isSupabaseConfigured } from '../config.js';
import { formatRM, escapeHtml } from '../core.js';
import { requireAuth, getCurrentProfile } from '../supabase-client.js';
import { initNav } from '../nav.js';

let authCtx = null;

function showFeedback(type, message) {
  const el = document.getElementById('jobs-feedback');
  el.className = type === 'error' ? 'form-error mt-sm' : 'form-success mt-sm';
  el.textContent = message;
  el.classList.remove('hidden');
}

async function loadJobs() {
  const stateBox = document.getElementById('jobs-state');
  const listEl = document.getElementById('jobs-list');

  stateBox.className = 'state-box';
  stateBox.innerHTML = '<h3>Loading available jobs</h3><p>Fetching open Pending requests from other students.</p>';
  stateBox.classList.remove('hidden');
  listEl.classList.add('hidden');

  try {
    const { data: jobs, error } = await authCtx.supabase.rpc('list_available_jobs');
    if (error) throw error;

    stateBox.classList.add('hidden');
    listEl.classList.remove('hidden');

    if (!jobs || jobs.length === 0) {
      listEl.innerHTML = `
        <div class="state-box is-empty">
          <h3>No open jobs right now</h3>
          <p>Requests created by other students will appear here. You cannot accept your own orders.</p>
          <a href="my-jobs.html" class="btn btn-secondary">Check My Assigned Jobs</a>
        </div>
      `;
      return;
    }

    listEl.innerHTML = jobs.map((job) => {
      const created = new Date(job.created_at).toLocaleDateString('en-MY', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
      const itemsHtml = (job.items || []).map((item) => `
        <li>
          <span>${escapeHtml(item.item_name)} (${escapeHtml(item.quantity)} ${escapeHtml(item.unit)})${item.brand_notes ? ` | ${escapeHtml(item.brand_notes)}` : ''}</span>
          <span class="order-meta">${item.unavailable_action === 'skip' ? 'Skip if unavailable' : 'Ask replacement'}</span>
        </li>
      `).join('');

      return `
        <article class="card order-card">
          <div class="order-card-top">
            <div>
              <div class="order-code">${escapeHtml(job.order_code)}</div>
              <div class="order-meta">${escapeHtml(job.store_name)} (${escapeHtml(job.store_category)}) to ${escapeHtml(job.delivery_college)} (${created})</div>
            </div>
            <div class="badges">
              <span class="badge badge-warn">Pending</span>
              <span class="badge badge-info tabular">${Number(job.distance_km).toFixed(1)} km sample</span>
            </div>
          </div>

          <ul class="order-items-table">${itemsHtml}</ul>

          <div class="order-card-footer">
            <div class="order-meta tabular">
              Offered Shopping Fee: <strong>${formatRM(job.shopping_fee)}</strong>
              <div>Customer phone, exact drop-off notes, and map link unlock after acceptance.</div>
            </div>
            <button type="button" class="btn btn-primary accept-job-btn" data-job-id="${escapeHtml(job.id)}" data-job-code="${escapeHtml(job.order_code)}">Accept Job</button>
          </div>
        </article>
      `;
    }).join('');

    listEl.querySelectorAll('.accept-job-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const jobId = btn.dataset.jobId;
        const jobCode = btn.dataset.jobCode;
        btn.disabled = true;
        btn.textContent = 'Accepting...';
        try {
          const { data: accepted, error: acceptErr } = await authCtx.supabase.rpc('accept_order_atomic', {
            p_order_id: jobId
          });
          if (acceptErr) throw acceptErr;

          if (accepted === true) {
            window.location.href = `order-details.html?id=${encodeURIComponent(jobId)}`;
            return;
          }

          showFeedback('error', `Job ${jobCode} was already accepted by another shopper.`);
          await loadJobs();
        } catch (err) {
          btn.disabled = false;
          btn.textContent = 'Accept Job';
          showFeedback('error', err.message || 'Could not accept this job. Please try again.');
        }
      });
    });
  } catch (err) {
    stateBox.className = 'state-box is-error';
    stateBox.setAttribute('role', 'alert');
    stateBox.innerHTML = `<h3>Could not load jobs</h3><p>${escapeHtml(err.message || 'Please check that migration 002 has been run in Supabase.')}</p>`;
  }
}

async function init() {
  await initNav('jobs');
  const stateBox = document.getElementById('jobs-state');

  if (!isSupabaseConfigured()) {
    stateBox.className = 'state-box';
    stateBox.innerHTML = '<h3>Supabase setup required</h3><p>Connect your Supabase project in <code>js/config.js</code>. Read <a href="docs/SUPABASE_SETUP.md">docs/SUPABASE_SETUP.md</a>.</p>';
    return;
  }

  authCtx = await requireAuth('shopper-jobs.html');
  if (!authCtx.user) return;

  try {
    const profile = await getCurrentProfile(authCtx.user.id);
    if (!profile?.is_shopper) {
      stateBox.className = 'state-box is-empty';
      stateBox.innerHTML = `
        <h3>Shopper mode is not active yet</h3>
        <p>Add one bank name and upload your QR code in your account to start accepting jobs.</p>
        <a href="account.html?join=shopper" class="btn btn-primary">Activate Shopper Mode</a>
      `;
      return;
    }

    document.getElementById('refresh-jobs-btn').addEventListener('click', loadJobs);
    await loadJobs();
  } catch (err) {
    stateBox.className = 'state-box is-error';
    stateBox.setAttribute('role', 'alert');
    stateBox.innerHTML = `<h3>Could not verify shopper account</h3><p>${escapeHtml(err.message || 'Please refresh and try again.')}</p>`;
  }
}

init();
