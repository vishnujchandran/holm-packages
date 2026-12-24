import { at, visitor, until, finish } from '../../../scripts/browser.mjs'

const page = await visitor('wastebin')
await page.goto(at('wastebin'))
await until(() => page.getByRole('button', { name: 'Create paste' }).isVisible(), 'shows paste composer')
await page.getByLabel('Title').fill('Holm paste test')
await page.getByLabel('Paste').fill('hello from Holm wastebin')
await page.getByRole('button', { name: 'Create paste' }).click()
await until(() => page.getByText('hello from Holm wastebin').isVisible(), 'shows created paste')
await page.getByRole('link', { name: 'raw' }).click()
await until(() => page.getByText('hello from Holm wastebin').isVisible(), 'serves raw paste')
await finish()
