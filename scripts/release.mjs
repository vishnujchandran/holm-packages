#!/usr/bin/env node
// Publish every tested app in dist/ whose version has no tag yet: node scripts/release.mjs [--push]
// Each release is a commit that holds only that app's finished folder, tagged <app>/v<version>,
// so installing one app never downloads the others. index.json on main then points at it.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ROOT, at, digest, index as current, listing, recipe, sha256 as sha } from './recipes.mjs'

const push = process.argv.includes('--push')
const git = (args, env = {}) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 64 << 20, env: { ...process.env, ...env } }).toString().trim()
const index = current()

for (const app of (existsSync(join(ROOT, 'dist')) ? readdirSync(join(ROOT, 'dist')).sort() : [])) {
  const dir = join(ROOT, 'dist', app), holm = JSON.parse(readFileSync(join(dir, 'holm.json'))), tag = `${app}/v${holm.version}`
  if (git(['tag', '-l', tag]) || (push && git(['ls-remote', '--tags', 'origin', tag]))) { console.log(`${tag} is already released`); continue }
  const temp = mkdtempSync(join(tmpdir(), 'release-')), env = { GIT_INDEX_FILE: join(temp, 'index'), GIT_WORK_TREE: dir }
  git(['add', '-A', '-f', '.'], { ...env, GIT_DIR: join(ROOT, '.git') })
  const inner = git(['write-tree'], env), tree = execFileSync('git', ['mktree'], { cwd: ROOT, input: `040000 tree ${inner}\t${app}\n` }).toString().trim()
  git(['tag', tag, git(['commit-tree', tree, '-m', `${holm.title} ${holm.version}`])])
  rmSync(temp, { recursive: true })
  // Go's dirhash Hash1, which Holm checks on install.
  const files = git(['ls-tree', '-r', '-z', '--name-only', inner]).split('\0').filter(Boolean).filter((f) => !f.split('/').some((p) => p.startsWith('.') || p === 'node_modules') && !f.endsWith('.log'))
  files.sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
  const h1 = 'h1:' + sha(files.map((f) => `${sha(readFileSync(join(dir, f))).toString('hex')}  ${f}\n`).join('')).toString('base64')
  const entry = { name: app, path: app, version: holm.version, tag, h1, recipe: digest(app), files: files.length, size: files.reduce((n, f) => n + statSync(join(dir, f)).size, 0) }
  index.apps = [...index.apps.filter((a) => a.name !== app), entry].sort((a, b) => a.name.localeCompare(b.name))
  if (push) git(['push', '-q', 'origin', `refs/tags/${tag}`])
  console.log(`${tag}  ${files.length} files  ${h1}`)
}
// Words and pictures can change without a new version. Legacy entries are preserved until
// they move to apps/<name>/recipe.json.
const hasRecipe = (name) => existsSync(at('apps', name, 'recipe.json'))
index.apps = index.apps.map((entry) => hasRecipe(entry.name) ? ({ ...entry, ...listing(entry.name) }) : entry)
writeFileSync(join(ROOT, 'index.json'), JSON.stringify(index, null, 2) + '\n')

// The README's app list, two to a row, for migrated apps only.
const card = ({ name, original, screenshots }) => {
  const { title, description } = recipe(name), [shot] = screenshots || []
  const image = shot ? `<a href="apps/${name}/"><img src="${shot.path}" alt="${shot.alt}"></a>\n` : ''
  return `<td width="50%" valign="top">${image}<h3>${title}</h3>\n${description}<br><br>\n<code>${name}</code> · by <a href="${original.url}">${original.maker}</a> · ${original.license} · <a href="apps/${name}/">good to know</a></td>`
}
const inOrder = [...index.apps].filter((app) => hasRecipe(app.name)).sort((a, b) => b.featured - a.featured || a.name.localeCompare(b.name))
const cards = [...inOrder.map(card), '<td width="50%" valign="top"><br><h3>Yours next?</h3>\nIs there an app your team can\'t do without? Package it by adding an official-style recipe under <code>apps/</code>.</td>']
const rows = []
for (let i = 0; i < cards.length; i += 2) rows.push(`<tr>\n${cards.slice(i, i + 2).join('\n')}\n</tr>`)
const readme = readFileSync(join(ROOT, 'README.md'), 'utf8').replace(/<!-- apps -->[\s\S]*<!-- \/apps -->/, () => `<!-- apps -->\n<table>\n${rows.join('\n')}\n</table>\n<!-- /apps -->`)
writeFileSync(join(ROOT, 'README.md'), readme.split('\n').filter((line) => !(line.startsWith('| [') && index.apps.some((a) => line.includes(`](${a.original.url})`)))).join('\n'))
