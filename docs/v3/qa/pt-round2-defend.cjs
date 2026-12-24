/* eslint-disable no-unused-vars -- one-off playtest scripts */
// Round 2 playtest: provoke a rival, then watch at normal speed for a battle in the film.
// Run: URL=http://localhost:4317 node docs/v3/qa/pt-round2-defend.cjs <width> <height>
const { open, start, clearDialogs, selectZone, pressEndTurn, saved } = require('./helpers.cjs');
const [w = 1440, h = 900] = process.argv.slice(2, 4).map(Number);
const dir = __dirname + '/round-2';
(async () => {
  let done = false, closedShot = false;
  for (let attempt = 0; attempt < 4 && !done; attempt++) {
    const { browser, page, problems } = await open({ width: w, height: h, instant: false });
    const shot = n => page.screenshot({ path: `${dir}/pt-${w}-d-${n}.jpg`, type: 'jpeg', quality: 65 });
    await start(page, 'usa'); await clearDialogs(page, problems);
    await selectZone(page, 'Chukchi Sea'); await page.waitForTimeout(400);
    await page.locator('button:visible', { hasText: 'Plan operation' }).first().click(); await page.waitForTimeout(400);
    await page.locator('button:visible', { hasText: /^Launch/ }).first().click(); await page.waitForTimeout(1500);
    await clearDialogs(page, problems);
    for (let turn = 1; turn < 14 && !done; turn++) {
      await page.waitForTimeout(900); await clearDialogs(page, problems);
      if (!(await page.locator('.endturn__btn').count()) || await page.locator('.ending').count()) break;
      try { await pressEndTurn(page); } catch (e) { await shot('blocked'); console.log('BLOCKED attempt', attempt, 'turn', turn, (await page.locator('.dlg').allInnerTexts()).join(' // ').replace(/\n+/g, ' | ').slice(0, 800)); await clearDialogs(page, problems); if (await page.locator('.dlg').count()) break; continue; }
      await page.locator('.playback, .dlg, .ending').first().waitFor({ timeout: 8000 }).catch(() => {});
      let n = 0; const captions = [];
      while (await page.locator('.playback').count()) {
        const t = (await page.locator('.playback').innerText().catch(() => '')).replace(/\n+/g, ' | ');
        if (/attack|takes|captur|invad|invasion|battle|strike|blockade|holds|mass|beat|repel|falls|seize/i.test(t)) {
          await shot(`a${attempt}t${turn}-${String(n).padStart(2, '0')}`); captions.push(t.slice(0, 200)); n++;
        }
        await page.waitForTimeout(350);
      }
      if (captions.length) console.log('attempt', attempt, 'turn', turn, [...new Set(captions)]);
      if (captions.some(c => /attack|takes|captur|invad|invasion|battle|beat|repel|falls|seize|holds .* against/i.test(c) && !/massing/i.test(c))) done = true;
      await page.waitForTimeout(1500);
      if (done) { await shot('briefing'); console.log('BRIEF', (await page.locator('.dlg').first().innerText().catch(() => '')).replace(/\n+/g, ' | ').slice(0, 1200));
        const rep = page.getByRole('button', { name: /battle report/i }); if (await rep.count()) { await rep.first().click(); await page.waitForTimeout(3000); await shot('report'); console.log('REPORT', (await page.locator('.dlg').first().innerText()).replace(/\n+/g, ' | ')); } }
      await clearDialogs(page, problems);
      const g = (await saved(page))?.game;
      const blocked = g && JSON.stringify(g).match(/"blocked[A-Za-z]*":\s*[1-9]/);
      if (!closedShot && g && /Weather|calving|storm/i.test(JSON.stringify(g.log.slice(-8)))) { closedShot = true; await page.waitForTimeout(500); await shot('weather'); }
    }
    console.log('problems', problems);
    await browser.close();
  }
})();
