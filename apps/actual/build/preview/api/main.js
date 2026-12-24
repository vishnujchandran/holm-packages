// Holm v1 fetch handler. No budget data or profile is stored by this endpoint.
function localPath(raw, origin) {
  if (!raw?.startsWith('/') || raw.startsWith('//') || /[\\\x00-\x1f]/.test(raw)) return '/';
  const url = new URL(raw, origin);
  return url.origin === origin && !url.pathname.startsWith('//') && !/%(?:2f|5c|0[ad])/i.test(url.pathname) && !/^\/(auth|api|_holm|_ws)(\/|$)/.test(url.pathname)
    ? url.pathname + url.search + url.hash : '/';
}

function hostedURL(value, origin, path) {
  const url = new URL(value, origin);
  if (url.origin !== origin || url.pathname !== path || url.username || url.password) {
    throw new Error('Unexpected account URL');
  }
  return url.pathname + url.search;
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const headers = { 'Cache-Control': 'no-store', Vary: 'Cookie' };
      if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
      const auth = env.holm.auth;
      if (auth.isLoggedIn()) {
        if (!auth.getMember()?.id) return new Response(null, { status: 503, headers });
        return new Response(null, { status: 303, headers: { ...headers, Location: '/files' } });
      }
      return new Response(request.method === 'HEAD' ? null : env.holm.private.read('welcome.html'), {
        headers: { ...env.holm.private.readJSON('page-headers.json'), ...headers, 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    if (url.pathname === '/api/start') {
      const headers = { 'Cache-Control': 'no-store', Vary: 'Cookie' };
      if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
      const auth = env.holm.auth;
      const target = auth.isLoggedIn() && auth.getMember() ? '/files'
        : hostedURL(auth.getLoginURL('/files'), url.origin, '/auth/login');
      return new Response(null, { status: 303, headers: { ...headers, Location: target } });
    }
    if (url.pathname !== '/api/me') {
      // Static assets are served by the node. SPA fallback is disabled: a deep
      // link must reach this handler rather than bypassing the session check.
      if (request.method === 'GET' && !url.pathname.startsWith('/api/') && !url.pathname.split('/').pop().includes('.')) {
        const auth = env.holm.auth;
        const signedIn = auth.isLoggedIn() && Boolean(auth.getMember());
        let html = env.holm.private.read(signedIn ? 'workspace.html' : 'welcome.html');
        if (signedIn) {
          const back = localPath(url.pathname + url.search, url.origin);
          // Only the authenticated, non-cacheable shell contains these actions.
          const attr = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
          html = html.replace('{{account-url}}', () => attr(hostedURL(auth.getAccountURL(back), url.origin, '/auth/account')))
            .replace('{{logout-url}}', () => attr(hostedURL(auth.getLogoutURL(), url.origin, '/auth/logout')));
        }
        return new Response(html, { headers: {
          'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Cookie',
          ...env.holm.private.readJSON('page-headers.json'),
        } });
      }
      return env.holm.web.fetch(request);
    }
    const headers = { 'Cache-Control': 'no-store', Vary: 'Cookie' };
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
    const auth = env.holm.auth;
    const back = localPath(url.searchParams.get('return'), url.origin);
    if (!auth.isLoggedIn()) return Response.json({ signedIn: false, login: hostedURL(auth.getLoginURL(back), url.origin, '/auth/login') }, { headers });
    const member = auth.getMember();
    if (!member) return new Response(null, { status: 503, headers });
    const picture = member.picture ? new URL(member.picture, url.origin) : null;
    return Response.json({
      signedIn: true,
      picture: picture?.origin === url.origin && !picture.username && !picture.password &&
        (picture.pathname === '/auth/avatar' || /^\/_holm\/members\/[^/]+\/avatar$/.test(picture.pathname)) ? picture.href : null,
      account: hostedURL(auth.getAccountURL(back), url.origin, '/auth/account'),
      logout: hostedURL(auth.getLogoutURL(), url.origin, '/auth/logout'),
    }, { headers });
  },
};
