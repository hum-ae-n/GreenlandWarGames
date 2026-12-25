// Round 4 playtest: a whole match played like a player who likes campaigns. URL=... node docs/v3/qa/pt-round4-match.cjs faction w h
const h = require('./helpers.cjs');
const [faction = 'eu', W = 1440, H = 900] = process.argv.slice(2);
const dir = __dirname + '/round-4';
(async () => {
  const { browser, page, problems } = await h.open({ width: +W, height: +H, instant: false, speed: 'fast' });
  const shot = n => page.screenshot({ path: `${dir}/pt-${faction}-${W}-${n}.jpg`, type: 'jpeg', quality: 70 });
  await h.start(page, faction);
  await h.clearDialogs(page, problems);
  let target = null;
  const briefed = async turn => {
    for (let i = 0; i < 8 && (await page.locator('.playback').count()); i++) { if (i === 2 && [3, 6, 10].includes(turn)) await shot(`film-t${turn}`); await page.waitForTimeout(700); }
    await page.waitForTimeout(500);
    if (await page.locator('.briefing__continue').count()) {
      const text = (await page.locator('.dlg__body').first().innerText()).replace(/\s+/g, ' ');
      console.log(`  BRIEF t${turn}: ${text.slice(0, 700)}`);
      if ([2, 4, 6, 9, 13, 17].includes(turn)) await shot(`brief-t${turn}`);
    }
  };
  for (let guard = 0; guard < 22 && !(await h.isOver(page)); guard++) {
    await h.clearDialogs(page, problems);
    if (await h.isOver(page)) break;
    const turn = await h.turnOf(page);
    const labels = await page.locator('.living-map__zones button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') || b.textContent));
    const state = await h.saved(page);
    const g = state && state.game;
    if (g) {
      const me = g.factions[g.playerFaction];
      console.log(`T${turn} zones=${me.controlledZones.length} inf=${me.resources.influencePoints} eco=${me.resources.economicOutput} leg=${me.resources.legitimacy} camps=${JSON.stringify((g.campaigns || []).map(c => [c.zoneId, c.by, c.support]))}`);
    }
    const done = [];
    const tryOrder = async (idx, re) => {
      await page.locator('.living-map__zones button').nth(idx).evaluate(b => { if (b.getAttribute('aria-pressed') !== 'true') b.click(); });
      const o = page.locator('.zone-order:enabled').filter({ hasText: re }).first();
      if (!(await o.count())) return false;
      const name = (await o.locator('.zone-order-name').innerText());
      await o.click({ timeout: 3000 }).catch(e => problems.push(`t${turn} ${name}: ${e.message.split('\n')[0]}`));
      done.push(`${name}@${(labels[idx] || '').split(',')[0]}`);
      await page.waitForTimeout(250);
      if (turn <= 3 || /Answer|support/i.test(name) && turn % 4 === 0) await shot(`t${turn}-${done.length}-${name.replace(/\W+/g, '')}`);
      await h.clearDialogs(page, problems);
      return true;
    };
    const n = labels.length;
    // answer campaigns against me
    for (let i = 0; i < n && done.length < 2; i++) if (/campaign/i.test(labels[i])) await tryOrder(i, /Answer/);
    // claims
    for (let i = 0; i < n && done.length < 3; i++) if (/you can claim/i.test(labels[i])) await tryOrder(i, /^Claim|Claim/);
    // campaign on the same target
    if (done.length < 3) {
      let ok = false;
      if (target !== null) ok = await tryOrder(target, /Win support|support/i);
      for (let i = 0; i < n && !ok && done.length < 3; i++) { ok = await tryOrder(i, /Win support/); if (ok) target = i; }
    }
    for (const re of [/Joint venture/, /Survey|Extract/, /Negotiate/, /Patrol/i, /Intelligence/]) {
      for (let i = 0; i < n && done.length < 3; i++) await tryOrder((i + turn) % n, re);
    }
    console.log('  did', done.join('; '));
    if ([1, 2, 5, 8, 12, 16, 20].includes(turn)) await shot(`t${turn}-board`);
    await h.pressEndTurn(page);
    await briefed(turn);
  }
  await page.waitForTimeout(3000); await shot('end-scene');
  if (await page.locator('.ending').count()) {
    if ((await page.locator('.ending').getAttribute('data-phase')) === 'scene') await page.keyboard.press('Space');
    await page.waitForTimeout(2500); await shot('end-result');
    console.log('END', (await page.locator('.ending').innerText()).replace(/\s+/g, ' ').slice(0, 1800));
  } else console.log('no ending');
  console.log('problems', problems);
  await browser.close();
})();
