// The line to win by, at five sizes: it is there in full from turn 7 on, its button can be hit, and it does what it says.
// Since round 9 it has four states (CONTRACTS section 11): 'order' and 'answer' have a button, and an answer never goes through
// at once; 'given' and 'safe' have none, only a sentence with the facts and up to two other ideas.
// Then the fullest evening without a countdown: nothing cut, nothing under the advisor, and the nuclear line and the pact readable (ISS-302).
// Run: node docs/v3/qa/round8-spine.cjs [width height|all] [folder for screenshots]      (URL=http://localhost:PORT)
const { TURN_MS, open, start, isOver, passCard, clearDialogs, endTurn, turnOf, saved, resume } = require('./helpers.cjs');

const SIZES = [[1440, 900], [1366, 768], [390, 844], [360, 640], [844, 390]];
const [w = 'all', h, folder] = process.argv.slice(2);
const sizes = w === 'all' ? SIZES : [[Number(w), Number(h)]];
const shots = w === 'all' ? h : folder;
const POWERS = ['usa', 'russia', 'china', 'eu', 'china'];
let failed = 0;

/** Runs in the page: where the line and its button are, and whether anything covers or cuts them. */
const look = () => {
  const out = [];
  const box = e => e.getBoundingClientRect();
  const seen = e => !!e && box(e).width > 1 && getComputedStyle(e).visibility !== 'hidden';
  const cut = e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1;
  const phone = !!document.querySelector('.gt--compact');
  // Nothing left to order: the order of the turn is given, the goal is held, or a vote above comes first.
  const settled = !!document.querySelector(phone ? '.gt--compact.is-settled' : '.gt-list > li:first-child :is(.gt-given, .gt-said)');
  const line = document.querySelector(phone ? '.gt .gt-strip' : '.gt-list > li:first-child .gt-goal--match');
  const order = document.querySelector(phone ? '.gt-go' : '.gt-list > li:first-child .gt-next__btn');
  if (settled && seen(order)) out.push('a button where nothing is left to order');
  const sentence = settled && !phone ? document.querySelector('.gt-list > li:first-child :is(.gt-given, .gt-said)') : null;
  const button = settled ? sentence : order;
  const parts = [['the line', line], ...(settled && phone ? [] : [[settled ? 'the sentence' : 'its button', button]])];
  for (const [name, e] of parts) {
    if (!seen(e)) { out.push(`${name} is not there`); continue; }
    const b = box(e);
    if (b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight) out.push(`${name} leaves the screen`);
    const frame = e.closest('.world__rest');
    if (frame && (b.top < box(frame).top - 1 || b.bottom > box(frame).bottom + 1)) out.push(`${name} has to be scrolled to`);
    for (const [x, y] of settled && name === 'the sentence' ? [[0.5, 0.1]] : [[0.5, 0.5], [0.08, 0.2], [0.92, 0.8]]) {
      const hit = document.elementFromPoint(b.left + b.width * x, b.top + b.height * y);
      if (!e.contains(hit)) { out.push(`${name} is covered by ${hit?.className || hit?.tagName}`); break; }
    }
    [...e.querySelectorAll('strong, small')].filter(seen).filter(cut).forEach(t => out.push(`cut: ${t.textContent}`));
  }
  if (settled && !phone && document.querySelectorAll('.gt-list > li:first-child .gt-idea').length > 2) out.push('more than two ideas');
  if (phone && !settled && button && (box(button).height < 44 || box(button).width < 44)) out.push('the button is too small for a finger');
  const left = document.querySelector('.shell__left');
  if (left) {
    const advisor = box(left.querySelector('.advisor'));
    const rest = left.querySelector('.world__rest');
    [...left.querySelectorAll('.gt-goal, .gt-next')].filter(seen).forEach(e => { if (box(e).bottom - advisor.top > 1) out.push(`under the advisor: ${e.textContent.slice(0, 40)}`); });
    [...left.querySelectorAll('.gt-goal strong, .world__pact span, .world__nuclear summary span, .alert strong, .alert small')].filter(seen).filter(cut).forEach(e => out.push(`cut: ${e.textContent}`));
    if (rest.scrollHeight > rest.clientHeight + 1) out.push(`the column scrolls: ${rest.scrollHeight} in ${rest.clientHeight}`);
  }
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page is too wide');
  return { out, phone, settled, fit: document.querySelector('.world')?.dataset.fit ?? '', text: (phone ? line : button)?.innerText.replace(/\n+/g, ' | ') ?? '' };
};

