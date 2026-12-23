#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { distDir, optionValue, run, workDir } from './lib.mjs';

const sourceRoot = resolve(optionValue('--source', workDir));
const built = resolve(sourceRoot, 'build/holm');
if (!existsSync(resolve(built, 'holm.json'))) {
  console.error(`Built ShareDrop Holm package not found under ${built}`);
  console.error('Run npm run build first, or pass --source /path/to/built/sharedrop checkout.');
  process.exit(1);
}

rmSync(distDir, { recursive: true, force: true });
mkdirSync(resolve('dist'), { recursive: true });
cpSync(built, distDir, { recursive: true });
run('holm', ['app', 'identity', 'generate', distDir]);
