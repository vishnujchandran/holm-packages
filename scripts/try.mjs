#!/usr/bin/env node
// Build an app, install it on a disposable Holm node, and use it in a real browser. CI runs this too.
//   node scripts/try.mjs <app>              everything, from a fresh download
//   node scripts/try.mjs <app> --keep       reuse the downloaded source
//   node scripts/try.mjs <app> --assemble   also reuse the last build: fast, for overlay changes
//   node scripts/try.mjs <app> --stay       leave the node running, to look at it yourself
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { at, tests } from './recipes.mjs'

const [app, ...flags] = process.argv.slice(2), has = (flag) => flags.includes(flag), PORT = process.env.PORT || '8493'
if (!app || !existsSync(at('apps', app))) { console.error('usage: node scripts/try.mjs <app> [--keep | --assemble] [--stay]'); process.exit(2) }
let mine = false // did this run start the node?
const down = () => { if (mine && !has('--stay')) execFileSync('bash', ['scripts/node.sh', 'down'], { cwd: at() }) }
const run = (command, ...args) => { const { status } = spawnSync(command, args, { cwd: at(), stdio: 'inherit' }); if (status) { down(); process.exit(status) } }
if (spawnSync(process.env.HOLM || 'holm', ['--version']).status !== 0) { console.error('Holm is not installed. See https://holmhq.com, or: curl -fsSL https://holmhq.com/install.sh | bash -s -- --mode cli'); process.exit(1) }
if (!existsSync(at('node_modules', 'playwright-core'))) run('npm', 'ci', '--no-audit', '--no-fund', '--silent')

const started = Date.now(), node = (...args) => run('bash', 'scripts/node.sh', ...args)
run('node', 'scripts/build.mjs', app, ...flags.filter((f) => f === '--keep' || f === '--assemble'))
const alive = () => { try { process.kill(+readFileSync(at('.node', 'pid'), 'utf8'), 0); return true } catch { return false } }
if (!alive()) {
  if (existsSync(at('.node'))) node('down') // left over from a crash
  mine = true
  node('up')
}
for (const old of readdirSync(at('.node')).filter((f) => f.startsWith('fail-'))) rmSync(at('.node', old))
node('cli', 'app', 'validate', `dist/${app}`, '--spec-v1')
node('deploy', app)
node('people', app)

// Tests of one app run side by side: each has its own browser.
const results = await Promise.all(tests(app).map((file) => new Promise((done) => {
  const child = spawn('node', [at('apps', app, 'test', file)], { cwd: at() })
  let text = ''
  child.stdout.on('data', (d) => { text += d }); child.stderr.on('data', (d) => { text += d })
  const slow = setTimeout(() => { text += '\nStopped: a test has three minutes.\n'; child.kill() }, 180_000)
  child.on('close', (code) => { clearTimeout(slow); console.log(`\n${app}/test/${file}\n${text.trimEnd()}`); done(code === 0) })
})))
const passed = results.length > 0 && results.every(Boolean), pictures = at('work', `failed-${app}`)
rmSync(pictures, { recursive: true, force: true })
if (!passed) for (const file of readdirSync(at('.node')).filter((f) => f.startsWith('fail-'))) cpSync(at('.node', file), join(pictures, file))
if (has('--stay')) console.log(`\nOpen http://${app}.holm.localhost:${PORT}/\nSign in as anyone at http://${app}.holm.localhost:${PORT}/auth/dev/login?redirect=/\nWhen you're done: bash scripts/node.sh down`)
else if (mine) down()
else console.log('\nThe test node was already running, so it was left on. To stop it: bash scripts/node.sh down')
console.log(`\n${passed ? '✓' : '✗'} ${app} ${passed ? 'works on Holm' : `failed; pictures of what the browser showed are in work/failed-${app}/`} (${Math.round((Date.now() - started) / 1000)}s)`)
process.exit(passed ? 0 : 1)
