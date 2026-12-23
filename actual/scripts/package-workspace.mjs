#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { rmSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const archiveIndex = args.indexOf('--archive');
const archiveRoot = resolve(archiveIndex >= 0 ? args[archiveIndex + 1] : '../../actual-workspace-build');
const out = resolve('dist/holm');

if (!existsSync(resolve(archiveRoot, 'packages/desktop-client/build/index.html'))) {
  console.error(`Prepared Actual browser build not found under ${archiveRoot}`);
  console.error('Prepare/build the workspace archive first, then pass --archive /path/to/archive');
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(resolve('dist'), { recursive: true });

const result = spawnSync('python3', [resolve('holm/workspace/stage.py'), archiveRoot, out], {
  stdio: 'inherit',
});
if (result.status !== 0) process.exit(result.status ?? 1);

const identity = spawnSync('holm', ['app', 'identity', 'generate', out], {
  stdio: 'inherit',
});
process.exit(identity.status ?? 1);
