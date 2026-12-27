// Shared by the browser checks. Start the game first: npm run build && npx vite preview --port 4173 --strictPort
const { chromium } = require('playwright');

const URL = process.env.URL || 'http://localhost:4173';
/** The order of the cards on the new-game screen. */
const POWERS = ['usa', 'russia', 'china', 'eu'];
const KEYS = { settings: 'arctic_dominion_settings', guide: 'arctic_dominion_guide' };

/**
 * A page that writes down everything that goes wrong on it. `firstVisit` leaves the browser empty, as a new player has it:
 * the intro then plays in full and the guide is on. Otherwise both are off.
 * `briefing: 'full'` opens the whole briefing after every turn, so that a script can count on it. Players have 'auto': after a
 * quiet turn no window opens, only the slip (`.slip`). `scenes: 'on'` plays the cut scenes and endings, which players have.
 */
const open = async ({ width = 1366, height = 768, instant = true, speed = instant ? 'instant' : null, firstVisit = false, briefing = 'full', scenes = 'off', init } = {}) => {
  // The default autoplay policy is what players get, so no audio flags here.
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height } });
  const problems = [];
  const requests = [];
  page.on('pageerror', e => problems.push(`page error: ${e.message}`));
  page.on('console', m => {
    // Chromium says this when a screenshot reads a WebGL canvas without a graphics card.
    if (/GPU stall due to ReadPixels/.test(m.text())) return;
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`console ${m.type()}: ${m.text().slice(0, 300)}`);
  });
  page.on('request', r => {
    requests.push(r.url());
    if (/^https?:/.test(r.url()) && !r.url().startsWith(URL)) problems.push(`request to another site: ${r.url()}`);
  });
  if (!firstVisit) await page.addInitScript(({ speed, briefing, scenes, KEYS }) => {
    if (!localStorage.getItem(KEYS.settings))
      localStorage.setItem(KEYS.settings, JSON.stringify(speed ? { speed, confirmEndTurn: false, briefing, scenes, intro: 'off' } : { briefing, scenes, intro: 'off' }));
    if (!localStorage.getItem(KEYS.guide)) localStorage.setItem(KEYS.guide, JSON.stringify({ seen: true, edition: 2, tips: [], progress: null }));
  }, { speed, briefing, scenes, KEYS });
  if (init) await init(page);
  await page.goto(URL);
  return { browser, page, problems, requests };
};

/** Title, new game, match. `difficulty` is 'Observer', 'Diplomat' or 'Commander'. */
const start = async (page, faction = 'usa', { difficulty, guided } = {}) => {
  await page.locator('.title-item--main:not(.title-item--continue)').click();
  await page.locator('.pick-start').first().waitFor();
  if (difficulty) await page.locator('.pick-levels label', { hasText: difficulty }).click();
  if (guided !== undefined) await page.locator('.pick-guide input').setChecked(guided);
  await page.locator('.pick-start').nth(POWERS.indexOf(faction)).click();
  await page.locator('.shell').waitFor({ timeout: 40000 });
};

const turnOf = page => page.locator('.topbar__date').innerText().then(t => Number(/Turn (\d+)/.exec(t)[1]));
const isOver = page => page.locator('.ending').count().then(n => n > 0);

/** Closes the full-screen card of a new act or a pact, if one is up. Returns its name. */
const passCard = async page => {
  const card = page.locator('.cutscene, .act-pact, .cd').first();
  if (!await card.count()) return null;
  const name = (await card.locator('h2').first().innerText().catch(() => 'card')).trim();
  await page.keyboard.press('Enter');
  await card.waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined);
  return name;
};

/** What the slip over the map says, or null. It blocks nothing and leaves with the first order. */
const slipText = page => page.locator('.slip').innerText({ timeout: 300 }).catch(() => null);

/** A new page in the same frame ignores clicks for a quarter of a second, so that a double click cannot answer it. */
const TURN_MS = 300;

/** Answers and closes every dialog. Fails if two are ever open together. Returns what was seen. */
const clearDialogs = async (page, problems) => {
  const seen = [];
  for (let i = 0; i < 40; i++) {
    const card = await passCard(page);
    if (card) seen.push(`card: ${card}`);
    let count = await page.locator('.dlg').count();
    if (count === 0 && i === 0) {
      // The card of an act is fetched when it is first needed, a moment after the screen of the match is there.
      await page.waitForTimeout(600);
      if (await page.locator('.cutscene, .act-pact, .cd').count()) continue;
      count = await page.locator('.dlg').count();
    }
    if (count > 1) problems.push(`${count} dialogs open at once`);
    if (count === 0) break;
    const dialog = page.locator('.dlg__body').first();
    const label = await dialog.getAttribute('aria-label').catch(() => null);
    if (label && seen[seen.length - 1] !== label) seen.push(label);
    const picks = [
      dialog.locator('.briefing__continue'),
      dialog.locator('.crisis-choice-calm'),
      dialog.locator('button:is(.crisis-primary, .crisis-confirm):enabled'),
      dialog.locator('label.crisis-choice'),
      dialog.locator('.battle-continue'),
      dialog.locator('.gp-finale .ui-btn'),
      dialog.locator('.leader .ui-btn'),
      dialog.getByRole('button', { name: /^(Continue|Skip|Keep playing)$/ }),
      dialog.locator('.dlg__close'),
    ];
    for (const pick of picks) {
      if (await pick.count()) {
        await pick.first().click({ timeout: 4000 }).catch(() => undefined);
        break;
      }
    }
    await page.waitForTimeout(TURN_MS);
  }
  if (await page.locator('.dlg').count()) problems.push('a dialog could not be closed');
  return seen;
};

/** Presses End turn and waits until the match moves on. */
const endTurn = async (page, problems) => {
  const before = await turnOf(page);
  await page.locator('.endturn__btn').click({ timeout: 5000 });
  await page.waitForFunction(
    turn => document.querySelector('.ending') || document.querySelector('.dlg, .cutscene, .act-pact, .cd')
      || (!document.querySelector('.playback') && !document.querySelector('.topbar__date')?.textContent.includes(`Turn ${turn} `)),
    before,
    { timeout: 45000 },
  ).catch(() => problems.push(`turn ${before} did not end`));
};

/** Presses End turn, answering the question about unspent points when it comes. */
const pressEndTurn = async page => {
  await page.locator('.endturn__btn').click({ timeout: 5000 });
  const sure = page.locator('.dlg').getByRole('button', { name: 'End turn', exact: true });
  await sure.click({ timeout: 1500 }).catch(() => undefined);
};

/** The autosaved match. */
const saved = page => page.evaluate(() => {
  const key = Object.keys(localStorage).find(k => /autosave/.test(k));
  return key ? JSON.parse(localStorage.getItem(key)).session : null;
});

const resume = async (page, { reload = true } = {}) => {
  if (reload) await page.reload();
  await page.locator('.title-item--continue').click();
  await page.locator('.shell').waitFor();
};

const selectZone = (page, name) =>
  page.locator('.living-map__zones button', { hasText: name }).first().evaluate(b => b.click());

/** The card of a zone shows the best one or two orders. This opens the whole list. */
const allOrders = async page => {
  const more = page.locator('.zone-bar').getByRole('button', { name: 'More orders', exact: true });
  if (await more.count()) await more.click();
};

module.exports = { URL, allOrders, TURN_MS, open, start, turnOf, isOver, passCard, slipText, clearDialogs, endTurn, pressEndTurn, saved, resume, selectZone };
