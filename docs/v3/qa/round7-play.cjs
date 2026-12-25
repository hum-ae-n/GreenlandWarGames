// A whole match as a player gets it: normal speed, the slip after quiet turns, the briefing after loud ones.
// Declares an ambition on turn 7 through the goal in the left column, gives sensible orders, calls an emergency session when one is
// offered, signs a treaty and renews it, takes one order back and compares the save.
// Fails on a page error, on two dialogs at once, on more than three screens after a turn, and on an early win nobody saw coming.
// Run: node docs/v3/qa/round7-play.cjs [faction] [width] [height] [folder for screenshots]      (URL=http://localhost:PORT for another server)
const { TURN_MS, open, start, turnOf, isOver, passCard, pressEndTurn, saved } = require('./helpers.cjs');

const [faction = 'usa', w = 1440, h = 900, shots] = process.argv.slice(2);
const [width, height] = [Number(w), Number(h)];
const phone = width < 768 || height < 500;

(async () => {
  const { browser, page, problems } = await open({ width, height, speed: 'normal', briefing: 'auto' });
  const screens = [];
  const did = { ambition: '', sessions: 0, signed: false, renewed: false, undone: '' };
  let countdown = null;
  let lastTurn = 1;
  let n = 0;
  const shot = async name => {
    if (!shots) return;
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}/${width}-${faction}-${String(++n).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 70 });
  };
  /** A countdown on the screen, as a banner or as its card. The first one is written down. */
  const lookForCountdown = async () => {
    if (countdown !== null || !await page.locator('.fin, .cd').count()) return;
    countdown = await turnOf(page);
    await shot('countdown');
  };
  const dialogsOnce = async () => {
    const windows = await page.locator('.dlg').count();
    if (windows > 1) problems.push(`${windows} dialogs at once`);
    return windows;
  };
  /** Passes everything that asks for the player. Returns how many screens it took. */
  const pass = async (names = []) => {
    let count = 0;
    const told = new Set();
    for (let i = 0; i < 30 && !(await isOver(page)); i++) {
      await lookForCountdown();
      const card = await passCard(page);
      if (card) { count++; names.push(`card: ${card}`); continue; }
      if (await dialogsOnce() === 0) break;
      const dialog = page.locator('.dlg__body').first();
      // Numbers count up while a page stands, so its name tells it apart, not all of its text.
      const name = `${await dialog.getAttribute('aria-label').catch(() => '')} ${await dialog.locator('h2').first().innerText().catch(() => '')}`;
      if (!told.has(name)) { told.add(name); names.push(name); count++; }
      await page.waitForTimeout(TURN_MS);
      for (const pick of [dialog.locator('.briefing__continue'), dialog.locator('.crisis-choice-calm'), dialog.locator('button.crisis-primary:enabled'),
        dialog.locator('label.crisis-choice'), dialog.locator('.battle-continue'), dialog.locator('.gp-finale .ui-btn'), dialog.locator('.leader .ui-btn'),
        dialog.getByRole('button', { name: /^(Continue|Skip|Keep playing)$/ }), dialog.locator('.dlg__close')])
        if (await pick.count()) { await pick.first().click({ timeout: 3000 }).catch(() => undefined); break; }
      await page.waitForTimeout(250);
    }
    return count;
  };
  /** Opens a section of orders: a tab beside the map, or one of the bar at the foot of a phone. */
  const section = async name => {
    const tab = phone ? page.locator('.tabbar__tabs button', { hasText: name }) : page.getByRole('tab', { name });
    if (phone && await tab.getAttribute('aria-expanded') === 'true') return;
    await tab.click({ timeout: 4000 });
    await page.waitForTimeout(250);
  };
  const closeSheet = async () => {
    const close = page.locator('.shell__sheet-head button');
    if (await close.count()) await close.first().click({ timeout: 3000 }).catch(() => undefined);
  };
  const click = async locator => {
    if (!await locator.count()) return false;
    const ok = await locator.first().click({ timeout: 3000 }).then(() => true, () => false);
    if (ok) await page.waitForTimeout(350);
    return ok;
  };

  /** The choice is one press on the goal for the match, and the speech is one press in the panel. */
  const declare = async () => {
    if (phone) await click(page.locator('.gt-strip'));
    const goal = page.locator('button.gt-goal--match', { hasText: 'Choose what you want to win by' });
    if (!await goal.count()) { problems.push('turn 7: no goal asks for the choice'); return; }
    await shot('choice-goal');
    await click(goal);
    if (!await page.locator('.amb').count()) { problems.push('one press on the goal did not open the choice'); return; }
    await page.waitForTimeout(700);
    await shot('choice');
    await click(page.locator('.amb__say'));
    const mine = (await saved(page)).game;
    did.ambition = JSON.stringify(mine.ambitions?.[faction]?.id ?? mine.ambition ?? '').replace(/"/g, '');
    await click(page.locator('.dlg__close'));
    await pass();
  };
  /** An emergency session, whenever a countdown offers one that can be paid for. */
  const object = async () => {
    if (!await page.locator('.fin').count()) return;
    const strip = page.locator('.fin__strip[aria-expanded="false"]');
    if (await strip.count()) await click(strip);
    const order = page.locator('.fin__order[aria-disabled="false"]', { hasText: 'Emergency session' });
    if (await click(order)) { did.sessions++; await shot('session'); await pass(); }
    const open_ = page.locator('.fin__strip[aria-expanded="true"]');
    if (await open_.count()) await click(open_);
  };
  const signTreaty = async () => {
    await section('Actions');
    await click(page.locator('.act-tab', { hasText: 'Diplomacy' }));
    const targets = page.locator('.act-panel .zone-picker-btn');
    for (let k = 0; k < await targets.count() && !did.signed; k++) {
      await click(targets.nth(k));
      const order = page.locator('.act-order:enabled', { hasText: 'Propose treaty' });
      if (!await order.count()) continue;
      const before = Object.values((await saved(page)).game.treatyTerms ?? {}).length;
      await click(order);
      await pass();
      const { game } = await saved(page);
      did.signed = Object.values(game.treatyTerms ?? {}).length > before;
      break;
    }
    await closeSheet();
  };
  const renewTreaty = async () => {
    if (phone) {
      await section('More');
      await click(page.locator('.more button', { hasText: 'Economy' }));
    } else await click(page.locator('.cmdbar__btn', { hasText: 'Economy' }));
    await click(page.locator('.eco-tab', { hasText: 'Contracts' }));
    const paper = page.locator('.ct-paper', { hasText: 'Treaty with' });
    if (await paper.count()) {
      did.signed = true;
      const renew = paper.locator('.ct-btn:enabled', { hasText: 'Renew' });
      if (await click(renew)) { did.renewed = true; await shot('renewed'); }
    }
    await click(page.locator('.dlg__close'));
    await pass();
    await closeSheet();
  };

  /** Orders on the map: free ground first, then whatever is offered. One of them is taken back, once in the match. */
  const orders = async turn => {
    const zones = page.locator('.living-map__zones button');
    const total = await zones.count();
    for (let k = 0, given = 0; k < total && given < 2 && !(await isOver(page)); k++) {
      await zones.nth((k * 7 + turn * 3) % total).evaluate(b => { if (b.getAttribute('aria-pressed') !== 'true') b.click(); });
      const all = page.locator('.zone-order:enabled').filter({ hasNotText: 'Plan operation' });
      const claim = all.filter({ hasText: 'Claim' });
      const order = turn < 6 && k < total - 4 ? claim : all;
      if (!await order.count()) continue;
      const before = await saved(page);
      if (!await click(order)) continue;
      await pass();
      if (await isOver(page)) return;
      given++;
      if (!did.undone && await page.locator('.undo').getAttribute('aria-disabled') !== 'true') {
        await click(page.locator('.undo'));
        const same = JSON.stringify(await saved(page)) === JSON.stringify(before);
        did.undone = `turn ${turn}, ${same ? 'the save is as before' : 'THE SAVE DIFFERS'}`;
        if (!same) problems.push(`turn ${turn}: undo did not give back the match`);
        given--;
      }
    }
  };

  await start(page, faction, { guided: false });
  await page.waitForTimeout(1500);
  await pass();

  for (let i = 0; i < 25 && !(await isOver(page)); i++) {
    const turn = await turnOf(page);
    lastTurn = turn;
    await lookForCountdown();
    if (turn === 7) await declare();
    await object();
    if (!did.signed && turn >= 2) await signTreaty();
    if (did.signed && !did.renewed && turn >= 4) await renewTreaty();
    if (await isOver(page)) break;
    await orders(turn);
    if (await isOver(page)) break;
    await closeSheet();
    await lookForCountdown();
    await pressEndTurn(page);
    await page.waitForFunction(() => !document.querySelector('.playback')
      && document.querySelector('.ending, .dlg, .act-card, .act-pact, .cd, .slip'), null, { timeout: 60000 })
      .catch(() => problems.push(`turn ${turn}: nothing followed it`));
    if (await isOver(page)) break;
    const names = [];
    screens.push(await pass(names));
    if (names.length > 3) problems.push(`after turn ${turn}: ${names.join(' | ')}`);
  }
  // The ending opens with its film, and the result is written under it.
  await page.locator('.ending-result h1').waitFor({ state: 'attached', timeout: 40000 }).catch(() => undefined);
  await page.waitForTimeout(3500);
  await shot('ending');

  // A finished match clears the autosave, so the ending on the screen says who won and how.
  const words = async selector => (await page.locator(selector).first().textContent({ timeout: 1000 }).catch(() => '')).replace(/\s+/g, ' ').trim();
  const stamp = await words('.ending-stamp');
  const headline = await words('.ending-result h1');
  if (!headline) problems.push('the match never ended');
  // Before the last turn only a clock can end a match, unless everything has gone up at once.
  const early = lastTurn < 20 && !/nobody|apocalypse|nuclear/i.test(`${stamp} ${headline}`);
  if (early && countdown === null) problems.push(`an early win on turn ${lastTurn} without a countdown`);
  const longest = Math.max(0, ...screens);
  if (longest > 3) problems.push(`${longest} screens after one turn`);
  const share = Math.round(100 * screens.filter(s => s <= 2).length / Math.max(1, screens.length));
  console.log(`${faction} ${width}x${height}`);
  console.log(`countdown: ${countdown === null ? 'none' : `yes, first seen on turn ${countdown}`}`);
  console.log(`ended after turn ${lastTurn}: ${stamp} / ${headline}`);
  console.log(`ambition: ${did.ambition || 'not declared'}; emergency sessions: ${did.sessions}; treaty signed: ${did.signed}, renewed: ${did.renewed}; undo: ${did.undone || 'never offered'}`);
  console.log(`screens after each turn: ${screens.join(' ')}. At most two on ${share}%, longest ${longest}`);
  console.log('problems', problems.length ? problems : 'none');
  await browser.close();
  process.exitCode = problems.length ? 1 : 0;
})();
