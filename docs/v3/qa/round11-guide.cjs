// "Show me", played as a first visitor would: by touch at 360x640, 412x915 and 844x390, by mouse at 1366x768, once with the keys
// alone, once left at each step, once asked for in a match that began without it. At every step: at most 12 words, the light on
// the screen and on a control that a press reaches, the card beside it and clear of End turn and the card of the zone.
// The zone that was claimed must still be held on turn 5. Fails with the findings and exit code 1.
// The question before End turn must never come while the walkthrough runs.
// Round 11: no card on the chosen hexagon or on the controls that are needed next, at six sizes.
// Run: URL=http://localhost:4215 node docs/v3/qa/round11-guide.cjs [only: touch|keys|skip|replay|undo|bar] [folder for pictures]
const { chromium } = require('playwright');
const { URL, saved } = require('./helpers.cjs');

const [only = '', shots] = process.argv.slice(2);
// Sizes can be narrowed: SIZE=390x844:usa,1440x900:usa

const wants = part => !only || only === 'all' || only === part;
const SIZES = process.env.SIZE ? process.env.SIZE.split(',').map(x => { const [wh, p] = x.split(':'); const [w, h] = wh.split('x').map(Number); return [w, h, p]; }) : [[360, 640, 'usa'], [390, 844, 'usa'], [412, 915, 'china'], [844, 390, 'russia'], [1366, 768, 'eu'], [1440, 900, 'usa']];
const isPhone = (w, h) => w < 768 || h < 501;
const STEPS = 10;
const HELD_UNTIL = 5;
const problems = [];
const wrong = (where, what) => { problems.push(`${where}: ${what}`); console.log(`  !! ${where}: ${what}`); };

