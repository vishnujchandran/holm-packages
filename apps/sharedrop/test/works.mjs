import { at, visitor, until, finish } from '../../../scripts/browser.mjs'

const page = await visitor('sharedrop')
await page.goto(at('sharedrop'))
await until(() => page.getByRole('button', { name: 'Holm account' }).isVisible(), 'shows the Holm account control')
await until(() => page.getByRole('button', { name: 'Connect with a code', exact: true }).isVisible(), 'shows the pairing action')
await finish()
