#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { readLock, run, workDir } from './lib.mjs';

const lock = readLock();
if (!existsSync(resolve(workDir, 'package.json'))) {
  console.error('Prepared worktree not found. Run npm run prepare first.');
  process.exit(1);
}

for (const command of lock.build.commands) {
  run('bash', ['-lc', command], { cwd: workDir });
}

console.log(`Actual browser build ready at ${resolve(workDir, lock.build.output)}`);
