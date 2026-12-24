import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

import { zipSync, unzipSync } from 'fflate';

import { handleSnapshotRequest } from '../src/member-snapshots.ts';

// The fixture models only the member-scoped storage contract, not a Holm node.
// Requests and responses use Fetch and the wire headers of Actual's client.
function storage() {
  const rows = new Map();
  const blobs = new Map();
  const tx = {
    findOne: (_table, { fileId }) => structuredClone(rows.get(fileId) ?? null),
    insert: (_table, row) => rows.set(row.fileId, { ...row, id: randomUUID() }),
    update: (_table, { id }, { $set: row }) => {
      assert.equal(rows.get(row.fileId).id, id);
      rows.set(row.fileId, { ...row, id });
    },
  };
  return {
    ds: { ...tx, transaction: fn => fn(tx) },
    s3: {
      put: (k, data) => blobs.set(k, data.slice(0)),
      get: k => (blobs.has(k) ? { data: blobs.get(k).slice(0) } : null),
      delete: k => blobs.delete(k),
    },
    blobs,
  };
}
const origin = 'https://adapter.test';
const fileId = '54ab8c12-e58b-4ec5-8074-dd653530d4e5';
function client(id, store = storage()) {
  const env = {
    holm: {
      auth: {
        isLoggedIn: () => Boolean(id),
        getMember: () => (id ? { id } : null),
      },
      app: {
        get member() {
          assert.ok(id);
          return store;
        },
      },
    },
  };
  function call(path, { method = 'GET', token = '', headers = {}, body } = {}) {
    return handleSnapshotRequest(
      new Request(origin + path, {
        method,
        headers: {
          'X-ACTUAL-FILE-ID': fileId,
          'X-ACTUAL-TOKEN': token,
          ...headers,
        },
        body,
      }),
      env,
    );
  }
  return {
    store,
    call,
    binding: async () =>
      (await (await call('/api/workspace-session')).json()).binding,
    upload: (token, bytes, headers = {}) =>
      call('/sync/upload-user-file', {
        method: 'POST',
        token,
        body: bytes,
        headers: {
          Origin: origin,
          'Content-Type': 'application/encrypted-file',
          'X-ACTUAL-FORMAT': '2',
          'X-ACTUAL-NAME': encodeURIComponent('Synthetic household'),
          ...headers,
        },
      }),
    download: token => call('/sync/download-user-file', { token }),
  };
}
test('separate sessions can reopen an intact Actual-shaped archive; same file ID is private to each member', async () => {
  const a = client('a'),
    b = client('b'),
    guest = client(null);
  const at = await a.binding(),
    bt = await b.binding();
  const bytes = zipSync({
    'db.sqlite': new Uint8Array([1, 0, 255]),
    'metadata.json': new TextEncoder().encode(
      '{"budgetName":"Synthetic household"}',
    ),
  });
  const snapshot = await (await a.upload(at, bytes)).json();
  assert.equal(snapshot.status, 'ok');
  assert.equal((await guest.download(at)).status, 401);
  assert.equal((await b.download(at)).status, 403);
  assert.equal((await b.download(bt)).status, 404);
  assert.equal((await b.upload(at, new Uint8Array([7]))).status, 403);
  assert.equal(
    (
      await b.upload(bt, new Uint8Array([7]), {
        'X-ACTUAL-GROUP-ID': snapshot.groupId,
      })
    ).status,
    400,
  );
  assert.equal((await b.upload(bt, new Uint8Array([7]))).status, 200);
  const secondDevice = client('a', a.store);
  const restored = new Uint8Array(
    await (
      await secondDevice.download(await secondDevice.binding())
    ).arrayBuffer(),
  );
  assert.deepEqual(restored, bytes);
  assert.deepEqual(
    unzipSync(restored)['db.sqlite'],
    new Uint8Array([1, 0, 255]),
  );
  const info = await (
    await a.call('/sync/get-user-file-info', { token: at })
  ).json();
  assert.equal(info.data.groupId, snapshot.groupId);
  assert.equal(info.data.name, 'Synthetic household');
});
test('boundary, access and validation failures leave the last good snapshot intact', async () => {
  const a = client('a'),
    token = await a.binding();
  const bytes = new Uint8Array(1_048_576).fill(0xa5);
  const { groupId } = await (await a.upload(token, bytes)).json();
  const group = { 'X-ACTUAL-GROUP-ID': groupId };
  assert.equal(
    (await a.upload(token, new Uint8Array(1_048_577), group)).status,
    413,
  );
  assert.equal(
    (
      await a.upload(token, bytes, {
        ...group,
        Origin: 'https://elsewhere.test',
      })
    ).status,
    403,
  );
  assert.equal(
    (await a.upload(token, bytes, { ...group, 'X-ACTUAL-NAME': '%zz' })).status,
    400,
  );
  assert.equal(
    (await a.upload(token, bytes, { ...group, 'X-ACTUAL-FORMAT': '1' })).status,
    400,
  );
  assert.deepEqual(
    new Uint8Array(await (await a.download(token)).arrayBuffer()),
    bytes,
  );
  assert.equal(
    (await a.upload(token, new Uint8Array([42]), group)).status,
    200,
  );
  assert.equal(a.store.blobs.size, 1);
  assert.deepEqual(
    new Uint8Array(await (await a.download(token)).arrayBuffer()),
    new Uint8Array([42]),
  );
});
test('competing creates publish one group, not two independent successes', async () => {
  const a = client('a'),
    token = await a.binding();
  const results = await Promise.all(
    [1, 2].map(n => a.upload(token, new Uint8Array([n]))),
  );
  assert.equal(results.filter(r => r.status === 200).length, 1);
  assert.ok(results.some(r => [400, 409].includes(r.status)));
  assert.equal(a.store.blobs.size, 1);
});
