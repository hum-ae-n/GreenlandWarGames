// Round 4 playtest: a look at every screen of the first turns. URL=... node docs/v3/qa/pt-round4.cjs w h
const h = require('./helpers.cjs');
const [W = 1440, H = 900] = process.argv.slice(2).map(Number);
const dir = __dirname + '/round-4';
(async () => {
  const { browser, page, problems } = await h.open({ width: W, height: H, instant: false, firstVisit: true });
  const shot = async n => { await page.screenshot({ path: `${dir}/pt-${W}-${n}.jpg`, type: 'jpeg', quality: 75 }); };
  await page.waitForTimeout(2500); await shot('00-intro');
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500); await shot('01-title');
  await page.locator('.title-item--main:not(.title-item--continue)').click();
  await page.locator('.pick-start').first().waitFor(); await page.waitForTimeout(600); await shot('02-newgame');
  await page.locator('.pick-start').nth(3).click();
  await page.locator('.shell').waitFor({ timeout: 40000 }); await page.waitForTimeout(3000); await shot('03-start');
  await h.clearDialogs(page, problems); await page.waitForTimeout(800); await shot('04-match');
  console.log(await page.evaluate(() => [...document.querySelectorAll('.shell button')].map(b => (b.innerText || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean).join(' | ')));
  await h.selectZone(page, 'Kara'); await page.waitForTimeout(800); await shot('05-zone-rival');
  console.log('ZONE', (await page.locator('.zone-order').allInnerTexts()).join(' || ').replace(/\n/g, ' '));
  console.log('problems', problems);
  await browser.close();
})();
