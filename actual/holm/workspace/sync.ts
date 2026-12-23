import { create, fromBinary, merkle, MessageEnvelopeSchema, SyncRequestSchema, SyncResponseSchema, Timestamp, toBinary } from '@actual-app/crdt';
import type { MessageEnvelope } from '@actual-app/crdt';
import { readSyncBody } from '../src/read-sync-body.ts';
import { workspaceBinding } from '../src/member-snapshots.ts';

// Private workspaces: no shared collections and no cross-member file grants.
const files = 'budgetSnapshots', clocks = 'syncClocks', messages = 'syncMessages';
const headers = { 'Cache-Control': 'no-store', Vary: 'Cookie' };
function json(value: unknown, status = 200) { return Response.json(value, { status, headers }); }
function error(reason: string, status = 400) { return json({ status: 'error', reason }, status); }
function ok(data: unknown) { return json({ status: 'ok', data }); }
type Doc = { id: string; fileId: string; groupId: string | null; name: string; deleted?: boolean; keyId?: string; salt?: string; test?: string; encryptMeta?: { keyId: string }; stamp: string; encoded: string; encrypted: boolean; trie: string };
type Filter = Record<string, unknown>;
type Tx = {
  findOne(collection: string, filter: Filter): Doc | null;
  find(collection: string, filter: Filter, options: { limit: number; orderBy: string; order: 'asc' }): Doc[];
  insert(collection: string, doc: Filter): string;
  update(collection: string, filter: Filter, change: { $set: Filter }): unknown;
};
type Database = Tx & {transaction<T>(fn: (tx: Tx) => T): T};
type Env = { holm: { auth: { isLoggedIn(): boolean; getMember(): { id: string; name?: string } | null }; app: { member: { ds: Database } } } };
const writeRoutes = new Set(['/sync/sync','/sync/user-get-key','/sync/user-create-key','/sync/update-user-filename','/sync/reset-user-file','/sync/delete-user-file']);
const readRoutes = new Set(['/info','/account/validate','/account/needs-bootstrap','/account/login-methods','/sync/list-user-files']);
function encode(bytes: Uint8Array) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}
function decode(s: string) { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
class Rejected extends Error {}
function sync(db: Database, wire: Uint8Array) {
  let req;
  try { req = fromBinary(SyncRequestSchema, wire); } catch { return error('invalid-sync-request'); }
  if (!req.since || !Timestamp.parse(req.since)) return error('invalid-timestamp');
  if (!req.fileId) return error('file-not-found');
  const incoming = req.messages;
  if (incoming.length > 512) return error('sync-batch-too-large', 413);
  try {
    const result = db.transaction(tx => {
      const f = tx.findOne(files, { fileId: req.fileId });
      if (!f || f.deleted) throw new Rejected('file-not-found');
      if (!f.groupId) throw new Rejected('file-needs-upload');
      if (f.groupId !== req.groupId) throw new Rejected('file-has-reset');
      if ((f.keyId ?? '') !== req.keyId || (f.encryptMeta?.keyId ?? '') !== req.keyId) throw new Rejected('file-has-new-key');
      const groupId = f.groupId;
      const clock = tx.findOne(clocks, { groupId });
      let trie: merkle.TrieNode = clock ? JSON.parse(clock.trie) : {};
      const existing: MessageEnvelope[] = [];
      // Fetch the same pre-insert range as upstream. Never truncate while
      // returning a successful Merkle root. Cap response work inside the tx.
      let cursor = req.since, size = 0;
      for (;;) {
        const page = tx.find(messages, { groupId, stamp: { $gt: cursor } }, { limit: 64, orderBy: 'stamp', order: 'asc' });
        for (const row of page) {
          if (row.stamp <= cursor) throw new Rejected('invalid-sync-window');
          cursor = row.stamp;
          size += row.encoded.length + row.stamp.length + 24;
          if (size > 4 * 1024 * 1024 || existing.length >= 8192) throw new Rejected('sync-window-too-large');
          existing.push(create(MessageEnvelopeSchema, { timestamp: row.stamp, isEncrypted: row.encrypted, content: decode(row.encoded) }));
        }
        if (page.length < 64) break;
      }
      for (const m of incoming) {
        const stamp = m.timestamp;
        if (stamp.length > 64) throw new Rejected('invalid-timestamp');
        if (tx.findOne(messages, { groupId, stamp })) continue;
        const ts = Timestamp.parse(stamp);
        if (!ts) throw new Rejected('invalid-timestamp');
        if (ts.millis() - Date.now() > 300000) throw new Rejected('clock-drift');
        tx.insert(messages, { groupId, stamp, encrypted: m.isEncrypted, encoded: encode(m.content) });
        trie = merkle.insert(trie, ts);
      }
      const value = JSON.stringify(merkle.prune(trie));
      if (incoming.length) {
        if (clock) tx.update(clocks, { id: clock.id }, { $set: { trie: value } });
        else tx.insert(clocks, { groupId, trie: value });
      }
      return { merkle: value, messages: existing };
    });
    const bytes = toBinary(SyncResponseSchema, create(SyncResponseSchema, result));
    return new Response(new Uint8Array(bytes).buffer, { headers: { ...headers, 'Content-Type': 'application/actual-sync', 'X-ACTUAL-SYNC-METHOD': 'simple' } });
  } catch (e) { if (e instanceof Rejected) return error(e.message); throw e; }
}
export async function handleSync(request: Request, env: Env): Promise<Response | null> {
  const u = new URL(request.url), path = u.pathname;
  const write = writeRoutes.has(path);
  if (!write && !readRoutes.has(path)) return null;
  if (request.method !== (write ? 'POST' : 'GET')) return error('method-not-allowed', 405);
  const auth = env.holm.auth, member = auth.isLoggedIn() ? auth.getMember() : null;
  if (!member?.id) return error('unauthorized', 401);
  if (path === '/info') return json({ build: { version: '26.12.0' } });
  if (path === '/account/needs-bootstrap') return ok({ bootstrapped: true, multiuser: false, availableLoginMethods: [] });
  if (path === '/account/login-methods') return json({ methods: [] });
  if (write && request.headers.get('Origin') !== u.origin) return error('invalid-origin', 403);
  let body: Record<string, unknown> = {};
  const binary = path === '/sync/sync';
  if (write && !binary) {
    if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return error('unsupported-media-type',415);
    const text = await request.text();
    if (text.length > 16384) return error('payload-too-large',413);
    try { body = JSON.parse(text); } catch { return error('invalid-json'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return error('invalid-json');
  }
  if ((request.headers.get('X-ACTUAL-TOKEN') ?? body.token) !== await workspaceBinding(u.origin, member.id)) return error('session-changed',403);
  if (path === '/account/validate') return ok({ validated: true, userId: member.id, displayName: member.name ?? '', permission: 'basic', loginMethod: 'hosted' });
  const db = env.holm.app.member.ds;
  if (binary) {
    if (request.headers.get('Content-Type') !== 'application/actual-sync') return error('unsupported-media-type',415);
    const data = await readSyncBody(request);
    return data instanceof Response ? data : sync(db, new Uint8Array(data));
  }
  if (path === '/sync/list-user-files') {
    const result = [];
    let cursor = '';
    for (;;) {
      const page = db.find(files, { fileId: { $gt: cursor } }, { limit: 64, orderBy: 'fileId', order: 'asc' });
      for (const row of page) {
        if (row.fileId <= cursor || result.length >= 4096) return error('file-list-too-large',413);
        cursor = row.fileId;
        result.push({ deleted: Number(Boolean(row.deleted)), fileId: row.fileId, groupId: row.groupId, name: row.name, encryptKeyId: row.keyId ?? null, owner: member.id, usersWithAccess: [{ userId: member.id, owner: true }] });
      }
      if (page.length < 64) break;
    }
    return ok(result);
  }
  if (typeof body.fileId !== 'string' || !/^[\w-]{1,128}$/.test(body.fileId)) return error('invalid-file-id');
  const outcome = db.transaction(tx => {
    const row = tx.findOne(files, { fileId: body.fileId });
    if (!row || row.deleted) return { reason: 'file-not-found' };
    if (path.endsWith('/user-get-key')) return { data: { id: row.keyId ?? null, salt: row.salt ?? null, test: row.test ?? null } };
    let update: Filter;
    if (path.endsWith('/user-create-key')) {
      if (row.groupId !== null || typeof body.keyId !== 'string' || typeof body.keySalt !== 'string' || body.testContent == null) return { reason: 'invalid-key-state' };
      update = { keyId: body.keyId, salt: body.keySalt, test: body.testContent };
    } else if (path.endsWith('/reset-user-file')) update = { groupId: null };
    else if (path.endsWith('/delete-user-file')) update = { deleted: true };
    else {
      if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 256) return { reason: 'invalid-name' };
      update = { name: body.name };
    }
    tx.update(files, { id: row.id }, { $set: update });
    return {};
  });
  return outcome.reason ? error(outcome.reason) : ok(outcome.data);
}
