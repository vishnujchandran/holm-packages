import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

export const root = resolve(new URL('..', import.meta.url).pathname);
export const upstreamDir = resolve(root, '.upstream');
export const workDir = resolve(root, '.work/upstream');
export const distDir = resolve(root, 'dist/holm');

export function readLock() {
  return JSON.parse(readFileSync(resolve(root, 'upstream.lock.json'), 'utf8'));
}

export function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? root,
    stdio: 'inherit',
    env: { ...process.env, ...(options.env ?? {}) },
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

export function ensureBuiltActual(path) {
  const actualRoot = resolve(path);
  const buildIndex = resolve(actualRoot, 'packages/desktop-client/build/index.html');
  if (!existsSync(buildIndex)) {
    console.error(`Actual browser build not found under ${actualRoot}`);
    console.error('Run npm run build first, or pass --actual /path/to/built/actual-checkout.');
    process.exit(1);
  }
  return actualRoot;
}

export function optionValue(name, fallback) {
  const args = process.argv.slice(2);
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}
