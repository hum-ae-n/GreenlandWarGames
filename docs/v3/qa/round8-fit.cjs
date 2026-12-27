// Phones with a ruler. At turns 1, 7 and 15 every sheet, panel, dialog and card is opened and measured: no button can be
// left under the dock or outside the window, no text shows below a foot that stays put, every dialog has a title in view,
// no text is under 12 px and no main order is a target under 44 px. Also: an attack on a chosen target is whole without
// scrolling, a sheet at the side leaves the map beside it, and the last ambition can be scrolled clear of its button.
// Run: node docs/v3/qa/round8-fit.cjs [faction] [width height|all] [folder for screenshots]      (URL=http://localhost:PORT)
const { TURN_MS, open, start, turnOf, isOver, passCard, pressEndTurn } = require('./helpers.cjs');

const SIZES = [[360, 640], [390, 844], [844, 390]];
const TURNS = [1, 7, 15];
const [who = 'russia', w = 'all', ...rest] = process.argv.slice(2);
const [h, shots] = w === 'all' ? [undefined, rest[0]] : rest;
const sizes = w === 'all' ? SIZES : [[Number(w), Number(h)]];
const found = new Map();
const note = (where, what) => { if (!found.has(what)) found.set(what, where); };

/** Runs in the page, on one open surface. */
const measure = surface => {
  const out = [];
  const root = [...document.querySelectorAll(surface)].pop();
  if (!root) return out;
  const box = e => e.getBoundingClientRect();
  const shown = e => { const b = box(e); const s = getComputedStyle(e); return b.width > 2 && b.height > 2 && e.checkVisibility() && s.visibility !== 'hidden' && s.opacity !== '0'; };
  const name = e => `${e.className && typeof e.className === 'string' ? e.className.split(' ')[0] : e.tagName} "${(e.textContent ?? '').trim().slice(0, 30)}"`;
  const scrollers = [root, ...root.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY));
  const where = scrollers.map(e => e.scrollTop);
  const isDialog = surface === '.dlg__body';
  if (isDialog) {
    const title = [...root.querySelectorAll('h1, h2, h3, [role="heading"]')].find(shown);
    if (!title || box(title).bottom > innerHeight || box(title).top < 0) out.push('no title in view');
  }
  for (const e of root.querySelectorAll('*')) {
    if (!shown(e) || e.closest('svg, [aria-hidden="true"]')) continue;
    const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    const size = parseFloat(getComputedStyle(e).fontSize);
    // Text for screen readers only is clipped to a dot.
    if (own && !e.closest('.act-block .zone-level') && size < 11.9 && box(e).width > 4) out.push(`text of ${size}px: ${name(e)}`);
  }
  // What stays at the foot of a scroller must be the last thing to be seen there.
  for (const scroller of scrollers) {
    const feet = [...scroller.querySelectorAll('*')].filter(e => shown(e) && getComputedStyle(e).position === 'sticky' && getComputedStyle(e).bottom !== 'auto');
    for (const foot of feet) {
      for (const at of [0, (scroller.scrollHeight - scroller.clientHeight) / 2]) {
        scroller.scrollTop = at;
        const under = box(foot).bottom;
        const edge = box(scroller).bottom;
        // At the end of its own box the foot is simply in its place, and what follows is meant to follow.
        if (under >= edge - 1.5 || box(foot).top > edge || box(foot.parentElement).bottom <= under + 1) continue;
        const leak = [...scroller.querySelectorAll('*')].find(e => !foot.contains(e) && !e.contains(foot) && shown(e)
          && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && box(e).bottom > under + 2 && box(e).top < edge - 2
          && (foot.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_PRECEDING));
        if (leak) out.push(`text below a foot that stays put: ${name(leak)}`);
      }
    }
  }
  for (const button of root.querySelectorAll('button, [role="button"], summary')) {
    if (!shown(button) || button.closest('[inert]')) continue;
    // Anywhere it can be scrolled to will do: the middle, or else the top, clear of a bar that stays at the foot.
    let b, x, y, at;
    for (const block of ['center', 'start', 'end']) {
      button.scrollIntoView({ block, inline: 'nearest' });
      b = box(button);
      x = b.left + b.width / 2;
      y = b.top + b.height / 2;
      at = document.elementFromPoint(x, y);
      if (at && (button.contains(at) || at.contains(button))) break;
    }
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) { out.push(`outside the window: ${name(button)}`); continue; }
    // Toasts and the like pass by; only what stays counts.
    if (at && !button.contains(at) && !at.contains(button) && !button.disabled && !at.closest('.shell__toasts, .msg, .toast, .guide')) {
      out.push(`covered: ${name(button)} by ${name(at)}`);
    }
    if (button.matches('.mil-go, .mil-stance, .amb__say, .amb__card, .act-order, .zone-order, .endturn__btn, .ui-btn--primary, .battle-continue, .briefing__continue, .crisis-primary')
      && b.height < 43.5) out.push(`main order of ${Math.round(b.height)}px: ${name(button)}`);
  }
  scrollers.forEach((e, i) => { e.scrollTop = where[i]; });
  return out;
};

