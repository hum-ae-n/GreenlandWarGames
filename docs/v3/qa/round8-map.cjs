// The looks of the map: locked ones stay shut, each one is painted at once when it is picked, on turn 1 and late in a match.
// Fails on a page error, on a look that does not change the picture, and on one that needs a reload.
// Run: URL=http://localhost:PORT node docs/v3/qa/round8-map.cjs [faction] [late turn] [folder for screenshots, outside the repository]
const { open, start, turnOf, isOver, clearDialogs, endTurn } = require('./helpers.cjs');

const [faction = 'usa', lateText = '16', shots] = process.argv.slice(2);
const late = Number(lateText);
const LOOKS = ['usual', 'chart', 'night', 'war'];
const CAREER = {
  v: 1, played: 9, won: 3, wins: {}, endings: ['points', 'economic', 'military'], best: {}, achievements: {}, counts: {}, dailies: {}, ladder: 0,
  frame: 'plain', recent: [], seen: [], news: {},
};

const settings = async page => {
  const direct = page.getByRole('button', { name: 'Settings', exact: true });
  if (!await direct.count() || !await direct.first().isVisible()) await page.getByRole('button', { name: /^(More|Menu)$/ }).first().click();
  await direct.first().click();
  await page.locator('.set-looks').waitFor();
};
const close = async page => {
  await page.locator('.set-done').click();
  await page.locator('.set-panel').waitFor({ state: 'detached' });
};
/** A rough print of the ground, to tell one look from another. */
const ground = page => page.evaluate(() => {
  const all = document.querySelectorAll('.living-map__world:not(.living-map__world--sky)');
  // A small copy, so that the board's own canvas is left alone.
  const copy = document.createElement('canvas');
  [copy.width, copy.height] = [64, 48];
  const pen = copy.getContext('2d', { willReadFrequently: true });
  pen.drawImage(all[0], 0, 0, 64, 48);
  const { data } = pen.getImageData(0, 0, 64, 48);
  let sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) sum = sum.map((v, k) => v + data[i + k]);
  return { print: sum.join(','), look: document.querySelector('.living-map').dataset.look ?? 'usual' };
});

const tour = async (width, height) => {
  const { browser, page, problems } = await open({ width, height });
  const shot = async name => {
    if (shots) await page.screenshot({ path: `${shots}/${width}-${name}.jpg`, type: 'jpeg', quality: 80 });
  };
  await start(page, faction);
  await clearDialogs(page, problems);

  // A new player: one look, three locks, and a word on each.
  await settings(page);
  const locked = await page.locator('.set-look--locked').count();
  if (locked !== 3) problems.push(`${locked} looks are locked for a new player, not 3`);
  if (await page.locator('.set-look--locked input:enabled').count()) problems.push('a locked look can be picked');
  await page.locator('.set-looks').scrollIntoViewIfNeeded();
  await shot('locked');
  await close(page);
  await page.evaluate(career => localStorage.setItem('arctic_dominion_career', career), JSON.stringify(CAREER));

  const looks = async tag => {
    const prints = new Set();
    for (const id of LOOKS) {
      await settings(page);
      await page.locator('.set-look', { has: page.locator(`input[value="${id}"]`) }).click();
      if (id === 'chart') await shot(`${tag}-picker`);
      await close(page);
      const done = await page.waitForFunction(want => (document.querySelector('.living-map').dataset.look ?? 'usual') === want, id, { timeout: 8000 }).catch(() => null);
      if (!done) problems.push(`${tag}: ${id} did not come`);
      await page.waitForTimeout(1300);
      prints.add((await ground(page)).print);
      await shot(`${tag}-${id}`);
    }
    if (prints.size !== LOOKS.length) problems.push(`${tag}: only ${prints.size} different pictures`);
  };

  await looks('turn1');
  for (let i = 0; i < 40 && !(await isOver(page)) && await turnOf(page) < late; i++) {
    await endTurn(page, problems);
    await clearDialogs(page, problems);
  }
  if (await isOver(page)) console.log(`${width}x${height}: the match was over before turn ${late}`);
  else {
    await looks(`turn${await turnOf(page)}`);
    // The photo mode uses the look of the board.
    const camera = page.getByRole('button', { name: 'Photo mode' });
    if (await camera.isVisible()) {
      await camera.click();
      await page.locator('.photo__caption').waitFor();
      await page.waitForTimeout(700);
      if ((await ground(page)).look !== 'war') problems.push('photo mode lost the look');
      await shot('photo');
      await page.keyboard.press('Escape');
    }
  }
  await browser.close();
  console.log(`${width}x${height}: ${problems.length ? problems.join('\n  ') : 'no problems'}`);
  return problems.length;
};

(async () => {
  let bad = 0;
  for (const [w, h] of [[1440, 900], [390, 844]]) bad += await tour(w, h);
  process.exitCode = bad ? 1 : 0;
})();
