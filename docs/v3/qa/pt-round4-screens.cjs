// Round 4 playtest: every panel, a battle, a campaign against the player, reload mid-match. URL=... node docs/v3/qa/pt-round4-screens.cjs w h
const h = require('./helpers.cjs');
const [W = 1440, H = 900] = process.argv.slice(2).map(Number);
const dir = __dirname + '/round-4';
(async () => {
  const { browser, page, problems } = await h.open({ width: W, height: H, instant: false, speed: 'normal' });
  const shot = n => page.screenshot({ path: `${dir}/sc-${W}-${n}.jpg`, type: 'jpeg', quality: 72 });
  const step = async (n, f) => { try { await f(); } catch (e) { console.log('FAIL', n, e.message.split('\n')[0]); } };
  const closeAll = async () => { for (let i = 0; i < 3; i++) { if (await page.locator('.dlg__close').count()) await page.locator('.dlg__close').first().click(); else await page.keyboard.press('Escape'); await page.waitForTimeout(250); if (!(await page.locator('.dlg').count())) break; } };
  await step('menu', async () => {
    for (const item of ['Saved games', 'How to play', 'Settings', 'Credits', 'Daily operation', 'Career']) {
      await page.locator('.title-item', { hasText: item }).click(); await page.waitForTimeout(900); await shot('menu-' + item.replace(/ /g, ''));
      if (item === 'Daily operation') await page.getByRole('button', { name: 'Back' }).click(); else await closeAll();
      await page.waitForTimeout(300);
    }
    await page.locator('.title-item--main:not(.title-item--continue)').click(); await page.waitForTimeout(800); await shot('newgame-top');
    await page.locator('.pick-mods').scrollIntoViewIfNeeded(); await shot('newgame-mods');
    await page.getByRole('button', { name: 'Back' }).first().click(); await page.waitForTimeout(400);
  });
  await h.start(page, 'usa'); await h.clearDialogs(page, problems); await page.waitForTimeout(800); await shot('match');
  for (const p of ['Economy', 'Technology', 'Reputation', 'Objectives']) await step(p, async () => {
    const b = page.locator('button:visible', { hasText: p }).last(); await b.click(); await page.waitForTimeout(900); await shot('panel-' + p); await closeAll();
  });
  for (const t of ['Military', 'Log', 'Actions']) await step(t, async () => { await page.locator('button:visible', { hasText: new RegExp(`^${t}`) }).first().click(); await page.waitForTimeout(700); await shot('tab-' + t); });
  await step('3d', async () => { await page.getByRole('button', { name: '3D', exact: true }).click(); await page.waitForTimeout(4000); await shot('3d'); await page.getByRole('button', { name: '2D', exact: true }).click(); await page.waitForTimeout(800); });
  await step('reload', async () => {
    const before = await h.saved(page); await h.resume(page); await h.clearDialogs(page, problems);
    const after = await h.saved(page); console.log('reload same turn/zones', before.game.turn, after.game.turn, after.game.factions.usa.controlledZones.length);
  });
  await step('campaigned', async () => {
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find(k => /autosave/.test(k)); const file = JSON.parse(localStorage.getItem(key)); const g = file.session.game;
      g.turn = 9; g.campaigns = [{ zoneId: 'beaufort_us', by: 'eu', against: 'usa', support: 70, startedTurn: 7, lastTurn: 8 }, { zoneId: 'nsr_east', by: 'china', against: 'usa', support: 100, startedTurn: 6, lastTurn: 8 }];
      g.factions.usa.victoryPoints = 500; Object.assign(g.factions.usa.resources, { influencePoints: 100, economicOutput: 250 }); localStorage.setItem(key, JSON.stringify(file));
    });
    await h.resume(page); await h.clearDialogs(page, problems); await page.waitForTimeout(1000); await shot('under-campaign');
    await h.selectZone(page, 'Beaufort Sea (US)'); await page.waitForTimeout(700); await shot('under-campaign-zone');
    console.log('zones', Object.keys((await h.saved(page)).game.zones).join(','));
  });
  await step('battle', async () => {
    await h.selectZone(page, 'Chukchi Sea (RU)'); await page.waitForTimeout(500);
    await page.locator('.zone-order', { hasText: 'Plan operation' }).click(); await page.waitForTimeout(1200); await shot('plan');
    await page.getByRole('button', { name: /^Launch/ }).click(); await page.waitForTimeout(600);
    if (await page.getByRole('button', { name: 'Keep the treaty' }).count()) { await shot('treaty'); await page.locator('.dlg button', { hasText: /Attack|Break/ }).last().click(); }
    for (let i = 1; i <= 9; i++) { await page.waitForTimeout(800); await shot('battle-' + i); }
    await h.clearDialogs(page, problems); await shot('after-battle');
  });
  await step('endturn', async () => {
    await h.pressEndTurn(page); for (let i = 1; i <= 14; i++) { await page.waitForTimeout(700); if (await page.locator('.dlg').count()) break; await shot('turnfilm-' + i); }
    await page.waitForTimeout(800); await shot('turn-brief'); await h.clearDialogs(page, problems); await shot('turn-after');
  });
  await step('leave', async () => { await page.getByRole('button', { name: 'Leave match' }).click(); await page.waitForTimeout(700); await shot('leave'); });
  console.log('problems', problems);
  await browser.close();
})();