/** The three things an attack is decided by, all on screen and above the dock without a scroll. */
const attackInView = () => {
  const bar = document.querySelector('.mil-confirm');
  if (!bar) return [];
  const out = [];
  const parts = [...bar.querySelectorAll('.mil-chance strong, .mil-aim, .mil-stance, .mil-go')];
  if (!parts.some(e => e.matches('strong, .mil-aim'))) out.push('the chosen target is not named beside Launch');
  for (const e of parts) {
    const b = e.getBoundingClientRect();
    const at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    const low = document.elementFromPoint(b.left + b.width / 2, b.bottom - 3);
    if (!at || !e.contains(at) && !at.contains(e) || !low || !bar.contains(low)) {
      out.push(`not whole without scrolling: ${e.className || e.textContent} "${bar.textContent.slice(0, 80)}" bottom ${Math.round(b.bottom)}, covered by ${at?.className}/${low?.className}`);
    }
  }
  return out;
};

/** At the side: the map ends where the sheet begins. */
const mapBesideSheet = () => {
  const sheet = document.querySelector('.shell__sheet');
  const map = document.querySelector('.stage__map');
  if (!sheet || !map || innerHeight > 500) return [];
  // Measured once the sheet has slid in.
  const over = map.getBoundingClientRect().right - (innerWidth - sheet.offsetWidth - parseFloat(getComputedStyle(document.querySelector('.shell')).paddingRight));
  return over > 1 ? [`the side sheet covers ${Math.round(over)}px of the map`] : [];
};

