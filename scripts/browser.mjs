// What app tests use: real browsers against a real Holm node. See docs/packaging.md.
//   visitor(app, session?)  a page for one person, in their own browser profile
//   people(app)             three signed-in people: [{ name, session }]
//   until(check, what, ms)  wait for something to become true
//   ok(value, what)         something is true now
//   finish()                end every test with this: it fails on page errors and on any call
//                           the app made to another server
import { chromium } from 'playwright-core'
import { existsSync, readFileSync } from 'node:fs'

const PORT = process.env.PORT || 8493
const chromiumPaths = [
  process.env.CHROMIUM,
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  chromium.executablePath(),
]
const executablePath = chromiumPaths.find((p) => p && existsSync(p))
if (!executablePath) {
  throw new Error('No Chromium/Chrome executable found. Install a browser or set CHROMIUM=/path/to/chrome before running scripts/try.mjs.')
}

export const at = (app, path = '/') => `http://${app}.holm.localhost:${PORT}${path}`
export const people = (app) => JSON.parse(readFileSync(new URL(`../.node/people-${app}.json`, import.meta.url)))
export const browser = await chromium.launch({
  executablePath,
  // The second flag avoids a Playwright crash on apps that keep reloading a sandboxed preview.
  args: ['--host-resolver-rules=MAP *.holm.localhost 127.0.0.1', '--disable-features=IsolateSandboxedIframes'],
})
const outside = new Set(), errors = [], pages = [], said = []
let passed = 0

export async function visitor(app, session, options = {}) {
  const allowedHosts = new Set(options.allowHosts || [])
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] })
  if (session) await context.addCookies([{ name: 'holm_session', value: session, url: at(app) }])
  context.on('request', (request) => {
    const { protocol, hostname } = new URL(request.url())
    if (/^(http|ws)/.test(protocol) && !hostname.endsWith('holm.localhost') && !allowedHosts.has(hostname)) outside.add(request.url())
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (m) => m.type() === 'error' && said.push(m.text()))
  pages.push(page)
  page.setDefaultTimeout(20_000)
  return page
}
// A failed run leaves pictures of every open page and what the browser complained about.
process.on('uncaughtExceptionMonitor', () => console.log('browser said:', [...new Set(said), ...errors].slice(0, 12).join('\n  '), outside.size ? `\ncalled other servers: ${[...outside].join(' ')}` : ''))
async function snap() { let n = 0; for (const page of pages) if (!page.isClosed()) await page.screenshot({ path: new URL(`../.node/fail-${++n}.png`, import.meta.url).pathname }).catch(() => {}) }
export const ok = (value, what) => { if (!value) throw new Error(`FAILED: ${what}`); passed++; console.log(`  ok  ${what}`) }
export async function until(check, what, ms = 15_000) {
  const end = Date.now() + ms
  let last
  while (Date.now() < end) { try { if (last = await check()) return ok(last, what) } catch (error) { last = error.message } await new Promise((r) => setTimeout(r, 150)) }
  await snap()
  throw new Error(`FAILED: ${what} (last: ${JSON.stringify(last)})`)
}
export async function finish() {
  ok(!outside.size, `no calls to other servers${outside.size ? ': ' + [...outside].join(' ') : ''}`)
  ok(!errors.length, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`)
  await browser.close()
  console.log(`${passed} checks passed`)
}
