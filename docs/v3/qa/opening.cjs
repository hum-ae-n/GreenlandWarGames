// The first minutes of a new player: title, new game, opening scene and the bare map. The walkthrough itself is played by round10-walkthrough.cjs.
// Run: node docs/v3/qa/opening.cjs [width] [height] [folder for screenshots]
const { open, turnOf, clearDialogs, pressEndTurn, saved } = require('./helpers.cjs');

const [width = 1440, height = 900] = process.argv.slice(2, 4).map(Number);
const shots = process.argv[4];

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
    for (const [wait, name] of [[1400, 'ice'], [2500, 'stakes'], [2400, 'rival']]) {
      await page.waitForTimeout(wait);
      if (await page.locator('.intro').count()) await shot(`intro-${name}`);
    }
    await page.locator('.shell').waitFor({ timeout: 20000 });
    const lasted = Date.now() - since;
    check('the opening scene ends by itself within 9 s', lasted < 9000, `${lasted} ms`);
    await page.waitForTimeout(1200);
    check('no window opens before the first order', (await page.locator('.dlg').count()) === 0);
    const { game } = await saved(page);
    check('difficulty and guide reach the match', game.difficulty === 'observer' && game.guided === true, `${game.difficulty}, ${game.guided}`);

    // Walkthrough
    await card.waitFor();
    await page.waitForTimeout(400);
    await shot('guide');
    check('the card leaves the controls free', (await inTheWay()) === '', await inTheWay());
    await card.getByRole('button', { name: 'Skip guide' }).click();
    await page.waitForTimeout(400);
    check('Skip guide ends it', (await page.getByRole('button', { name: 'Skip guide' }).count()) === 0);
    await pressEndTurn(page);
    await page.locator('.playback').waitFor();
    await page.keyboard.press('Escape');
    await clearDialogs(page, problems);
    check('turn 2', (await turnOf(page)) === 2);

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
