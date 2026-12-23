const trigger = document.querySelector('#holm-account');
const fallback = trigger.firstElementChild;
const panel = document.querySelector('#holm-account-panel');
const actions = document.querySelector('#holm-account-actions');
let serial = 0;
let busy = false;
let pictureURL;
const initialLogout = actions.querySelector('[data-logout-url]');
if (initialLogout) initialLogout.onclick = () => logout(initialLogout.dataset.logoutUrl);
function returnPath() { return location.pathname + location.search + location.hash; }

function mount() {
  const help = document.querySelector('[data-testid="help-menu-button"]');
  const title = document.querySelector('#root h1[style*="flex-basis: 50%"]');
  const slot = help?.getClientRects().length ? help.parentElement : title?.nextElementSibling;
  const parent = slot || document.body;
  if (trigger.parentElement !== parent) parent.append(trigger);
}
new MutationObserver(mount).observe(document.querySelector('#root'), { childList: true, subtree: true });
window.addEventListener('resize', mount);
mount();

function control(label, action) {
  const el = document.createElement(typeof action === 'string' ? 'a' : 'button');
  el.textContent = label;
  if (typeof action === 'string') el.href = action;
  else el.onclick = action;
  return el;
}
function place() {
  const r = trigger.getBoundingClientRect();
  panel.style.left = `${Math.max(8, Math.min(r.right - panel.offsetWidth, innerWidth - panel.offsetWidth - 8))}px`;
  panel.style.top = `${Math.max(8, Math.min(r.bottom + 5, innerHeight - panel.offsetHeight - 8))}px`;
}
async function refresh(focus = false) {
  if (busy) return;
  const id = ++serial;
  try {
    const back = returnPath();
    const response = await fetch('/api/me?' + new URLSearchParams({ return: back }), { cache: 'no-store', mode: 'same-origin', redirect: 'error' });
    if (!response.ok) throw new Error();
    const me = await response.json();
    if (id !== serial) return;
    if (me.signedIn === true) {
      if (me.picture !== pictureURL) {
        pictureURL = me.picture;
        if (pictureURL) {
          const img = new Image();
          img.alt = ''; img.onerror = () => img.replaceWith(fallback); img.src = pictureURL;
          trigger.replaceChildren(img);
        } else trigger.replaceChildren(fallback);
      }
      const account = actions.querySelector('a');
      const signOut = actions.querySelector('[data-logout-url]');
      if (account && signOut) {
        account.href = me.account;
        signOut.dataset.logoutUrl = me.logout;
      } else {
        const button = control('Sign out', () => logout(button.dataset.logoutUrl));
        button.dataset.logoutUrl = me.logout;
        actions.replaceChildren(control('Account', me.account), button);
      }
    } else if (me.signedIn === false) {
      pictureURL = undefined;
      trigger.replaceChildren(fallback);
      actions.replaceChildren(control('Sign in', me.login));
    } else throw new Error();
  } catch {
    if (id !== serial) return;
    pictureURL = undefined;
    trigger.replaceChildren(fallback);
    actions.replaceChildren('Could not check sign-in.', control('Retry', () => refresh(true)));
  }
  if (panel.matches(':popover-open')) { place(); if (focus) actions.querySelector('button,a')?.focus(); }
}
async function logout(url) {
  if (busy) return;
  busy = true; ++serial;
  actions.textContent = 'Signing out…';
  try {
    const response = await fetch(url, { method: 'POST', mode: 'same-origin', redirect: 'error', headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error();
    window.dispatchEvent(new Event('workspace-signed-out'));
    location.replace('/');
  } catch {
    busy = false;
    actions.replaceChildren('Could not confirm sign-out.', control('Check account', () => refresh(true)));
  }
}
panel.addEventListener('toggle', () => {
  if (!panel.matches(':popover-open')) return;
  place();
  actions.querySelector('a,button')?.focus();
  refresh(); // Revalidate quietly; keep the server-rendered controls in place.
});
window.addEventListener('resize', () => { if (panel.matches(':popover-open')) place(); });
window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
refresh();
