#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { readLock, run, upstreamDir } from './lib.mjs';

const lock = readLock();

if (!existsSync(upstreamDir)) {
  run('git', ['clone', lock.repo, upstreamDir]);
} else {
  run('git', ['fetch', '--tags', 'origin'], { cwd: upstreamDir });
}

run('git', ['checkout', '--detach', lock.commit], { cwd: upstreamDir });
run('git', ['submodule', 'update', '--init', '--recursive'], { cwd: upstreamDir });
console.log(`Upstream ready at ${upstreamDir}`);
console.log(`${lock.name}@${lock.commit}`);
