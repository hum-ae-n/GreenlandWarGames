/* eslint-disable no-unused-vars -- one-off playtest scripts */
// Round 2 playtest: a whole match played actively (claims, offers, invasions) to the end screen.
// Run: URL=http://localhost:4317 node docs/v3/qa/pt-round2-match.cjs <width> <height> <faction> [invadeFromTurn]
const { open, start, turnOf, clearDialogs, pressEndTurn, saved, selectZone } = require('./helpers.cjs');
const [w = 1440, h = 900] = process.argv.slice(2, 4).map(Number);
const faction = process.argv[4] || 'usa';
const from = Number(process.argv[5] || 2);
const dir = __dirname + '/round-2';
const once = new Set();
(async () => {
  const { browser, page, problems } = await open({ width: w, height: h });
  const shot = async name => { await page.screenshot({ path: `${dir}/pt-${w}-m-${faction}-${name}.jpg`, type: 'jpeg', quality: 65 }); };
  const first = async (key, name = key, wait = 1500) => { if (!once.has(key)) { once.add(key); await page.waitForTimeout(wait); await shot(name); } };
  await start(page, faction); await clearDialogs(page, problems);
  const text = async sel => (await page.locator(sel).first().innerText().catch(() => '')).replace(/\n+/g, ' | ');
  const tab = async name => { if (w < 768) await page.locator('.tabbar__tabs button', { hasText: name }).click(); else await page.getByRole('tab', { name: new RegExp(name) }).click(); await page.waitForTimeout(300); };
  const closeSheet = async () => { const c = page.locator('.shell__sheet-head button'); if (await c.count()) await c.first().click().catch(() => {}); };
  const dialogs = async () => {
    for (let i = 0; i < 8 && (await page.locator('.dlg').count()); i++) {
      const t = await text('.dlg');
      if (/is over|left off/.test(t)) { console.log('BRIEF', t.slice(0, 900)); if (/battle|attack|threat|warn|mass/i.test(t)) await first('brief-threat'); }
      else if (await page.locator('.crisis-choice').count()) { console.log('CRISIS', t.slice(0, 700)); await first('crisis'); if (await page.locator('label.crisis-choice').count()) { await page.locator('label.crisis-choice').first().click(); await page.locator('button:is(.crisis-primary, .crisis-confirm):enabled').click(); } else { await first('defcon', 'defcon', 200); await page.locator('.dlg button', { hasText: /back channel|Hold this level/ }).first().click(); } await page.waitForTimeout(1500); await first('crisis-result', 'crisis-result', 200); console.log('CRISIS RESULT', (await text('.dlg')).slice(0, 500)); }
      else if (await page.locator('.battle-continue').count()) { console.log('BATTLE', t.slice(0, 700)); await first('battle-report', 'battle-report', 2500); }
      else { console.log('DIALOG', t.slice(0, 400)); await first('dlg-' + (await page.locator('.dlg__body').first().getAttribute('aria-label').catch(() => 'x') || 'x').replace(/\W+/g, '-').slice(0, 30)); }
      const before = await page.locator('.dlg').count();
      for (const s of ['.briefing__continue', 'button:is(.crisis-primary, .crisis-confirm):enabled', '.battle-continue', '.leader .ui-btn', '.dlg__close']) {
        const l = page.locator(s); if (await l.count()) { await l.first().click().catch(() => {}); break; }
      }
      const c = page.getByRole('button', { name: /^(Continue|Skip|Keep playing)$/ }); if (await c.count()) await c.first().click().catch(() => {});
      await page.waitForTimeout(350);
    }
  };
  let stuck = 0;
  for (let i = 0; i < 24; i++) {
    await dialogs();
    if (await page.locator('.ending').count()) break;
    const turn = await turnOf(page);
    const game = (await saved(page))?.game;
    // claim whatever the map says can be claimed
    for (let c = 0; c < 2; c++) {
      const zones = page.locator('.living-map__zones button', { hasText: 'you can claim it' });
      if (!(await zones.count())) break;
      await zones.first().evaluate(b => b.click()); await page.waitForTimeout(400);
      const claim = page.locator('button:visible', { hasText: 'Claim territory' }).first();
      if (await claim.count() && await claim.isEnabled()) { await claim.click(); await page.waitForTimeout(200); await dialogs(); } else break;
    }
    // take an offer
    if (await page.locator('.ending').count()) break;
    try {
      await tab('Actions');
      const card = page.locator('.offer-card').first();
      if (await card.count()) {
        console.log('OFFER t' + turn, (await text('.offers')).slice(0, 400)); await first('offer');
        const o = page.locator('.offer-option:enabled').first(); if (await o.count()) { await o.click(); await page.waitForTimeout(400); await dialogs(); }
      }
      // invade
      if (turn >= from && !(await page.locator('.ending').count())) {
        await tab('Military');
        const change = page.getByRole('button', { name: 'Change' }); if (await change.count()) await change.click();
        const targets = await page.locator('button:visible', { hasText: /, (confrontation|competition|valid target)|confrontation|competition/ }).allInnerTexts();
        const t = page.locator('button:visible', { hasText: /(Russia|China|Norway|Canada).*(confrontation|competition|crisis|cooperation)/s });
        const n = await t.count();
        for (let k = 0; k < Math.min(n, 4); k++) {
          await t.nth(k).click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(300);
          const launch = page.locator('button:visible', { hasText: 'Launch' }).first();
          if (await launch.count() && await launch.isEnabled()) {
            await first('plan', 'plan', 600);
            console.log('PLAN t' + turn, (await text(w < 768 ? '.shell__sheet' : 'body')).split('Chukchi').pop().slice(0, 500));
            await launch.click(); await page.waitForTimeout(700);
            const sure = page.locator('.dlg').getByRole('button', { name: /^(Launch|Confirm|Invade|Yes)/ }); if (await sure.count()) await sure.first().click();
            if (await page.locator('.battle-continue').count() && !once.has('scene')) { once.add('scene'); await shot('battle-scene0'); await page.waitForTimeout(700); await shot('battle-scene1'); await page.waitForTimeout(900); await shot('battle-scene2'); }
            await page.waitForTimeout(1200); await dialogs(); break;
          }
          const ch = page.getByRole('button', { name: 'Change' }); if (await ch.count()) await ch.click();
        }
      }
    } catch (e) { console.log('STEP FAIL t' + turn, e.message.split('\n')[0]); await shot('fail-t' + turn); }
    await closeSheet(); await dialogs();
    if (await page.locator('.ending').count()) break;
    const g = (await saved(page)).game;
    const plans = (g.attackPlans ?? []).filter(p => !p.calledOff && p.turn >= g.turn);
    if (plans.length) { console.log('WARNING t' + turn, JSON.stringify(plans), await text('.alert.is-attack')); await first('warned', 'warned', 300); }
    if ([5, 10, 15, 19].includes(turn)) await shot('turn' + turn);
    console.log(`T${turn} zones`, await text('.topbar'));
    await pressEndTurn(page); await page.waitForTimeout(700);
    if (await turnOf(page).catch(() => turn + 1) === turn && !(await page.locator('.dlg,.ending').count())) { if (++stuck > 2) { console.log('STUCK'); await shot('stuck'); break; } }
  }
  await page.waitForTimeout(2500);
  if (await page.locator('.ending').count()) {
    await shot('ending'); console.log('ENDING', (await text('.ending')).slice(0, 1500));
    await page.screenshot({ path: `${dir}/pt-${w}-m-${faction}-ending-full.jpg`, type: 'jpeg', quality: 60, fullPage: true });
  } else console.log('no ending; turn', await turnOf(page));
  console.log('problems', problems);
  await browser.close();
})();
