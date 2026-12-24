#!/usr/bin/env node
// Which apps CI must build: new versions, changed recipes or tests, or all when the tools change.
// node scripts/plan.mjs [<base commit> | --all]
import { execFileSync } from 'node:child_process'
import { apps, digest, index, recipe } from './recipes.mjs'

const base = process.argv[2], known = index().apps
let changed = null
if (base && base !== '--all') try { changed = execFileSync('git', ['diff', '--name-only', base, 'HEAD'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n') } catch { /* no usable base: build everything */ }
const all = !changed || changed.some((f) => /^(scripts\/|\.github\/workflows\/|package\.json)/.test(f))
const list = apps().filter((app) => all || changed.some((f) => f.startsWith(`apps/${app}/test/`)) || known.find((a) => a.name === app)?.recipe !== digest(app))
console.log(JSON.stringify(list.map((app) => ({ app, node: recipe(app).build?.node || '22' }))))
