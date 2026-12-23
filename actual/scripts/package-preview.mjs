#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { rmSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const actualIndex = args.indexOf('--actual');
const actualRoot = resolve(actualIndex >= 0 ? args[actualIndex + 1] : '../../actual');
const out = resolve('dist/holm');

if (!existsSync(resolve(actualRoot, 'packages/desktop-client/build/index.html'))) {
  console.error(`Actual browser build not found under ${actualRoot}`);
  console.error('Build Actual first, or pass --actual /path/to/built/actual-checkout');
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(resolve('dist'), { recursive: true });

const result = spawnSync('python3', [resolve('holm/preview/stage.py'), out, actualRoot], {
  stdio: 'inherit',
});
if (result.status !== 0) process.exit(result.status ?? 1);

const identity = spawnSync('holm', ['app', 'identity', 'generate', out], {
  stdio: 'inherit',
});
process.exit(identity.status ?? 1);
