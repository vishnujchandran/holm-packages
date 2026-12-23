#!/usr/bin/env node
import { rmSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { distDir, ensureBuiltActual, optionValue, run, workDir } from './lib.mjs';

const actualRoot = ensureBuiltActual(optionValue('--actual', workDir));

rmSync(distDir, { recursive: true, force: true });
mkdirSync(resolve('dist'), { recursive: true });

run('python3', [resolve('holm/preview/stage.py'), distDir, actualRoot]);
run('holm', ['app', 'identity', 'generate', distDir]);
