import { isSupabaseConfigured } from './config.js';
import { getCurrentUser, signOut } from './supabase-client.js';

export async function initNav(activeKey) {
  const headerSlot = document.getElementById('site-header');
  const bottomSlot = document.getElementById('bottom-nav');
  const bannerSlot = document.getElementById('setup-banner-slot');

  const user = isSupabaseConfigured() ? await getCurrentUser().catch(() => null) : null;

  if (headerSlot) {
    const authControls = user
      ? `<a href="orders.html#account" class="btn btn-secondary btn-sm desktop-only-action"${activeKey === 'account' ? ' aria-current="page"' : ''}>Account</a>
         <button type="button" id="nav-signout-btn" class="btn btn-cobalt btn-sm">Sign Out</button>`
      : `<a href="login.html" class="btn btn-secondary btn-sm"${activeKey === 'login' ? ' aria-current="page"' : ''}>Sign In</a>
         <a href="register.html" class="btn btn-cobalt btn-sm desktop-only-action"${activeKey === 'register' ? ' aria-current="page"' : ''}>Join CampusCart</a>`;

    headerSlot.innerHTML = `
      <div class="container header-inner">
        <a href="index.html" class="brand-link">
          <img src="assets/images/campuscart-mark.svg" alt="" width="32" height="32">
          <span>Campus<span class="brand-accent">Cart</span></span>
        </a>
        <nav class="top-nav" aria-label="Main navigation">
          <a href="index.html"${activeKey === 'home' ? ' aria-current="page"' : ''}>Home</a>
          <a href="create-order.html"${activeKey === 'request' ? ' aria-current="page"' : ''}>Create Request</a>
          <a href="orders.html"${activeKey === 'orders' ? ' aria-current="page"' : ''}>My Orders</a>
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

  if (bottomSlot) {
    const accountHref = user ? 'orders.html#account' : 'login.html';
    const accountLabel = user ? 'Account' : 'Sign In';
    const accountActive = activeKey === 'account' || activeKey === 'login';

    bottomSlot.setAttribute('aria-label', 'Mobile navigation');
    bottomSlot.innerHTML = `
      <a href="index.html"${activeKey === 'home' ? ' aria-current="page"' : ''}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5Z"/></svg>
        <span>Home</span>
      </a>
      <a href="create-order.html"${activeKey === 'request' ? ' aria-current="page"' : ''}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke-linecap="round"/></svg>
        <span>Request</span>
      </a>
      <a href="orders.html"${activeKey === 'orders' ? ' aria-current="page"' : ''}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5" stroke-linecap="round"/></svg>
        <span>Orders</span>
      </a>
      <a href="${accountHref}"${accountActive ? ' aria-current="page"' : ''}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 14.5-4 16 0" stroke-linecap="round"/></svg>
        <span>${accountLabel}</span>
      </a>
    `;
  }

  if (bannerSlot && !isSupabaseConfigured()) {
    bannerSlot.innerHTML = `
      <div class="setup-banner" role="status">
        <span>Preview mode: Supabase is not connected yet. Sample stores and fee rates are displayed.</span>
        <a href="docs/SUPABASE_SETUP.md">Open setup guide</a>
      </div>
    `;
  }
}
