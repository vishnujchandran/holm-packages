// Sign-in-only preview: no financial records, storage bindings or workspace bundle.
const back = '/signed-in';
function authPath(raw, origin, expected) {
  const url = new URL(raw, origin);
  if (url.origin !== origin || url.username || url.password || url.pathname !== expected) {
    throw new Error('Unexpected account destination');
  }
  return url.pathname + url.search;
}
function attribute(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (!['/api/start', back, '/budget'].includes(url.pathname)) return env.holm.web.fetch(request);
    const headers = { 'Cache-Control': 'no-store', Vary: 'Cookie' };
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
    const { auth } = env.holm;
    const loggedIn = auth.isLoggedIn();
    if (loggedIn && !auth.getMember()) return new Response('Unable to check sign-in. Please retry.', { status: 503, headers });
    if (url.pathname === '/api/start' || !loggedIn) {
      const location = url.pathname !== '/api/start' ? '/' : loggedIn ? back : authPath(auth.getLoginURL(back), url.origin, '/auth/login');
      return new Response(null, { status: 303, headers: { ...headers, Location: location } });
    }
    const html = env.holm.private.read('confirmed.html')
      .replace('{{account}}', () => attribute(authPath(auth.getAccountURL(back), url.origin, '/auth/account')))
      .replace('{{logout}}', () => attribute(authPath(auth.getLogoutURL(), url.origin, '/auth/logout')));
    return new Response(html, { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'", 'Referrer-Policy': 'no-referrer' } });
  },
};
