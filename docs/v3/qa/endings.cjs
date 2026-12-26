// Plays from the last turn into the ending, then the film, replay, share picture, career, daily, modifiers and ladder.
// Run: node docs/v3/qa/endings.cjs [width] [height] [folder for screenshots]
const { open, start, turnOf, clearDialogs, pressEndTurn, saved, resume } = require('./helpers.cjs');

const [width = 1366, height = 768] = process.argv.slice(2, 4).map(Number);
const shots = process.argv[4];
const CAREER = 'arctic_dominion_career';

(async () => {
  const { browser, page, problems } = await open({ width, height, instant: false, scenes: 'on' });
  const shot = name => (shots ? page.screenshot({ path: `${shots}/${width}-${name}.jpg`, type: 'jpeg', quality: 70 }) : undefined);
  const step = async (name, run) => {
    try {
      const [ok, extra = ''] = [].concat((await run()) ?? true);
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `: ${extra}` : ''}`);
      if (!ok) problems.push(`${name} ${extra}`);
    } catch (error) {
      console.log(`FAIL ${name}: ${error.message.split('\n')[0]}`);
      problems.push(`${name}: ${error.message.split('\n')[0]}`);
      await shot(`fail-${name.replace(/\W+/g, '-')}`);
    }
  };
  const career = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), CAREER);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  /** Puts the match on its last turn, with the player far ahead or far behind, and ends that turn. */
  const finish = async (win = true) => {
    await clearDialogs(page, problems);
    await page.evaluate(win => {
      const key = Object.keys(localStorage).find(k => /autosave/.test(k));
      const file = JSON.parse(localStorage.getItem(key));
      const { game } = file.session;
      const me = game.playerFaction;
      Object.assign(game, { turn: 20, activeCrisis: null, nuclearPrompt: null });
      game.factions[me].resources.influencePoints = win ? 200 : 5;
      if (win) ['usa', 'russia', 'china', 'eu'].filter(f => f !== me).forEach(f => {
        game.factions[f].controlledZones.slice(1).forEach(z => { game.zones[z].controller = me; game.factions[me].controlledZones.push(z); });
        game.factions[f].controlledZones = game.factions[f].controlledZones.slice(0, 1);
      });
      localStorage.setItem(key, JSON.stringify(file));
    }, win);
    await resume(page);
    await clearDialogs(page, problems);
    await pressEndTurn(page);
    await page.locator('.playback').waitFor({ timeout: 4000 }).catch(() => undefined);
    for (let i = 0; i < 20 && !(await page.locator('.ending').count()); i++) {
      if (await page.locator('.playback').count()) await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
    await page.locator('.ending').waitFor({ timeout: 8000 });
  };
  const toResult = async () => {
    if ((await page.locator('.ending').getAttribute('data-phase')) === 'scene') await page.keyboard.press('Space');
    await page.locator('.ending[data-phase=result] h1').waitFor();
    await page.waitForTimeout(1500);
  };
  const toTitle = async () => {
    await page.locator('.ending-actions').getByRole('button', { name: 'New game' }).click();
    await page.locator('.title-menu').waitFor();
  };
  const rulesShown = async () => {
    if (await page.locator('.match-rules-chip').count()) {
      const label = await page.locator('.match-rules-chip').innerText();
      await page.locator('.match-rules-chip').click();
      await page.locator('.dlg .match-rules').waitFor();
      await page.waitForTimeout(400);
      await shot(`rules-${label.replace(/\W+/g, '-')}`);
      const lines = await page.locator('.dlg .match-rules li').count();
      await page.locator('.dlg__close').click();
      await page.locator('.dlg').waitFor({ state: 'detached' });
      return { label, lines };
    }
    const tab = page.locator('.tabbar__tabs button, .shell__tabs button', { hasText: 'World' });
    await tab.click();
    await page.locator('.match-rules').waitFor();
    await page.waitForTimeout(400);
    const lines = await page.locator('.match-rules li').count();
    await shot(`rules-world-${lines}`);
    if (await page.locator('.shell__sheet-head button').count()) await page.locator('.shell__sheet-head button').click();
    return { label: 'World', lines };
  };

  await start(page, 'usa');
  await step('the scene plays', async () => {
    await finish();
    await page.waitForTimeout(3500);
    await shot('scene');
    const phase = await page.locator('.ending').getAttribute('data-phase');
    return [phase === 'scene' && !!(await page.locator('.ending-caption').innerText()), await page.locator('.ending-caption').innerText()];
  });
  await step('a key opens the result', async () => {
    await toResult();
    await shot('result');
    const { played, news } = await career();
    const lines = await page.locator('.career-news__item').count();
    return [played === 1 && Object.keys(news).length === 1 && lines > 0 && (await overflow()) <= 0,
      `${await page.locator('.ending h1').innerText()}, ${lines} lines of news`];
  });
  await step('replay and share picture stand under the table', async () => {
    await page.locator('.ending .replay').scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    await shot('result-replay');
    await page.locator('.ending .share').scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    await shot('result-share');
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 8000 }),
      page.locator('.share__buttons button', { hasText: /save|download/i }).first().click(),
    ]);
    return [/\.png$/.test(download.suggestedFilename()), download.suggestedFilename()];
  });
  await step('the replay saves as a video', async () => {
    const button = page.getByRole('button', { name: 'Save video' });
    if (!(await button.count())) return [true, 'not offered in this browser'];
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), button.click()]);
    const bytes = require('node:fs').statSync(await download.path()).size;
    return [bytes > 50000, `${download.suggestedFilename()}, ${Math.round(bytes / 1024)} KB`];
  });
  await step('the film of the match opens and closes', async () => {
    await page.locator('.ending-actions').getByRole('button', { name: 'Watch the match' }).click();
    await page.locator('.recap').waitFor();
    await page.waitForTimeout(6000);
    await shot('film');
    await page.keyboard.press('Space');
    await page.locator('.recap').waitFor({ state: 'detached' });
    return (await page.locator('.ending[data-phase=result]').count()) === 1;
  });
  await step('a reload on the end screen does not count the match twice', async () => {
    await page.reload();
    await page.locator('.title-menu').waitFor();
    // A finished match has nothing to continue.
    return (await page.locator('.title-item--continue').count()) === 0 && (await career()).played === 1;
  });
  await step('the career lists the match', async () => {
    await page.locator('.title-item', { hasText: 'Career' }).click();
    await page.locator('.career-totals').waitFor();
    for (const tab of ['Record', 'Achievements', 'Unlocks', 'Ladder', 'Matches']) {
      await page.getByRole('tab', { name: tab }).click();
      await page.waitForTimeout(500);
      await shot(`career-${tab.toLowerCase()}`);
      if ((await overflow()) > 0) return [false, `${tab} is too wide`];
    }
    await page.getByRole('button', { name: 'Watch replay' }).first().click();
    await page.locator('.career .replay canvas').waitFor();
    await page.getByRole('button', { name: 'Share picture' }).first().click();
    await page.locator('.career .share canvas, .career .share img').first().waitFor();
    await page.waitForTimeout(600);
    await shot('career-share');
    await page.locator('.dlg__close').click();
    await page.locator('.dlg').waitFor({ state: 'detached' });
    return true;
  });

  let daily;
  await step('a daily operation counts once', async () => {
    await page.locator('.title-item', { hasText: 'Daily operation' }).click();
    await page.locator('.daily-start').waitFor();
    await page.waitForTimeout(600);
    await shot('daily');
    await page.locator('.daily-start').click();
    await page.locator('.shell').waitFor({ timeout: 40000 });
    await clearDialogs(page, problems);
    const { game } = await saved(page);
    daily = `${game.daily} ${game.playerFaction} ${game.rng.seed} ${game.difficulty} ${game.modifiers}`;
    const { lines, label } = await rulesShown();
    await finish(false);
    await toResult();
    await shot('daily-result');
    const first = await page.locator('.career-news').innerText();
    await page.locator('.ending-main').click();
    await page.locator('.shell').waitFor();
    await clearDialogs(page, problems);
    const again = (await saved(page)).game;
    await finish(false);
    await toResult();
    const second = await page.locator('.career-news').innerText();
    const { dailies } = await career();
    return [/recorded/.test(first) && /Practice/.test(second) && Object.keys(dailies).length === 1
      && again.daily === game.daily && again.rng.seed === game.rng.seed && lines > 0, `${daily}; ${label}, ${lines} rules`];
  });
  await step('the same daily in another browser profile', async () => {
    const other = await browser.newContext({ viewport: { width, height } });
    const there = await other.newPage();
    await there.addInitScript(() => localStorage.setItem('arctic_dominion_settings', JSON.stringify({ intro: 'off', speed: 'instant' })));
    await there.goto(page.url());
    await there.locator('.title-item', { hasText: 'Daily operation' }).click();
    await there.locator('.daily-start').click();
    await there.locator('.shell').waitFor({ timeout: 40000 });
    const { game } = await saved(there);
    await other.close();
    const found = `${game.daily} ${game.playerFaction} ${game.rng.seed} ${game.difficulty} ${game.modifiers}`;
    return [found === daily, found];
  });
  await step('three modifiers, kept in the rematch', async () => {
    await toTitle();
    await page.locator('.title-item--main:not(.title-item--continue)').click();
    await page.locator('.pick-twists').click();
    await page.locator('.pick-mods').waitFor();
    for (let i = 0; i < 3; i++) await page.locator('.pick-mod[aria-pressed=false][aria-disabled=false]').first().click();
    await page.waitForTimeout(300);
    await shot('modifiers');
    await page.locator('.pick-start').first().click();
    await page.locator('.shell').waitFor({ timeout: 40000 });
    await clearDialogs(page, problems);
    const { modifiers } = (await saved(page)).game;
    const { lines } = await rulesShown();
    await finish();
    await toResult();
    await page.locator('.ending-main').click();
    await page.locator('.shell').waitFor();
    await clearDialogs(page, problems);
    const again = (await saved(page)).game.modifiers;
    return [modifiers.length === 3 && lines === 3 && `${again}` === `${modifiers}`, `${modifiers}`];
  });
  await step('a ladder match opens the next rank, and its rematch is the same match', async () => {
    await page.evaluate(key => {
      const profile = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ ...profile, ladder: 1 }));
    }, CAREER);
    await page.reload();
    await page.locator('.title-item', { hasText: 'Career' }).click();
    await page.getByRole('tab', { name: 'Ladder' }).click();
    await page.getByRole('button', { name: /^Start rank 1/ }).click();
    await page.locator('.shell').waitFor({ timeout: 40000 });
    await clearDialogs(page, problems);
    const { game } = await saved(page);
    const { lines } = await rulesShown();
    await finish();
    await toResult();
    await shot('ladder-result');
    const said = await page.locator('.career-news__item', { hasText: 'Challenge ladder' }).innerText();
    await page.locator('.ending-main').click();
    await page.locator('.shell').waitFor();
    await clearDialogs(page, problems);
    const again = (await saved(page)).game;
    return [game.ladderRank === 1 && game.difficulty === 'commander' && lines === 1 && (await career()).ladder === 2
      && (await turnOf(page)) === 1 && ['ladderRank', 'difficulty', 'playerFaction'].every(k => again[k] === game[k]) && again.rng.seed === game.rng.seed, said];
  });

  console.log(`${width}x${height}`);
  console.log('problems', problems.length ? problems : 'none');
  await browser.close();
  process.exit(problems.length ? 1 : 0);
})();
