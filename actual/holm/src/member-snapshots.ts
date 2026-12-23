import { readSyncBody } from './read-sync-body.ts';

// Storage is always selected by the platform's verified session, never by a
// file ID, request header or path component supplied by the browser.
type Snapshot = {
  fileId: string;
  name: string;
  groupId: string;
  blobKey: string;
  encryptMeta: { keyId: string; [field: string]: unknown } | null;
};
type RecordRow = Omit<Snapshot, 'groupId'> & { id: string; groupId: string | null; _rev?: number; keyId?: string; deleted?: boolean };
type Reader = {
  findOne(collection: string, filter: { fileId: string }): RecordRow | null;
};
type Transaction = Reader & {
  insert(collection: string, row: Snapshot): string;
  update(
    collection: string,
    filter: { id: string },
    change: { $set: Snapshot },
  ): unknown;
};
export type SnapshotEnv = {
  holm: {
    auth: { isLoggedIn(): boolean; getMember(): { id: string } | null };
    app: {
      member: {
        ds: Reader & { transaction<T>(fn: (tx: Transaction) => T): T };
        s3: {
          put(key: string, bytes: ArrayBuffer, mime: string): unknown;
          get(key: string): { data: ArrayBuffer } | null;
          delete(key: string): unknown;
        };
      };
    };
  };
};

const collection = 'budgetSnapshots';
const mime = 'application/encrypted-file';
const privateHeaders = { 'Cache-Control': 'no-store', Vary: 'Cookie' };
const routes = new Map([
  ['/api/workspace-session', 'GET'],
  ['/sync/upload-user-file', 'POST'],
  ['/sync/download-user-file', 'GET'],
  ['/sync/get-user-file-info', 'GET'],
]);
function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: privateHeaders });
}
function error(reason: string, status: number) {
  return json({ status: 'error', reason }, status);
}
function validId(id: string | null): id is string {
  return id !== null && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}
function metadata(request: Request) {
  const raw = request.headers.get('X-ACTUAL-NAME');
  const encoded = request.headers.get('X-ACTUAL-ENCRYPT-META');
  if (!raw || raw.length > 3072 || (encoded && encoded.length > 4096))
    return null;
  try {
    const name = decodeURIComponent(raw);
    if (!name.trim() || name.length > 256 || /[\u0000-\u001f]/.test(name))
      return null;
    const meta = encoded === null ? null : JSON.parse(encoded);
    if (
      encoded !== null &&
      (!meta ||
        Array.isArray(meta) ||
        typeof meta.keyId !== 'string' ||
        !validId(meta.keyId))
    )
      return null;
    return { name, encryptMeta: meta as Snapshot['encryptMeta'] };
  } catch {
    return null;
  }
}

export async function workspaceBinding(origin: string, memberId: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${origin}\n${memberId}`));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

export async function handleSnapshotRequest(
  request: Request,
  env: SnapshotEnv,
): Promise<Response | null> {
  const url = new URL(request.url);
  const method = routes.get(url.pathname);
  if (!method) return null;
  if (request.method !== method)
    return new Response(null, {
      status: 405,
      headers: { ...privateHeaders, Allow: method },
    });
  const auth = env.holm.auth;
  const member = auth.isLoggedIn() ? auth.getMember() : null;
  if (!member?.id) return error('unauthorized', 401);
  // Not a credential: a stale tab for A must not write into B's currently
  // authenticated namespace after an account switch. The cookie, not this
  // binding, authorizes the request. Do not put the binding in URLs or logs.
  const binding = await workspaceBinding(url.origin, member.id);
  if (url.pathname === '/api/workspace-session') return json({ binding });
  if (request.headers.get('X-ACTUAL-TOKEN') !== binding)
    return error('session-changed', 403);
  const fileId = request.headers.get('X-ACTUAL-FILE-ID');
  if (!validId(fileId)) return error('invalid-file-id', 400);
  const { ds, s3 } = env.holm.app.member;
  const current = ds.findOne(collection, { fileId });
  if (current?.deleted) return error('file-not-found', 404);
  if (method === 'GET') {
    if (!current) return error('file-not-found', 404);
    if (url.pathname.endsWith('/get-user-file-info'))
      return json({
        status: 'ok',
        data: {
          fileId,
          groupId: current.groupId,
          name: current.name,
          encryptMeta: current.encryptMeta,
          deleted: 0,
          usersWithAccess: [{ userId: member.id, owner: true }],
        },
      });
    const blob = s3.get(current.blobKey);
    // A concurrent save may have reclaimed the previous revision. Do not
    // return empty bytes or make the client believe the file was deleted.
    return blob
      ? new Response(blob.data, {
          headers: {
            ...privateHeaders,
            'Content-Type': mime,
            'Content-Disposition': `attachment;filename=${fileId}`,
          },
        })
      : error('snapshot-unavailable', 503);
  }
  if (request.headers.get('Origin') !== url.origin)
    return error('invalid-origin', 403);
  if (request.headers.get('Content-Type') !== mime)
    return error('unsupported-media-type', 415);
  if (request.headers.get('X-ACTUAL-FORMAT') !== '2')
    return error('unsupported-format', 400);
  const meta = metadata(request);
  if (!meta) return error('invalid-metadata', 400);
  const group = request.headers.get('X-ACTUAL-GROUP-ID');
  if ((current?.groupId ?? null) !== group) return error('file-has-reset', 400);
  if (current && current.keyId !== meta.encryptMeta?.keyId && (current.keyId ?? null) !== (meta.encryptMeta?.keyId ?? null))
    return error('file-has-new-key', 400);
  const bytes = await readSyncBody(request);
  if (bytes instanceof Response) return bytes;
  if (!bytes.byteLength) return error('empty-snapshot', 400);
  const blobKey = `snapshots/${crypto.randomUUID()}`;
  const row = {
    fileId,
    ...meta,
    groupId: current?.groupId ?? crypto.randomUUID(),
    blobKey,
  };
  // Publish immutable bytes before atomically swapping the metadata pointer.
  // No await, S3 call or other side effect inside the DS transaction.
  s3.put(blobKey, bytes, mime);
  const published = ds.transaction(tx => {
    const latest = tx.findOne(collection, { fileId });
    if ((latest?.blobKey ?? null) !== (current?.blobKey ?? null) || latest?._rev !== current?._rev || latest?.deleted || latest?.groupId !== current?.groupId) return false;
    if (latest) tx.update(collection, { id: latest.id }, { $set: row });
    else tx.insert(collection, row);
    return true;
  });
  if (!published) {
    s3.delete(blobKey);
    return error('concurrent-upload', 409);
  }
  if (current) s3.delete(current.blobKey);
  return json({ status: 'ok', groupId: row.groupId });
}
