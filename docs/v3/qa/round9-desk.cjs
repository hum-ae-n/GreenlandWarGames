// The line leads where it says. A match is played from the declaration on: whenever the line or an alert names an offer, its button has to
// unfold the card with that very id and bring it into view, and nothing is signed by it. Then the evenings that are hard to reach are laid
// out in a save: two treaties on one desk, a vote, an ultimatum, a rival at the goal, an order that is given and a goal that is held.
// Every picture is measured: nothing cut, covered, or too small for a finger.
// Run: node docs/v3/qa/round9-desk.cjs [width height|all] [folder for screenshots]      (URL=http://localhost:PORT, TALK=1 prints every look)
const { TURN_MS, open, start, isOver, passCard, clearDialogs, endTurn, turnOf, saved, resume } = require('./helpers.cjs');

const SIZES = [[1440, 900], [1366, 768], [390, 844], [360, 640], [844, 390]];
const [w = 'all', h, folder] = process.argv.slice(2);
const sizes = w === 'all' ? SIZES : [[Number(w), Number(h)]];
const shots = w === 'all' ? h : folder;
const POWERS = ['eu', 'china', 'russia', 'usa', 'eu'];
let failed = 0;

/** Runs in the page: the state of the line, and whether all of it can be read and pressed. */
const look = () => {
  const out = [];
  const box = e => e.getBoundingClientRect();
  const seen = e => !!e && box(e).width > 1 && getComputedStyle(e).visibility !== 'hidden';
  const cut = e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1;
  const compact = document.querySelector('.gt--compact');
  const open = compact?.classList.contains('is-open');
  const root = compact ?? document.querySelector('.world .gt');
  const line = root?.querySelector('.gt-next');
  const strip = compact && !open ? compact.querySelector('.gt-strip') : null;
  const go = compact?.querySelector('.gt-go');
  const parts = strip ? [strip, go].filter(Boolean) : [...(line?.querySelectorAll('button, .gt-given__note, .gt-said p') ?? [])];
  for (const e of parts) {
    if (!seen(e)) continue;
    const name = e.textContent.trim().slice(0, 40);
    const b = box(e);
    if (b.left < 0 || b.right > innerWidth + 0.5) out.push(`leaves the screen: ${name}`);
    [...e.querySelectorAll('strong, small')].filter(seen).filter(cut).forEach(t => out.push(`cut: ${t.textContent}`));
    // What a phone has to scroll to is looked at where it lies when it is reached.
    if (open) e.scrollIntoView({ block: 'nearest' });
    const at = box(e);
    const hit = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2);
    if (!e.contains(hit)) out.push(`covered: ${name} by ${hit?.className || hit?.tagName}`);
    if (e.matches('button') && innerWidth < 768 + (innerHeight <= 500 ? 400 : 0) && (at.height < 43.5 || at.width < 43.5)) out.push(`too small for a finger (${Math.round(at.width)}x${Math.round(at.height)}): ${name}`);
  }
  const rest = document.querySelector('.shell__left .world__rest');
  if (rest && rest.scrollHeight > rest.clientHeight + 1) out.push(`the column scrolls: ${rest.scrollHeight} in ${rest.clientHeight}`);
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page is too wide');
  const state = strip
    ? (compact.classList.contains('is-danger') ? 'danger' : compact.classList.contains('is-new') ? 'choice' : go ? (go.classList.contains('is-answer') ? 'answer' : 'order') : compact.classList.contains('is-settled') ? 'settled' : '')
    : line?.classList.contains('gt-said') ? 'said' : line?.dataset.state ?? '';
  const text = (strip ? compact.querySelector('.gt-row, .gt-strip') : line)?.innerText.replace(/\s*\n+\s*/g, ' | ') ?? '';
  if (/undefined|NaN|null/.test(text)) out.push(`nonsense: ${text}`);
  return { out, state, text, opens: (strip ? go : line?.querySelector('.gt-next__btn'))?.dataset.opens ?? null };
};

