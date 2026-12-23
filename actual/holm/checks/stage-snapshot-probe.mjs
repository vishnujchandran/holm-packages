// Build an API-only probe for a disposable node. Never deploy this directory
// over the user's application; it has no workspace UI or CRDT routes.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../../', import.meta.url));
if (!process.argv[2]) throw new Error('Provide a new output directory outside the checkout');
const out = path.resolve(process.argv[2]);
const relative = path.relative(root, out);
if (relative !== '..' && !relative.startsWith('..' + path.sep)) {
  throw new Error('Select a directory outside the checkout');
}
await mkdir(out);
await mkdir(path.join(out, 'api'));
await build({
  stdin: {
    resolveDir: root,
    contents: `import { handleSnapshotRequest } from './holm/src/member-snapshots.ts';
export default { async fetch(request, env) {
  return (await handleSnapshotRequest(request, env)) ?? new Response(null, { status: 404 });
} };`,
  },
  bundle: true, platform: 'browser', format: 'esm',
  outfile: path.join(out, 'api/main.js'),
});
await writeFile(path.join(out, 'holm.json'), JSON.stringify({
  name: 'snapshot-check', connectedAgents: false,
  ds: { indexes: { budgetSnapshots: ['fileId'] }, search: { exclude: ['budgetSnapshots'] } },
}, null, 2) + '\n');
