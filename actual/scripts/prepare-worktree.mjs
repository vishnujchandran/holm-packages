#!/usr/bin/env node
import { mkdirSync, rmSync } from 'node:fs';
import { run, upstreamDir, workDir } from './lib.mjs';

rmSync(workDir, { recursive: true, force: true });
mkdirSync(workDir, { recursive: true });

// Use git archive so the worktree starts clean and contains no .git directory.
run('bash', ['-lc', `git -C ${JSON.stringify(upstreamDir)} archive HEAD | tar -x -C ${JSON.stringify(workDir)}`]);
console.log(`Worktree prepared at ${workDir}`);
