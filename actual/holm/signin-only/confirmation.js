const form = document.querySelector('form');
form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const response = await fetch(form.action, { method: 'POST', mode: 'same-origin', redirect: 'error', headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error();
    location.replace('/');
  } catch {
    button.disabled = false;
    document.querySelector('#notice').textContent = 'Could not confirm sign-out. Please try again.';
  }
});
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