const strip = page => page.locator('.gt-strip').isVisible().catch(() => false);
const buttonOf = async page => page.locator(await strip(page) ? '.gt-go' : '.gt-list > li:first-child .gt-next__btn');

/** 'given' or 'safe' when the line has no order to give, else null. */
const settledOf = page => page.evaluate(() => {
  if (document.querySelector('.gt--compact.is-settled')) return /Held/.test(document.querySelector('.gt-strip')?.textContent ?? '') ? 'safe' : 'given';
  const note = document.querySelector('.gt-list > li:first-child :is(.gt-given, .gt-said)');
  return note ? note.dataset.state ?? 'vote first' : null;
});

/** Presses the button and compares what happens with what was written on it. */
const press = async page => {
  const settled = await settledOf(page);
  if (settled) {
    const stray = await page.locator('.gt-go, .gt-list > li:first-child .gt-next__btn').count();
    return { ok: !stray, said: `${settled}: no order to give`, verb: settled };
  }
  const button = await buttonOf(page);
  const before = await saved(page);
  const phone = await strip(page);
  const verb = (await button.locator(phone ? 'strong' : '.gt-next__verb').innerText().catch(() => '')).trim();
  const label = phone ? await button.getAttribute('aria-label') : await button.locator('strong').innerText();
  await button.click({ timeout: 4000 });
  await page.waitForTimeout(500);
  const after = await saved(page);
  const ap = s => s.game.actionPoints?.[s.game.playerFaction] ?? 3;
  const orders = s => (s.game.log ?? []).filter(e => e.actor === s.game.playerFaction && e.turn === s.game.turn).length;
  const waits = !verb || verb === 'Why?';
  const ok = waits ? JSON.stringify(after) === JSON.stringify(before)
    : verb === 'Do it' ? orders(after) > orders(before)
      // An answer is chosen among two, so the button only opens them.
      : verb === 'Answer' ? orders(after) === orders(before) && await page.locator('.offer-option').first().isVisible().catch(() => false)
      : verb === 'Show' ? await page.locator('.stage__zone').count() > 0
        // The panel opens at the order itself, with the partner already chosen.
        : !/Treaty|Deal|Agreement|Contract/.test(label) || await page.waitForFunction(() => {
          const b = document.activeElement?.matches('.act-order, .eco-offer') && document.activeElement.getBoundingClientRect();
          return b && b.top >= 0 && b.bottom <= innerHeight;
        }, null, { timeout: 3000 }).then(() => true, () => false);
  const spent = ap(before) - ap(after);
  return { ok: ok && (waits || verb !== 'Do it' || !/1 AP/.test(label) || spent === 1), said: `${verb || 'waits'}: ${label}`, verb: waits ? 'waits' : verb };
};

