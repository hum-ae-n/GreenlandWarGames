// A whole match played with some thought at normal speed: projects, claims, contests, attacks.
// Writes down what the player is told each turn and photographs it.
// Run: URL=... node docs/v3/qa/round3-match.cjs [faction] [width] [height] [turns]
const { open, start, turnOf, isOver, pressEndTurn } = require('./helpers.cjs');
const [faction = 'usa', width = 1440, height = 900, maxTurns = 20] = process.argv.slice(2);
const OUT = __dirname + '/round-3/play';
const tag = `${width}-m-${faction}`;

(async () => {
  const { browser, page, problems } = await open({ width: +width, height: +height, speed: 'normal' });
  let n = 0;
  const shot = async name => page.screenshot({ path: `${OUT}/${tag}-${String(++n).padStart(3, '0')}-${name}.jpg`, type: 'jpeg', quality: 70 });
  const text = async sel => (await page.locator(sel).allInnerTexts()).join(' // ').replace(/\s*\n\s*/g, ' | ');
  const seen = new Set();
  const first = async (key, name = key) => { if (!seen.has(key)) { seen.add(key); await page.waitForTimeout(700); await shot(name); } };

  const dialogs = async () => {
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(250);
      if (await page.locator('.dlg').count() === 0) return;
      const d = page.locator('.dlg__body').first();
      const label = await d.getAttribute('aria-label').catch(() => '');
      await page.waitForTimeout(1200);
      const t = await turnOf(page).catch(() => 0);
      const body = (await d.innerText().catch(() => '')).replace(/\s*\n\s*/g, ' | ');
      console.log(`  [dlg ${label}] ${body.slice(0, 700)}`);
      if (/briefing/i.test(label)) { if ([2, 3, 4, 6, 9, 13, 18].includes(t)) await shot(`briefing-t${t}`); }
      else if (await d.locator('.battle-continue').count()) { await page.waitForTimeout(3500); await first('battle' + t, `battle-t${t}`); }
      else if (await d.locator('.gp-finale').count()) await first('finale' + t, `gp-finale-t${t}`);
      else await first(label, label.replace(/\W+/g, '-') || 'dialog');
      for (const pick of [d.getByRole('button', { name: /Open a back channel/ }), d.getByRole('button', { name: /Hold this level/ }), d.locator('.briefing__continue'), d.locator('button:is(.crisis-primary, .crisis-confirm):enabled'), d.locator('label.crisis-choice'), d.locator('.battle-continue'),
        d.locator('.gp-finale .ui-btn'), d.locator('.leader .ui-btn'), d.getByRole('button', { name: /^(Continue|Skip|Keep playing|Accept)$/ }), d.locator('.dlg__close')]) {
        if (await pick.count()) { await pick.first().click({ timeout: 3000 }).catch(() => undefined); break; }
      }
    }
  };
  const ap = () => page.locator('.cmdbar').innerText().then(s => Number(/(\d) of \d+ actions/.exec(s)?.[1] ?? 0)).catch(() => 0);

  await start(page, faction, { guided: false });
  await page.waitForTimeout(1500);
  await dialogs();
  for (let guard = 0; guard < +maxTurns && !(await isOver(page)); guard++) {
    const turn = await turnOf(page);
    console.log(`=== turn ${turn}`);
    console.log('  top   ', await text('.topbar'));
    console.log('  left  ', (await text('.shell__left')).slice(0, 700));
    console.log('  proj  ', (await text('.gp')).slice(0, 500));
    if ([3, 5, 8, 12, 16, 20].includes(turn)) await shot(`map-t${turn}`);
    // Projects first.
    for (let k = 0; k < 2; k++) {
      const stage = page.locator('.gp button:enabled').filter({ hasText: /Stage \d/ });
      if (await stage.count()) { const s = (await stage.first().innerText()).replace(/\n/g, ' '); await stage.first().click().catch(() => {}); console.log('  did   ', s); await dialogs(); }
    }
    // Attack now and then.
    if (turn >= 4 && turn % 3 === 1 && await ap() > 0) {
      const tab = page.getByRole('tab', { name: /Military/ }).last();
      if (await tab.count()) {
        await tab.click();
        const targets = page.locator('.shell__dock button').filter({ hasText: /Russia, |China, |EU, |USA, |Unclaimed/ });
        if (await targets.count()) {
          await targets.first().click().catch(() => {});
          await page.waitForTimeout(500);
          await first('planner', 'planner');
          console.log('  plan  ', (await text('.shell__dock')).slice(0, 900));
          const launch = page.getByRole('button', { name: /^Launch/ }).first();
          if (await launch.count() && await launch.isEnabled()) { await launch.click(); await page.waitForTimeout(900); await shot(`attack-film-t${turn}`); await page.waitForTimeout(1500); await shot(`attack-scene-t${turn}`); await dialogs(); }
          else console.log('  no launch');
        }
        await page.getByRole('tab', { name: /Actions/ }).click().catch(() => {});
      }
    }
    // Claims, then whatever pays.
    const zones = page.locator('.living-map__zones button');
    const labels = await zones.evaluateAll(bs => bs.map(b => b.textContent));
    for (const want of [/you can claim/, /USA|Unclaimed|./]) {
      for (let i = 0; i < labels.length && await ap() > 0 && !(await isOver(page)); i++) {
        const j = (i * 7 + turn * 3) % labels.length;
        if (!want.test(labels[j])) continue;
        await zones.nth(j).evaluate(b => { if (b.getAttribute('aria-pressed') !== 'true') b.click(); });
        const off = page.locator('.zone-order:enabled').filter({ hasNotText: 'Plan operation' }).filter({ hasText: /Claim|Extract|Collect|Negotiate|Joint|Fortify|Intelligence/ });
        if (!(await off.count())) continue;
        const o = off.first(); const nm = (await o.innerText()).split('\n')[0];
        await o.click({ timeout: 3000 }).catch(() => {}); console.log('  did   ', nm, labels[j].slice(0, 40));
        await dialogs();
      }
    }
    if (await isOver(page)) break;
    await page.keyboard.press('Escape');
    console.log('  left after orders', (await text('.gt')).slice(0, 500));
    await dialogs();
    await pressEndTurn(page).catch(async () => { await dialogs(); await pressEndTurn(page).catch(() => problems.push('end turn blocked ' + turn)); });
    await page.waitForTimeout(1800);
    if ([1, 3, 6, 10].includes(turn)) await shot(`film-t${turn}`);
    await page.waitForFunction(() => !document.querySelector('.playback'), null, { timeout: 45000 }).catch(() => problems.push('film hung at turn ' + turn));
    await dialogs();
    const toasts = await text('.toast');
    if (toasts) console.log('  toasts', toasts.slice(0, 300));
  }
  await page.waitForTimeout(2500);
  if (await isOver(page)) { await shot('ending'); console.log('END', (await text('.ending')).slice(0, 1800)); await page.screenshot({ path: `${OUT}/${tag}-ending-full.jpg`, type: 'jpeg', quality: 70, fullPage: true }); }
  console.log('problems', problems);
  await browser.close();
})();
