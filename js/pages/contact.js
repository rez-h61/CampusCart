import { isSupabaseConfigured } from '../config.js';
import { escapeHtml } from '../core.js';
import { getSupabase } from '../supabase-client.js';
import { initNav } from '../nav.js';

let currentUser = null;

function showFeedback(type, message) {
  const el = document.getElementById('contact-feedback');
  el.className = type === 'error' ? 'form-error' : 'form-success';
  el.textContent = message;
  el.classList.remove('hidden');
}

async function loadMyMessages() {
  if (!currentUser || !isSupabaseConfigured()) return;
  const section = document.getElementById('my-messages-section');
  const listEl = document.getElementById('my-messages-list');
  section.classList.remove('hidden');

  listEl.innerHTML = '<div class="state-box"><h3>Loading your messages</h3><p>Checking for past inquiries and admin replies.</p></div>';

  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase
      .from('support_messages')
      .select('id, topic, message, status, admin_reply, created_at')
      .eq('user_id', currentUser.id)
      .order('created_at', { ascending: false })
      .limit(15);

    if (error) {
      if (/support_messages|does not exist|schema cache|relation/i.test(error.message || '')) {
        listEl.innerHTML = '<div class="state-box"><h3>Migration required</h3><p>Run <code>supabase/migrations/006_notifications_and_messages.sql</code> in Supabase SQL Editor to enable in-app messages.</p></div>';
        return;
      }
      throw error;
    }

    const rows = data || [];
    if (rows.length === 0) {
      listEl.innerHTML = '<div class="state-box is-empty"><h3>No sent messages yet</h3><p>Submit the form above whenever you need help or want to suggest a store.</p></div>';
      return;
    }

    listEl.innerHTML = rows.map((m) => {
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
              <strong>${escapeHtml(m.topic)}</strong>
              <div class="order-meta">${created}</div>
            </div>
            <span class="badge ${m.status === 'Resolved' ? 'badge-ok' : 'badge-warn'}">${escapeHtml(m.status)}</span>
          </div>
          <p class="inline-note">${escapeHtml(m.message)}</p>
          ${m.admin_reply
            ? `<div class="state-box is-success"><h3>Admin Reply</h3><p>${escapeHtml(m.admin_reply)}</p></div>`
            : ''}
        </article>
      `;
    }).join('');
  } catch (err) {
    listEl.innerHTML = `<div class="state-box is-error" role="alert"><h3>Could not load messages</h3><p>${escapeHtml(err.message || 'Please refresh and try again.')}</p></div>`;
  }
}

async function init() {
  const { user, profile } = await initNav('contact');
  currentUser = user;

  if (profile?.role === 'admin') {
    const grid = document.querySelector('.account-grid');
    if (grid) {
      grid.outerHTML = `
        <div class="state-box">
          <h3>Contact &amp; Help is for customers and shoppers</h3>
          <p>As an admin, view and reply to incoming student inquiries directly in the Admin Messages inbox.</p>
          <a href="admin.html?tab=messages" class="btn btn-primary mt-md">Open Admin Messages</a>
        </div>
      `;
    }
    return;
  }

  if (user) {
    document.getElementById('contact-email').value = user.email || '';
    if (profile?.full_name) document.getElementById('contact-name').value = profile.full_name;
    loadMyMessages();
  }

  const form = document.getElementById('contact-form');
  const submitBtn = document.getElementById('contact-submit-btn');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (!isSupabaseConfigured()) {
      showFeedback('error', 'Supabase is not configured yet. Follow docs/SUPABASE_SETUP.md first.');
      return;
    }

    const name = document.getElementById('contact-name').value.trim();
    const email = document.getElementById('contact-email').value.trim();
    const topic = document.getElementById('contact-topic').value;
    const message = document.getElementById('contact-message').value.trim();

    if (name.length < 2) {
      showFeedback('error', 'Please enter your name.');
      return;
    }
    if (!email.includes('@')) {
      showFeedback('error', 'Please enter a valid email address.');
      return;
    }
    if (message.length < 5) {
      showFeedback('error', 'Please write a short message (at least 5 characters).');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending...';

    try {
      const supabase = await getSupabase();
      const { error } = await supabase
        .from('support_messages')
        .insert({
          user_id: currentUser ? currentUser.id : null,
          sender_name: name,
          sender_email: email,
          topic,
          message
        });

      if (error) {
        if (/support_messages|does not exist|schema cache|relation/i.test(error.message || '')) {
          throw new Error('Run supabase/migrations/006_notifications_and_messages.sql in Supabase SQL Editor first.');
        }
        throw error;
      }

      document.getElementById('contact-message').value = '';
      showFeedback('success', currentUser
        ? 'Message sent to Admin. You will receive an in-app notification when they reply.'
        : 'Message sent to Admin.');
      if (currentUser) await loadMyMessages();
    } catch (err) {
      showFeedback('error', err.message || 'Could not send message. Please try again.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Send Message';
    }
  });
}

init();
