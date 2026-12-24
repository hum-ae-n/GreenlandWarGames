// Round 5 playtest walk: a first visit, every section and the main screen. node docs/v3/qa/pt-round5.cjs [w] [h] [power]
const { open, clearDialogs } = require('./helpers.cjs');
const [w = 1440, h = 900] = process.argv.slice(2, 4).map(Number);
const power = process.argv[4] || 'usa';
const out = `${__dirname}/round-5`;
(async () => {
  const { browser, page, problems } = await open({ width: w, height: h, firstVisit: true });
  const shot = n => page.screenshot({ path: `${out}/pt-${w}-${power}-${n}.png` });
  await page.waitForTimeout(2500); await shot('00-first');
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500); await shot('01-title');
  await page.locator('.title-item--main:not(.title-item--continue)').click();
  await page.waitForTimeout(1500); await shot('02-newgame');
  await page.locator('.pick-start').nth(['usa','russia','china','eu'].indexOf(power)).click();
  await page.waitForTimeout(3000); await shot('03-start');
  await page.keyboard.press('Enter'); await page.waitForTimeout(1500); await shot('04-after-enter');
  console.log(await clearDialogs(page, problems));
  await page.waitForTimeout(1000); await shot('05-match');
  console.log((await page.locator('body').innerText()).slice(0, 3000));
  const tabs = await page.locator('[role=tab], .tabbar__tabs button').allInnerTexts();
  console.log('tabs', JSON.stringify(tabs));
  for (let i = 0; i < tabs.length; i++) {
    const t = page.locator('[role=tab], .tabbar__tabs button').nth(i);
    await t.click({ timeout: 3000 }).catch(e => console.log('tab click fail', tabs[i], e.message.slice(0, 300)));
    await page.waitForTimeout(900); await shot(`10-tab${i}`);
  }
  console.log('buttons', JSON.stringify(await page.locator('button:visible').allInnerTexts()).slice(0, 3000));
  console.log('problems', problems);
  await browser.close();
})();
