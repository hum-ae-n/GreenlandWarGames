// An invasion, photographed from the order to the result, with a check that nothing gives the result away.
// Run: URL=... node docs/v3/qa/round3-battle.cjs [width] [height]
const { open, start, clearDialogs, saved, resume } = require('./helpers.cjs');
const OUT = __dirname + '/round-3/play';
(async () => {
  const [w = 1440, h = 900] = process.argv.slice(2).map(Number);
  const { browser, page, problems } = await open({ width: w, height: h, speed: 'normal' });
  await start(page, 'usa', { guided: false }); await page.waitForTimeout(1500); await clearDialogs(page, problems);
  const zone = () => page.locator('.living-map__zones button', { hasText: 'Chukchi Sea (RU)' }).first().textContent();
  await page.locator('.living-map__zones button', { hasText: 'Chukchi Sea (RU)' }).evaluate(b => b.click());
  await page.waitForTimeout(500);
  await page.locator('.zone-order', { hasText: 'Plan operation' }).first().click(); await page.waitForTimeout(600);
  const inv = page.locator('.shell__dock button, .sheet button').filter({ hasText: /Invasion/ }).first();
  if (await inv.count()) await inv.click();
  for (const box of await page.locator('input[type=checkbox]:not(:checked)').all()) await box.check().catch(() => {});
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${w}-inv-planner.jpg`, type: 'jpeg', quality: 75 });
  console.log('planner:', (await page.locator('.mil-confirm').innerText()).replace(/\n/g, ' | '));
  await page.locator('.mil-go').click();
  const t0 = Date.now(); let k = 0;
  while (Date.now() - t0 < 16000) {
    k++;
    console.log(Date.now() - t0, 'film', await page.locator('.playback').count(), 'scene', await page.locator('.battle-continue').count(), 'zone:', (await zone()).slice(0, 60));
    await page.screenshot({ path: `${OUT}/${w}-inv-${String(k).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 70 });
    await page.waitForTimeout(1300);
    if (await page.locator('.battle-continue').filter({ hasText: /^Continue/ }).count()) break;
  }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${w}-inv-result.jpg`, type: 'jpeg', quality: 75 });
  console.log('result:', (await page.locator('.dlg__body').innerText().catch(() => 'none')).replace(/\n/g, ' | '));
  // Reload while the result is still on screen.
  await resume(page); await page.waitForTimeout(1500);
  console.log('after reload: dialogs', await page.locator('.dlg').count(), 'zone:', (await zone()).slice(0, 60), (await saved(page)).game.turn);
  await page.screenshot({ path: `${OUT}/${w}-inv-reload.jpg`, type: 'jpeg', quality: 70 });
  console.log(problems);
  await browser.close();
})();
