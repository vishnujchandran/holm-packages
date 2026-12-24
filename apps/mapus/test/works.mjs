import { at, visitor, until, finish } from '../../../scripts/browser.mjs'

const page = await visitor('mapus', null, { allowHosts: ['tile.openstreetmap.org'] })
await page.goto(at('mapus'))
await until(() => page.getByRole('button', { name: 'Holm account' }).isVisible(), 'shows the Holm account control')
await until(() => page.getByText('sign in to your Holm account', { exact: false }).isVisible(), 'shows Holm sign-in copy')
await finish()
