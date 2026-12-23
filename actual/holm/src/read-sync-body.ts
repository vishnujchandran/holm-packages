// The size on the wire, after Actual's compression and optional encryption.
const maxSyncRequestBytes = 1024 * 1024;

function payloadTooLarge(): Response {
  return Response.json(
    {
      status: 'error',
      reason: 'payload-too-large',
      maxBytes: maxSyncRequestBytes,
    },
    { status: 413, headers: { 'Cache-Control': 'no-store' } },
  );
}

/** Call after authorization, before decoding a protobuf or writing a snapshot. */
export async function readSyncBody(
  request: Request,
): Promise<ArrayBuffer | Response> {
  const length = request.headers.get('Content-Length');
  if (length !== null && Number(length) > maxSyncRequestBytes) {
    return payloadTooLarge();
  }

  // Holm bounds incoming bodies at ingress. Content-Length is only an early
  // rejection hint: it may be absent and must never authorize a larger body.
  const body = await request.arrayBuffer();
  return body.byteLength > maxSyncRequestBytes ? payloadTooLarge() : body;
}
