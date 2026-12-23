#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const apps = ['actual', 'sharedrop', 'mapus'];
const version = '0.1.0';

function walk(dir, base = '') {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    if (name === 'node_modules' || name.endsWith('.log')) continue;
    if (name.startsWith('.') && base !== '.well-known') continue;
    const rel = base ? posix.join(base, name) : name;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) out.push(...walk(path, rel));
    else if (st.isFile()) out.push(rel);
  }
  return out;
}

function hashDir(dir) {
  const files = walk(dir);
  const lines = [];
  let size = 0;
  for (const file of files) {
    const bytes = readFileSync(join(dir, file));
    size += bytes.length;
    lines.push(`${createHash('sha256').update(bytes).digest('hex')}  ${file}\n`);
  }
  const h1 = `h1:${createHash('sha256').update(lines.sort().join('')).digest('base64')}`;
  return { h1, files: files.length, size };
}

const index = {
  schema: 1,
  repository: 'github.com/vishnujchandran/holm-packages',
  apps: apps.map(name => {
    const dir = join(root, name, `v${version}`);
    const config = JSON.parse(readFileSync(join(dir, 'holm.json'), 'utf8'));
    const symbolPath = join(dir, 'holm.symbol.svg');
    let symbol = null;
    try {
      const svg = readFileSync(symbolPath, 'utf8');
      symbol = svg.match(/<path d="([^"]+)"/)?.[1] ?? null;
    } catch {}
    return {
      name,
      path: name,
      version,
      tag: `${name}/v${version}`,
      ...hashDir(dir),
      title: config.title ?? config.name ?? name,
      description: config.description ?? '',
      themeColor: config.themeColor ?? '#2563eb',
      ...(symbol ? { symbol } : {}),
    };
  }),
};

writeFileSync(join(root, 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log('Wrote index.json');
for (const app of index.apps) console.log(`${app.name}@${app.version} ${app.h1}`);
