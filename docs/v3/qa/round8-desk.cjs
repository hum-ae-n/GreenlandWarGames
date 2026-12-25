// The bookmaker over whole matches of weak play: after every turn the player's odds stand in the briefing and on the slip, where they can be read
// without scrolling, no remark comes twice, and whoever is losing is told, once or twice, by the end of turn 12.
// Run: node docs/v3/qa/round8-desk.cjs [faction|all] [width height|all] [auto|full] [folder for screenshots]      (URL=http://localhost:PORT)
const { open, start, turnOf, isOver, passCard, pressEndTurn, saved, selectZone, clearDialogs } = require('./helpers.cjs');

const SIZES = [[1440, 900], [1366, 768], [390, 844], [844, 390]];
const [who = 'all', w = 'all', h, mode, shots] = process.argv.slice(2);
const powers = who === 'all' ? ['usa', 'russia', 'china', 'eu'] : who.split(',');
const sizes = w === 'all' ? SIZES : [[Number(w), Number(h)]];
const modes = mode && mode !== 'both' ? [mode] : ['auto', 'full'];
let failed = 0;

/** Runs in the page: what the line says, and whether it can be read where it stands. */
const read = () => {
  const line = document.querySelector('.odds-line');
  if (!line) return null;
  const box = line.getBoundingClientRect();
  const frame = line.closest('.slip__body, .briefing__body, .briefing__foot').getBoundingClientRect();
  const page = document.querySelector('.briefing');
  const body = page?.querySelector('.briefing__body');
  const last = page && innerWidth >= 1100 ? [...page.querySelectorAll('.powers li, .third__headline')].map(e => e.getBoundingClientRect().bottom) : [];
  return {
    where: page ? 'briefing' : 'slip',
    price: line.querySelector('.odds-line__price').textContent.trim(),
    remark: line.querySelector('.odds-line__remark')?.firstChild.textContent.trim() ?? '',
    warning: line.querySelector('.odds-line__warning p')?.textContent.trim() ?? '',
    below: Math.round(Math.max(0, line.querySelector('.odds-line__price').getBoundingClientRect().bottom - frame.bottom)),
    cut: line.scrollWidth > line.clientWidth + 1 || box.right > innerWidth,
    powersBelow: body ? Math.round(Math.max(0, ...last.map(b => b - body.getBoundingClientRect().bottom))) : 0,
    answer: !!document.querySelector('.slip__result'),
    foot: Math.round(page?.querySelector('.briefing__foot').getBoundingClientRect().height ?? 0),
  };
};

const play = async (faction, width, height, briefing) => {
  const { browser, page, problems } = await open({ width, height, briefing });
  const said = [];
  const warned = [];
  const lines = [];
  let foot = 0;
  await start(page, faction, { guided: false, difficulty: 'Diplomat' });
  await page.waitForTimeout(800);
  await clearDialogs(page, problems);
  for (let i = 0; i < 24 && !(await isOver(page)); i++) {
    const turn = await turnOf(page);
    // Claims what it can in the first turns, and then looks out of the window.
    if (turn <= 3) for (const name of (await page.locator('.living-map__zones button').allInnerTexts()).slice(0, 26)) {
      await selectZone(page, name.split('\n')[0]).catch(() => undefined);
      const claim = page.locator('.zone-order:enabled', { hasText: 'Claim' });
      if (await claim.count()) { await claim.first().click().catch(() => undefined); await page.waitForTimeout(150); break; }
    }
    await page.keyboard.press('Escape');
    await pressEndTurn(page);
    await page.waitForFunction(() => !document.querySelector('.playback') && document.querySelector('.ending, .dlg, .act-card, .act-pact, .cd, .slip'), null, { timeout: 60000 })
      .catch(() => problems.push(`turn ${turn}: nothing followed it`));
    if (await isOver(page)) break;
    while (await passCard(page)) await page.waitForTimeout(200);
    await page.waitForTimeout(500);
    let row = null;
    for (let k = 0; k < 14 && !row; k++) {
      row = await page.evaluate(read);
      if (row) break;
      if (await passCard(page)) continue;
      for (const next of ['.crisis-choice-calm', 'button.crisis-primary:enabled', 'label.crisis-choice', '.leader .ui-btn', '.battle-continue', '.gp-finale .ui-btn', '.dlg__close']) {
        if (!await page.locator(next).count()) continue;
        await page.locator(next).first().click({ timeout: 2000 }).catch(() => undefined);
        break;
      }
      await page.waitForTimeout(350);
    }
    if (!row) problems.push(`turn ${turn}: no odds anywhere`);
    else {
      lines.push(`${turn} ${row.where} ${row.price} | ${row.warning || row.remark}`);
      if (row.cut) problems.push(`turn ${turn}: the line is cut`);
      // After an answer the slip begins with what it brought, and its button leads to the rest.
      if (row.below > 1 && !row.answer) problems.push(`turn ${turn}: the odds lie ${row.below} px below the edge of the ${row.where}`);
      if (row.powersBelow > 1) problems.push(`turn ${turn}: a power or the headline lies ${row.powersBelow} px below the edge`);
      if (row.remark && said.includes(row.remark)) problems.push(`turn ${turn}: said before: ${row.remark}`);
      if (row.remark) said.push(row.remark);
      if (row.warning) warned.push(turn);
      foot = Math.max(foot, row.foot);
      if (shots && (turn <= 3 || turn % 4 === 0 || row.warning)) await page.screenshot({ path: `${shots}/${width}-${faction}-${briefing}-${String(turn).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 75 });
    }
    await clearDialogs(page, problems);
  }
  if (await isOver(page)) {
    const { game } = await saved(page).catch(() => null) ?? { game: null };
    if (game?.outcome?.result === 'defeat' && game.outcome.turn > 12 && (warned.length < 1 || warned[0] > 12)) problems.push(`lost, and was told on turn ${warned[0] ?? 'never'}`);
  } else problems.push('the match did not end');
  if (warned.length > 2) problems.push(`warned ${warned.length} times`);
  if (problems.length) failed++;
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${faction} ${width}x${height} ${briefing}: ${lines.length} turns, ${said.length} remarks, warned after ${warned.join(' and ') || 'none'}, foot ${foot} px at most`);
  problems.slice(0, 8).forEach(p => console.log(`       ${p}`));
  if (process.env.LINES) lines.forEach(l => console.log(`       ${l}`));
  await browser.close();
};

(async () => {
  for (const [width, height] of sizes) for (const power of powers) for (const m of modes) await play(power, width, height, m);
  console.log(failed ? `${failed} failed` : 'all clean');
  process.exit(failed ? 1 : 0);
})();
