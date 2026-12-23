// Sets up late-game moments from an edited autosave: a project about to be finished, then a contest.
// Run: URL=... node docs/v3/qa/round3-late.cjs [width] [height]
const { open, start, clearDialogs, resume, pressEndTurn, turnOf } = require('./helpers.cjs');
const OUT = __dirname + '/round-3/play';
(async () => {
  const [w = 1440, h = 900] = process.argv.slice(2).map(Number);
  const { browser, page, problems } = await open({ width: w, height: h, speed: 'normal' });
  const shot = async n => { await page.screenshot({ path: `${OUT}/${w}-late-${n}.jpg`, type: 'jpeg', quality: 75 }); };
  await start(page, 'usa', { guided: false }); await page.waitForTimeout(1500); await clearDialogs(page, problems);
  // Play to turn 5 quickly so that projects and contests are open.
  for (let i = 0; i < 5; i++) {
    await clearDialogs(page, problems);
    await pressEndTurn(page); await page.waitForTimeout(500); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
    await clearDialogs(page, problems);
  }
  console.log('turn', await turnOf(page));
  const data = await page.evaluate(() => { const k = Object.keys(localStorage).find(k => /autosave/.test(k)); return [k, JSON.parse(localStorage.getItem(k))]; });
  const g = data[1].session.game;
  console.log(Object.keys(g).join(), JSON.stringify(g.grandProjects), JSON.stringify(g.contests ?? g.flashpoints));
  await page.evaluate(([k]) => {
    const d = JSON.parse(localStorage.getItem(k)); const g = d.session.game;
    const p = g.grandProjects[0]; const me = g.playerFaction;
    p.paid = { [me]: ({ rescue_command: 3, floating_port: 3, polar_cable: 3, icebreaker_flagship: 4, research_city: 4, sensor_net: 2, seed_archive: 2 })[p.id] };
    p.lastPaid = {}; delete p.owner;
    const res = g.factions[me].resources; for (const key of Object.keys(res)) { if (/econom/i.test(key)) res[key] = 300; if (/influence/i.test(key)) res[key] = 200; }
    localStorage.setItem(k, JSON.stringify(d));
  }, data);
  await resume(page); await page.waitForTimeout(1500); await clearDialogs(page, problems);
  await page.waitForTimeout(500); await shot('1-before');
  const stage = page.locator('.gp button:enabled').filter({ hasText: /Stage \d|Finish/ }).first();
  console.log('stage button', await stage.count(), await stage.innerText().catch(() => ''));
  await stage.click(); await page.waitForTimeout(700); await shot('2-finale-a'); await page.waitForTimeout(2500); await shot('3-finale-b');
  console.log('dialog', (await page.locator('.dlg__body').innerText().catch(() => 'none')).replace(/\n/g, ' | '));
  await clearDialogs(page, problems); await page.waitForTimeout(800); await shot('4-after');
  // Contest card and map marks, then watch it settle.
  const card = page.locator('.shell__dock').getByText('Contested zone').first();
  if (await card.count()) { await card.scrollIntoViewIfNeeded(); await shot('5-contest'); }
  for (let i = 0; i < 4; i++) {
    await pressEndTurn(page); await page.waitForTimeout(600); await page.keyboard.press('Escape'); await page.waitForTimeout(900);
    console.log('briefing', (await page.locator('.dlg__body').first().innerText().catch(() => 'none')).replace(/\n/g, ' | ').slice(0, 900));
    await shot(`6-t${i}`);
    await clearDialogs(page, problems);
  }
  console.log(problems);
  await browser.close();
})();
