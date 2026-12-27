// How much a new player has to read: before the first order, and until turn 4 begins.
// It plays the first visit of a phone as somebody would who follows the guide and otherwise presses the main button.
// Usage: URL=http://localhost:4199 node docs/v3/qa/round10-words.cjs [usa|russia|china|eu] [width] [height] [folder for pictures]
//
// "New words" are words with a letter in them, in lines that were not on the screen before. Numbers are free, and so is a line
// that the player has met already. "Longest window" is the most words in view in one dialog before the player can act.
const { chromium } = require('playwright');
const { URL, POWERS = ['usa', 'russia', 'china', 'eu'] } = require('./helpers.cjs');

const power = process.argv[2] || 'usa';
const width = Number(process.argv[3] || 412);
const height = Number(process.argv[4] || 915);
const folder = process.argv[5];
const LAST_TURN = 3;

/** Lines in view that nothing covers. Text for screen readers only does not count. */
const linesInView = root => {
  const out = [];
  const from = root ? document.querySelector(root) : document.body;
  if (!from) return out;
  const walk = document.createTreeWalker(from, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode.textContent.replace(/\s+/g, ' ').trim();
    const own = walk.currentNode.parentElement;
    if (!text || !own || own.closest('.living-map__zones, script, style')) continue;
    const look = getComputedStyle(own);
    if (look.visibility === 'hidden' || Number(look.opacity) === 0) continue;
    const range = document.createRange();
    range.selectNodeContents(walk.currentNode);
    const b = range.getBoundingClientRect();
    const box = own.getBoundingClientRect();
    if (b.width < 3 || b.height < 3 || box.width < 3 || box.height < 3) continue;
    if (b.bottom <= 0 || b.top >= innerHeight || b.right <= 0 || b.left >= innerWidth) continue;
    const at = document.elementFromPoint(
      Math.min(innerWidth - 1, Math.max(0, b.left + b.width / 2)), Math.min(innerHeight - 1, Math.max(0, b.top + b.height / 2)));
    if (at && !own.contains(at) && !at.contains(own)) continue;
    out.push(text);
  }
  return out;
};
const words = lines => lines.join(' ').split(/\s+/).filter(w => /\p{L}/u.test(w)).length;

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  await page.goto(URL);
  await page.waitForTimeout(1500);

  const seen = new Set();
  let sum = 0;
  let shots = 0;
  let longest = { words: 0, at: '' };
  let beforeOrder = null;
  /** Counts what is new, then says how much is on the screen altogether. */
  const note = async at => {
    const lines = await page.evaluate(linesInView, null);
    const fresh = lines.filter(line => !seen.has(line));
    fresh.forEach(line => seen.add(line));
    sum += words(fresh);
    const inDialog = words(await page.evaluate(linesInView, '.dlg__body'));
    if (inDialog > longest.words) longest = { words: inDialog, at };
    console.log(`${at.padEnd(26)} new ${String(words(fresh)).padStart(4)}   in view ${String(words(lines)).padStart(4)}   together ${String(sum).padStart(4)}`);
    if (folder) await page.screenshot({ path: `${folder}/words-${power}-${width}-${String(shots++).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
  };
  const press = async locator => {
    if (!await locator.count()) return false;
    return locator.first().click({ timeout: 3000 }).then(() => true, () => false);
  };
  /** Turns the pages of whatever dialog is open, with its main button or its first answer. */
  const clear = async at => {
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(900);
      if (!await page.locator('.dlg').count()) return;
      await note(`${at}, window ${i + 1}`);
      const main = page.locator('.dlg .ui-btn--primary:not(:disabled):visible, .dlg button:is(.crisis-primary, .crisis-confirm):not(:disabled):visible, .dlg__body button:has-text("Continue"):visible');
      if (await press(main)) continue;
      if (await press(page.locator('.dlg label.crisis-choice:visible, .dlg .crisis-choice-calm:visible'))) continue;
      await page.keyboard.press('Escape');
    }
  };

  await note('title');
  await page.locator('.title-item--main:not(.title-item--continue)').first().click();
  await page.locator('.pick-start').first().waitFor();
  await page.waitForTimeout(600);
  await note('new game');
  console.log(`${''.padEnd(26)} on the whole page of the new game: ${words((await page.locator('.pick').innerText()).split('\n'))}`);
  await page.locator('.pick-start').nth(POWERS.indexOf(power)).click();
  // The scene before the match is watched, because its words are part of the first visit.
  for (let i = 0; i < 50 && !await page.locator('.shell').count(); i++) {
    await page.waitForTimeout(500);
    const lines = await page.evaluate(linesInView, null);
    const fresh = lines.filter(line => !seen.has(line));
    fresh.forEach(line => seen.add(line));
    sum += words(fresh);
  }
  await page.locator('.shell').waitFor();
  await page.waitForTimeout(1500);
  await clear('turn 1');
  await note('turn 1, the map');

  // One order: the claim that the guide asks for.
  for (let i = 0; i < 12 && beforeOrder === null; i++) {
    const claim = page.locator('.stage__zone button:not(:disabled):visible', { hasText: /^\s*Claim/ });
    if (await claim.count()) {
      await note('turn 1, the zone');
      beforeOrder = sum;
      await claim.first().click();
    } else {
      await press(page.locator('.guide button.guide__go:visible'));
      await page.waitForTimeout(1300);
      await note(`turn 1, guide ${i + 1}`);
    }
  }
  await page.waitForTimeout(1400);
  await note('turn 1, after the order');

  for (let turn = 1; turn <= LAST_TURN; turn++) {
    await clear(`turn ${turn}`);
    await page.locator('.endturn__btn').click({ timeout: 8000 }).catch(e => problems.push(`turn ${turn}: ${e.message.split('\n')[0]}`));
    await page.waitForTimeout(600);
    if (await page.locator('.dlg').count()) {
      await note(`turn ${turn}, End turn`);
      await press(page.locator('.dlg button:has-text("End turn")'));
    }
    await page.waitForTimeout(1500);
    for (let i = 0; i < 40 && await page.locator('.shell.is-presenting').count(); i++) await page.waitForTimeout(500);
    await clear(`turn ${turn + 1}`);
    await note(`turn ${turn + 1}, the map`);
  }

  console.log(`\n${power} at ${width}x${height}: ${beforeOrder ?? '?'} new words before the first order, ${sum} until turn ${LAST_TURN + 1}.`);
  console.log(`Longest window: ${longest.words} words in view (${longest.at}).`);
  if (problems.length > 0) console.log('Problems:', problems);
  await browser.close();
  process.exitCode = problems.length > 0 || beforeOrder === null ? 1 : 0;
})();
