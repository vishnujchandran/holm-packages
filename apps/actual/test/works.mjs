import { at, visitor, until, finish } from '../../../scripts/browser.mjs'

const page = await visitor('actual')
await page.goto(at('actual'))
await until(() => page.getByRole('link', { name: 'Start budgeting' }).isVisible(), 'shows the welcome start action')
await until(() => page.getByText('Sign in to start budgeting.', { exact: true }).isVisible(), 'shows budgeting welcome copy')
await finish()
