// The choice of a goal cannot be missed: a match on an upright phone in which nobody chooses until turn 12. On every turn from the
// one on which the choice opens it is offered, with one button called Choose and no other order beside it. Then it is chosen.
// The words in view are counted in every window on the way.
// Usage: URL=http://localhost:4205 node docs/v3/qa/round10-goal.cjs [usa|russia|china|eu] [width] [height] [folder for pictures]
const { open, start, turnOf, isOver, pressEndTurn, saved } = require('./helpers.cjs');

const faction = process.argv[2] || 'usa';
const width = Number(process.argv[3] || 412);
const height = Number(process.argv[4] || 915);
const folder = process.argv[5];
const CHOOSE_ON = 12;
const OPENS_ON = 7;
/** In the first three turns, and after them. */
const LIMITS = { early: 30, later: 45 };

/** Words with a letter in them that can be seen in this element. */
const wordsIn = selector => {
  const root = document.querySelector(selector);
  if (!root) return 0;
  let n = 0;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(walk.currentNode);
    const box = range.getBoundingClientRect();
    const own = walk.currentNode.parentElement.getBoundingClientRect();
    if (box.width < 3 || own.width < 3 || own.height < 3 || box.top >= innerHeight || box.bottom <= 0) continue;
    n += walk.currentNode.textContent.split(/\s+/).filter(w => /\p{L}/u.test(w)).length;
  }
  return n;
};

/** Everything that is cut, too small or wider than the screen in what is open now. */
const faults = selector => {
  const out = [];
  const root = document.querySelector(selector);
  if (!root) return out;
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways');
  for (const b of root.querySelectorAll('button, summary')) {
    const box = b.getBoundingClientRect();
    if (box.width === 0) continue;
    const name = b.getAttribute('aria-label') || b.textContent.trim();
    if (box.left < -1 || box.right > innerWidth + 1) out.push(`"${name}" leaves the screen`);
    if (box.height < 39.5 || box.width < 39.5) out.push(`"${name}" is ${Math.round(box.width)}x${Math.round(box.height)}`);
  }
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const own = walk.currentNode.parentElement;
    const box = own.getBoundingClientRect();
    if (walk.currentNode.textContent.trim() && box.width > 3 && box.height > 3 && parseFloat(getComputedStyle(own).fontSize) < 11 && !own.closest('svg, .act-block'))
      out.push(`type of ${getComputedStyle(own).fontSize}: "${walk.currentNode.textContent.trim().slice(0, 30)}"`);
  }
  return out;
};

