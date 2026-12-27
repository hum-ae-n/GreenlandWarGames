// Screenshot tour as a brand new player (default settings, tutorial on, playback at normal speed).
// Run: URL=... node docs/v3/qa/tour.cjs [width] [height] [outdir] [faction]
const { open, start, turnOf, isOver, selectZone } = require('./helpers.cjs');
const [width = 1440, height = 900] = process.argv.slice(2, 4).map(Number);
const out = process.argv[4] || 'docs/v3/qa/round-1';
const faction = process.argv[5] || 'usa';
(async () => {
  const { browser, page, problems } = await open({ width, height, instant: false, firstVisit: true });
  let n = 0;
  const shot = async name => page.screenshot({ path: `${out}/${width}-${String(++n).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 65 });
  const dlgText = () => page.locator('.dlg').first().innerText().then(t => t.replace(/\s+/g, ' ').slice(0, 700)).catch(() => '');
  await page.waitForTimeout(800);
  await shot('title');
  await start(page, faction);
  await page.waitForTimeout(1500);
  await shot('start');
  const handle = async tag => {
    const seen = new Set();
    for (let i = 0; i < 30; i++) {
      const c = await page.locator('.dlg').count();
      if (c > 1) problems.push(`${c} dialogs at once`);
      if (!c) return;
      await page.waitForTimeout(600);
      const text = await dlgText();
      const key = text.slice(0, 40);
      if (!seen.has(key)) { seen.add(key); await shot(`${tag}-dlg`); console.log(`[${tag} dlg]`, text); }
      const d = page.locator('.dlg__body').first();
      for (const pick of [d.locator('.crisis-choice-calm'), d.locator('button:is(.crisis-primary, .crisis-confirm):enabled'), d.locator('label.crisis-choice'), d.locator('.battle-continue'), d.locator('.leader .ui-btn'), d.getByRole('button', { name: /^(Continue|Skip|Keep playing)$/ }), d.locator('.dlg__close')]) {
        if (await pick.count()) { await pick.first().click({ timeout: 3000 }).catch(() => {}); break; }
      }
    }
  };
  await handle('first');
  await shot('match');
  const names = await page.locator('.living-map__zones button').allInnerTexts();
  console.log('zones', names.join(' | '));
  await selectZone(page, 'Alaska'); await page.waitForTimeout(900); await shot('own-zone');
  console.log('bar', (await page.locator('.zone-bar').innerText().catch(() => '')).replace(/\s+/g, ' '));
  await selectZone(page, 'North Pole'); await page.waitForTimeout(900); await shot('unclaimed-zone');
  const claim = page.locator('.zone-order:enabled').first();
  if (await claim.count()) { await claim.click(); await page.waitForTimeout(350); await shot('order-fx'); await page.waitForTimeout(600); await shot('order-after'); }
  await selectZone(page, 'Murmansk'); await page.waitForTimeout(900); await shot('foreign-zone');
  console.log('bar', (await page.locator('.zone-bar').innerText().catch(() => '')).replace(/\s+/g, ' '));
  for (let t = 0; t < 30 && !(await isOver(page)); t++) {
    const turn = await turnOf(page);
    for (let k = 0; k < 3; k++) {
      const zones = page.locator('.living-map__zones button');
      await zones.nth((k * 7 + turn * 3) % (await zones.count())).evaluate(b => { if (b.getAttribute('aria-pressed') !== 'true') b.click(); });
      const o = page.locator('.zone-order:enabled').filter({ hasNotText: 'Plan operation' });
      if (await o.count()) await o.first().click({ timeout: 2000 }).catch(() => {});
      await handle(`t${turn}`);
    }
    if (await isOver(page)) break;
    await page.locator('.endturn__btn').click();
    await page.waitForTimeout(500);
    const sure = page.locator('.dlg').getByRole('button', { name: 'End turn', exact: true });
    if (await sure.count()) { if (t === 0) await shot('confirm'); await sure.click(); }
    if (t < 3) for (let f = 0; f < 5; f++) { await page.waitForTimeout(f ? 1500 : 700); if (await page.locator('.playback').count()) await shot(`t${turn}-play${f}`); }
    await page.keyboard.press('Space').catch(() => {});
    await page.locator('.playback').waitFor({ state: 'detached', timeout: 20000 }).catch(() => problems.push('playback stuck'));
    await page.waitForTimeout(400);
    await handle(`t${turn}`);
    if (t === 1 || t === 8) await shot(`t${turn}-after`);
  }
  await page.waitForTimeout(2000);
  await shot('ending');
  if (await isOver(page)) console.log('ENDING', (await page.locator('.ending').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
  console.log('problems', problems);
  await browser.close();
})();