/** Runs in the page: whether the card with this id is unfolded and in view, and whether it is the only one that is. */
const cardOf = id => {
  const offer = document.querySelector(`[data-offer="${CSS.escape(id)}"]`);
  if (!offer) return 'the card is not there';
  const head = offer.querySelector(':scope > .fold__head');
  if (head && head.getAttribute('aria-expanded') !== 'true') return 'the card is folded';
  const answers = [...offer.querySelectorAll('[data-option]')];
  if (!answers.length) return 'the card has no answers';
  let scroller = offer.parentElement;
  while (scroller && !(/auto|scroll/.test(getComputedStyle(scroller).overflowY) && scroller.scrollHeight > scroller.clientHeight + 1)) scroller = scroller.parentElement;
  const frame = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: innerHeight };
  const box = offer.getBoundingClientRect();
  const shown = Math.min(box.bottom, frame.bottom, innerHeight) - Math.max(box.top, frame.top, 0);
  if (shown < Math.min(box.height, frame.bottom - frame.top) * 0.7) return `only ${Math.round(shown)} of ${Math.round(box.height)} px are in view`;
  const marked = offer.querySelector('[data-option][data-here]');
  if (marked) {
    const b = marked.getBoundingClientRect();
    if (b.bottom > Math.min(frame.bottom, innerHeight) + 1 || b.top < frame.top - 1) return 'the marked answer is out of view';
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    if (!marked.contains(hit)) return `the marked answer is covered by ${hit?.className}`;
  }
  const others = [...document.querySelectorAll('.offers .fold.is-open')].filter(e => e !== offer);
  if (others.length) return `another card is open as well: ${others[0].textContent.slice(0, 30)}`;
  return null;
};

const strip = page => page.locator('.gt-strip').isVisible().catch(() => false);
const settle = page => page.locator('.gt-paid').first().waitFor({ state: 'detached', timeout: 8000 }).catch(() => undefined);
const count = s => (s.game.opportunities ?? []).filter(o => o.expiresTurn >= s.game.turn).length;

