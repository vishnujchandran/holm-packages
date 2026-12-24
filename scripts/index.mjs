#!/usr/bin/env node
// Refresh index.json from official-style recipes and built dist/<app> folders.
import { statSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { apps, at, digest, listing, recipe, sha256, walk } from './recipes.mjs'

const repository = 'github.com/vishnujchandran/holm-packages'
const previous = existsSync(at('index.json')) ? JSON.parse(readFileSync(at('index.json'), 'utf8')) : { apps: [] }
const migrated = new Set(apps())
const entries = previous.apps.filter((app) => !migrated.has(app.name))

for (const app of apps()) {
  const r = recipe(app)
  const dir = at('dist', app)
  if (!existsSync(dir)) {
    console.warn(`Skipping ${app}: dist/${app} does not exist; run node scripts/build.mjs ${app}`)
    continue
  }
  const files = walk(dir).filter((f) => !f.split('/').some((p) => p.startsWith('.') || p === 'node_modules') && !f.endsWith('.log'))
  files.sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
  const h1 = 'h1:' + sha256(files.map((f) => `${sha256(readFileSync(join(dir, f))).toString('hex')}  ${f}\n`).join('')).toString('base64')
  const base = {
    name: app,
    path: app,
    version: r.version,
    tag: `${app}/v${r.version}`,
    h1,
    recipe: digest(app),
    files: files.length,
    size: files.reduce((n, f) => n + statSync(join(dir, f)).size, 0),
  }
  let listed = {}
  try {
    listed = listing(app)
  } catch {
    const holm = JSON.parse(readFileSync(join(dir, 'holm.json'), 'utf8'))
    listed = {
      title: holm.title ?? r.title,
      themeColor: holm.themeColor ?? r.themeColor,
      maker: 'Holm',
      packaged: true,
      original: { name: r.upstream.name, maker: r.upstream.maker, url: r.upstream.repo, release: r.upstream.tag, license: r.upstream.license },
      subtitle: '',
      category: '',
      featured: false,
      description: r.description,
      access: '',
      whatsNew: '',
      screenshots: [],
    }
  }
  entries.push({ ...base, ...listed })
}

const index = { schema: 1, repository, apps: entries.sort((a, b) => a.name.localeCompare(b.name)) }
writeFileSync(at('index.json'), JSON.stringify(index, null, 2) + '\n')
console.log(`Wrote index.json with ${entries.length} app(s)`)
for (const app of entries) console.log(`${app.name}@${app.version} ${app.h1}`)
