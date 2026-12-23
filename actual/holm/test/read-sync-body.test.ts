import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readSyncBody } from '../src/read-sync-body.ts';

const oneMiB = 1_048_576;

function snapshot(size: number, length?: number) {
  const body = new Uint8Array(size);
  body[0] = 0xff;
  body[size - 1] = 0x80;
  const headers = new Headers({ 'Content-Type': 'application/encrypted-file' });
  if (length !== undefined) headers.set('Content-Length', String(length));
  return {
    body,
    request: new Request('https://adapter.test/sync/upload-user-file', {
      method: 'POST',
      headers,
      body,
    }),
  };
}

for (const size of [oneMiB - 1, oneMiB]) {
  test(`passes ${size} bytes to the caller without modification`, async () => {
    const { request, body } = snapshot(size);
    const result = await readSyncBody(request);
    assert.ok(result instanceof ArrayBuffer);
    assert.deepEqual(new Uint8Array(result), body);
  });
}

for (const length of [oneMiB + 1, oneMiB, undefined]) {
  test(`refuses one extra byte with declared length ${length}`, async () => {
    const { request } = snapshot(oneMiB + 1, length);
    const result = await readSyncBody(request);
    assert.ok(result instanceof Response);
    assert.equal(result.status, 413);
    assert.deepEqual(await result.json(), {
      status: 'error',
      reason: 'payload-too-large',
      maxBytes: oneMiB,
    });
    assert.equal(request.bodyUsed, length !== oneMiB + 1);
  });
}
