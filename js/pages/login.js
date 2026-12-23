import { isSupabaseConfigured } from '../config.js';
import { sanitizeNextPage } from '../core.js';
import { getSupabase } from '../supabase-client.js';
import { initNav } from '../nav.js';

function showError(message) {
  const box = document.getElementById('login-feedback');
  box.className = 'form-error';
  box.textContent = message;
}

async function init() {
  await initNav('login');

  const params = new URLSearchParams(window.location.search);
  const nextPage = sanitizeNextPage(params.get('next'));

  const form = document.getElementById('login-form');
  const submitBtn = document.getElementById('login-submit');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (!isSupabaseConfigured()) {
      showError('Supabase is not configured yet. Follow docs/SUPABASE_SETUP.md first.');
      return;
    }

    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    if (!email || !password) {
      showError('Please enter both your email and password.');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    try {
      const supabase = await getSupabase();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      window.location.href = nextPage;
    } catch (err) {
      showError(err.message || 'Invalid email or password.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In';
    }
  });
}

init();
