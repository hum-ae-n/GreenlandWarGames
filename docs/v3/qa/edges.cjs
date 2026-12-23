// Loads saves, reloads at awkward moments and ends turns without the film.
// Run: node docs/v3/qa/edges.cjs [width] [height] [folder with save-*.json] [folder for pictures]
// A save file holds {version, savedAt, session}, as the game stores it. Names with "crisis" must have a crisis open.
const fs = require('fs');
const path = require('path');
const { open, start, turnOf, clearDialogs, pressEndTurn, saved, resume } = require('./helpers.cjs');

const [width = 1366, height = 768] = process.argv.slice(2, 4).map(Number);
const [saves, shots] = process.argv.slice(4);
let bad = 0;
const say = (ok, text) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`);
};
const finish = async (browser, problems, name) => {
  say(problems.length === 0, `${name}: ${problems.length ? problems.join(' | ') : 'no problems'}`);
  await browser.close();
};

const loadSave = async file => {
  const text = fs.readFileSync(path.join(saves, file), 'utf8');
  const crisis = file.includes('crisis');
  const { browser, page, problems } = await open({
    width, height,
    init: p => p.addInitScript(t => {
      if (!localStorage.getItem('arctic_dominion_autosave')) localStorage.setItem('arctic_dominion_autosave', t);
    }, text),
  });
  await page.getByRole('button', { name: 'Continue your match' }).click();
  await page.locator('.shell').waitFor();
  await page.waitForTimeout(600);
  if (shots) await page.screenshot({ path: path.join(shots, `${width}-edge-${file}.jpg`), type: 'jpeg', quality: 70 });
  const seen = [await page.locator('.dlg__body').first().getAttribute('aria-label').catch(() => null)];
  if (await page.locator('.briefing__continue').count()) {
    // A press during the entrance (1.2 s) only completes it.
    await page.waitForTimeout(1300);
    await page.locator('.briefing__continue').click();
    await page.waitForTimeout(500);
  }
  if (crisis) {
    say(await page.locator('.crisis-choice').count() > 0, `${file}: the crisis is still open after a reload (first shown: ${seen[0]})`);
  }
  await clearDialogs(page, problems);
  if (crisis) say((await saved(page)).game.activeCrisis === null, `${file}: the crisis can be answered`);
  for (let i = 0; i < 3; i++) {
    const before = await turnOf(page);
    await pressEndTurn(page);
    await page.waitForTimeout(400);
    await clearDialogs(page, problems);
    if (await page.locator('.ending').count()) break;
    say(await turnOf(page) === before + 1, `${file}: turn ${before} ends`);
  }
  await finish(browser, problems, file);
};

/** Ends a turn where no film can play and expects the briefing all the same. */
const noFilm = async (name, use3D) => {
  const { browser, page, problems } = await open({ width, height, instant: !use3D });
  await start(page, 'usa');
  await clearDialogs(page, problems);
  if (use3D) {
    await page.getByRole('button', { name: '3D', exact: true }).click();
    await page.locator('.shell canvas').first().waitFor();
    await page.waitForTimeout(4000);
  }
  await pressEndTurn(page);
  await page.locator('.briefing__continue').waitFor({ timeout: 15000 }).catch(() => undefined);
  say(await page.locator('.briefing__continue').count() === 1, `${name}: the briefing comes without the film`);
  await clearDialogs(page, problems);
  say(await turnOf(page) === 2, `${name}: turn 2`);
  // Reload straight away: the same briefing, and nothing played twice.
  const before = JSON.stringify(await saved(page));
  await resume(page);
  await page.waitForTimeout(500);
  say(JSON.stringify(await saved(page)) === before, `${name}: a reload changes nothing in the match`);
  await finish(browser, problems, name);
};

(async () => {
  await noFilm('instant speed', false);
  await noFilm('3D view', true);
  if (saves) for (const file of fs.readdirSync(saves).filter(f => /^save-.*\.json$/.test(f))) await loadSave(file);
  process.exit(bad ? 1 : 0);
})();
