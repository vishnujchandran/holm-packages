#!/usr/bin/env node
import { rmSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { distDir, ensureBuiltActual, optionValue, run, workDir } from './lib.mjs';

const archiveRoot = ensureBuiltActual(optionValue('--archive', workDir));

rmSync(distDir, { recursive: true, force: true });
mkdirSync(resolve('dist'), { recursive: true });

run('python3', [resolve('holm/workspace/stage.py'), archiveRoot, distDir]);
run('holm', ['app', 'identity', 'generate', distDir]);
