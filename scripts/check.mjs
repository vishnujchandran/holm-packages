#!/usr/bin/env node
// Is every recipe complete and safe to build? node scripts/check.mjs [app]
import { existsSync, readFileSync, statSync } from 'node:fs'
import { LICENSES, apps, at, digest, index, json, listing, recipe, releases, symbol, tests, walk } from './recipes.mjs'

const only = process.argv[2], problems = []
for (const app of only ? [only] : apps()) {
  const say = (what) => problems.push(`${app}: ${what}`), here = (...p) => at('apps', app, ...p)
  try {
    const r = recipe(app), u = r.upstream
    for (const file of walk(here()).filter((f) => /\.(json|md|mjs|m?[jt]s|html)$/.test(f))) if (readFileSync(here(file), 'utf8').includes('TODO')) say(`${file} still has a TODO`)
    if (r.app !== app) say('"app" must be the folder name')
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(app) || app.length > 48) say('names use lowercase letters, digits and single hyphens')
    if (!/^\d+\.\d+\.\d+-holm\.\d+$/.test(r.version)) say('"version" is the upstream release plus our revision, like 1.2.3-holm.1')
    for (const key of ['title', 'description', 'changes', 'themeColor']) if (!r[key]) say(`"${key}" is missing`)
    if (r.title?.length > 32 || / — | – | \| |: /.test(r.title || '')) say('"title" is a short name of at most 32 characters, without a tagline')
    for (const key of ['name', 'maker', 'repo', 'tag', 'commit', 'license']) if (!u[key]) say(`"upstream.${key}" is missing`)
    if (!LICENSES.includes(u.license)) say(`licence ${u.license} is not one we take`)
    if (u.file && !/^[0-9a-f]{64}$/.test(u.file.sha256 || '')) say('"upstream.file" needs a sha256')
    if (u.checkReleaseTag !== false) {
      const release = releases(u.repo).find((t) => t.tag === u.tag)
      if (release?.commit !== u.commit) say(`"upstream.commit" must be the commit ${u.tag} points to${release ? `: ${release.commit}` : ', and that tag was not found'}`)
    }
    if (existsSync(here('build')) && !walk(here('build')).every((f) => r.build?.add?.[`build/${f}`])) say('every file in build/ needs a place in "build.add"')
    if (!existsSync(here('README.md'))) say('README.md is missing')

    if (!tests(app).length) say('test/ needs at least one browser test')
    for (const file of tests(app)) if (!readFileSync(here('test', file), 'utf8').includes('finish()')) say(`test/${file} must end with finish(), which checks for calls to other servers`)

    const l = json(here('listing', 'listing.json'))
    for (const key of ['subtitle', 'category', 'description', 'access']) if (!l[key]) say(`listing.json needs "${key}"`)
    if ((l.description || '').split('\n\n')[0].length > 300) say("the listing's first paragraph is at most 300 characters")
    if (!symbol(app)) say('listing/symbol.svg is missing, or not in the form `holm app identity symbol` writes')
    for (const { file, alt } of l.screenshots || []) {
      if (!/^[\w-]+\.png$/.test(file || '') || !existsSync(here('listing', file))) say(`screenshot ${file} must be a PNG in listing/`)
      else if (statSync(here('listing', file)).size > 600 * 1024) say(`screenshot ${file} is over 600 KB`)
      if (!alt) say(`screenshot ${file} needs "alt" text`)
    }
    if (!l.screenshots?.length && !r.listing?.allowMissingScreenshots) say('listing needs at least one screenshot (made-up data only)')
    else if (l.screenshots?.length) listing(app)

    const released = index().apps.find((a) => a.name === app)
    if (released?.version === r.version && released.recipe !== digest(app)) say(`${r.version} is already released, so its files can't change. Raise the number after "-holm."`)
  } catch (error) { say(error.message) }
}
if (problems.length) { console.error(problems.map((p) => `  ✗ ${p}`).join('\n')); process.exit(1) }
console.log(`✓ ${only || `${apps().length} recipes`} ready to build`)
