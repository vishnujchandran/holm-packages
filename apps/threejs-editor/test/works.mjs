import { at, visitor, until, finish } from '../../../scripts/browser.mjs'

const page = await visitor('threejs-editor', null, { allowHosts: ['cdn.jsdelivr.net'] })
await page.goto(at('threejs-editor'))
await until(() => page.locator('#viewport').isVisible(), 'shows the three.js editor viewport')
await until(() => page.locator('#holm-account').isVisible(), 'shows the Holm account control')
await finish()