const match = async (width, height, faction) => {
  const { browser, page, problems } = await open({ width, height, briefing: 'auto' });
  const found = [];
  const said = [];
  let n = 0;
  const shot = async name => { if (shots) await page.screenshot({ path: `${shots}/${width}x${height}-${String(++n).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 75 }); };
  const check = async where => {
    await page.waitForTimeout(300);
    if (await page.locator('.fin').count()) return false;
    // A vote or an attack this very turn has the strip of a phone.
    if (await page.locator('.gt--compact.is-danger').count()) return false;
    // The reward for a step covers the goal for a few seconds, and never the order.
    const early = await page.evaluate(() => !!document.querySelector('.gt-paid') && !document.querySelector('.gt--compact') && getComputedStyle(document.querySelector('.gt-next')).visibility !== 'visible');
    if (early) found.push(`${where}: the reward hides the order`);
    await page.locator('.gt-paid').first().waitFor({ state: 'detached', timeout: 8000 }).catch(() => undefined);
    const { out, text, fit } = await page.evaluate(look);
    out.forEach(text => found.push(`${where}: ${text}`));
    if (out.length) await shot('bad');
    said.push(`${where}${fit ? ` (step ${fit.split(' ').length})` : ''}: ${text}`);
    return out.length === 0;
  };
  await start(page, faction, { guided: false });
  await page.waitForTimeout(800);
  await clearDialogs(page, problems);
  for (let i = 0; i < 6; i++) { await endTurn(page, problems); await clearDialogs(page, problems); }

  // The choice comes first, as it always did.
  const phone = await strip(page);
  if (phone) await page.locator('.gt-strip').click();
  const choice = page.locator('button.gt-goal--match', { hasText: 'Choose what you want to win by' });
  if (!await choice.isVisible().catch(() => false)) found.push('no choice on turn 7');
  await shot('choice');
  await choice.click();
  await page.locator('.dlg').waitFor({ timeout: 5000 }).catch(() => found.push('the choice does not open'));
  await page.waitForTimeout(TURN_MS + 200);
  if (phone && await page.locator('.gt-drop').count()) found.push('the list stays open over the choice');
  for (let i = 0; i < 2 && await page.locator('.amb__say').count(); i++) {
    await page.locator('.amb__say').first().click({ timeout: 4000 }).catch(() => undefined);
    await page.waitForTimeout(TURN_MS + 100);
  }
  await clearDialogs(page, problems);
  let now = await saved(page);
  if (!now.game.ambitions?.[faction]) found.push('nothing was declared');

  const verbs = new Set();
  for (let turn = 7; turn < 12 && !(await isOver(page)); turn++) {
    for (let i = 0; i < 4; i++) {
      if (!await check(`turn ${await turnOf(page)}`)) break;
      if (i === 0 && turn < 9) await shot(`turn${turn}`);
      const { ok, said: what, verb } = await press(page);
      verbs.add(verb);
      if (!ok) found.push(`it did not do what it says: ${what}`);
      if (['given', 'safe', 'vote first'].includes(verb)) break;
      if (verb !== 'Do it') {
        await shot(`after-${verb.replace(/\W/g, '')}`);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        const close = page.locator('.dlg__close, .shell__sheet .ui-icon-btn').first();
        if (await close.count()) await close.click().catch(() => undefined);
        await page.waitForTimeout(200);
        if (await page.locator('.gt--compact.is-open').count()) await page.locator('.gt-strip').click();
        break;
      }
      await clearDialogs(page, problems);
    }
    await endTurn(page, problems);
    await clearDialogs(page, problems);
  }

  // The fullest evening without a countdown.
  now = await saved(page);
  if (now && !now.game.outcome) {
    const { game } = now;
    const me = game.playerFaction;
    const others = ['usa', 'russia', 'china', 'eu'].filter(f => f !== me);
    const own = Object.values(game.zones).filter(z => z.controller === me);
    Object.assign(game, {
      turn: 11, nuclearReadiness: 'defcon3', cardsSeen: [], activeCrisis: null,
      campaigns: own.slice(0, 2).map((z, i) => ({ zoneId: z.id, by: others[i], against: me, support: [50, 35][i], startedTurn: 10, lastTurn: 10 })),
      pact: { against: others[0], members: [me, others[1], others[2]], startedTurn: 10 },
      opportunities: [{ id: 'o', templateId: 'qa', title: 'Volunteers gather in Kara Sea', text: 'An offer.', expiresTurn: 11, options: [{ id: 'a', label: 'Yes', detail: '', cost: { ap: 1 }, effects: [] }] }],
      trayGoals: undefined, spareGoals: undefined,
    });
    if (game.track) game.track.streaks = {};
    await page.evaluate(next => {
      const key = Object.keys(localStorage).find(k => /autosave/.test(k));
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), session: next }));
    }, now);
    await resume(page);
    await page.waitForTimeout(900);
    for (let i = 0; i < 4 && await passCard(page); i++) await page.waitForTimeout(200);
    await clearDialogs(page, problems);
    await check('the fullest evening');
    await shot('full');
  }
  const bad = [...new Set([...found, ...problems])];
  if (bad.length) failed++;
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${faction} ${width}x${height}: ${said.length} looks, pressed: ${[...verbs].join(', ') || 'nothing'}`);
  bad.slice(0, 12).forEach(text => console.log(`       ${text}`));
  if (process.env.TALK) said.forEach(text => console.log(`       . ${text}`));
  await browser.close();
};

(async () => {
  for (const [i, [width, height]] of sizes.entries()) await match(width, height, process.env.POWER ?? POWERS[i]);
  console.log(failed ? `${failed} failed` : 'All good');
  process.exit(failed ? 1 : 0);
})();
