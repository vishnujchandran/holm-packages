// If the account changes in another tab, never redisplay the previous
// workspace while revalidating; leave origin-wide guest storage alone.
const expected = document.querySelector('meta[name="workspace-binding"]').content;
// Some frontend modules also initialize the workspace's IndexedDB facade.
if (!/^[a-f0-9]{64}$/.test(expected)) throw new Error('Missing workspace session');
Object.defineProperty(globalThis, '__memberWorkspace', {value: expected});
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('budget-account-transition') : null;
let sequence = 0;
function hide() { document.documentElement.style.visibility = 'hidden'; }
async function check() {
  const number = ++sequence;
  hide();
  try {
    const response = await fetch('/api/workspace-session', { cache: 'no-store', redirect: 'error' });
    const valid = response.ok && (await response.json()).binding === expected;
    if (number !== sequence) return;
    if (!valid) return location.replace('/');
    if (!document.hidden) document.documentElement.style.visibility = '';
  } catch { if (number === sequence) location.replace('/'); }
}
channel?.addEventListener('message', () => { hide(); location.replace('/'); });
window.addEventListener('workspace-signed-out', () => { hide(); channel?.postMessage('signed-out'); });
window.addEventListener('pagehide', hide);
window.addEventListener('pageshow', check);
document.addEventListener('visibilitychange', () => { if (document.hidden) { ++sequence; hide(); } else check(); });
check();
