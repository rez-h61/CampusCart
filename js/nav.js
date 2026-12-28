import { isSupabaseConfigured } from './config.js';
import { getCurrentUser, getCurrentProfile, signOut } from './supabase-client.js';

let deferredInstallPrompt = null;
let swRegistered = false;

function setupPwaHooks() {
  if (!swRegistered && 'serviceWorker' in navigator) {
    swRegistered = true;
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  if (!window.__ccInstallListenerAttached) {
    window.__ccInstallListenerAttached = true;
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      const btn = document.getElementById('nav-install-btn');
      if (btn) btn.classList.remove('hidden');
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      const btn = document.getElementById('nav-install-btn');
      if (btn) btn.classList.add('hidden');
    });
  }
}

export function setActiveNav(activeKey) {
  ['site-header', 'bottom-nav'].forEach((containerId) => {
    const container = document.getElementById(containerId);
    if (!container) return;
    const isBottom = containerId === 'bottom-nav';
    container.querySelectorAll('[data-nav-key]').forEach((link) => {
      const key = link.dataset.navKey;
      const isActive =
        key === activeKey ||
        (isBottom && key === 'jobs' && activeKey === 'my-jobs') ||
        (isBottom && key === 'account' && activeKey === 'login');
      if (isActive) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  });
}

export async function initNav(activeKey) {
  setupPwaHooks();

  const headerSlot = document.getElementById('site-header');
  const bottomSlot = document.getElementById('bottom-nav');
  const bannerSlot = document.getElementById('setup-banner-slot');

  const user = isSupabaseConfigured() ? await getCurrentUser().catch(() => null) : null;
  const profile = user ? await getCurrentProfile(user.id).catch(() => null) : null;
  const isShopper = profile?.is_shopper === true;
  const isAdmin = profile?.role === 'admin';

  if (isAdmin) {
    document.querySelectorAll('a[href="contact.html"]').forEach((link) => {
      link.classList.add('hidden');
    });
  }

  let unreadCount = 0;
  if (user) {
    try {
      const { getSupabase } = await import('./supabase-client.js');
      const supabase = await getSupabase();
      const { count, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_read', false);
      if (!error && Number.isFinite(count)) unreadCount = count;
    } catch {
      unreadCount = 0;
    }
  }

  if (headerSlot) {
    const bellAria = unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications';
    const bellBadge = unreadCount > 0
      ? `<span class="notif-count" aria-hidden="true">${unreadCount > 9 ? '9+' : unreadCount}</span>`
      : '';
    const bellLink = user
      ? `<a href="notifications.html" class="icon-btn" data-nav-key="notifications" aria-label="${bellAria}">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
          ${bellBadge}
        </a>`
      : '';
    const authControls = user
      ? `${bellLink}
         <a href="account.html" class="btn btn-secondary btn-sm desktop-only-action" data-nav-key="account">Account</a>
         <button type="button" id="nav-signout-btn" class="btn btn-cobalt btn-sm">Sign Out</button>`
      : `<a href="login.html" class="btn btn-secondary btn-sm" data-nav-key="login">Sign In</a>
         <a href="register.html" class="btn btn-cobalt btn-sm desktop-only-action" data-nav-key="register">Join CampusCart</a>`;

    const shopperLinks = isShopper
      ? `<a href="shopper-jobs.html" data-nav-key="jobs">Shopper Jobs</a>
         <a href="my-jobs.html" data-nav-key="my-jobs">My Jobs</a>`
      : '';
    const adminLink = isAdmin
      ? `<a href="admin.html" data-nav-key="admin">Admin</a>`
      : '';

    headerSlot.innerHTML = `
      <div class="container header-inner">
        <div class="brand-group">
          <a href="index.html" class="brand-link">
            <img src="assets/images/campuscart-mark.svg" alt="" width="32" height="32">
            <span>Campus<span class="brand-accent">Cart</span></span>
          </a>
        </div>
        <nav class="top-nav" aria-label="Main navigation">
          <a href="index.html" data-nav-key="home">Home</a>
          <a href="create-order.html" data-nav-key="request">Create Request</a>
          <a href="orders.html" data-nav-key="orders">My Orders</a>
          ${shopperLinks}
          ${adminLink}
        </nav>
        <div class="header-actions">${authControls}</div>
      </div>
    `;

    const signOutBtn = document.getElementById('nav-signout-btn');
    if (signOutBtn) {
      signOutBtn.addEventListener('click', () => {
        signOutBtn.disabled = true;
        signOutBtn.textContent = 'Signing out...';
        signOut();
      });
    }
  }

  // Place PWA Install App button in the footer so the top navbar stays uncluttered
  const footerSlot = document.querySelector('.footer-links') || document.querySelector('.footer-inner');
  if (footerSlot && !document.getElementById('nav-install-btn')) {
    const installEl = document.createElement('button');
    installEl.type = 'button';
    installEl.id = 'nav-install-btn';
    installEl.className = `btn btn-secondary btn-sm${deferredInstallPrompt ? '' : ' hidden'}`;
    installEl.textContent = 'Install App';
    installEl.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice.catch(() => {});
      deferredInstallPrompt = null;
      installEl.classList.add('hidden');
    });
    footerSlot.appendChild(installEl);
  }

  if (bottomSlot) {
    const accountHref = user ? 'account.html' : 'login.html';
    const accountLabel = user ? 'Account' : 'Sign In';
    const jobsTab = isShopper
      ? `<a href="shopper-jobs.html" data-nav-key="jobs">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 7h14l-1.2 12.2a1.5 1.5 0 0 1-1.5 1.3H7.7a1.5 1.5 0 0 1-1.5-1.3L5 7Z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/></svg>
          <span>Jobs</span>
        </a>`
      : '';

    bottomSlot.classList.toggle('has-five', isShopper);
    bottomSlot.setAttribute('aria-label', 'Mobile navigation');
    bottomSlot.innerHTML = `
      <a href="index.html" data-nav-key="home">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5Z"/></svg>
        <span>Home</span>
      </a>
      <a href="create-order.html" data-nav-key="request">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke-linecap="round"/></svg>
        <span>Request</span>
      </a>
      <a href="orders.html" data-nav-key="orders">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5" stroke-linecap="round"/></svg>
        <span>Orders</span>
      </a>
      ${jobsTab}
      <a href="${accountHref}" data-nav-key="account">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 14.5-4 16 0" stroke-linecap="round"/></svg>
        <span>${accountLabel}</span>
      </a>
    `;
  }

  setActiveNav(activeKey);

  if (bannerSlot && !isSupabaseConfigured()) {
    bannerSlot.innerHTML = `
      <div class="setup-banner" role="status">
        <span>Preview mode: Supabase is not connected yet. Sample stores and fee rates are displayed.</span>
        <a href="docs/SUPABASE_SETUP.md">Open setup guide</a>
      </div>
    `;
  }

  return { user, profile };
}
