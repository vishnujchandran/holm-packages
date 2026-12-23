// Read-only release check for the sign-in-only variant. Use a fresh browser
// profile for every route; never submit credentials or create a budget here.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin = new URL(process.argv[2]).origin;
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  for (const path of ['/', '/budget']) {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto(new URL(path, origin).href);
      const start = page.getByRole('button', { name: 'Start budgeting', exact: true })
        .or(page.getByRole('link', { name: 'Start budgeting', exact: true }));
      await start.waitFor({ timeout: 20_000 });
      assert.deepEqual(await page.getByRole('link').allTextContents(), ['Start budgeting']);
      assert.equal(await page.getByRole('button').count(), 0);
      assert.doesNotMatch(await page.locator('body').innerText(), /try the demo|connect to a sync server|holm/i);
      await start.click();
      await page.waitForURL(url => url.origin === origin && url.pathname === '/auth/login');
      console.log(`PASS: signed-out ${path} → Start budgeting → hosted sign-in`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
