// A whole match as a player gets it: normal speed, the slip after quiet turns, the briefing after loud ones.
// Counts the screens between End turn and the next order, and writes down the jokes, the sea routes and the frozen zones it met.
// Run: node docs/v3/qa/round6-play.cjs [faction] [width] [height] [folder for screenshots]      (URL=http://localhost:PORT for another server)
const { TURN_MS, open, start, turnOf, isOver, passCard, pressEndTurn, saved, slipText } = require('./helpers.cjs');

const [faction = 'usa', w = 1440, h = 900, shots] = process.argv.slice(2);
const [width, height] = [Number(w), Number(h)];
const compact = width < 768 || height < 500;

(async () => {
  const { browser, page, problems } = await open({ width, height, speed: 'normal', briefing: 'auto' });
  const screens = [];
  const jokes = [];
  const told = new Set();
  const seen = new Set();
  let n = 0;
  const shot = async (name, once = true) => {
    if (!shots || (once && seen.has(name))) return;
    seen.add(name);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${shots}/${width}-${faction}-${String(++n).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 70 });
  };
  const joke = async selector => {
    const text = await page.locator(selector).first().innerText({ timeout: 300 }).catch(() => '');
    const line = text.replace(/^Meanwhile\s*/, '').trim();
    if (!line) return;
    if (jokes.includes(line)) problems.push(`a joke is told twice: ${line}`);
    jokes.push(line);
  };
  /** Passes everything that asks for the player. Returns how many screens it took. */
  const pass = async () => {
    let count = 0;
    for (let i = 0; i < 25 && !(await isOver(page)); i++) {
      if (await passCard(page)) continue;
      const windows = await page.locator('.dlg').count();
      if (windows === 0) break;
      if (windows > 1) problems.push(`${windows} dialogs at once`);
      const dialog = page.locator('.dlg__body').first();
      const label = await dialog.getAttribute('aria-label').catch(() => '');
      const text = await dialog.innerText().catch(() => '');
      // Numbers count up while a page stands, so its name tells it apart, not all of its text.
      const name = `${await turnOf(page).catch(() => 0)} ${label} ${await dialog.locator('h2').first().innerText().catch(() => '')}`;
      const isNew = !told.has(name);
      if (isNew) { told.add(name); count++; }
      if (/opens for good/.test(text)) await shot('route-briefing');
      await shot((label || 'dialog').replace(/\W+/g, '-'));
      if (isNew && /briefing/i.test(label ?? '')) await joke('.briefing__voice');
      await page.waitForTimeout(TURN_MS);
      for (const pick of [dialog.locator('.briefing__continue'), dialog.locator('.crisis-choice-calm'), dialog.locator('button:is(.crisis-primary, .crisis-confirm):enabled'),
        dialog.locator('label.crisis-choice'), dialog.locator('.battle-continue'), dialog.locator('.gp-finale .ui-btn'), dialog.locator('.leader .ui-btn'),
        dialog.getByRole('button', { name: /^(Continue|Skip|Keep playing)$/ }), dialog.locator('.dlg__close')])
        if (await pick.count()) { await pick.first().click({ timeout: 3000 }).catch(() => undefined); break; }
      await page.waitForTimeout(250);
    }
    return count;
  };

  await start(page, faction, { guided: false });
  await page.waitForTimeout(1500);
  await pass();
  const year = await page.locator('.topbar__date').innerText();
  if (!/2027/.test(year)) problems.push(`the match opens in ${year}`);
  await shot('first-turn');

  for (let i = 0; i < 25 && !(await isOver(page)); i++) {
    const turn = await turnOf(page);
    const zones = page.locator('.living-map__zones button');
    const total = await zones.count();
    for (let k = 0, given = 0; k < total && given < 2 && !(await isOver(page)); k++) {
      await zones.nth((k * 7 + turn * 3) % total).evaluate(b => { if (b.getAttribute('aria-pressed') !== 'true') b.click(); });
      if (await page.locator('.zone-ice.is-shut').count()) await shot('frozen-zone');
      const order = page.locator('.zone-order:enabled').filter({ hasNotText: 'Plan operation' });
      if (!(await order.count())) continue;
      await order.first().click({ timeout: 3000 }).catch(e => problems.push(`turn ${turn}: ${e.message.split('\n')[0]}`));
      given++;
      await page.waitForTimeout(350);
      await pass();
    }
    if (await isOver(page)) break;
    await pressEndTurn(page);
    await page.waitForFunction(() => !document.querySelector('.playback')
      && document.querySelector('.ending, .dlg, .act-pact, .cd, .slip'), null, { timeout: 60000 })
      .catch(() => problems.push(`turn ${turn}: nothing followed it`));
    if (await isOver(page)) break;
    screens.push(await pass());
    if (await isOver(page)) break;
    await page.waitForTimeout(400);
    const slip = await slipText(page);
    if (slip) { await shot('slip'); if (await page.locator('.slip__result').count()) await shot('slip-with-answer'); await joke('.slip .voice'); }
    if (compact && turn === 9) await shot('board-late');
    if (!compact && turn === 14) await shot('board-late');
    const { game } = await saved(page);
    Object.entries(game.routesOpened ?? {}).forEach(([id, on]) => {
      if (!seen.has(`route ${id}`)) { seen.add(`route ${id}`); console.log(`turn ${on}: the route ${id} opened`); }
    });
  }
  await page.waitForTimeout(3500);
  await shot('ending');
  const share = Math.round(100 * screens.filter(s => s <= 2).length / screens.length);
  console.log(`${faction} ${width}x${height}: ${(await page.locator('.ending').innerText().catch(() => 'NO ENDING')).replace(/\s+/g, ' ').slice(0, 160)}`);
  console.log(`screens after each turn: ${screens.join(' ')}. At most two on ${share}%, longest ${Math.max(...screens)}`);
  console.log(`${jokes.length} jokes:\n${jokes.map(j => `  ${j}`).join('\n')}`);
  console.log('problems', problems.length ? problems : 'none');
  await browser.close();
  process.exitCode = problems.length ? 1 : 0;
})();
