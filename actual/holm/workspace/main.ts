import { handleSync } from './sync.ts';
import preview from '../preview/api/main.js';
import { handleSnapshotRequest, workspaceBinding } from '../src/member-snapshots.ts';

export default {
  async fetch(request, env) {
    const snapshot = await handleSnapshotRequest(request, env);
    if (snapshot) return snapshot;
    const sync = await handleSync(request, env);
    if (sync) return sync;
    const url = new URL(request.url);
    if (url.pathname === '/signed-in') return new Response(null, { status: 303, headers: { Location: '/api/start', 'Cache-Control': 'no-store' } });
    if (/^\/(?:sync|account|admin|secret|api)(?:\/|$)/.test(url.pathname) && !['/api/start','/api/me'].includes(url.pathname)) return Response.json({status:'error', reason:'not-found'}, {status:404,headers:{'Cache-Control':'no-store'}});
    const response = await preview.fetch(request, env);
    if (response.headers.get('Content-Type')?.startsWith('text/html') && request.method === 'GET' && env.holm.auth.isLoggedIn()) {
      const member = env.holm.auth.getMember();
      if (!member?.id) return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
      const html = await response.text();
      return new Response(html.replace('{{workspace-binding}}', await workspaceBinding(url.origin, member.id)), { status: response.status, headers: response.headers });
    }
    return response;
  },
};
