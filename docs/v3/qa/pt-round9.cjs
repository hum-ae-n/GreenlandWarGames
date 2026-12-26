// Round 9 playtest: a player's match. Claims early, declares, then presses the line's button once a turn and answers countermoves.
// Run: node docs/v3/qa/pt-round9.cjs <faction> <difficulty> <width> <height> <out folder> [policy answer|ignore]
const { open, start, isOver, clearDialogs, endTurn, turnOf, saved, resume, passCard } = require('./helpers.cjs');
const [faction = 'russia', difficulty = 'Diplomat', w = '1440', h = '900', out = '/tmp/pt', policy = 'answer'] = process.argv.slice(2);
(async () => {
  require('fs').mkdirSync(out, { recursive: true });
  const { browser, page, problems } = await open({ width: +w, height: +h, briefing: 'auto' });
  let n = 0;
  const shot = async name => page.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 75 });
  const txt = async sel => (await page.locator(sel).allInnerTexts()).map(s => s.replace(/\s*\n+\s*/g, ' | ')).join(' || ');
  await shot('title');
  await start(page, faction, { difficulty, guided: false });
  await page.waitForTimeout(1500);
  await shot('first');
  const phone = +w < 768 || +h <= 500;
  for (let i = 0; i < 25; i++) {
    for (let k = 0; k < 3; k++) { await passCard(page); await page.waitForTimeout(200); }
    if (await page.locator('.dlg').count()) console.log('DIALOG', (await txt('.dlg')).slice(0, 600));
    await clearDialogs(page, problems);
    if (await isOver(page)) break;
    const t = await turnOf(page);
    await page.waitForTimeout(700);
    await page.locator('.gt-paid').first().waitFor({ state: 'detached', timeout: 8000 }).catch(() => undefined);
    const s = await saved(page);
    console.log(`\n=== TURN ${t} ap=${s?.game.actionPoints?.[s.game.playerFaction]}`);
    const slip = await txt('.slip'); if (slip) console.log('SLIP', slip.slice(0, 500));
    console.log('TOP', (await txt('.topbar')).slice(0, 250));
    console.log('LINE', (await txt(phone ? '.gt--compact' : '.gt-list > li:first-child')).slice(0, 500));
    const left = await txt('.shell__left'); if (t % 5 === 1) console.log('LEFT', left.slice(0, 900));
    const offers = await page.locator('[data-offer]').evaluateAll(es => es.map(e => e.innerText.replace(/\s*\n+\s*/g, ' | ').slice(0, 450)));
    if (offers.length) console.log('OFFERS(dom)', offers.join('\n   -- '));
    if (t === 7 || t === 9 || t === 13) await shot(`t${t}`);
    // Ambition choice
    const amb = page.getByRole('button', { name: /ambition|Choose your|Declare/i }).first();
    if (t >= 7 && !s.game.ambitions?.[s.game.playerFaction] && await amb.count()) console.log('AMB button', await amb.innerText().catch(() => ''));
    // declare a goal when the line asks for one
    const want = process.env.GOAL;
    const open_ = phone && want && t >= 7 && !(await saved(page)).game.ambitions?.[faction];
    if (open_) { await page.locator('.gt-strip').click().catch(() => {}); await page.waitForTimeout(600); }
    const choose = page.locator(phone ? '.gt--compact' : '.gt-list > li:first-child').getByText('Choose what you want to win by').first();
    if (want && await choose.count()) {
      await choose.click().catch(() => {});
      await page.waitForTimeout(800);
      console.log('AMBITION PANEL', (await txt('.dlg')).slice(0, 1500));
      await shot(`t${t}-ambition`);
      const card = page.locator('.amb__card').filter({ hasText: want }).first();
      if (await card.count()) { await card.click(); await page.locator('.amb__say').click(); await page.waitForTimeout(1200); await shot(`t${t}-declared`); console.log('DECLARED', JSON.stringify((await saved(page)).game.ambitions?.[faction] ?? null)); }
      else console.log('no card for', want);
      await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      await clearDialogs(page, problems);
    }
    if (phone && await page.locator('.gt--compact.is-open').count()) { await page.locator('.gt-strip').click().catch(() => {}); await page.waitForTimeout(400); }
    if (phone && t >= 8 && await page.locator('.slip').count()) await shot(`t${t}-slip`);
    // press the line
    const btn = page.locator(phone ? '.gt-go' : '.gt-list > li:first-child .gt-next__btn');
    if (await btn.count() && await btn.first().isVisible()) {
      const label = (await btn.first().innerText()).replace(/\n+/g, ' | ');
      if (policy === 'ignore' && /^Answer/.test(label)) console.log('IGNORING', label); else {
      await btn.first().click({ timeout: 4000 }).catch(e => console.log('CLICKFAIL', e.message.split('\n')[0]));
      await page.waitForTimeout(900);
      console.log('PRESSED', label);
      if (await page.locator('.dlg').count()) {
        console.log('DLG after press', (await txt('.dlg')).slice(0, 900));
        await shot(`t${t}-dlg`);
        const opt = page.locator('.dlg button:not(.dlg__close):enabled').first();
        if (await opt.count()) await opt.click().catch(() => {});
        await page.waitForTimeout(600);
      }
      const here = page.locator('[data-option][data-here]:enabled');
      if (await here.count()) { console.log('MARKED', (await here.first().innerText()).replace(/\n+/g, ' ')); await shot(`t${t}-offer`); await here.first().click().catch(() => {}); await page.waitForTimeout(600); }
      else {
        const focused = page.locator('.act-order:focus:enabled, .eco-offer:focus:enabled');
        if (await focused.count()) { console.log('FOCUSED', (await focused.first().innerText()).replace(/\n+/g, ' ').slice(0, 150)); await focused.first().click().catch(() => {}); await page.waitForTimeout(600); }
      }
      console.log('AFTER', (await txt(phone ? '.gt--compact' : '.gt-list > li:first-child')).slice(0, 500));
      if (t === 8 || t === 11) await shot(`t${t}-after`);
      // second press if the line still has a button: what does the repeat cost?
      if (await btn.count() && await btn.first().isVisible()) console.log('STILL BUTTON', (await btn.first().innerText()).replace(/\n+/g, ' | '));
      }
    }
    // countermove card
    let s2 = await saved(page);
    const cm = (s2.game.opportunities ?? []).find(o => /counter/i.test(o.id + (o.kind ?? '') + (o.type ?? '')) && o.expiresTurn >= s2.game.turn);
    if (cm) {
      console.log('COUNTER', JSON.stringify(cm).slice(0, 900));
      const tabs = page.getByRole('button', { name: /^Actions/ }).first();
      if (!await page.locator(`[data-offer="${cm.id}"]`).isVisible().catch(() => false)) await tabs.click().catch(() => {});
      await page.waitForTimeout(700);
      const card = page.locator(`[data-offer="${cm.id}"]`);
      if (await card.count()) {
        await card.scrollIntoViewIfNeeded().catch(() => {});
        console.log('CARD', (await card.innerText()).replace(/\n+/g, ' | '));
        await shot(`t${t}-counter`);
        if (policy === 'answer') {
          const a = card.locator('[data-option]:enabled').first();
          if (await a.count()) { await a.click(); await page.waitForTimeout(700); console.log('ANSWERED; line now', (await txt(phone ? '.gt--compact' : '.gt-list > li:first-child')).slice(0, 300)); }
        }
      }
    }
    // close any sheet
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await clearDialogs(page, problems);
    if (await isOver(page)) break;
    await endTurn(page, problems);
    await page.waitForTimeout(500);
    const fin = await txt('.fin'); if (fin) console.log('FINISH', fin.slice(0, 500));
    if (t === 6 || t === 12) { await resume(page); console.log('RELOAD/resume ok at turn', await turnOf(page)); }
  }
  await page.waitForTimeout(2500);
  if (await isOver(page)) { console.log('\nENDING', (await txt('.ending')).slice(0, 2000)); await shot('ending'); await page.waitForTimeout(5000); await shot('ending2'); }
  else console.log('NOT OVER');
  console.log('PROBLEMS', JSON.stringify([...new Set(problems)], null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
