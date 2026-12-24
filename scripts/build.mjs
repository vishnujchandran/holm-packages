#!/usr/bin/env node
// Turn a recipe into a finished Holm app folder: node scripts/build.mjs <app> [--fetch | --keep | --assemble]
// --fetch only downloads the source, so you can look at it.
// --keep reuses the fetched source; --assemble also skips upstream's build.
// Fetches upstream at the pinned commit (or a checksum-pinned release file), runs its own
// build, then lays the recipe's overlay on top. Output: dist/<app>. Upstream is never patched.
import { createHash } from 'node:crypto'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { ROOT, walk } from './recipes.mjs'

const app = process.argv[2], assemble = process.argv.includes('--assemble'), keep = assemble || process.argv.includes('--keep')
if (!/^[a-z0-9-]+$/.test(app || '')) throw new Error('usage: build.mjs <app> [--keep]')
const recipeDir = join(ROOT, 'apps', app), recipe = JSON.parse(readFileSync(join(recipeDir, 'recipe.json')))
const src = join(ROOT, 'work', app), out = join(ROOT, 'dist', app), up = recipe.upstream
const git = (...args) => execFileSync('git', args, { cwd: src, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim()

if (!keep) rmSync(src, { recursive: true, force: true })
if (!existsSync(src)) {
  mkdirSync(src, { recursive: true })
  if (up.file) {
    const data = Buffer.from(await (await fetch(up.file.url)).arrayBuffer())
    const sum = createHash('sha256').update(data).digest('hex')
    if (sum !== up.file.sha256) throw new Error(`${up.file.url}: checksum ${sum} is not the pinned ${up.file.sha256}`)
    writeFileSync(join(src, 'release.zip'), data)
    execFileSync('unzip', ['-q', 'release.zip', '-d', 'release'], { cwd: src })
    execFileSync('rm', ['release.zip'], { cwd: src })
  }
  if (!up.file || up.sparse) {
    git('init', '-q'); git('remote', 'add', 'origin', up.repo)
    if (up.sparse) git('sparse-checkout', 'set', '--no-cone', ...up.sparse)
    git('fetch', '-q', '--depth', '1', ...(up.sparse ? ['--filter=blob:none'] : []), 'origin', up.commit)
    git('checkout', '-q', 'FETCH_HEAD')
  }
}
if (existsSync(join(src, '.git')) && git('rev-parse', 'HEAD') !== up.commit) throw new Error('upstream is not at the pinned commit')

if (process.argv.includes('--fetch')) { console.log(`${up.name} ${up.tag} is in work/${app}`); process.exit(0) }
for (const [from, to] of Object.entries(recipe.build?.add || {})) {
  mkdirSync(dirname(join(src, to)), { recursive: true })
  cpSync(join(recipeDir, from), join(src, to), { recursive: true })
}
for (const run of assemble ? [] : recipe.build?.run || []) {
  console.log(`$ ${run}`)
  const { status } = spawnSync('bash', ['-euc', run], { cwd: src, stdio: 'inherit', env: { ...process.env, ...recipe.build.env } })
  if (status) process.exit(status)
}

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
for (const { from, to, skip = [] } of recipe.copy) {
  cpSync(join(src, from), join(out, to), { recursive: true, filter: (file) => {
    const path = relative(join(src, from), file)
    return !path.endsWith('.map') && !skip.some((s) => path === s || path.startsWith(s + '/'))
  } })
}
if (existsSync(join(recipeDir, 'overlay'))) cpSync(join(recipeDir, 'overlay'), out, { recursive: true, force: true })

// Every package says what it is, where it came from and what is different.
const { title, description, themeColor, version } = recipe
const extra = existsSync(join(out, 'holm.json')) ? JSON.parse(readFileSync(join(out, 'holm.json'))) : {}
writeFileSync(join(out, 'holm.json'), JSON.stringify({ name: app, title, description, version, themeColor, ...extra }, null, 2) + '\n')
const license = ['LICENSE', 'LICENSE.txt', 'LICENSE.md', 'LICENCE', 'COPYING', 'release/LICENSE.txt'].map((f) => join(src, f)).find(existsSync)
if (!license) throw new Error('no upstream LICENSE found')
cpSync(license, join(out, 'LICENSE'))
writeFileSync(join(out, 'README.md'), `# ${title} for Holm\n\n${description}\n\n- Upstream: ${up.name} ${up.tag}, ${up.repo} at \`${up.commit}\`\n- Licence: ${up.license} (see LICENSE)\n- What Holm's package changes: ${recipe.changes}\n\nAn independent package, not made or endorsed by the ${up.name} project.\n`)

const files = walk(out), size = files.reduce((sum, f) => sum + statSync(join(out, f)).size, 0)
for (const file of files.filter((f) => /\.(js|mjs|html|css|webmanifest)$/.test(f))) {
  const text = readFileSync(join(out, file), 'utf8')
  for (const host of recipe.forbid || []) if (text.includes(host)) throw new Error(`${file} still mentions ${host}`)
}
if (files.length > 10000 || size > 256 * 2 ** 20) throw new Error(`over Holm's app limits: ${files.length} files, ${size} bytes`)
const addresses = files.filter((f) => f.startsWith('web/')).reduce((sum, f) => sum + f.length - 2, 0)
if (addresses > 100_000) throw new Error(`the public file addresses add up to ${addresses} characters and Holm allows 100,000. Leave files out with "skip", or serve some from api/ as apps/drawio does.`)
console.log(`dist/${app}: ${files.length} files, ${(size / 1e6).toFixed(1)} MB`)
