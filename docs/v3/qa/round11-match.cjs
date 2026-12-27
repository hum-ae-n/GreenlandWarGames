// Something to spend it on: a whole match by the line, scenes and note included, in which every treasury that can pay builds a landmark.
// It looks for: the landmark card from turn 4 and not before, its scene once and no second time, no more than three
// windows after a turn, a reload after a quiet turn, the picture mode of Settings in the middle of the match, the last two evenings,
// and lines too wide for the screen. Fails with the findings and exit code 1.
// Run: URL=http://localhost:4173 node docs/v3/qa/round11-match.cjs [usa|russia|china|eu] [width] [height] [folder for pictures]
const { TURN_MS, open, start, turnOf, isOver, pressEndTurn, resume, saved } = require('./helpers.cjs');

const [faction = 'usa', w = '412', h = '915', folder] = process.argv.slice(2);
const width = Number(w);
const height = Number(h);
const PICTURES_ON = { 8: ['Safe', 'memory'], 11: ['Fast', 'card'], 13: ['Automatic', 'auto'] };

(async () => {
  const { browser, page, problems } = await open({ width, height, instant: false, speed: 'fast', briefing: 'auto', scenes: 'on' });
  const found = [];
  let n = 0;
  const shot = async name => { if (folder) await page.screenshot({ path: `${folder}/${faction}-${width}-${String(++n).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 72 }); };
  const compact = await page.evaluate(() => innerWidth < 768 || innerHeight < 501);

  /** Passes everything that is open and says what it was. */
  const clear = async () => {
    const seen = [];
    let last = '';
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(TURN_MS);
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) found.push('the page is too wide');
      const film = page.locator('.cutscene, .act-pact, .cd').first();
      if (await film.count()) {
        const what = await film.evaluate(e => `scene ${e.className.replace('cutscene ', '')}`);
        if (what !== last) { seen.push(what); last = what; await page.waitForTimeout(900); await shot(what.replace(/\W+/g, '-')); }
        await page.keyboard.press('Enter');
        continue;
      }
      const dialog = page.locator('.dlg__body').first();
      if (!await dialog.count()) {
        // The next window is fetched a moment after the last one.
        await page.waitForTimeout(500);
        if (await page.locator('.dlg, .cutscene, .act-pact, .cd').count()) continue;
        return seen;
      }
      const label = `${await dialog.getAttribute('aria-label').catch(() => '')}`;
      if (label !== last) { seen.push(label); last = label; }
      if (await page.locator('.dlg').count() > 1) found.push('two windows at once');
      const pick = ['.briefing__continue', 'button:is(.crisis-primary, .crisis-confirm):enabled', 'label.crisis-choice', '.battle-continue', '.gp-finale .ui-btn', '.leader .ui-btn', '.crisis-choice-calm', 'button:has-text("Continue")', '.dlg__close'];
      for (const css of pick) {
        const button = dialog.locator(css);
        if (!await button.count()) continue;
        await button.first().click({ timeout: 3000 }).catch(() => undefined);
        if (css === 'label.crisis-choice') {
          await page.waitForTimeout(TURN_MS);
          if (await dialog.locator('.crisis-choice:has(input:checked)').count() !== 1) found.push('no answer looks chosen');
          await shot('crisis');
        }
        break;
      }
    }
    found.push('a window could not be closed');
    return seen;
  };

  const toActions = async open => {
    if (compact) {
      const up = await page.locator('.shell__sheet').count() > 0;
      if (up !== open) await page.locator('.tabbar').getByRole('button', { name: 'Actions', exact: true }).click();
    } else await page.getByRole('tab', { name: 'Actions' }).click();
    await page.waitForTimeout(350);
  };

  const pictures = async (label, mode) => {
    if (compact) { await page.locator('.tabbar').getByRole('button', { name: 'More', exact: true }).click(); await page.waitForTimeout(300); }
    await page.getByRole('button', { name: /^Settings/ }).first().click();
    await page.locator('.dlg label:has(input[name="set-pictures"])', { hasText: label }).click();
    await page.waitForTimeout(200);
    if (label === 'Safe') { await page.locator('.set-now').scrollIntoViewIfNeeded(); await shot('pictures'); }
    const again = page.locator('.set-reload');
    if (!await again.count()) return found.push(`Pictures ${label}: no button to reload`);
    const { turn } = (await saved(page)).game;
    await Promise.all([page.waitForNavigation(), again.click()]);
    await resume(page, { reload: false });
    await clear();
    const now = await saved(page);
    if (now.game.turn !== turn) found.push('the match was not where it had been');
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('arctic_dominion_settings')).pictures);
    if (kept !== mode) found.push(`Pictures ${label}: the setting is ${kept}`);
    await shot(`map-${mode}`);
    console.log(`  pictures ${label}`);
  };

  await start(page, faction, { guided: false });
  await clear();
  const built = [];
  let why = '';
  const scenes = [];
  const windows = [];
  let reloaded = false;
  for (let guard = 0; guard < 24 && !await isOver(page); guard++) {
    const turn = await turnOf(page);
    if (PICTURES_ON[turn]) { await pictures(...PICTURES_ON[turn]); delete PICTURES_ON[turn]; }
    // A goal is chosen as soon as it is offered.
    const choose = page.getByRole('button', { name: 'Choose', exact: true }).first();
    if (await choose.count()) {
      await choose.click();
      await page.locator('.amb__card').first().click();
      await shot('goal');
      await page.getByRole('button', { name: 'Declare it', exact: true }).click();
      await clear();
    }
    if (turn === 3 || turn >= 4) {
      await toActions(true);
      const card = page.locator('.lm');
      if (turn < 4 && await card.count()) found.push(`landmarks are named on turn ${turn}`);
      if (turn >= 4) {
        await card.waitFor({ timeout: 4000 }).catch(() => found.push(`turn ${turn}: no landmark card`));
        const button = card.locator('.lm__build');
        if (await button.count()) {
          const name = await card.locator('h3').innerText();
          if (!built.length) { await card.scrollIntoViewIfNeeded(); await shot('landmark-card'); }
          await button.click();
          await page.waitForTimeout(900);
          const { game } = await saved(page);
          if (!(game.landmarks ?? []).some(l => l.by === faction && l.turn === turn)) found.push(`turn ${turn}: the landmark does not stand`);
          const seen = await clear();
          scenes.push(...seen.filter(s => s.includes('landmark')));
          if (!built.length) await shot('after-landmark');
          built.push(`${turn}: ${name}`);
        } else if (await card.count()) {
          why = await card.locator('.lm__why').innerText({ timeout: 1000 }).catch(() => '');
          if (!why) found.push(`turn ${turn}: no button and no reason why`);
        }
      }
      if (compact && await page.locator('.shell__sheet').count()) await toActions(false);
    }
    for (let i = 0; i < 4 && !await isOver(page); i++) {
      const order = page.locator('.gt-go:not(.is-waiting), .gt-next:not(.is-waiting) .gt-next__btn').filter({ hasText: /Do it|Claim|Build/ }).first();
      if (!await order.isVisible().catch(() => false)) break;
      await order.click({ timeout: 2000 }).catch(() => undefined);
      await clear();
    }
    if (await isOver(page)) break;
    if (turn >= 19) {
      const night = await page.locator('.gt-night, .gt-tonight').first().innerText().catch(() => null);
      if (!night) found.push(`turn ${turn}: not a word about tonight`);
      console.log(`  turn ${turn}, tonight: ${night?.replace(/\s+/g, ' ')}`);
      await shot(`tonight-${turn}`);
    }
    await pressEndTurn(page);
    await page.waitForFunction(t => document.querySelector('.ending, .dlg, .cutscene, .act-pact, .cd') || (!document.querySelector('.playback') && !document.querySelector('.topbar__date')?.textContent.includes(`Turn ${t} `)), turn, { timeout: 45000 })
      .catch(() => found.push(`turn ${turn} did not end`));
    const seen = await clear();
    if (await isOver(page)) break;
    windows.push(seen.length);
    if (seen.length > 3) found.push(`turn ${turn}: ${seen.length} windows: ${seen.join(', ')}`);
    if (!seen.length && !reloaded && await page.locator('.slip').count()) {
      reloaded = true;
      await shot('note');
      await resume(page);
      await page.waitForTimeout(1200);
      if (await page.locator('.dlg').count()) found.push(`a reload after the quiet turn ${turn} opens a window`);
      if (!await page.locator('.slip').count()) found.push(`a reload after the quiet turn ${turn} has lost the note`);
      console.log(`  turn ${turn} was quiet and stays so after a reload`);
    }
    const strip = await page.locator('.gt-strip, .gt-lead').first().innerText({ timeout: 500 }).catch(() => '');
    console.log(`turn ${String(turn).padStart(2)}  ${seen.join(', ') || 'quiet'}  |  ${strip.replace(/\s+/g, ' ').slice(0, 110)}`);
  }
  if (!await isOver(page)) found.push('no ending');
  await page.waitForTimeout(600);
  await shot('ending');
  if (scenes.length > 1) found.push(`the scene of the landmark came ${scenes.length} times`);
  if (built.length && !scenes.length) found.push('the first landmark had no scene');
  console.log(`built ${built.join('; ') || `nothing: ${why}`}`);
  console.log(`at most two windows on ${Math.round(100 * windows.filter(k => k <= 2).length / windows.length)}% of ${windows.length} turns; ending ${await page.locator('.ending').getAttribute('data-type').catch(() => '-')}`);
  const all = [...new Set([...found, ...problems])];
  console.log(all.length ? `FOUND\n${all.join('\n')}` : 'nothing wrong');
  process.exitCode = all.length ? 1 : 0;
  await browser.close();
})();
