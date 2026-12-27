import { isSupabaseConfigured } from '../config.js';
import { escapeHtml } from '../core.js';
import { requireAuth } from '../supabase-client.js';
import { initNav } from '../nav.js';

let authCtx = null;

function sanitizeLocalLink(raw) {
  const value = String(raw || '').trim();
  if (/^(order-details\.html\?id=[a-f0-9-]+|contact\.html|orders\.html|my-jobs\.html|shopper-jobs\.html|account\.html)$/i.test(value)) {
    return value;
  }
  return '';
}

function showFeedback(type, message) {
  const el = document.getElementById('notif-feedback');
  el.className = type === 'error' ? 'form-error' : 'form-success';
  el.style.marginBottom = '1rem';
  el.textContent = message;
  el.classList.remove('hidden');
}

async function loadNotifications() {
  const stateBox = document.getElementById('notif-state');
  const listEl = document.getElementById('notif-list');
  const markAllBtn = document.getElementById('mark-all-read-btn');

  try {
    const { data: items, error } = await authCtx.supabase
      .from('notifications')
      .select('id, title, body, link_url, is_read, created_at')
      .eq('user_id', authCtx.user.id)
      .order('created_at', { ascending: false })
      .limit(30);

    if (error) {
      if (/notifications|does not exist|schema cache|relation/i.test(error.message || '')) {
        stateBox.className = 'state-box';
        stateBox.innerHTML = '<h3>Migration required</h3><p>Run <code>supabase/migrations/006_notifications_and_messages.sql</code> in Supabase SQL Editor to enable in-app notifications.</p>';
        return;
      }
      throw error;
    }

    const rows = items || [];
    const unreadCount = rows.filter((n) => !n.is_read).length;
    markAllBtn.classList.toggle('hidden', unreadCount === 0);

    stateBox.classList.add('hidden');
    listEl.classList.remove('hidden');

    if (rows.length === 0) {
      listEl.innerHTML = `
        <div class="state-box is-empty">
          <h3>No notifications yet</h3>
          <p>Order updates, payment confirmations, and admin replies will appear here.</p>
          <a href="orders.html" class="btn btn-secondary">View My Orders</a>
        </div>
      `;
      return;
    }

    listEl.innerHTML = rows.map((n) => {
      const time = new Date(n.created_at).toLocaleString('en-MY', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });
      const safeLink = sanitizeLocalLink(n.link_url);
      return `
        <article class="card order-card notif-card${n.is_read ? '' : ' is-unread'}">
          <div class="order-card-top">
            <div>
              <strong>${escapeHtml(n.title)}</strong>
              <div class="order-meta">${time}</div>
            </div>
            ${n.is_read ? '<span class="badge badge-info">Read</span>' : '<span class="badge badge-warn">Unread</span>'}
          </div>
          <p class="inline-note">${escapeHtml(n.body)}</p>
          <div class="action-row">
            ${safeLink ? `<a href="${escapeHtml(safeLink)}" class="btn btn-cobalt btn-sm notif-open-link" data-id="${escapeHtml(n.id)}" data-read="${n.is_read ? 'true' : 'false'}">Open</a>` : ''}
            ${n.is_read ? '' : `<button type="button" class="btn btn-secondary btn-sm mark-read-btn" data-id="${escapeHtml(n.id)}">Mark Read</button>`}
          </div>
        </article>
      `;
    }).join('');

    listEl.querySelectorAll('.mark-read-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          const { error: updErr } = await authCtx.supabase
            .from('notifications')
            .update({ is_read: true })
            .eq('id', btn.dataset.id)
            .eq('user_id', authCtx.user.id);
          if (updErr) throw updErr;
          await Promise.all([loadNotifications(), initNav('notifications')]);
        } catch (err) {
          btn.disabled = false;
          showFeedback('error', err.message || 'Could not update notification.');
        }
      });
    });

    listEl.querySelectorAll('.notif-open-link').forEach((link) => {
      link.addEventListener('click', () => {
        if (link.dataset.read === 'false') {
          authCtx.supabase
            .from('notifications')
            .update({ is_read: true })
            .eq('id', link.dataset.id)
            .eq('user_id', authCtx.user.id)
            .then(() => {});
        }
      });
    });
  } catch (err) {
    stateBox.className = 'state-box is-error';
    stateBox.setAttribute('role', 'alert');
    stateBox.innerHTML = `<h3>Could not load notifications</h3><p>${escapeHtml(err.message || 'Please refresh and try again.')}</p>`;
  }
}

async function init() {
  await initNav('notifications');
  const stateBox = document.getElementById('notif-state');

  if (!isSupabaseConfigured()) {
    stateBox.className = 'state-box';
    stateBox.innerHTML = '<h3>Supabase setup required</h3><p>Connect your Supabase project in <code>js/config.js</code>.</p>';
    return;
  }

  authCtx = await requireAuth('notifications.html');
  if (!authCtx.user) return;

  document.getElementById('mark-all-read-btn').addEventListener('click', async () => {
    const btn = document.getElementById('mark-all-read-btn');
    btn.disabled = true;
    try {
      const { error } = await authCtx.supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', authCtx.user.id)
        .eq('is_read', false);
      if (error) throw error;
      showFeedback('success', 'All notifications marked as read.');
      await Promise.all([loadNotifications(), initNav('notifications')]);
    } catch (err) {
      showFeedback('error', err.message || 'Could not mark notifications read.');
    } finally {
      btn.disabled = false;
    }
  });

  await loadNotifications();
}

init();
