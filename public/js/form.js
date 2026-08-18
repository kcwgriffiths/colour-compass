const form = document.getElementById('ray-form');
const statusEl = document.getElementById('status');
const submitBtn = document.getElementById('submit-btn');

function showStatus(message, kind) {
  statusEl.textContent = message;
  statusEl.className = `status show status--${kind}`;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  statusEl.className = 'status';

  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());

  submitBtn.disabled = true;
  submitBtn.textContent = 'Sending…';

  try {
    const response = await fetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Something went wrong. Please try again.');
    }

    showStatus('Thanks — your report is on its way to your inbox.', 'success');
    form.reset();
  } catch (err) {
    showStatus(err.message || 'Something went wrong. Please try again.', 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Get my colour ray';
  }
});
