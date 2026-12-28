import { isSupabaseConfigured } from '../config.js';
import { formatRM, escapeHtml, isOffCampusArea } from '../core.js';
import { requireAuth, getCurrentProfile, fetchStoresAndFees, fetchColleges } from '../supabase-client.js';
import { getRoadRoute, renderRouteMap } from '../routing.js';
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
    const [jobsRes, storesRes, collegesRes] = await Promise.all([
      authCtx.supabase.rpc('list_available_jobs'),
      fetchStoresAndFees().catch(() => ({ stores: [] })),
      fetchColleges().catch(() => ({ colleges: [] }))
    ]);

    if (jobsRes.error) throw jobsRes.error;
    const jobs = jobsRes.data || [];
    const storesByName = new Map((storesRes.stores || []).map((s) => [s.name, s]));
    const collegesByName = new Map((collegesRes.colleges || []).map((c) => [c.name, c]));
    const jobsById = new Map(jobs.map((j) => [String(j.id), j]));

    stateBox.classList.add('hidden');
    listEl.classList.remove('hidden');

    if (jobs.length === 0) {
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
      const storeObj = storesByName.get(job.store_name);
      const offCampus = isOffCampusArea(job.delivery_college);
      const distanceText = Number(job.distance_km).toFixed(1);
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
              <div class="order-meta">Posted ${created}</div>
            </div>
            <div class="badges">
              <span class="badge badge-warn">Pending</span>
              <span class="badge ${offCampus ? 'badge-info' : 'badge-ok'}">${offCampus ? 'Off-Campus' : 'On-Campus'}</span>
              <span class="badge badge-info tabular">Est. ${distanceText} km</span>
            </div>
          </div>

          <div class="job-route-strip">
            <div class="route-stop">
              <span class="route-dot route-dot-store" aria-hidden="true"></span>
              <div>
                <div class="route-stop-label">Buy at</div>
                <div class="route-stop-name">${escapeHtml(job.store_name)}</div>
                <div class="route-stop-meta">${escapeHtml(storeObj?.address || job.store_category)}</div>
              </div>
            </div>
            <div class="route-stop">
              <span class="route-dot route-dot-dropoff" aria-hidden="true"></span>
              <div>
                <div class="route-stop-label">Deliver to</div>
                <div class="route-stop-name">${escapeHtml(job.delivery_college)}</div>
                <div class="route-stop-meta">${offCampus ? 'Off-campus area (exact house pin unlocks after acceptance)' : 'Preset campus college drop-off'}</div>
              </div>
            </div>
            <div class="job-route-bar">
              <span class="order-meta tabular">Est. route: <strong>${distanceText} km</strong> (store to drop-off)</span>
              <button type="button" class="btn btn-secondary btn-sm preview-route-btn" data-job-id="${escapeHtml(job.id)}" aria-expanded="false" aria-controls="route-preview-${escapeHtml(job.id)}">Preview route</button>
            </div>
            <div id="route-preview-${escapeHtml(job.id)}" class="route-preview-panel hidden">
              <div class="route-map-box" aria-label="Estimated route from store to delivery area">
                <div class="route-map-fallback">Loading route preview...</div>
              </div>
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

    listEl.querySelectorAll('.preview-route-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const jobId = btn.dataset.jobId;
        const panel = document.getElementById(`route-preview-${jobId}`);
        if (!panel) return;

        const willOpen = panel.classList.contains('hidden');
        panel.classList.toggle('hidden', !willOpen);
        btn.setAttribute('aria-expanded', String(willOpen));
        btn.textContent = willOpen ? 'Hide route' : 'Preview route';

        if (!willOpen || panel.dataset.loaded === 'true') return;

        const job = jobsById.get(String(jobId));
        if (!job) return;
        const mapBox = panel.querySelector('.route-map-box');
        const storeObj = storesByName.get(job.store_name) || {
          name: job.store_name,
          sample_distance_km: job.distance_km
        };
        const collegeObj = collegesByName.get(job.delivery_college) || job.delivery_college;

        panel.dataset.loaded = 'true';
        const route = await getRoadRoute(storeObj, collegeObj);
        await renderRouteMap(mapBox, job.store_name, job.delivery_college, route);
      });
    });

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
            window.location.href = `order-details.html?id=${encodeURIComponent(jobId)}&from=my-jobs`;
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
