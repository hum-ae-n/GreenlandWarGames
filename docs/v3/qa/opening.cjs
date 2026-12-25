// The first minutes of a new player: title, new game, intro, greeting and the guided start.
// Run: node docs/v3/qa/opening.cjs [width] [height] [folder for screenshots]
const { open, turnOf, clearDialogs, pressEndTurn, saved } = require('./helpers.cjs');

const [width = 1440, height = 900] = process.argv.slice(2, 4).map(Number);
const shots = process.argv[4];
const touch = width < 768 || height < 500;

(async () => {
  const { browser, page, problems, requests } = await open({ width, height, instant: false, firstVisit: true });
  const results = [];
  let n = 0;
  const shot = async name => {
    if (shots) await page.screenshot({ path: `${shots}/${width}-open-${String(++n).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 75 });
  };
  const check = (what, ok, extra = '') => {
    results.push(`${ok ? 'ok  ' : 'FAIL'} ${what}${extra === '' ? '' : ` (${extra})`}`);
    if (!ok) problems.push(`${what} ${extra}`);
  };
  const card = page.locator('.guide__card.is-ready');
  const step = () => card.getAttribute('aria-label', { timeout: 8000 }).catch(() => null);
  /** What the guide's card or ring covers although it should not. */
  const inTheWay = () => page.evaluate(() => {
    const box = document.querySelector('.guide__card')?.getBoundingClientRect();
    if (!box) return 'no card';
    const bad = [];
    if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) bad.push('card off screen');
    const end = document.querySelector('.endturn__btn')?.getBoundingClientRect();
    if (end && box.left < end.right && box.right > end.left && box.top < end.bottom && box.bottom > end.top) bad.push('covers End turn');
    return bad.join(', ');
  });

  try {
    // Title
    check('the title comes without the rules', !requests.some(url => /\/(Game|store)-/.test(url)));
    await page.waitForTimeout(1600);
    await shot('title');
    check('no Continue without a saved match', (await page.locator('.title-item--continue').count()) === 0);
    for (const [name, label] of [['How to play', 'How to play'], ['Settings', 'Settings'], ['Saved games', 'Saved games']]) {
      await page.locator('.title-item', { hasText: name }).click();
      await page.locator(`.dlg__body[aria-label="${label}"]`).waitFor();
      await page.waitForTimeout(250);
      await page.keyboard.press('Escape');
      await page.locator('.dlg').waitFor({ state: 'detached' });
      check(`${name} opens and closes on the title`, (await page.locator('.title-menu').count()) === 1);
    }

    // New game
    await page.locator('.title-item--main').first().click();
    await page.locator('.pick-start').first().waitFor();
    await page.waitForTimeout(600);
    await shot('new-game');
    check('the guide is ticked on a first visit', await page.locator('.pick-guide input').isChecked());
    await page.locator('.pick-levels label', { hasText: 'Observer' }).click();
    check('there are three levels', (await page.locator('.pick-levels label').count()) === 3);
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check('nothing scrolls sideways', scroll <= 0, scroll);
    await page.locator('.pick-start').first().click();

    // Intro
    await page.locator('.intro').waitFor();
    const since = Date.now();
    for (const [wait, name] of [[2200, 'ice'], [5200, 'rivals'], [6200, 'stakes']]) {
      await page.waitForTimeout(wait);
      if (await page.locator('.intro').count()) await shot(`intro-${name}`);
    }
    await page.locator('.shell').waitFor({ timeout: 20000 });
    check('the intro ends by itself', true, `${Date.now() - since} ms`);
    await page.locator('.leader').waitFor();
    check('a leader greets, and nothing else opens', (await page.locator('.dlg').count()) === 1);
    await page.waitForTimeout(900);
    await shot('greeting');
    const { game } = await saved(page);
    check('difficulty and guide reach the match', game.difficulty === 'observer' && game.guided === true, `${game.difficulty}, ${game.guided}`);
    await clearDialogs(page, problems);

    // Guide
    check('How to play stays closed in a guided match', (await page.locator('.dlg').count()) === 0);
    await card.waitFor();
    await page.waitForTimeout(400);
    await shot('guide-claim');
    check('step 1 is on show', /step 1 /.test(await step()), await step());
    await card.getByRole('button', { name: 'Take me there' }).click();
    await page.locator('.zone-bar').waitFor();
    await page.locator('.guide__card h3', { hasText: 'Now choose Claim' }).waitFor({ timeout: 8000 });
    await page.waitForTimeout(700);
    await shot('guide-claim-order');
    check('the card leaves the controls free', (await inTheWay()) === '', await inTheWay());
    await page.locator('.zone-order:enabled', { hasText: 'Claim' }).click();
    await page.locator('.guide__card h3', { hasText: 'End the turn' }).waitFor({ timeout: 8000 });
    await page.waitForTimeout(500);
    await shot('guide-end-turn');
    check('End turn stays free', (await inTheWay()) === '', await inTheWay());
    await pressEndTurn(page);
    await page.locator('.playback').waitFor();
    check('the guide steps aside for the film', (await page.locator('.guide__card').count()) === 0);
    await page.keyboard.press('Escape');
    await clearDialogs(page, problems);
    await page.locator('.guide__card h3', { hasText: 'What a rival did' }).waitFor({ timeout: 8000 });
    await page.waitForTimeout(500);
    await shot('guide-rival');
    await page.locator('.guide__card').getByRole('button', { name: /Take me there|Got it/ }).first().click();
    await page.locator('.guide__card h3', { hasText: 'Your turn again' }).waitFor({ timeout: 8000 });
    await pressEndTurn(page);
    await page.locator('.playback').waitFor();
    await page.keyboard.press('Escape');
    // The guided start brings a mild crisis at the end of turn 2.
    await page.locator('.briefing__continue').waitFor();
    await page.waitForTimeout(1300);
    await page.locator('.briefing__continue').click();
    await page.locator('.crisis-choice').first().waitFor({ timeout: 8000 });
    await page.waitForTimeout(500);
    await shot('crisis');
    const later = page.locator('.crisis-later:enabled');
    check('the crisis can be put off', (await later.count()) === 1);
    if (await later.count()) {
      await later.click();
      // "Not yet" has no page of its own: the slip over the map says what it cost.
      await page.locator('.dlg').waitFor({ state: 'detached', timeout: 4000 });
      check('a crisis that was put off stays closed this turn', (await page.locator('.dlg').count()) === 0);
      await page.locator('.guide__card h3', { hasText: 'still open' }).waitFor({ timeout: 8000 });
      await page.waitForTimeout(400);
      await shot('crisis-later');
      await page.locator('.guide__card').getByRole('button', { name: 'Show me' }).click();
      await page.locator('.crisis-choice').first().waitFor({ timeout: 4000 });
      check('and can be answered after all', true);
    }
    await clearDialogs(page, problems);
    await page.locator('.guide__card h3', { hasText: 'Choose a goal' }).waitFor({ timeout: 8000 });
    await page.waitForTimeout(400);
    await shot('guide-goal');
    await page.locator('.guide__card').getByRole('button', { name: /Show me|Got it/ }).first().click();
    if (touch) await page.locator('.gt-strip').first().click().catch(() => undefined);
    check('turn 3', (await turnOf(page)) === 3);

    // Leaving, and coming back
    await page.reload();
    await page.locator('.title-item--continue').waitFor();
    await page.waitForTimeout(1200);
    await shot('title-continue');
    await page.locator('.title-item--continue').click();
    await page.locator('.shell').waitFor();
    check('Continue opens the match without an intro', (await page.locator('.intro').count()) === 0);
    await clearDialogs(page, problems);

    // A second match: short intro, and any key ends it
    await page.reload();
    await page.locator('.title-item--main').last().click();
    await page.locator('.pick-start').first().waitFor();
    await page.locator('.pick-guide input').uncheck();
    await page.locator('.pick-start').nth(3).click();
    await page.locator('.intro').waitFor();
    await page.waitForTimeout(700);
    await page.keyboard.press('Space');
    await page.locator('.shell').waitFor({ timeout: 4000 });
    check('a key skips the intro', true);
    await clearDialogs(page, problems);
    check('no guide when it was not wanted', (await page.locator('.guide__card').count()) === 0);
  } catch (error) {
    check('ran to the end', false, error.message.split('\n')[0]);
    await shot('fail');
  }
  console.log(results.join('\n'));
  console.log('problems', problems.length ? problems : 'none');
  await browser.close();
  process.exit(problems.length ? 1 : 0);
})();