(async () => {
  for (const [width, height] of sizes) {
    const { browser, page, problems } = await open({ width, height });
    await start(page, who);
    const label = () => `${who} ${width}x${height} turn ${turn}`;
    let turn = 1;
    const shot = async what => { if (shots) await page.screenshot({ path: `${shots}/fit8-${who}-${width}-t${turn}-${what}.jpg`, type: 'jpeg', quality: 60 }); };
    const look = async (surface, what) => {
      await page.waitForTimeout(350);
      for (const fault of await page.evaluate(measure, surface)) note(`${label()} ${what}`, `${what}: ${fault}`);
    };
    /** Measures every dialog and card that stands in the way, then answers it. */
    const clear = async () => {
      for (let i = 0; i < 40; i++) {
        await page.waitForTimeout(i ? TURN_MS : 500);
        const card = page.locator('.act-pact, .cd').first();
        if (await card.count()) {
          await look('.act-pact, .cd', 'card');
          await passCard(page);
          continue;
        }
        if (!await page.locator('.dlg').count()) return;
        const dialog = page.locator('.dlg__body').first();
        const kind = await dialog.getAttribute('aria-label').catch(() => 'dialog');
        await look('.dlg__body', kind);
        const picks = ['.briefing__continue', '.crisis-choice-calm', 'button:is(.crisis-primary, .crisis-confirm):enabled', 'label.crisis-choice', '.battle-continue', '.gp-finale .ui-btn', '.leader .ui-btn']
          .map(s => dialog.locator(s)).concat(dialog.getByRole('button', { name: /^(Continue|Skip|Keep playing)$/ }), dialog.locator('.dlg__close'));
        for (const pick of picks) {
          if (await pick.count()) { await pick.first().click({ timeout: 4000 }).catch(() => undefined); break; }
        }
      }
    };
    const escape = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(350); };
    const tab = async text => {
      await page.locator('.tabbar button:not(.endturn__btn)', { hasText: text }).click({ timeout: 4000 });
      await page.locator('.shell__sheet').waitFor();
      await page.waitForTimeout(400);
    };
    const close = () => page.locator('.shell__sheet-head button').click({ timeout: 4000 }).catch(() => undefined);

    for (const goal of TURNS) {
      while (turn < goal && !await isOver(page)) {
        await clear();
        await pressEndTurn(page).catch(() => undefined);
        await page.waitForTimeout(900);
        await clear();
        turn = await turnOf(page).catch(() => goal);
      }
      await clear();
      if (await isOver(page)) break;

      for (const text of ['World', 'Actions', 'Military', 'Log', 'More']) {
        await tab(text);
        await look('.shell__sheet', `${text} sheet`);
        for (const fault of await page.evaluate(mapBesideSheet)) note(label(), `${text} sheet: ${fault}`);
        await shot(text.toLowerCase());
        if (text === 'Actions') {
          for (const kind of ['Economy', 'Military', 'Covert']) {
            await page.locator('.act-tab', { hasText: kind }).click({ timeout: 2000 }).catch(() => undefined);
            await look('.shell__sheet', `Actions ${kind}`);
          }
        }
        if (text === 'Military') {
          const count = await page.locator('.mil-target').count();
          for (let i = 0; i < Math.min(count, 4); i++) {
            await page.locator('.mil-target').nth(i).click({ timeout: 4000 });
            await page.waitForTimeout(700);
            await look('.shell__sheet', 'Military, target chosen');
            await page.evaluate(() => document.querySelector('.shell__sheet .shell__section').scrollTo(0, 0));
            for (const fault of await page.evaluate(attackInView)) note(label(), `attack: ${fault}`);
            for (const fault of await page.evaluate(mapBesideSheet)) note(label(), `target chosen: ${fault}`);
            await shot(`target${i}`);
            // A treaty partner is asked about once more; the question has to fit too.
            if (await page.locator('.mil-go-breach:not(:disabled)').count()) {
              await page.locator('.mil-go-breach').click();
              await look('.shell__sheet', 'breach question');
              await shot('breach');
              await page.locator('.mil-keep').click();
            }
            await page.locator('.mil-brief .mil-back').click({ timeout: 4000 });
            await page.waitForTimeout(250);
          }
          for (const part of ['Forces', 'Build']) {
            await page.locator('.mil-tabs button', { hasText: part }).click({ timeout: 4000 });
            await look('.shell__sheet', `Military ${part}`);
          }
          await page.locator('.mil-tabs button', { hasText: 'Operations' }).click();
        }
        await close();
        await page.waitForTimeout(250);
      }

      // Panels, by the buttons of More. Every one of them is a dialog.
      await tab('More');
      const names = (await page.locator('.shell__sheet .shell__section button').allInnerTexts()).map(t => t.split('\n')[0].trim()).filter(Boolean);
      await close();
      for (const text of names) {
        if (/photo|sound|music|mute|full ?screen/i.test(text)) continue;
        await tab('More');
        await page.locator('.shell__sheet .shell__section button', { hasText: text }).first().click({ timeout: 3000 }).catch(() => undefined);
        await page.waitForTimeout(700);
        if (await page.locator('.dlg').count()) {
          await look('.dlg__body', text);
          await shot(`panel-${text.replace(/\W+/g, '-')}`);
          await escape();
        }
        if (await page.locator('.shell__sheet').count()) await close();
      }

      // The choice of an ambition, from the objectives.
      await tab('More');
      await page.locator('.shell__sheet button', { hasText: 'Objectives' }).first().click({ timeout: 3000 }).catch(() => undefined);
      const choose = page.locator('.goals__choose');
      if (await choose.waitFor({ timeout: 2500 }).then(() => true, () => false)) {
        await choose.click();
        await page.locator('.amb').waitFor();
        await page.waitForTimeout(700);
        await look('.dlg__body', 'Ambition');
        await shot('ambition');
        const fault = await page.evaluate(() => {
          const scroller = document.querySelector('.dlg__content');
          const cards = [...scroller.querySelectorAll('.amb__card')];
          const foot = scroller.querySelector('.amb__confirm');
          if (!cards.length) return null;
          const last = cards[cards.length - 1];
          const first = cards[0].querySelector('.amb__when').getBoundingClientRect();
          const inView = innerHeight > 500 || first.bottom <= foot.getBoundingClientRect().top + 1;
          last.scrollIntoView({ block: 'end' });
          const hidden = last.getBoundingClientRect().bottom - foot.getBoundingClientRect().top;
          return !inView ? 'on a phone on its side the first row of cards is not in view' : hidden > 1 ? `the last card stays ${Math.round(hidden)}px under the button` : null;
        });
        if (fault) note(label(), `Ambition: ${fault}`);
      }
      if (await page.locator('.dlg').count()) await escape();
      if (await page.locator('.shell__sheet').count()) await close();

      // End turn with points to spare asks first, where the player wants to be asked.
      await look('.endturn', 'dock');
    }
    problems.forEach(p => note(`${who} ${width}x${height}`, p));
    console.log(`${who} ${width}x${height}: measured to turn ${turn}`);
    await browser.close();
  }
  for (const [what, where] of found) console.log(`FAIL ${what}  [first at ${where}]`);
  console.log(found.size ? `${found.size} findings` : 'clean');
  process.exitCode = found.size ? 1 : 0;
})();
