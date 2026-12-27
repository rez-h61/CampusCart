import { initNav } from '../nav.js';

const SUPPORT_EMAIL = 'ai250163@student.uthm.edu.my';

function showFeedback(type, message) {
  const el = document.getElementById('contact-feedback');
  el.className = type === 'error' ? 'form-error' : 'form-success';
  el.textContent = message;
  el.classList.remove('hidden');
}

async function init() {
  await initNav('contact');

  const form = document.getElementById('contact-form');
  const resultBox = document.getElementById('contact-result');
  const previewEl = document.getElementById('contact-preview-text');
  const mailtoLink = document.getElementById('contact-mailto-link');
  const copyBtn = document.getElementById('contact-copy-btn');

  let preparedText = '';

  form.addEventListener('submit', (event) => {
    event.preventDefault();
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
    if (message.length < 10) {
      showFeedback('error', 'Please write a short message (at least 10 characters).');
      return;
    }

    const subject = `[CampusCart] ${topic} - ${name}`;
    preparedText = `Name: ${name}\nEmail: ${email}\nTopic: ${topic}\n\n${message}`;

    previewEl.textContent = `To: ${SUPPORT_EMAIL}\nSubject: ${subject}\n\n${preparedText}`;
    mailtoLink.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(preparedText)}`;
    resultBox.classList.remove('hidden');
    showFeedback('success', 'Message prepared. Open it in your email app or copy it below.');
  });

  copyBtn.addEventListener('click', async () => {
    if (!preparedText) return;
    try {
      await navigator.clipboard.writeText(preparedText);
      showFeedback('success', 'Copied to clipboard.');
    } catch {
      showFeedback('error', 'Could not copy automatically. Select and copy the message text above.');
    }
  });
}

init();
