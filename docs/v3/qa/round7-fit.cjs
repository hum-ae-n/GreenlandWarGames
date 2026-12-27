// Whole matches at five sizes with a ruler: after every turn and every order no goal title is cut, nothing lies under the advisor, nothing scrolls
// out of sight without a sign, and the briefing shows the four powers, the numbers, the headline and the way on without scrolling.
// Also takes orders back and compares the save with the one from before.
// Run: node docs/v3/qa/round7-fit.cjs [faction|repro|worst|slip|guide|all] [width height|all] [auto|full] [folder for screenshots]      (URL=http://localhost:PORT)
const { TURN_MS, open, start, turnOf, isOver, passCard, pressEndTurn, saved, selectZone } = require('./helpers.cjs');

const SIZES = [[1440, 900], [1366, 768], [390, 844], [844, 390], [360, 640]];
const [who = 'all', w = 'all', h, mode, shots] = process.argv.slice(2);
const powers = who === 'all' ? ['usa', 'russia', 'china', 'eu'] : who.split(',');
const sizes = w === 'all' ? SIZES : [[Number(w), Number(h)]];
const modes = mode && mode !== 'both' ? [mode] : ['auto', 'full'];
let failed = 0;
/** Screens after each turn of every match with the setting players get. */
const all = [];

/** Runs in the page: everything about the match screen that must be readable and is not. */
const lookAtBoard = () => {
  const out = [];
  const seen = e => { const b = e.getBoundingClientRect(); return b.width > 1 && b.height > 1 && getComputedStyle(e).visibility !== 'hidden'; };
  const box = e => e.getBoundingClientRect();
  const cut = e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1;
  const name = e => (e.textContent ?? '').trim().slice(0, 40);
  const left = document.querySelector('.shell__left');
  if (left && !document.querySelector('.playback')) {
    const rest = left.querySelector('.world__rest');
    const frame = box(rest);
    const goals = [...left.querySelectorAll('.gt-goal')].filter(seen);
    for (const goal of goals) {
      if (cut(goal.querySelector('strong')) || cut(goal.querySelector('.gt-copy'))) out.push(`title cut: ${name(goal.querySelector('strong'))}`);
      if (box(goal).bottom > frame.bottom + 1 || box(goal).top < frame.top - 1) out.push(`goal out of sight: ${name(goal.querySelector('strong'))}`);
    }
    [...left.querySelectorAll('.alert, .alert *, .alerts__folds *, .gt-goal, .gt-finish *')].filter(seen).forEach(e => { if (box(e).right > box(left).right - 4) out.push(`too wide: ${name(e)}`); });
    const advisor = box(left.querySelector('.advisor'));
    [...left.querySelectorAll('.gt-goal, .gt-finish, .alerts, .world__power')].filter(seen).forEach(e => {
      const b = box(e);
      if (Math.min(b.bottom, frame.bottom > b.top && rest.contains(e) ? frame.bottom : b.bottom) - advisor.top > 1) out.push(`under the advisor: ${name(e)}`);
    });
    if (advisor.bottom > innerHeight - 60 || advisor.bottom > box(left).bottom + 1) out.push('advisor out of the column');
    if (rest.scrollHeight > rest.clientHeight + 1) out.push(`the column scrolls: ${rest.scrollHeight} in ${rest.clientHeight}, step ${document.querySelector('.world').dataset.fit}`);
    const rows = [...left.querySelectorAll('.world__power')].filter(e => document.elementFromPoint(box(e).left + 20, box(e).top + 8)?.closest('.world__power') === e);
    if (rows.length !== 4 && !document.querySelector('.dlg, .act-pact, .cd')) out.push(`${rows.length} of 4 powers`);
    window.fits = window.fits ?? {};
    const fit = document.querySelector('.world').dataset.fit.split(' ').filter(Boolean).length;
    window.fits[fit] = (window.fits[fit] ?? 0) + 1;
  }
  [...document.querySelectorAll('.alert strong, .alert small, .alert button')].filter(seen).filter(cut).forEach(e => out.push(`alert cut: ${name(e)}`));
  [...document.querySelectorAll('.alert button:disabled small')].filter(seen).forEach(e => { if (/ AP/.test(e.textContent)) out.push(`no reason on the button: ${name(e)}`); });
  const lines = document.querySelectorAll('.alert').length + Number(/(\d+) more alert/.exec(document.querySelector('.alerts__folds')?.textContent ?? '')?.[1] ?? 0);
  if (lines > 4) out.push(`${lines} alerts`);
  const strip = document.querySelector('.gt-strip strong');
  if (strip && seen(strip) && cut(strip)) out.push(`strip cut: ${name(strip)}`);
  const slip = document.querySelector('.slip');
  if (slip && seen(slip)) {
    const body = slip.querySelector('.slip__body');
    if (body.scrollHeight - body.scrollTop - body.clientHeight > 4 && !slip.matches('.has-more')) out.push('the slip is cut without a sign');
    const goals = document.querySelector('.gt--compact')?.getBoundingClientRect();
    if (goals && Math.min(goals.bottom, box(slip).bottom) - Math.max(goals.top, box(slip).top) > 1 && Math.min(goals.right, box(slip).right) - Math.max(goals.left, box(slip).left) > 1) out.push('the slip lies on the goals');
  }
  const undo = document.querySelector('.undo');
  if (!undo || !seen(undo)) out.push('no undo button');
  else if (innerWidth < 768 && (box(undo).width < 44 || box(undo).height < 44)) out.push('undo is too small for a finger');
  const small = [...document.querySelectorAll('.shell__left *, .slip *, .tabbar *, .cmdbar *')].filter(e => e.childElementCount === 0 && e.textContent.trim() && seen(e) && parseFloat(getComputedStyle(e).fontSize) < 12);
  if (small.length) out.push(`text under 12 px: ${name(small[0])}`);
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page is too wide');
  return out;
};

