import { COLLEGES, isSupabaseConfigured } from '../config.js';
import { escapeHtml } from '../core.js';
import { getSupabase } from '../supabase-client.js';
import { initNav } from '../nav.js';

function showFeedback(type, message) {
  const box = document.getElementById('register-feedback');
  box.className = type === 'error' ? 'form-error' : 'form-success';
  box.textContent = message;
}

async function init() {
  const collegeSelect = document.getElementById('reg-college');
  collegeSelect.innerHTML = COLLEGES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');

  await initNav('register');

  const form = document.getElementById('register-form');
  const submitBtn = document.getElementById('register-submit');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (!isSupabaseConfigured()) {
      showFeedback('error', 'Supabase is not configured yet. Follow docs/SUPABASE_SETUP.md first.');
      return;
    }

    const fullName = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const phone = document.getElementById('reg-phone').value.trim();
    const defaultCollege = collegeSelect.value;
    const password = document.getElementById('reg-password').value;

    if (fullName.length < 2) {
      showFeedback('error', 'Please enter your full name.');
      return;
    }
    if (!email.includes('@')) {
      showFeedback('error', 'Please enter a valid email address.');
      return;
    }
    if (phone.length < 8) {
      showFeedback('error', 'Please enter a valid phone number.');
      return;
    }
    if (password.length < 8) {
      showFeedback('error', 'Password must be at least 8 characters.');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating account...';

    try {
      const supabase = await getSupabase();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            phone,
            default_college: defaultCollege
          }
        }
      });

      if (error) throw error;

      if (data.session) {
        window.location.href = 'orders.html';
        return;
      }

      showFeedback('success', 'Account created. Check your email to confirm your address, then sign in.');
      form.reset();
    } catch (err) {
      showFeedback('error', err.message || 'Could not create account. Please try again.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Student Account';
    }
  });
}

init();