let browser;
const visit = async (w, h, { seen = false } = {}) => {
  const phone = isPhone(w, h);
  const context = await browser.newContext({ viewport: { width: w, height: h }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const page = await context.newPage();
  page.on('pageerror', e => wrong(`${w}x${h}`, `page error: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') wrong(`${w}x${h}`, `console: ${m.text().slice(0, 200)}`); });
  if (seen) await page.addInitScript(() => {
    if (!localStorage.arctic_dominion_settings) localStorage.arctic_dominion_settings = JSON.stringify({ intro: 'off', briefing: 'auto' });
    if (!localStorage.arctic_dominion_guide) localStorage.arctic_dominion_guide = JSON.stringify({ seen: true, edition: 2, tips: [], progress: null });
  });
  await page.goto(URL);
  return { page, phone, context, where: `${w}x${h}` };
};

const POWERS = ['usa', 'russia', 'china', 'eu'];
const begin = async ({ page }, power) => {
  await page.locator('.title-item--main:not(.title-item--continue)').first().click();
  await page.locator('.pick-start').first().waitFor();
  await page.locator('.pick-start').nth(POWERS.indexOf(power)).click();
  for (let i = 0; i < 80 && !await page.locator('.shell').count(); i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
  await page.locator('.shell').waitFor();
};

/** Runs in the page: the card, its light, and what a press on the light would reach. */
const look = () => {
  const card = document.querySelector('.guide__card.is-ready');
  if (!card || getComputedStyle(card).visibility === 'hidden') return null;
  const box = e => { const { left, top, width, height } = e.getBoundingClientRect(); return { left, top, right: left + width, bottom: top + height }; };
  const ring = document.querySelector('.guide__ring:not(.is-also)');
  const lit = ring && box(ring);
  const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const own = box(card);
  const text = card.querySelector('.guide__text').textContent;
  const found = [];
  const words = text.split(/\s+/).length;
  if (words > 12) found.push(`${words} words: ${text}`);
  if (own.left < 0 || own.top < 0 || own.right > innerWidth + 0.5 || own.bottom > innerHeight + 0.5) found.push('the card leaves the screen');
  if (lit) {
    if (over(own, lit)) found.push('the card covers its target');
    if (lit.left < 0 || lit.top < 0 || lit.right > innerWidth || lit.bottom > innerHeight) found.push('the light leaves the screen');
    const at = document.elementFromPoint((lit.left + lit.right) / 2, (lit.top + lit.bottom) / 2);
    if (!at || at.closest('.guide')) found.push('the light is covered by the guide');
  }
  for (const s of ['.endturn__btn', '.stage__zone', '.briefing__continue', '.playback__skip', '.flow']) {
    const e = [...document.querySelectorAll(s)].find(x => x.offsetWidth && getComputedStyle(x).visibility !== 'hidden');
    if (e && !card.closest('.dlg__body') !== !!e.closest('.dlg') && over(own, box(e))) found.push(`the card covers ${s}`);
  }
  const shared = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const chosen = document.querySelector('.living-map__zones [aria-pressed="true"]')?.dataset.zone;
  const map = document.querySelector('.living-map');
  let hex = null;
  if (chosen && map && !card.closest('.dlg')) {
    // The hexagon on the screen, from the button that the map keeps over it.
    const [cx, cy, z] = map.dataset.view.split(',').map(Number);
    const on = map.getBoundingClientRect();
    const li = document.querySelector(`.living-map__zones [data-zone="${chosen}"]`).parentElement;
    const wx = parseFloat(li.style.getPropertyValue('--x')), wy = parseFloat(li.style.getPropertyValue('--y'));
    if (!Number.isNaN(wx)) {
      const x = on.left + on.width / 2 + (wx - cx) * z, y = on.top + on.height / 2 + (wy - cy) * z;
      const R = 100 * z, H = Math.sqrt(3) * R;
      hex = { left: x - R, right: x + R, top: y - H / 2, bottom: y + H / 2 };
      const shown = { left: Math.max(hex.left, on.left), right: Math.min(hex.right, on.right), top: Math.max(hex.top, on.top), bottom: Math.min(hex.bottom, on.bottom) };
      const area = shared(shown, shown);
      if (area > 0 && shared(own, shown) > 0.05 * area) found.push(`the card covers ${Math.round(100 * shared(own, shown) / area)}% of the chosen hexagon`);
    }
  }
  for (const s of ['.act-tabs', '.act-block', '.zone-note', '.zone-report-slot', '.briefing__head', '.briefing__score', '.briefing__next', '.briefing__hook', '.briefing__continue', '.slip__line']) {
    for (const e of document.querySelectorAll(s)) {
      if (!e.offsetWidth || (!!card.closest('.dlg__body') !== !!e.closest('.dlg'))) continue;
      const list = e.closest('.shell__section, .stage__zone-body, .briefing__body');
      const r = box(e);
      const v = list ? box(list) : r;
      const part = { left: r.left, right: r.right, top: Math.max(r.top, v.top), bottom: Math.min(r.bottom, v.bottom) };
      if (part.bottom > part.top && over(own, part)) found.push(`the card covers ${s}`);
    }
  }
  for (const b of card.querySelectorAll('button:not(.guide__reach)')) {
    const r = b.getBoundingClientRect();
    if (r.height < 39.5) found.push(`"${b.textContent}" is ${r.height.toFixed(0)} px high`);
  }
  const step = Number(/step (\d+)/.exec(card.getAttribute('aria-label'))?.[1] ?? 0);
  return { step, text, lit, own, found, label: card.getAttribute('aria-label'), film: !!document.querySelector('.playback'), next: !!card.querySelector('.guide__go'), zone: /^Nobody owns/.test(text) };
};

const settled = async page => {
  let last = null;
  for (let i = 0; i < 25; i++) {
    const now = await page.evaluate(look);
    if (now && last && JSON.stringify(now) === JSON.stringify(last)) return now;
    last = now;
    await page.waitForTimeout(220);
  }
  return last;
};

/** Windows that the walkthrough leaves to the player: a leader, a crisis, a cut scene, the question before End turn. */
const answer = async ({ page, phone }) => {
  // The card of the briefing comes a moment after its window.
  if (await page.locator('.briefing').count()) {
    await page.waitForTimeout(1800);
    if (await page.locator('.guide__card').count()) return false;
  }
  const picks = [
    page.locator('.dlg .ui-btn--primary:not(:disabled):visible'), page.locator('.dlg button:is(.crisis-primary, .crisis-confirm):not(:disabled):visible'),
    page.locator('.dlg label.crisis-choice:visible, .dlg .crisis-choice-calm:visible'),
    page.locator('.dlg button:visible', { hasText: /^(Continue|End turn|Skip)/ }), page.locator('.cd button:visible, .act-pact button:visible, [data-scene] button:visible'),
  ];
  for (const pick of picks) if (await pick.count()) {
    await (phone ? pick.first().tap({ timeout: 1500 }) : pick.first().click({ timeout: 1500 })).catch(() => undefined);
    return true;
  }
  return false;
};

const press = async ({ page, phone }, { left, right, top, bottom }) => {
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  if (phone) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
};

/** Does what each card says, by pressing the thing that is lit. Returns the cards. */
const walk = async (visitor, { until = () => false, keys = false, onCard } = {}) => {
  const { page, phone, where } = visitor;
  const cards = [];
  let same = 0;
  for (let i = 0; i < 90; i++) {
    if (await page.locator('.prompt').count()) wrong(where, 'the walkthrough is asked whether the turn may end');
    const card = await settled(page);
    if (!card) {
      if (!await answer(visitor)) await page.waitForTimeout(400);
      continue;
    }
    const at = `${where} step ${card.step || card.label}`;
    const again = cards.length > 0 && cards[cards.length - 1].text === card.text;
    if (!again) {
      cards.push(card);
      console.log(`  ${String(card.step || '-').padStart(2)}  ${card.lit ? 'lit ' : 'dark'}  ${card.text}`);
      card.found.forEach(f => wrong(at, f));
      if (card.step && !card.film && !card.lit) wrong(at, `no light: ${card.text}`);
      if (shots) await page.screenshot({ path: `${shots}/walk-${where}-${String(cards.length).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
      same = 0;
    } else if (++same > 6) {
      wrong(at, `stuck on "${card.text}"`);
      return cards;
    }
    if (await onCard?.(card, again)) return cards;
    if (until(card)) return cards;
    if (/the end/.test(card.label)) {
      await (phone ? page.locator('.guide__go').tap() : page.locator('.guide__go').click());
      return cards;
    }
    if (card.film) await page.waitForTimeout(500);
    else if (keys) await keyPress(page);
    else if (card.next && !card.zone) await (phone ? page.locator('.guide__go').tap() : page.locator('.guide__go').click()).catch(() => undefined);
    else if (card.lit) await press(visitor, card.lit);
    else await page.locator('.guide__go').first().click({ timeout: 1500 }).catch(() => undefined);
    await page.waitForTimeout(500);
  }
  wrong(where, 'the walkthrough did not end');
  return cards;
};

/** Tabs to the card's own button, or presses what has the focus when the card has taken the keyboard there. */
const keyPress = async page => {
  for (let i = 0; i < 150; i++) {
    const at = await page.evaluate(() => {
      const e = document.activeElement;
      const lit = document.querySelector('.guide__ring:not(.is-also)')?.getBoundingClientRect();
      const b = e?.getBoundingClientRect();
      const onLit = lit && b && b.width > 20 && Math.abs(b.left + b.width / 2 - lit.left - lit.width / 2) < 14 && Math.abs(b.top + b.height / 2 - lit.top - lit.height / 2) < 60;
      return { go: !!e?.matches('.guide__go, .guide__reach'), onLit: !!onLit && e.tagName === 'BUTTON', cont: !!e?.matches('.briefing__continue') };
    });
    if (at.go || at.onLit || at.cont) return page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
  }
  return null;
};

const complete = (cards, where, most = STEPS) => {
  const got = new Set(cards.map(c => c.step));
  for (let s = 1; s <= most; s++) if (!got.has(s) && s !== 7) wrong(where, `step ${s} never came`);
  if (!got.has(7)) console.log('  (the film was over before its card)');
};

const holds = async (visitor, zones) => {
  const { page, where } = visitor;
  for (let i = 0; i < 60; i++) {
    const { game } = await saved(page);
    if (game.turn >= HELD_UNTIL) {
      if (!zones.length) wrong(where, 'no zone was claimed');
      zones.forEach(id => { if (game.zones[id].controller !== game.playerFaction) wrong(where, `${id} was lost by turn ${game.turn}`); });
      return;
    }
    if (await page.locator('.playback__skip').count()) await page.locator('.playback__skip').click({ timeout: 1000 }).catch(() => undefined);
    else if (await page.locator('.dlg, .act-pact, .cd').count()) {
      if (!await answer(visitor)) await page.locator('.briefing__continue').click({ timeout: 1000 }).catch(() => undefined);
    } else await page.locator('.endturn__btn').click({ timeout: 1000 }).catch(() => undefined);
    await page.waitForTimeout(700);
  }
  wrong(where, `turn ${HELD_UNTIL} never came`);
};
const claimed = async page => {
  const { game } = await saved(page);
  return (game.log ?? []).filter(e => e.kind === 'claim' && e.actor === game.playerFaction).map(e => e.zoneId);
};

/** The numbers of the top bar on upright phones: none cut, none covered, each explains itself with a tap. */
const topBar = async () => {
  for (const w of [360, 390, 412, 430, 844]) {
    const visitor = await visit(w, w === 844 ? 390 : 800, { seen: true });
    const { page, where } = visitor;
    await begin(visitor, 'russia');
    for (let i = 0; i < 6; i++) { await answer(visitor); await page.waitForTimeout(400); }
    // The widest numbers a match can bring.
    const found = await page.evaluate(() => {
      const out = [];
      const bar = document.querySelector('.topbar');
      document.querySelectorAll('.stat-chip__value').forEach(e => { e.textContent = /%/.test(e.textContent) ? '100%' : '999'; });
      document.querySelectorAll('.stat-chip small').forEach(e => { e.textContent = '+99'; });
      document.querySelectorAll('.topbar *, .tabbar *').forEach(e => {
        const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
        if (!own || e.closest('.topbar__sr') || !e.offsetWidth) return;
        const r = e.getBoundingClientRect();
        if (r.left < 0 || r.right > innerWidth + 0.5) out.push(`"${e.textContent}" is cut at the edge`);
        if (parseFloat(getComputedStyle(e).fontSize) < 11) out.push(`"${e.textContent}" is ${getComputedStyle(e).fontSize}`);
      });
      const chips = [...document.querySelectorAll('.stat-chip')].map(e => e.getBoundingClientRect());
      chips.forEach((r, i) => { if (i && r.left < chips[i - 1].right - 0.5) out.push(`resource ${i + 1} lies on the one before it`); });
      document.querySelectorAll('.topbar button, .tabbar button').forEach(b => {
        const r = b.getBoundingClientRect();
        if (r.width && Math.min(r.width, r.height) < 39.5) out.push(`${b.getAttribute('aria-label')} is ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
      });
      if (document.documentElement.scrollWidth > innerWidth || bar.scrollWidth > bar.clientWidth + 1) out.push('wider than the screen');
      return out;
    });
    found.forEach(f => wrong(`${where} bar`, f));
    for (const chip of await page.locator('.stat-chip').all()) {
      await chip.tap();
      const said = page.locator('.stat-chip__about');
      const box = await said.boundingBox().catch(() => null);
      if (!box || box.x < 0 || box.x + box.width > w) wrong(`${where} bar`, 'a number does not explain itself');
    }
    for (const name of ['End turn', 'Undo', 'World', 'Actions', 'Military', 'Log', 'More'])
      if (await page.getByRole('button', { name, exact: true }).count() !== 1) wrong(`${where} bar`, `no button is called exactly "${name}"`);
    if (shots) await page.screenshot({ path: `${shots}/bar-${where}.jpg`, type: 'jpeg', quality: 70, scale: 'css' });
    console.log(`bar ${where}: ${found.length} findings`);
    await visitor.context.close();
  }
};

(async () => {
  browser = await chromium.launch();
  if (wants('touch')) for (const [w, h, power] of SIZES) {
    console.log(`\n${w}x${h} as ${power}`);
    const visitor = await visit(w, h);
    await begin(visitor, power);
    complete(await walk(visitor), visitor.where);
    await holds(visitor, await claimed(visitor.page));
    await visitor.context.close();
  }
  if (wants('keys')) {
    console.log('\nkeys only, 1366x768');
    const visitor = await visit(1366, 768);
    await begin(visitor, 'usa');
    complete(await walk(visitor, { keys: true }), 'keys');
    await visitor.context.close();
  }
  if (wants('skip')) for (let step = 1; step <= STEPS; step++) {
    const visitor = await visit(412, 915);
    const { page } = visitor;
    await begin(visitor, 'usa');
    let left = false;
    await walk(visitor, {
      onCard: async card => {
        if (card.step < step) return false;
        const skip = page.getByRole('button', { name: 'Skip guide', exact: true });
        if (!await skip.count()) wrong(`skip ${step}`, 'no Skip');
        await skip.tap({ timeout: 2000 }).then(() => { left = card.step; }, e => wrong(`skip ${step}`, e.message.split('\n')[0]));
        return true;
      },
    });
    await page.waitForTimeout(400);
    if (await page.locator('.guide__card').count()) wrong(`skip ${step}`, 'the card stays');
    await page.reload();
    await page.locator('.title-item--continue').click();
    await page.locator('.shell').waitFor();
    await page.waitForTimeout(3500);
    if (await page.locator('.guide__card').count()) wrong(`skip ${step}`, 'the card is back after a reload');
    console.log(`skipped at step ${left}`);
    await visitor.context.close();
  }
  if (wants('replay')) {
    console.log('\nasked for on turn 3 of a match without it, 412x915, with a reload in the middle');
    const visitor = await visit(412, 915, { seen: true });
    const { page } = visitor;
    await begin(visitor, 'china');
    for (let i = 0; i < 40 && (await saved(page)).game.turn < 3; i++) {
      if (await page.locator('.playback__skip').count()) await page.locator('.playback__skip').click({ timeout: 1000 }).catch(() => undefined);
      else if (!await answer(visitor)) await page.locator('.endturn__btn').click({ timeout: 1000 }).catch(() => undefined);
      await page.waitForTimeout(600);
    }
    for (let i = 0; i < 8; i++) { if (await page.locator('.playback__skip').count()) await page.locator('.playback__skip').click().catch(() => undefined); await answer(visitor); await page.waitForTimeout(500); }
    if (await page.locator('.guide').count()) wrong('replay', 'the walkthrough runs unasked');
    await page.getByRole('button', { name: 'More', exact: true }).tap();
    await page.getByRole('button', { name: 'How to play', exact: true }).tap();
    const again = page.getByRole('dialog').getByRole('button', { name: /Show me/ });
    await again.first().waitFor({ timeout: 8000 }).catch(() => undefined);
    if (!await again.count()) wrong('replay', 'How to play has no "Show me" in this match');
    else {
      await again.first().tap();
      const first = await walk(visitor, { until: card => card.step >= 4 });
      await page.reload();
      await page.locator('.title-item--continue').click();
      await page.locator('.shell').waitFor();
      const rest = await walk(visitor);
      if (rest[0] && rest[0].step && rest[0].step < 4) wrong('replay', `after the reload it began at step ${rest[0].step}`);
      complete([...first, ...rest, { step: 2 }], 'replay');
    }
    await visitor.context.close();
  }
  if (wants('undo')) {
    const visitor = await visit(412, 915);
    await begin(visitor, 'eu');
    await walk(visitor, { until: card => card.step >= 3 });
    await visitor.page.getByRole('button', { name: 'Undo', exact: true }).tap();
    const card = await settled(visitor.page);
    if (card?.step !== 2) wrong('undo', `after Undo the card is at step ${card?.step}`);
    console.log(`undo: back at step ${card?.step}`);
    await visitor.context.close();
  }
  if (wants('bar')) await topBar();
  await browser.close();
  console.log(problems.length ? `\n${problems.length} findings:\n${problems.join('\n')}` : '\nNothing wrong.');
  process.exitCode = problems.length ? 1 : 0;
})();
