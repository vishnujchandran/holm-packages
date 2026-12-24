// What every script needs to know about the recipes in apps/.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

export const ROOT = new URL('..', import.meta.url).pathname
export const LICENSES = ['MIT', 'MIT-0', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'Unlicense', 'CC0-1.0', 'Zlib', 'BSL-1.0']
export const at = (...path) => join(ROOT, ...path)
export const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
export const sha256 = (data) => createHash('sha256').update(data).digest()
export const apps = () => readdirSync(at('apps')).filter((name) => existsSync(at('apps', name, 'recipe.json'))).sort()
export const recipe = (app) => json(at('apps', app, 'recipe.json'))
export const index = () => (existsSync(at('index.json')) ? json(at('index.json')) : { schema: 1, repository: 'github.com/holmhq/packaged-apps', apps: [] })
export const tests = (app) => (existsSync(at('apps', app, 'test')) ? readdirSync(at('apps', app, 'test')).filter((f) => f.endsWith('.mjs')).sort() : [])

export const walk = (dir, base = dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = join(dir, entry.name)
  return entry.isDirectory() ? walk(full, base) : [relative(base, full)]
}).sort() : [])

// A fingerprint of everything that goes into the package. If it changes after a release, the
// version has to change too.
export const digest = (app) => sha256(['recipe.json', ...walk(at('apps', app, 'build')).map((f) => `build/${f}`), ...walk(at('apps', app, 'overlay')).map((f) => `overlay/${f}`)]
  .map((f) => `${sha256(readFileSync(at('apps', app, f))).toString('hex')}  ${f}\n`).join('')).toString('hex').slice(0, 16)

// Release tags of a GitHub repository, newest first, each with the commit it points to.
export function releases(repo) {
  const tags = new Map()
  for (const line of execFileSync('git', ['ls-remote', '--tags', repo]).toString().trim().split('\n')) {
    const [commit, ref] = line.split('\t'), name = ref.replace('refs/tags/', '').replace('^{}', '')
    tags.set(name, commit) // an annotated tag is listed twice; the second line is the real commit
  }
  const parts = (tag) => tag.match(/(\d+)\.(\d+)(?:\.(\d+))?$/)?.slice(1).map((n) => +(n || 0))
  return [...tags].map(([tag, commit]) => ({ tag, commit, parts: parts(tag) })).filter((t) => t.parts)
    .sort((a, b) => b.parts[0] - a.parts[0] || b.parts[1] - a.parts[1] || b.parts[2] - a.parts[2])
}
export const versionOf = (tag) => `${tag.match(/(\d+)\.(\d+)(?:\.(\d+))?$/).slice(1).map((n) => +(n || 0)).join('.')}`

const shortHash = (file) => sha256(readFileSync(file)).toString('hex').slice(0, 12)
const pngSize = (file) => { const b = readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)] }

// A store icon: one black path in a 24 by 24 frame, the form `holm app identity symbol` writes.
export function symbol(app) {
  const file = at('apps', app, 'listing', 'symbol.svg')
  const match = existsSync(file) && /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24"><path d="([MLHVCSQTAZ0-9. -]{1,8000})" fill="#000000" fill-rule="nonzero"\/><\/svg>\n$/.exec(readFileSync(file, 'utf8'))
  return match ? match[1] : null
}

// What a store shows. The same shape as the listings in holmhq/unofficial-apps, plus who made
// the original: Holm is the maker of the package, never of the app.
export function listing(app) {
  const { title, description, themeColor, upstream } = recipe(app), dir = at('apps', app, 'listing'), data = json(join(dir, 'listing.json'))
  return {
    title, themeColor, symbol: symbol(app), maker: 'Holm', packaged: true,
    original: { name: upstream.name, maker: upstream.maker, url: upstream.repo, release: upstream.tag, license: upstream.license },
    subtitle: data.subtitle, category: data.category, featured: data.featured === true, description: data.description || description, access: data.access || '', whatsNew: data.whatsNew || '',
    screenshots: (data.screenshots || []).map(({ file, alt }) => {
      const [width, height] = pngSize(join(dir, file))
      return { path: `apps/${app}/listing/${file}`, alt, width, height, hash: shortHash(join(dir, file)), size: statSync(join(dir, file)).size }
    }),
  }
}