/** Runs in the page: what of the briefing a player has to scroll to. */
const lookAtBriefing = () => {
  const page = document.querySelector('.briefing');
  if (!page) return null;
  const out = [];
  const body = page.querySelector('.briefing__body').getBoundingClientRect();
  const inBody = (selector, what, fade = 0) => page.querySelectorAll(selector).forEach(e => {
    const b = e.getBoundingClientRect();
    if (b.top < body.top - 1 || b.bottom > body.bottom - fade + 1) out.push(`${what} runs ${Math.round(b.bottom - body.bottom + fade)} px out of view`);
  });
  const inside = (selector, what) => {
    const b = page.querySelector(selector)?.getBoundingClientRect();
    if (!b || b.bottom > innerHeight + 1 || b.right > innerWidth + 1) out.push(`${what} is not in view`);
  };
  if (innerWidth >= 1100) {
    inBody('.powers li', 'a power');
    inBody('.changes', 'the numbers');
    inBody('.third__headline', 'the headline');
  } else inBody('.briefing__powers h3', 'the own rank');
  if (document.querySelector('.briefing__hook')) inside('.briefing__hook', 'the outlook');
  inside('.briefing__continue', 'Continue');
  const words = [...page.querySelectorAll('.briefing__part p, .briefing__part h3, .briefing__part h4, .powers__copy span, blockquote')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline');
  if (words.length) out.push(`cut: ${words[0].textContent.slice(0, 40)}`);
  const body2 = page.querySelector('.briefing__body');
  return { out, hidden: Math.max(0, body2.scrollHeight - body2.clientHeight), foot: Math.round(page.querySelector('.briefing__foot').getBoundingClientRect().height) };
};

const play = async (faction, width, height, briefing) => {
  const { browser, page, problems } = await open({ width, height, briefing });
  const found = new Map();
  const screens = [];
  const hidden = [];
  let looks = 0, undone = 0, refused = 0, n = 0, briefings = 0;
  const shot = async name => { if (shots) await page.screenshot({ path: `${shots}/${width}-${faction}-${briefing}-${String(++n).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 70 }); };
  const note = async (where, list) => {
    for (const text of list) {
      const key = text.replace(/\d+/g, 'n');
      if (!found.has(key)) { found.set(key, { text, where, times: 0 }); if (found.size < 8) await shot(`bad-${key.replace(/\W+/g, '-').slice(0, 30)}`); }
      found.get(key).times++;
    }
  };
  const look = async where => {
    // Sparks fly past the edge of the column for a moment and belong to nobody's height.
    await page.waitForTimeout(120);
    await page.waitForFunction(() => !document.querySelector('.shell__left .juice-burst'), null, { timeout: 3000 }).catch(() => undefined);
    looks++;
    await note(where, await page.evaluate(lookAtBoard));
  };
  const pass = async where => {
    let count = 0;
    const told = new Set();
    for (let i = 0; i < 25 && !(await isOver(page)); i++) {
      if (await passCard(page)) continue;
      if (await page.locator('.dlg').count() === 0) break;
      const dialog = page.locator('.dlg__body').first();
      const label = `${await dialog.getAttribute('aria-label').catch(() => '')} ${await dialog.locator('h2').first().innerText().catch(() => '')}`;
      if (!told.has(label)) { told.add(label); count++; }
      await page.waitForTimeout(TURN_MS);
      // Nothing has its place before the entrance is over.
      if (await page.locator('.briefing').count()) await page.locator('.briefing.is-done').waitFor({ timeout: 4000 }).catch(() => undefined);
      const seen = await page.evaluate(lookAtBriefing);
      if (seen) { briefings++; hidden.push(seen.hidden); await note(where, seen.out); if (briefings % 6 === 2) await shot('briefing'); }
      for (const pick of [dialog.locator('.briefing__continue'), dialog.locator('.crisis-choice-calm'), dialog.locator('button:is(.crisis-primary, .crisis-confirm):enabled'),
        dialog.locator('label.crisis-choice'), dialog.locator('.battle-continue'), dialog.locator('.gp-finale .ui-btn'), dialog.locator('.leader .ui-btn'),
        dialog.getByRole('button', { name: /^(Continue|Skip|Keep playing)$/ }), dialog.locator('.dlg__close')])
        if (await pick.count()) { await pick.first().click({ timeout: 3000 }).catch(() => undefined); break; }
      await page.waitForTimeout(200);
    }
    return count;
  };

  await start(page, faction, { guided: false });
  await page.waitForTimeout(900);
  await pass('the start');
  for (let i = 0; i < 25 && !(await isOver(page)); i++) {
    const turn = await turnOf(page);
    await look(`turn ${turn}`);
    const names = await page.locator('.living-map__zones button').count();
    for (let k = 0, given = 0; k < names && given < 3 && !(await isOver(page)); k++) {
      await page.locator('.living-map__zones button').nth((k * 7 + turn * 3) % names).evaluate(b => { if (b.getAttribute('aria-pressed') !== 'true') b.click(); });
      // Free ground first, as players take it.
      const all = page.locator('.zone-order:enabled').filter({ hasNotText: 'Plan operation' });
      const claim = all.filter({ hasText: 'Claim' });
      const order = turn < 5 && k < names - 4 ? claim : all;
      if (!(await order.count())) continue;
      const before = await saved(page);
      await order.first().click({ timeout: 3000 }).catch(() => undefined);
      await page.waitForTimeout(150);
      if (await page.locator('.dlg').count()) await pass(`turn ${turn}, an order`);
      if (await isOver(page)) break;
      given++;
      await look(`turn ${turn}, order ${given}`);
      if (given === 2) {
        const off = await page.locator('.undo').getAttribute('aria-disabled') === 'true';
        await page.locator('.undo').evaluate(b => b.click());
        await page.waitForTimeout(150);
        const after = await saved(page);
        if (off) refused++;
        else {
          undone++;
          if (JSON.stringify(after) !== JSON.stringify(before)) await note(`turn ${turn}`, ['undo did not give back the match']);
          await look(`turn ${turn}, undone`);
        }
      }
    }
    if (await isOver(page)) break;
    if (turn % 5 === 2) await shot('board');
    await pressEndTurn(page);
    await page.waitForFunction(() => !document.querySelector('.playback') && document.querySelector('.ending, .dlg, .act-pact, .cd, .slip'), null, { timeout: 60000 })
      .catch(() => problems.push(`turn ${turn}: nothing followed it`));
    if (await isOver(page)) break;
    screens.push(await pass(`after turn ${turn}`));
  }
  const share = Math.round(100 * screens.filter(s => s <= 2).length / Math.max(1, screens.length));
  const fits = await page.evaluate(() => window.fits ?? {}).catch(() => ({}));
  if (briefing === 'auto') all.push(...screens);
  const bad = found.size + problems.length > 0 || Math.max(...screens) > 3;
  if (bad) failed++;
  console.log(`${bad ? 'FAIL' : 'ok  '} ${faction} ${width}x${height} ${briefing}: ${screens.length} turns, ${looks} looks, ${briefings} briefings (below the fold ${Math.max(0, ...hidden)} px at most), `
    + `screens <=2 on ${share}%, longest ${Math.max(...screens)}, undone ${undone}, refused ${refused}, steps ${JSON.stringify(fits)}`);
  found.forEach(({ text, where, times }) => console.log(`       ${times}x ${text}   (${where})`));
  problems.slice(0, 5).forEach(p => console.log(`       ${p}`));
  await browser.close();
};

/** Three free zones on turn 1, and one more on turn 2: the evening on which the column gave up (ISS-268). */
const repro = async (width, height) => {
  const { browser, page, problems } = await open({ width, height, briefing: 'full' });
  await start(page, 'russia', { guided: false, difficulty: 'Diplomat' });
  await page.waitForTimeout(900);
  const clear = async () => {
    for (let i = 0; i < 12; i++) {
      if (await passCard(page)) continue;
      if (!await page.locator('.dlg').count()) break;
      await page.waitForTimeout(TURN_MS);
      await page.locator('.briefing__continue, .leader .ui-btn, .crisis-choice-calm, button:is(.crisis-primary, .crisis-confirm):enabled, .dlg__close').first().click().catch(() => undefined);
      await page.waitForTimeout(250);
    }
  };
  const claim = async most => {
    const names = await page.locator('.living-map__zones button').allInnerTexts();
    for (const name of names) {
      if (most <= 0) break;
      await selectZone(page, name.split('\n')[0]).catch(() => undefined);
      const order = page.locator('.zone-order:enabled', { hasText: 'Claim' });
      if (!await order.count()) continue;
      await order.first().click();
      await page.waitForTimeout(200);
      most--;
    }
  };
  await clear();
  await claim(3);
  await pressEndTurn(page);
  await page.waitForTimeout(600);
  await clear();
  await claim(1);
  await page.waitForTimeout(500);
  const out = await page.evaluate(lookAtBoard);
  if (shots) await page.screenshot({ path: `${shots}/${width}-repro.jpg`, type: 'jpeg', quality: 80 });
  if (out.length || problems.length) failed++;
  console.log(`${out.length || problems.length ? 'FAIL' : 'ok  '} ISS-268 at ${width}x${height}: ${[...out, ...problems].join('; ') || 'clean'}`);
  await browser.close();
};

/** The fullest evening the rules allow: a rival about to win, three campaigns, a pact, a crisis put off, an offer that ends and a contest. */
const worst = async (width, height) => {
  const { browser, page, problems } = await open({ width, height, briefing: 'auto' });
  await start(page, 'usa', { guided: false });
  await page.waitForTimeout(900);
  const session = await saved(page);
  const { game } = session;
  const own = Object.values(game.zones).filter(z => z.controller === 'usa');
  Object.values(game.zones).filter(z => z.controller !== 'usa').slice(0, 14).forEach(z => { z.controller = 'russia'; });
  Object.assign(game, {
    turn: 12, year: 2032, season: 'winter', nuclearReadiness: 'defcon3', cardsSeen: [],
    campaigns: own.slice(0, 3).map((z, i) => ({ zoneId: z.id, by: ['china', 'eu', 'russia'][i], against: 'usa', support: [70, 50, 35][i], startedTurn: 10, lastTurn: 11 })),
    pact: { against: 'usa', members: ['china', 'eu'], startedTurn: 11 },
    activeCrisis: { id: 'qa', type: 'nuclear_accident', title: 'Ally requests aid', description: 'Canada asks.', urgency: 'urgent', severity: 'major', turnsToRespond: 2, dueTurn: 13, deferred: 1, deferredTurn: 12,
      affectedFactions: ['usa'], choices: [{ id: 'c', label: 'Talks', description: 'Talks', consequences: {} }] },
    opportunities: [{ id: 'o', templateId: 'qa', title: 'Volunteers gather in Kara Sea', text: 'An offer.', expiresTurn: 12, options: [{ id: 'a', label: 'Yes', detail: '', cost: { ap: 1 }, effects: [] }] }],
    trayGoals: undefined, spareGoals: undefined,
  });
  game.factions.usa.resources.influencePoints = 5;
  await page.evaluate(next => {
    const key = Object.keys(localStorage).find(k => /autosave/.test(k));
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), session: next }));
  }, session);
  await page.reload();
  await page.locator('.title-item--continue').click();
  await page.locator('.shell').waitFor();
  await page.waitForTimeout(900);
  for (let i = 0; i < 6; i++) {
    if (await passCard(page)) continue;
    if (!await page.locator('.dlg').count()) break;
    await page.waitForTimeout(TURN_MS);
    await page.locator('.briefing__continue, .crisis-choice-calm, .leader .ui-btn, .dlg__close').first().click().catch(() => undefined);
    await page.waitForTimeout(250);
  }
  const out = await page.evaluate(lookAtBoard);
  const near = await page.locator('.fin').count();
  if (!near) out.push('no countdown on the screen');
  if (shots) await page.screenshot({ path: `${shots}/${width}-worst.jpg`, type: 'jpeg', quality: 80 });
  if (await page.locator('.gt-strip').isVisible().catch(() => false)) {
    await page.locator('.gt-strip').click();
    await page.waitForTimeout(400);
    if (shots) await page.screenshot({ path: `${shots}/${width}-worst-open.jpg`, type: 'jpeg', quality: 80 });
    const cut = await page.evaluate(() => [...document.querySelectorAll('.gt-drop strong')].filter(e => e.scrollHeight > e.clientHeight + 1).map(e => e.textContent));
    cut.forEach(text => out.push(`cut in the list: ${text}`));
  }
  if (out.length || problems.length) failed++;
  console.log(`${out.length || problems.length ? 'FAIL' : 'ok  '} the fullest evening at ${width}x${height}: ${[...out, ...problems].join('; ') || 'clean'}`);
  await browser.close();
};

/** On a phone with a zone open, an answer and what a leader says to it: all of it can be read, or there is a sign and a way to it (ISS-265). */
const slips = async (width, height) => {
  const { browser, page, problems } = await open({ width, height, briefing: 'auto' });
  await start(page, 'usa', { guided: false });
  await page.waitForTimeout(900);
  const session = await saved(page);
  session.game.activeCrisis = {
    id: 'qa', type: 'air_incident', title: 'Two planes and no manners', description: 'They were rude.', urgency: 'urgent', severity: 'major', turnsToRespond: 1, dueTurn: 1, affectedFactions: ['usa'],
    choices: [{ id: 'c', label: 'Send up fighters', description: 'Loud.', consequences: { economicChange: -10, leaderReaction: { leader: 'putin', context: 'threat' } } }],
  };
  await page.evaluate(next => {
    const key = Object.keys(localStorage).find(k => /autosave/.test(k));
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), session: next }));
  }, session);
  await page.reload();
  await page.locator('.title-item--continue').click();
  await page.locator('.shell').waitFor();
  for (let i = 0; i < 12 && !await page.locator('.slip').count(); i++) {
    await page.waitForTimeout(TURN_MS + 200);
    if (await passCard(page)) continue;
    // The answer first, then the button that confirms it.
    const confirm = page.locator('button:is(.crisis-primary, .crisis-confirm):enabled');
    await (await confirm.count() ? confirm : page.locator('label.crisis-choice, .briefing__continue, .leader .ui-btn')).first().click({ timeout: 1500 }).catch(() => undefined);
  }
  await selectZone(page, 'Alaska Coast');
  await page.waitForTimeout(700);
  const out = await page.evaluate(lookAtBoard);
  if (shots) await page.screenshot({ path: `${shots}/${width}-slip.jpg`, type: 'jpeg', quality: 80 });
  const more = page.locator('.slip .tell-more').first();
  const signed = await more.count() > 0;
  if (signed) {
    await more.click();
    await page.waitForTimeout(500);
    if (shots) await page.screenshot({ path: `${shots}/${width}-slip-open.jpg`, type: 'jpeg', quality: 80 });
  }
  const line = await page.locator('.slip .leader-says, .slip .voice--leader').first().boundingBox().catch(() => null);
  const slip = await page.locator('.slip').boundingBox().catch(() => null);
  if (!line || !slip) out.push('no slip with a leader on it');
  else if (line.y + line.height > slip.y + slip.height + 1) out.push('the leader is still cut when the slip is open');
  if (out.length || problems.length) failed++;
  console.log(`${out.length || problems.length ? 'FAIL' : 'ok  '} a leader on the slip at ${width}x${height}: ${[...out, ...problems].join('; ') || `readable${signed ? ' after one tap on More' : ' at once'}`}`);
  await browser.close();
};

/** The guide keeps off the goals and the orders, also on the smallest phone (ISS-274). */
const guide = async (width, height) => {
  const { browser, page } = await open({ width, height, instant: false });
  await start(page, 'usa', { guided: true });
  await page.waitForTimeout(1500);
  for (let i = 0; i < 8 && await page.locator('.dlg, .cutscene, .cd').count(); i++) {
    if (!await passCard(page)) await page.locator('.dlg .ui-btn, .dlg__close').last().click().catch(() => undefined);
    await page.waitForTimeout(500);
  }
  const out = [];
  for (const zone of ['North Pole', 'Murmansk', 'Fram Strait', 'Alaska Coast']) {
    await selectZone(page, zone);
    await page.waitForTimeout(1300);
    out.push(...await page.evaluate(zone => {
      const c = document.querySelector('.guide__card.is-ready')?.getBoundingClientRect();
      if (!c) return [];
      return ['.stage__zone', '.tabbar', '.cmdbar', '.topbar', '[data-guide="goals"]', '.endturn__btn'].flatMap(selector => {
        const b = [...document.querySelectorAll(selector)].map(e => e.getBoundingClientRect()).find(r => r.height > 0);
        if (!b) return [];
        const w = Math.min(c.right, b.right) - Math.max(c.left, b.left), h = Math.min(c.bottom, b.bottom) - Math.max(c.top, b.top);
        // On the smallest phone the card of the walkthrough may lie on the lower edge of the closed goals line.
        return w > 1 && h > (selector === '[data-guide="goals"]' ? 12 : 1) ? [`${zone}: ${Math.round(w)}x${Math.round(h)} of ${selector}`] : [];
      });
    }, zone));
    if (shots) await page.screenshot({ path: `${shots}/${width}-guide-${zone.split(' ')[0]}.jpg`, type: 'jpeg', quality: 75 });
  }
  if (out.length) failed++;
  console.log(`${out.length ? 'FAIL' : 'ok  '} the guide at ${width}x${height}: ${out.join('; ') || 'covers nothing'}`);
  await browser.close();
};

(async () => {
  const phones = SIZES.filter(([a, b]) => a < 768 || b < 500);
  if (who === 'all' || who === 'slip') for (const [width, height] of phones) await slips(width, height);
  if (who === 'all' || who === 'guide') for (const [width, height] of phones) await guide(width, height);
  if (who === 'all' || who === 'worst') for (const [width, height] of SIZES) await worst(width, height);
  if (who === 'all' || who === 'repro') for (const [width, height] of [[1440, 900], [1366, 768]]) await repro(width, height);
  if (!['repro', 'worst', 'slip', 'guide'].includes(who)) for (const [width, height] of sizes) for (const faction of powers) for (const briefing of modes) await play(faction, width, height, briefing);
  const few = Math.round(100 * all.filter(n => n <= 2).length / Math.max(1, all.length));
  if (all.length) console.log(`at most two screens after ${few}% of ${all.length} turns`);
  if (all.length >= 60 && few < 85) failed++;
  console.log(failed ? `${failed} failed` : 'All good');
  process.exit(failed ? 1 : 0);
})();
