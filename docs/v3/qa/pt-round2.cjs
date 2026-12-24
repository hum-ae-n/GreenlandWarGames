/* eslint-disable no-unused-vars -- one-off playtest scripts */
// Round 2 playtest: plays a match like a player, capturing the film, briefing and panels.
// Run: URL=http://localhost:4317 node docs/v3/qa/pt-round2.cjs <width> <height> <faction>
const { open, start, turnOf, clearDialogs, pressEndTurn, saved } = require('./helpers.cjs');
const [w = 1440, h = 900] = process.argv.slice(2, 4).map(Number);
const faction = process.argv[4] || 'usa';
const dir = __dirname + '/round-2';
const compact = w < 768;
(async () => {
  const { browser, page, problems } = await open({ width: w, height: h, instant: false, tutorial: true });
  const shot = name => page.screenshot({ path: `${dir}/pt-${w}-${name}.jpg`, type: 'jpeg', quality: 65 });
  const safe = async (name, fn) => { try { await fn(); } catch (e) { console.log('STEP FAIL', name, e.message.split('\n')[0]); await shot('fail-' + name); } };
  await page.waitForTimeout(1200); await shot('01-title');
  await start(page, faction); await page.waitForTimeout(1500); await shot('02-first');
  console.log('dialog at start:', await page.locator('.dlg__body').first().getAttribute('aria-label').catch(() => null));
  console.log('tutorial text', (await page.locator('body').innerText()).slice(0, 200).replace(/\n/g, ' | '));
  await page.evaluate(() => localStorage.setItem('arctic_dominion_tutorial_seen', 'true'));
  for (let i = 0; i < 8; i++) {
    const b = page.getByRole('button', { name: /^(Skip|Close|Got it|Skip tutorial)/ }).first();
    if (await b.count()) await b.click().catch(() => {}); else break;
    await page.waitForTimeout(200);
  }
  await clearDialogs(page, problems); await page.waitForTimeout(500); await shot('03-turn1');
  if (!compact) {
    for (const t of ['Actions', 'Military', 'Tech', 'Economy', 'Objectives', 'Reputation', 'Log', 'World', 'Diplomacy', 'Economics']) await safe('tab-' + t, async () => {
      const tab = page.getByRole('tab', { name: new RegExp('^' + t) });
      if (await tab.count()) { await tab.first().click(); await page.waitForTimeout(500); await shot('p-' + t.toLowerCase()); }
    });
    console.log('buttons', (await page.locator('button:visible').allInnerTexts()).map(s => s.replace(/\n/g, ' ')).filter(Boolean).join(' / ').slice(0, 1500));
  } else {
    console.log('tabs', await page.locator('.tabbar button').allInnerTexts());
    const tabs = await page.locator('.tabbar__tabs button').allInnerTexts();
    for (const t of tabs) await safe('tab-' + t, async () => {
      await page.locator('.tabbar__tabs button', { hasText: t.split('\n')[0] }).click(); await page.waitForTimeout(600);
      await shot('p-' + t.split('\n')[0].toLowerCase());
      const close = page.locator('.shell__sheet-head button'); if (await close.count()) await close.first().click();
      await page.waitForTimeout(300);
    });
  }
  // zones
  const zones = await page.locator('.living-map__zones button').allInnerTexts();
  console.log('zones', zones.length, JSON.stringify(zones.slice(0, 30)));
  // film over several turns
  for (let turn = 0; turn < 3; turn++) {
    await safe('turn' + turn, async () => {
      await pressEndTurn(page);
      await page.locator('.playback').waitFor({ timeout: 5000 });
      const t0 = Date.now();
      let n = 0;
      while (await page.locator('.playback').count()) {
        const text = await page.locator('.playback').innerText().catch(() => '');
        await shot(`t${turn + 1}-film${String(n).padStart(2, '0')}`);
        console.log(`t${turn + 1} film${n} @${Date.now() - t0}ms: ${text.replace(/\n/g, ' | ').slice(0, 160)}`);
        n++;
        await page.waitForTimeout(650);
        if (n > 25) break;
      }
      console.log('film ms', Date.now() - t0);
      await page.locator('.dlg').first().waitFor({ timeout: 8000 });
      await page.waitForTimeout(1600);
      await shot(`t${turn + 1}-briefing`);
      console.log('BRIEFING', (await page.locator('.dlg').first().innerText()).replace(/\n/g, ' | '));
      const m = await page.locator('.dlg__body').first().evaluate(e => [e.scrollHeight, e.clientHeight, ...[...e.querySelectorAll('*')].filter(c => c.scrollHeight > c.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(c).overflowY)).map(c => c.className + ' ' + c.scrollHeight + '/' + c.clientHeight)]);
      console.log('scroll', m.join(', '));
      await clearDialogs(page, problems);
      await page.waitForTimeout(800);
      await shot(`t${turn + 1}-after`);
    });
  }
  console.log('turn', await turnOf(page));
  console.log('problems', problems);
  await browser.close();
})();
