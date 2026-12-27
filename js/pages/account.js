import { MALAYSIAN_BANKS, isSupabaseConfigured } from '../config.js';
import { validateQrFile, escapeHtml } from '../core.js';
import { requireAuth, getCurrentProfile, fetchColleges } from '../supabase-client.js';
import { initNav } from '../nav.js';

let authCtx = null;
let currentProfile = null;
let activeColleges = [];
let showJoinForm = new URLSearchParams(window.location.search).get('join') === 'shopper';

function showInlineFeedback(id, type, message) {
  const el = document.getElementById(id);
  el.className = type === 'error' ? 'form-error' : 'form-success';
  el.textContent = message;
}

async function renderAccount() {
  document.getElementById('prof-email').value = authCtx.user.email || '';
  document.getElementById('prof-name').value = currentProfile.full_name || '';
  document.getElementById('prof-phone').value = currentProfile.phone || '';

  const collegeSelect = document.getElementById('prof-college');
  const names = activeColleges.map((c) => c.name);
  if (currentProfile.default_college && !names.includes(currentProfile.default_college)) {
    names.push(currentProfile.default_college);
  }
  if (names.length === 0) {
    collegeSelect.innerHTML = '<option value="">No active colleges</option>';
  } else {
    collegeSelect.innerHTML = names.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (currentProfile.default_college && names.includes(currentProfile.default_college)) {
      collegeSelect.value = currentProfile.default_college;
    }
  }

  const bankSelect = document.getElementById('shopper-bank');
  bankSelect.innerHTML = MALAYSIAN_BANKS.map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`).join('');
  if (currentProfile.shopper_bank_name && MALAYSIAN_BANKS.includes(currentProfile.shopper_bank_name)) {
    bankSelect.value = currentProfile.shopper_bank_name;
  }

  const inviteView = document.getElementById('shopper-invite-view');
  const activeView = document.getElementById('shopper-active-view');
  const viewHeading = document.getElementById('shopper-view-heading');
  const cancelJoinBtn = document.getElementById('cancel-join-shopper-btn');
  const badge = document.getElementById('shopper-status-badge');
  const submitBtn = document.getElementById('shopper-submit-btn');
  const qrWrap = document.getElementById('current-qr-wrap');
  const qrImg = document.getElementById('current-qr-img');
  const shopperLinksWrap = document.getElementById('shopper-links-wrap');
  const adminLinkWrap = document.getElementById('admin-link-wrap');

  if (adminLinkWrap) {
    adminLinkWrap.classList.toggle('hidden', currentProfile.role !== 'admin');
  }

  if (currentProfile.is_shopper) {
    inviteView.classList.add('hidden');
    activeView.classList.remove('hidden');
    viewHeading.textContent = 'Personal Shopper Mode';
    cancelJoinBtn.classList.add('hidden');
    badge.className = 'badge badge-ok';
    badge.textContent = 'Shopper Active';
    submitBtn.textContent = 'Update Bank & QR';
    shopperLinksWrap?.classList.remove('hidden');
    document.getElementById('current-bank-name').textContent = currentProfile.shopper_bank_name || 'Not set';

    if (currentProfile.shopper_qr_path) {
      const { data: signed, error: signErr } = await authCtx.supabase.storage
        .from('shopper-qr')
        .createSignedUrl(currentProfile.shopper_qr_path, 3600);
      if (!signErr && signed?.signedUrl) {
        qrImg.src = signed.signedUrl;
        qrWrap.classList.remove('hidden');
      }
    }
  } else if (showJoinForm) {
    inviteView.classList.add('hidden');
    activeView.classList.remove('hidden');
    viewHeading.textContent = 'Set up Personal Shopper';
    cancelJoinBtn.classList.remove('hidden');
    badge.className = 'badge badge-info';
    badge.textContent = 'Customer only';
    submitBtn.textContent = 'Join as Shopper';
    shopperLinksWrap?.classList.add('hidden');
    qrWrap.classList.add('hidden');
  } else {
    inviteView.classList.remove('hidden');
    activeView.classList.add('hidden');
    shopperLinksWrap?.classList.add('hidden');
    qrWrap.classList.add('hidden');
  }
}

async function init() {
  await initNav('account');

  const pageState = document.getElementById('account-page-state');
  const content = document.getElementById('account-content');

  if (!isSupabaseConfigured()) {
    pageState.className = 'state-box';
    pageState.innerHTML = `
      <h3>Supabase setup required</h3>
      <p>Connect your Supabase project in <code>js/config.js</code> to update your profile and activate Shopper mode. Read <a href="docs/SUPABASE_SETUP.md">docs/SUPABASE_SETUP.md</a>.</p>
    `;
    return;
  }

  authCtx = await requireAuth('account.html');
  if (!authCtx.user) return;

  try {
    const [profile, collegeData] = await Promise.all([
      getCurrentProfile(authCtx.user.id),
      fetchColleges().catch(() => ({ colleges: [] }))
    ]);
    currentProfile = profile;
    activeColleges = collegeData.colleges || [];
    pageState.classList.add('hidden');
    content.classList.remove('hidden');

    await renderAccount();

    document.getElementById('open-join-shopper-btn').addEventListener('click', () => {
      showJoinForm = true;
      renderAccount();
      document.getElementById('shopper-bank').focus();
    });

    document.getElementById('cancel-join-shopper-btn').addEventListener('click', () => {
      showJoinForm = false;
      document.getElementById('shopper-feedback').className = 'hidden';
      renderAccount();
    });

    document.getElementById('profile-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const saveBtn = document.getElementById('profile-save-btn');
      const fullName = document.getElementById('prof-name').value.trim();
      const phone = document.getElementById('prof-phone').value.trim();
      const defaultCollege = document.getElementById('prof-college').value;

      if (fullName.length < 2) {
        showInlineFeedback('profile-feedback', 'error', 'Full name must be at least 2 characters.');
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
      try {
        const { error } = await authCtx.supabase
          .from('profiles')
          .update({
            full_name: fullName,
            phone: phone || null,
            default_college: defaultCollege
          })
          .eq('id', authCtx.user.id);
        if (error) throw error;
        currentProfile.full_name = fullName;
        currentProfile.phone = phone;
        currentProfile.default_college = defaultCollege;
        showInlineFeedback('profile-feedback', 'success', 'Profile updated.');
      } catch (err) {
        showInlineFeedback('profile-feedback', 'error', err.message || 'Could not update profile.');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Profile';
      }
    });

    document.getElementById('shopper-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const submitBtn = document.getElementById('shopper-submit-btn');
      const bankName = document.getElementById('shopper-bank').value;
      const fileInput = document.getElementById('shopper-qr-file');
      const file = fileInput.files?.[0] || null;

      if (!currentProfile.is_shopper && !file) {
        showInlineFeedback('shopper-feedback', 'error', 'Upload your bank QR code image to activate Shopper mode.');
        return;
      }

      let qrPath = currentProfile.shopper_qr_path;
      if (file) {
        const fileCheck = validateQrFile(file);
        if (!fileCheck.ok) {
          showInlineFeedback('shopper-feedback', 'error', fileCheck.error);
          return;
        }
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';

      try {
        if (file) {
          const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
          qrPath = `${authCtx.user.id}/qr.${ext}`;
          const { error: uploadErr } = await authCtx.supabase.storage
            .from('shopper-qr')
            .upload(qrPath, file, { upsert: true, contentType: file.type });
          if (uploadErr) throw uploadErr;
        }

        const { error: updateErr } = await authCtx.supabase
          .from('profiles')
          .update({
            is_shopper: true,
            shopper_bank_name: bankName,
            shopper_qr_path: qrPath
          })
          .eq('id', authCtx.user.id);
        if (updateErr) throw updateErr;

        currentProfile.is_shopper = true;
        currentProfile.shopper_bank_name = bankName;
        currentProfile.shopper_qr_path = qrPath;
        showJoinForm = false;
        fileInput.value = '';
        await Promise.all([renderAccount(), initNav('account')]);
        showInlineFeedback('shopper-feedback', 'success', 'Shopper mode is active. Use Shopper Jobs in the menu to accept requests.');
      } catch (err) {
        showInlineFeedback('shopper-feedback', 'error', err.message || 'Could not save Shopper settings.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = currentProfile.is_shopper ? 'Update Bank & QR' : 'Join as Shopper';
      }
    });
  } catch (err) {
    pageState.className = 'state-box is-error';
    pageState.setAttribute('role', 'alert');
    pageState.innerHTML = `
      <h3>Could not load account</h3>
      <p>${escapeHtml(err.message || 'Please refresh the page and try again.')}</p>
    `;
  }
}

init();
