// Matches saved by the game of commit bf3785e (round9-save-t03/t08/t12/t18.json, next to this script: the autosave as that
// commit wrote it, gzipped so that all four stay small; `about` says what each holds) are put into the browser of the current
// build, opened with Continue and played to their end. Two have a declared goal and one an open ultimatum, and each of those
// must still be there after loading. Fails on a page error, a console error, a match that does not open and one that never ends.
// Run: URL=http://localhost:PORT node docs/v3/qa/round9-saves.cjs
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { TURN_MS, open, turnOf, isOver, passCard, clearDialogs, endTurn, saved } = require('./helpers.cjs');

const FILES = ['t03', 't08', 't12', 't18'].map(t => path.join(__dirname, `round9-save-${t}.json`));
let bad = 0;

/** Answers an open ultimatum's turn and any order the line to win by offers to give at once. */
const followLine = async (page, problems) => {
  const button = page.locator('.gt-list > li:first-child .gt-next__btn');
  if (!await button.count()) return 0;
  const verb = (await button.locator('.gt-next__verb').innerText({ timeout: 1000 }).catch(() => '')).trim();
  if (verb !== 'Do it' || !await button.click({ timeout: 3000 }).then(() => true, () => false)) return 0;
  await page.waitForTimeout(TURN_MS);
  await clearDialogs(page, problems);
  return 1;
};

(async () => {
  for (const file of FILES) {
    const { about, gzip } = JSON.parse(fs.readFileSync(file, 'utf8'));
    const raw = gunzipSync(Buffer.from(gzip, 'base64')).toString('utf8');
    const { browser, page, problems } = await open({ width: 1440, height: 900, instant: true });
    const found = [];
    await page.evaluate(text => localStorage.setItem('arctic_dominion_autosave', text), raw);
    await page.reload();
    let turns = 0;
    let orders = 0;
    let last = about.turn;
    const opened = await page.locator('.title-item--continue').click({ timeout: 8000 })
      .then(() => page.locator('.shell').waitFor({ timeout: 40000 })).then(() => true, () => false);
    if (!opened) found.push('the save does not open');
    else {
      await page.waitForTimeout(900);
      for (let i = 0; i < 4 && await passCard(page); i++) await page.waitForTimeout(200);
      const { game } = await saved(page);
      if (game.turn !== about.turn) found.push(`opens on turn ${game.turn}`);
      if (about.goal && game.ambitions?.[about.faction]?.id !== about.goal) found.push('the declared goal is gone');
      if (about.ultimatum && !(game.attackPlans ?? []).some(p => p.demand && p.offerId && !p.calledOff)) found.push('the ultimatum is gone');
      await clearDialogs(page, problems);
      for (; turns < 30 && !(await isOver(page)); turns++) {
        last = await turnOf(page);
        orders += await followLine(page, problems);
        if (await isOver(page)) break;
        await endTurn(page, problems);
        await clearDialogs(page, problems);
        if (problems.length) break;
      }
      if (!await isOver(page)) found.push(`no ending after turn ${last}`);
    }
    const all = [...found, ...problems];
    if (all.length) bad++;
    console.log(`${all.length ? 'FAIL' : 'ok  '} turn ${about.turn}, ${about.faction}, goal ${about.goal ?? 'none'}${about.ultimatum ? ', open ultimatum' : ''}: `
      + `${turns} turns ended, ${orders} orders from the line, over after turn ${last}`);
    all.slice(0, 8).forEach(text => console.log(`       ${text}`));
    await browser.close();
  }
  console.log(bad ? `${bad} of ${FILES.length} failed` : 'All four load and play to their end');
  process.exitCode = bad ? 1 : 0;
})();