const match = async (width, height, faction) => {
  const { browser, page, problems } = await open({ width, height, briefing: 'auto' });
  const found = [];
  const said = [];
  const states = new Set();
  const tally = { offers: 0, most: 0 };
  let n = 0;
  const shot = async name => { if (shots) await page.screenshot({ path: `${shots}/${width}x${height}-${String(++n).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 72 }); };
  const check = async where => {
    await settle(page);
    await page.waitForTimeout(350);
    const seen = await page.evaluate(look);
    seen.out.forEach(text => found.push(`${where}: ${text}`));
    said.push(`${where}: [${seen.state}] ${seen.text}`);
    if (seen.state) states.add(seen.state);
    return seen;
  };
  /** Back to the plain board. */
  const home = async () => {
    const close = page.locator('.dlg__close, .shell__sheet .ui-icon-btn').first();
    if (await close.count()) await close.click().catch(() => undefined);
    if (await page.locator('.gt--compact.is-open').count()) await page.locator('.gt-strip').click();
    await page.waitForTimeout(250);
  };
  /** Presses a button that names an offer, and compares the card that opens with the id on it. */
  const press = async (button, id, where) => {
    const before = await saved(page);
    await button.click({ timeout: 4000 });
    const bad = await page.waitForFunction(id => !!document.querySelector(`[data-offer="${CSS.escape(id)}"][data-here]`), id, { timeout: 6000 })
      .then(async () => { await page.waitForTimeout(950); return page.evaluate(cardOf, id); }, () => 'nothing was marked');
    if (bad) { found.push(`${where}: "Open" leads astray: ${bad}`); await shot('astray'); }
    if (JSON.stringify((await saved(page)).game.opportunities) !== JSON.stringify(before.game.opportunities)) found.push(`${where}: the press gave an answer`);
    tally.offers++;
    tally.most = Math.max(tally.most, count(before));
  };
  /** The line, if it names an offer: once from the plain board, and once with Actions open at another card. */
  const followLine = async (where, seen, twice = false) => {
    if (!seen.opens) return;
    const button = () => page.locator('.gt-go[data-opens], .gt-next__btn[data-opens]').first();
    await press(button(), seen.opens, where);
    if (twice) {
      const other = page.locator(`.offers .fold:not([data-offer="${seen.opens}"]) > .fold__head`).first();
      if (await other.count()) await other.click();
      await home();
      if (await button().isVisible().catch(() => false)) await press(button(), seen.opens, `${where}, with another card open`);
    }
    await home();
  };
  /** Rewrites the save, opens it, and says what the line makes of it. */
  const lay = async (name, change) => {
    const now = structuredClone(before);
    change(now.game, now);
    Object.assign(now.game, { trayGoals: undefined, spareGoals: undefined });
    await page.evaluate(({ next, file: { key, text } }) => localStorage.setItem(key, JSON.stringify({ ...JSON.parse(text), session: next })), { next: now, file });
    await resume(page);
    await page.waitForTimeout(900);
    for (let i = 0; i < 4 && await passCard(page); i++) await page.waitForTimeout(200);
    await clearDialogs(page, problems);
    return check(name);
  };

  await start(page, faction, { guided: false });
  await page.waitForTimeout(800);
  await clearDialogs(page, problems);
  for (let i = 0; i < 6; i++) { await endTurn(page, problems); await clearDialogs(page, problems); }
  await settle(page);
  const phone = await strip(page);
  if (phone) await page.locator('.gt-strip').click();
  await page.locator('button.gt-goal--match', { hasText: 'Choose what you want to win by' }).click();
  // The EU goes for treaties, where the line names offers most of all.
  const wanted = page.locator('.amb__card', { hasText: 'Grand Alliance' });
  if (faction === 'eu' && await wanted.count()) await wanted.first().click();
  await page.waitForTimeout(TURN_MS + 200);
  for (let i = 0; i < 2 && await page.locator('.amb__say').count(); i++) {
    await page.locator('.amb__say').first().click({ timeout: 4000 }).catch(() => undefined);
    await page.waitForTimeout(TURN_MS + 100);
  }
  await clearDialogs(page, problems);
  let before = await saved(page);
  // A match that ends takes its save with it.
  const file = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(k => /autosave/.test(k));
    return { key, text: localStorage.getItem(key) };
  });
  if (!before.game.ambitions?.[faction]) found.push('nothing was declared');

  for (let turn = 7; turn < 13 && !(await isOver(page)); turn++) {
    for (let i = 0; i < 4; i++) {
      const where = `turn ${await turnOf(page)}`;
      const seen = await check(where);
      if (seen.state === 'settled') {
        // The closed strip has no button: what there is to do is behind it.
        if (await page.locator('.gt-go').count()) found.push(`${where}: a dead button on the closed strip`);
        await page.locator('.gt-strip').click();
        const inside = await check(`${where}, open`);
        if (!['given', 'safe', 'said'].includes(inside.state)) found.push(`${where}: the open list says ${inside.state || 'nothing'}`);
        await home();
      }
      if (seen.opens) { await followLine(where, seen); break; }
      const button = page.locator('.gt-go:not(.is-waiting), .gt-next:not(.is-waiting) > .gt-next__btn').first();
      if (seen.state !== 'order' || !await button.isVisible().catch(() => false) || !/Do it/.test(seen.text)) break;
      await button.click({ timeout: 4000 }).catch(() => found.push(`${where}: the button cannot be pressed`));
      await page.waitForTimeout(500);
      await clearDialogs(page, problems);
      if (i === 0 && turn === 7) await shot('after-the-order');
    }
    await endTurn(page, problems);
    await clearDialogs(page, problems);
  }

  // From here on every evening is laid out.
  if (!(await isOver(page))) before = await saved(page);
  const me = faction;
  const rivals = ['usa', 'russia', 'china', 'eu'].filter(f => f !== me);
  const clear = (game, id) => {
    Object.assign(game, {
      turn: 9, outcome: null, activeCrisis: null, nuclearPrompt: null, nuclearReadiness: 'elevated', campaigns: [], attackPlans: [], opportunities: [], flashpoints: [], cardsSeen: [], counters: undefined, pact: null,
      ambitions: { [me]: { id, declaredTurn: 7, stepsDone: 0 } }, usedThisTurn: [], paidThisTurn: {}, actionPoints: { ...game.actionPoints, [me]: 3 }, clocks: undefined, finishLines: undefined,
    });
    Object.assign(game.factions[me].resources, { influencePoints: 180, economicOutput: 260, legitimacy: 60 });
    if (game.track) game.track.streaks = {};
  };
  const treaty = (id, from, name, expiresTurn) => ({
    id, templateId: 'treaty_question', kind: 'treaty', partner: from, title: `${name} offers you a treaty`, text: 'It has been typed twice, so it is meant.', expiresTurn,
    options: [
      { id: 'sign', label: 'Sign it', detail: 'A treaty.', cost: { ap: 0 }, effects: [{ kind: 'treaty', with: from }] },
      { id: 'price', label: 'Ask for more', detail: '+20 influence.', cost: { ap: 1 }, effects: [{ kind: 'resources', delta: { influencePoints: 20 } }] },
      { id: 'refuse', label: 'Refuse', detail: 'Nothing.', cost: { ap: 0 }, effects: [{ kind: 'resources', delta: { influencePoints: 1 } }] },
    ],
  });
  const plain = (id, title, expiresTurn) => ({
    id, templateId: `qa_${id}`, title, text: 'Somebody in a good coat has an idea.', expiresTurn,
    options: ['a', 'b', 'c'].map(o => ({ id: o, label: `Answer ${o}`, detail: '+5 influence.', cost: { ap: 1 }, effects: [{ kind: 'resources', delta: { influencePoints: 5 } }] })),
  });

  // Two treaties with the same words on them, behind a card that is open and one that is on its last turn.
  let seen = await lay('two treaties', game => {
    clear(game, 'diplomatic');
    game.opportunities = [plain('qa1', 'Quiet talk about nothing', 9), plain('qa2', 'A runway nobody asked for', 9), treaty('qa3', 'canada', 'Canada', 10), treaty('qa4', 'norway', 'Norway', 10)];
  });
  if (!seen.opens) found.push('two treaties on the desk, and the line names neither');
  else { await followLine('two treaties', seen, true); if (width === 1440) { await page.locator('.gt-next__btn[data-opens]').click(); await page.waitForTimeout(1000); await shot('open-leads-to-the-card'); } }

  // The vote is said once.
  await lay('a vote', game => {
    clear(game, 'hegemonic');
    const own = Object.values(game.zones).filter(z => z.controller === me);
    const zone = own[0] ?? Object.values(game.zones).find(z => !rivals.includes(z.controller));
    zone.controller = me;
    game.campaigns = [{ zoneId: zone.id, by: rivals[0], against: me, support: 80, startedTurn: 6, lastTurn: 8 }];
  });
  if (phone) await page.locator('.gt-strip').click();
  await page.waitForTimeout(300);
  const twice = await page.evaluate(() => {
    const name = document.querySelector('.alert.is-vote strong')?.textContent;
    if (!name) return 'no alert for the vote';
    const rest = [...document.querySelectorAll('.gt-list strong')].map(e => e.textContent).filter(text => text.includes(name));
    return rest.length ? `the vote in ${name} is also said here: ${rest.join(' / ')}` : null;
  });
  if (twice) found.push(twice);
  await shot('a-vote');
  await home();

  // An ultimatum: the alert opens its card.
  await lay('an ultimatum', game => {
    clear(game, 'economic');
    const zone = Object.values(game.zones).find(z => z.controller === me) ?? Object.values(game.zones)[0];
    zone.controller = me;
    const demand = { kind: 'tribute', resource: 'economicOutput', amount: 60 };
    game.attackPlans = [{ by: rivals[0], zoneId: zone.id, turn: 9, calmBelow: 0, win: 60, bluffOdds: 49, bluff: false, demand, offerId: 'qu', answered: 'open' }];
    game.opportunities = [plain('qa1', 'Quiet talk about nothing', 9), {
      id: 'qu', kind: 'ultimatum', templateId: 'ultimatum', partner: rivals[0], zoneId: zone.id, title: 'Ultimatum', text: 'A statement asks for 60 economy, and calls it a gift.', expiresTurn: 9,
      options: [
        { id: 'pay', label: 'Pay up', detail: '', cost: { ap: 0, eo: 60 }, effects: [{ kind: 'comply', by: rivals[0], demand }] },
        { id: 'refuse', label: 'Refuse', detail: '', cost: { ap: 0 }, effects: [{ kind: 'stand_firm', by: rivals[0] }] },
        { id: 'call', label: 'Call the bluff', detail: '', cost: { ap: 0, ip: 15 }, effects: [{ kind: 'call_bluff', by: rivals[0] }] },
      ],
    }];
  });
  if (phone && !await page.locator('.gt--compact.is-open').count()) await page.locator('.gt-strip').click();
  const alert = page.locator('.alert.is-attack > button');
  if (!await alert.count()) found.push('no alert for the ultimatum');
  else {
    await press(alert, 'qu', 'an ultimatum');
    const sum = await page.evaluate(() => [...document.querySelectorAll('.ult-outcomes li b')].reduce((all, b) => all + parseInt(b.textContent, 10), 0));
    if (sum && sum !== 100) found.push(`the shares of the ultimatum add up to ${sum}`);
    await shot('an-ultimatum');
  }
  await home();

  // A rival at the goal.
  seen = await lay('a rival at the goal', game => {
    clear(game, 'economic');
    game.opportunities = [plain('qa1', 'Quiet talk about nothing', 9), {
      id: 'qc', kind: 'counter', templateId: 'counter', partner: rivals[0], title: 'A rival reads out your books', text: 'The numbers are correct, which is what hurts.', expiresTurn: 9,
      options: [
        { id: 'first', label: 'Pay for an audit', detail: 'Your legitimacy stays where it is.', cost: { ap: 0, eo: 45 }, effects: [{ kind: 'fend', text: 'your legitimacy stays where it is' }] },
        { id: 'second', label: 'Read out theirs', detail: 'Your legitimacy stays where it is.', cost: { ap: 0, ip: 22 }, effects: [{ kind: 'fend', text: 'your legitimacy stays where it is' }] },
      ],
      silence: { text: 'Nobody answers.', effects: [{ kind: 'smear', amount: 9 }] },
    }];
    game.counters = { raised: 1, lastTurn: 9, last: 'review', open: { offerId: 'qc', by: rivals[0], goal: 'economic', about: 'your books' } };
  });
  if (seen.state !== 'answer') found.push(`a rival is at the goal and the line says "${seen.state}"`);
  await shot('a-rival-at-the-goal');
  if (seen.opens) await followLine('a rival at the goal', seen, true);

  // The order is given, and the goal is held.
  for (const [name, wantedState, change] of [
    ['given', 'given', game => { clear(game, 'nobel_peace'); }],
    ['held', 'safe', game => {
      clear(game, 'hegemonic');
      Object.values(game.zones).forEach((z, i) => { if (i < 12) z.controller = me; });
      game.ambitions[me].stepsDone = 2;
    }],
  ]) {
    seen = await lay(name, change);
    for (let i = 0; i < 3 && wantedState === 'given' && seen.state === 'order' && /Do it/.test(seen.text); i++) {
      await page.locator('.gt-go, .gt-next__btn').first().click();
      await page.waitForTimeout(150);
      if (i === 0 && width === 1366) await shot('given-moment');
      await clearDialogs(page, problems);
      seen = await check(`${name}, after an order`);
    }
    if (seen.state === 'settled') {
      await page.locator('.gt-strip').click();
      seen = await check(`${name}, open`);
    }
    await shot(name);
    if (seen.state !== wantedState && !states.has(wantedState)) found.push(`never "${wantedState}": the line says "${seen.state}" (${seen.text.slice(0, 60)})`);
    await home();
  }

  const bad = [...new Set([...found, ...problems])];
  if (bad.length) failed++;
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${faction} ${width}x${height}: ${said.length} looks, states: ${[...states].join(', ')}; ${tally.offers} offers opened, up to ${tally.most} on the table`);
  bad.slice(0, 14).forEach(text => console.log(`       ${text}`));
  if (process.env.TALK) said.forEach(text => console.log(`       . ${text}`));
  await browser.close();
};

(async () => {
  for (const [i, [width, height]] of sizes.entries()) await match(width, height, process.env.POWER ?? POWERS[i]);
  console.log(failed ? `${failed} failed` : 'All good');
  process.exit(failed ? 1 : 0);
})();