(async () => {
  const { browser, page, problems } = await open({ width, height, briefing: 'full' });
  const found = [];
  const shot = async name => { if (folder) await page.screenshot({ path: `${folder}/goal-${faction}-${width}-${name}.jpg`, type: 'jpeg', quality: 72, scale: 'css' }); };
  const measured = {};

  /** Goes through whatever is open, one window at a time, and counts before it presses anything. */
  const clear = async () => {
    for (let i = 0; i < 25; i++) {
      await page.waitForTimeout(350);
      const film = page.getByRole('button', { name: /^Skip( |$)/ });
      if (await film.count()) { await film.first().click({ timeout: 2000 }).catch(() => undefined); continue; }
      if (await page.locator('.act-pact, .cd').count()) { await page.keyboard.press('Enter'); continue; }
      const dialog = page.locator('.dlg__body').first();
      if (!await dialog.count()) return;
      const kind = await dialog.getAttribute('aria-label').catch(() => null);
      if (!kind) continue;
      await page.waitForTimeout(900);
      const turn = await turnOf(page).catch(() => 0);
      // An answer that is chosen shows its sentence. By then the player has read the front and acted.
      const acted = await dialog.locator('input:checked').count() > 0;
      const words = acted ? 0 : await page.evaluate(wordsIn, '.dlg__body');
      // The briefing that opens turn 4 is the one about turn 3.
      const limit = turn <= (kind === 'Turn briefing' ? 4 : 3) ? LIMITS.early : LIMITS.later;
      if (!measured[kind] || words > measured[kind].words) { measured[kind] = { words, turn }; await shot(kind.toLowerCase().replace(/\W+/g, '-')); }
      if (words > limit) found.push(`turn ${turn}: ${words} words in "${kind}"`);
      (await page.evaluate(faults, '.dlg__body')).forEach(f => found.push(`turn ${turn}, ${kind}: ${f}`));
      const picks = [
        '.briefing__continue', '.crisis-choice-calm', 'button:is(.crisis-primary, .crisis-confirm):enabled', 'label.crisis-choice', '.battle-continue', '.gp-finale .ui-btn', '.leader .ui-btn--primary', 'button:has-text("Continue")', '.dlg__close',
      ].map(s => dialog.locator(s));
      for (const pick of picks) if (await pick.count()) { await pick.first().click({ timeout: 3000 }).catch(() => undefined); break; }
    }
    problems.push('a window could not be closed');
  };

  await start(page, faction, { guided: false });
  let offered = 0;
  let turn = 1;
  while (turn <= CHOOSE_ON) {
    await clear();
    if (await isOver(page)) break;
    turn = await turnOf(page);
    if (turn > 1) await page.locator('.gt-paid').first().waitFor({ state: 'detached', timeout: 7000 }).catch(() => undefined);
    const buttons = page.getByRole('button', { name: 'Choose', exact: true });
    const n = await buttons.count();
    const strip = await page.locator('.gt-strip').innerText().catch(() => '');
    const words = await page.evaluate(wordsIn, '.gt-strip');
    if (words > 8) found.push(`turn ${turn}: ${words} words on the closed line: ${strip}`);
    if (turn < OPENS_ON && n > 0) found.push(`turn ${turn}: the choice is offered too early`);
    if (turn >= OPENS_ON) {
      const inView = n === 1 && await buttons.first().evaluate(b => {
        const r = b.getBoundingClientRect();
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!at && b.contains(at) && r.width >= 40 && r.height >= 40;
      });
      if (!inView) found.push(`turn ${turn}: ${n} buttons called Choose, or it cannot be pressed`);
      else offered++;
      if (await page.locator('.gt-go, .gt--compact .gt-next__btn').count()) found.push(`turn ${turn}: another order stands beside the choice`);
      (await page.evaluate(faults, '.gt')).forEach(f => found.push(`turn ${turn}, goals: ${f}`));
      if (turn === OPENS_ON) await shot('offered');
    }
    console.log(`turn ${String(turn).padStart(2)}  ${n ? 'Choose' : '      '}  ${strip.replace(/\s*\n+\s*/g, ' | ')}`);
    if (turn === CHOOSE_ON) break;
    await pressEndTurn(page);
    await page.waitForFunction(t => document.querySelector('.ending') || document.querySelector('.dlg') || !document.querySelector('.topbar__date')?.textContent.includes(`Turn ${t} `), turn, { timeout: 45000 })
      .catch(() => problems.push(`turn ${turn} did not end`));
  }

  if (!await isOver(page)) {
    await page.getByRole('button', { name: 'Choose', exact: true }).first().click();
    await page.locator('.amb__card').first().waitFor();
    await page.waitForTimeout(900);
    const words = await page.evaluate(wordsIn, '.amb');
    measured['Your ambition'] = { words, turn };
    if (words > LIMITS.later) found.push(`${words} words where the goal is chosen`);
    (await page.evaluate(faults, '.amb')).forEach(f => found.push(`the choice: ${f}`));
    await shot('choice');
    await page.locator('.amb__card').first().click();
    await page.getByRole('button', { name: 'Declare it', exact: true }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click({ timeout: 4000 }).catch(() => undefined);
    await clear();
    await page.waitForTimeout(500);
    if (!(await saved(page)).game.ambitions?.[faction]) found.push('nothing was declared');
    if (await page.getByRole('button', { name: 'Choose', exact: true }).count()) found.push('the choice is still offered after it was made');
    console.log('chosen     ', (await page.locator('.gt-strip').innerText()).replace(/\s*\n+\s*/g, ' | '));
    await shot('chosen');
  }

  console.log(`\nOffered on ${offered} turns. Most words in view:`);
  Object.entries(measured).forEach(([kind, { words, turn: t }]) => console.log(`  ${kind.padEnd(28)} ${String(words).padStart(3)}  (turn ${t})`));
  if (offered < CHOOSE_ON - OPENS_ON + 1) found.push(`the choice was offered on ${offered} of ${CHOOSE_ON - OPENS_ON + 1} turns`);
  const all = [...new Set([...problems, ...found])];
  console.log(all.length === 0 ? '\nNothing wrong.' : `\nProblems:\n- ${all.join('\n- ')}`);
  await browser.close();
  process.exitCode = all.length > 0 ? 1 : 0;
})();
