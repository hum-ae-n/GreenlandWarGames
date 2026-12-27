// A tap on a hexagon flies there, shows the card of the place, and closing it flies back.
// Every zone is chosen with a real click on the middle of its button, at four sizes. Then: a pan in between, the keyboard alone,
// reduced motion, the full list, a finger that stops the flight, a turn with a zone open, and all pictures wiped by force.
// Run: URL=http://localhost:4206 node docs/v3/qa/round10-place.cjs [folder for pictures] [only this width]
const { chromium } = require('playwright');
const { URL, POWERS = ['usa', 'russia', 'china', 'eu'] } = require('./helpers.cjs');

const [folder, only] = process.argv.slice(2);
const SIZES = [[360, 640], [412, 915], [844, 390], [1440, 900]].filter(([w]) => !only || w === Number(only));
const words = text => text.split(/\s+/).filter(w => /\p{L}/u.test(w)).length;

(async () => {
  const failed = [];
  const check = (what, ok, extra = '') => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${extra === '' ? '' : ` (${extra})`}`);
    if (!ok) failed.push(what);
  };

  const enter = async (width, height, { reducedMotion = 'no-preference', power = 'usa' } = {}) => {
    const touch = width < 1000;
    const browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch, reducedMotion });
    const page = await context.newPage();
    page.on('pageerror', e => failed.push(`page error: ${e.message}`) && console.log(e.stack));
    page.on('console', m => m.type() === 'error' && failed.push(`console: ${m.text().slice(0, 200)}`));
    await page.addInitScript(() => {
      localStorage.setItem('arctic_dominion_settings', JSON.stringify({ confirmEndTurn: false, briefing: 'full', intro: 'off' }));
      localStorage.setItem('arctic_dominion_guide', JSON.stringify({ seen: true, edition: 2, tips: [], progress: null }));
    });
    await page.goto(URL);
    await page.locator('.title-item--main:not(.title-item--continue)').first().click();
    await page.locator('.pick-start').first().waitFor();
    const guide = page.locator('.pick-guide input');
    if (await guide.count() && await guide.isChecked()) await guide.setChecked(false, { force: true });
    await page.locator('.pick-start').nth(POWERS.indexOf(power)).click();
    await page.locator('.shell').waitFor({ timeout: 40000 });
    await page.waitForTimeout(1500);
    for (let i = 0; i < 6 && await page.locator('.dlg').count(); i++) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(500);
    }
    return { browser, page, touch };
  };
  const view = page => page.locator('.living-map').evaluate(m => {
    const v = name => Number(m.style.getPropertyValue(`--view-${name}`));
    return { x: v('x'), y: v('y'), z: v('z') };
  });
  /** Counts frames and not time, because a busy machine draws none for a while. */
  const rest = page => page.evaluate(() => new Promise(done => {
    const map = document.querySelector('.living-map');
    const until = performance.now() + 15000;
    let last = '';
    let [frames, quiet] = [0, 0];
    const look = () => {
      const now = (/cloud|sweep|settle|level/.test(map.dataset.shot) ? frames : '') + map.getAttribute('style') + map.dataset.view + document.querySelector('.living-map__canvas--base').style.transform + (document.querySelector('.stage__zone')?.offsetHeight ?? 0);
      quiet = now === last ? quiet + 1 : 0;
      last = now;
      if ((++frames > 24 && quiet > 14) || performance.now() > until) setTimeout(done, 60);
      else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }));
  const same = (a, b, d = 2) => Math.abs(a.x - b.x) < d && Math.abs(a.y - b.y) < d && Math.abs(a.z / b.z - 1) < 0.02;
  const button = (page, name) => page.locator('.living-map__zones button', { hasText: name }).first();
  const names = page => page.locator('.living-map__zones button').evaluateAll(all => all.map(b => b.textContent.split(',')[0]));
  const press = async ({ page, touch }, name) => {
    const b = await button(page, name).boundingBox();
    const at = [b.x + b.width / 2, b.y + b.height / 2];
    if (touch) await page.touchscreen.tap(...at);
    else await page.mouse.click(...at);
  };
  const close = page => page.getByRole('button', { name: 'Close zone', exact: true }).first().click();
  /** Where the zone stands against what is free, and what lies on it. */
  const stand = (page, name) => page.evaluate(name => {
    const box = s => [...document.querySelectorAll(s)].filter(e => getComputedStyle(e).visibility !== 'hidden').map(e => e.getBoundingClientRect()).find(r => r.width > 0);
    const map = box('.living-map');
    const card = box('.stage__zone');
    const zone = [...document.querySelectorAll('.living-map__zones button')].find(b => b.textContent.startsWith(name)).getBoundingClientRect();
    const things = { card, goals: box('.gt--compact'), buttons: box('.living-map__zoom'), legend: box('.map-legend') };
    const hits = (a, b) => a && b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const free = { left: map.left, top: map.top, right: map.right, bottom: map.bottom };
    if (card) {
      if (card.left > map.left + 40) free.right = card.left; else free.bottom = card.top;
    }
    if (things.goals && things.goals.width > map.width * 0.55) free.top = things.goals.bottom;
    if (things.buttons && innerWidth < 1000) {
      if (things.buttons.width > things.buttons.height) free.bottom = things.buttons.top; else free.right = things.buttons.left;
    }
    const list = Object.entries(things);
    return {
      off: Math.round(Math.hypot((zone.left + zone.right - free.left - free.right) / 2, (zone.top + zone.bottom - free.top - free.bottom) / 2)),
      covered: list.filter(([, r]) => hits(r, zone)).map(([n]) => n),
      crossed: list.flatMap(([a, r], i) => list.slice(i + 1).filter(([, q]) => hits(r, q)).map(([b]) => `${a} and ${b}`)),
      share: card ? Math.round((card.height / innerHeight) * 100) : 0,
      wide: document.documentElement.scrollWidth > innerWidth,
      cut: card ? [...document.querySelectorAll('.place *')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').length : 0,
      over: card ? Math.round(document.querySelector('.stage__zone-body').scrollHeight - document.querySelector('.stage__zone-body').clientHeight) : 0,
    };
  }, name);
  const chosen = page => page.locator('.living-map__zones button[aria-pressed="true"]').evaluateAll(all => all.map(b => b.textContent.split(',')[0]).join());
  const cardWords = async page => words(await page.locator('.zone-bar').innerText());

  for (const [width, height] of SIZES) {
    const at = `${width}x${height}`;
    const game = await enter(width, height);
    const { page } = game;
    await rest(page);
    const home = await view(page);
    const bad = { missed: [], off: [], covered: [], crossed: [], back: [], out: [], small: [], cut: [], over: [] };
    let [longest, tallest, furthest] = [0, 0, 0];
    for (const name of await names(page)) {
      const before = await view(page);
      await press(game, name);
      await rest(page);
      if (await chosen(page) !== name) { bad.missed.push(`${name} gave ${await chosen(page) || 'nothing'}`); await page.keyboard.press('Escape'); await rest(page); continue; }
      const now = await view(page);
      const s = await stand(page, name);
      furthest = Math.max(furthest, s.off);
      if (s.off > 46) bad.off.push(`${name} ${s.off}`);
      if (s.covered.length) bad.covered.push(`${name}: ${s.covered}`);
      if (s.crossed.length || s.wide) bad.crossed.push(`${name}: ${s.crossed}${s.wide ? ' too wide' : ''}`);
      if (now.z < before.z * 0.98) bad.out.push(name);
      if (now.z < 0.54) bad.small.push(name);
      if (s.cut) bad.cut.push(name);
      if (s.over > 2) bad.over.push(`${name} ${s.over}`);
      longest = Math.max(longest, await cardWords(page));
      tallest = Math.max(tallest, s.share);
      if (folder && ['Alaska Coast', 'North Pole', 'Svalbard'].includes(name)) await page.screenshot({ path: `${folder}/place-${width}-${name.replace(/ /g, '-')}.jpg`, type: 'jpeg', quality: 72, scale: 'css' });
      await close(page);
      await rest(page);
      if (!same(await view(page), before)) bad.back.push(name);
    }
    check(`${at}: a click on the middle of each button chooses that zone`, !bad.missed.length, bad.missed.join('; '));
    check(`${at}: each stands in the middle of what is free`, !bad.off.length, bad.off.join('; ') || `at most ${furthest} px off`);
    check(`${at}: nothing lies on the zone`, !bad.covered.length, bad.covered.join('; '));
    check(`${at}: card, goals, buttons and legend keep apart`, !bad.crossed.length, [...new Set(bad.crossed)].join('; '));
    check(`${at}: never zooms out to get there`, !bad.out.length, bad.out.join('; '));
    check(`${at}: large enough to read`, !bad.small.length, bad.small.join('; '));
    check(`${at}: nothing on the card is cut off`, !bad.cut.length && !bad.over.length, [...bad.cut, ...bad.over].join('; '));
    check(`${at}: closing brings the old view back`, !bad.back.length, bad.back.join('; '));
    check(`${at}: at most 35 words on a card`, longest <= 35, longest);
    if (height > width) check(`${at}: the card takes about a third`, tallest <= (height < 700 ? 48 : 36), `${tallest}%`);

    // From one to the next, then back to the first view.
    await press(game, 'North Pole');
    await rest(page);
    await press(game, 'High Arctic West');
    await rest(page);
    const second = await chosen(page);
    await press(game, second);
    await rest(page);
    check(`${at}: a second zone keeps the way back, and a second tap closes`, second === 'High Arctic West' && !await chosen(page) && same(await view(page), home), second);

    // A pan in between: the camera is the player's.
    await press(game, 'Fram Strait');
    await rest(page);
    const map = await page.locator('.living-map').boundingBox();
    const from = [map.x + map.width * 0.3, map.y + map.height * 0.32];
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(from[0] + 40, from[1] + 30, { steps: 5 });
    await page.mouse.move(from[0] + 60, from[1] + 40, { steps: 5 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await rest(page);
    const mine = await view(page);
    await close(page);
    await rest(page);
    check(`${at}: after a pan the camera stays`, same(await view(page), mine) && !same(mine, home));
    await page.getByRole('button', { name: 'Show the whole map' }).click();
    await rest(page);
    check(`${at}: the whole map again`, same(await view(page), home));

    // The whole map while a zone is open makes room for the card, and takes it back.
    await press(game, 'Kara Sea');
    await rest(page);
    // A low phone hides the button while a card is open.
    if (await page.getByRole('button', { name: 'Show the whole map' }).count()) await page.getByRole('button', { name: 'Show the whole map' }).click();
    await rest(page);
    await close(page);
    await rest(page);
    check(`${at}: the whole map with a card fills up when it goes`, same(await view(page), home));

    // A finger stops the flight at once.
    await press(game, 'Murmansk Coast');
    await page.waitForTimeout(120);
    await page.mouse.move(map.x + map.width * 0.3, map.y + map.height * 0.3);
    await page.mouse.down();
    await page.waitForTimeout(80);
    const held = await view(page);
    await page.waitForTimeout(400);
    check(`${at}: a finger ends the flight`, same(await view(page), held, 0.1), JSON.stringify(held));
    await page.mouse.up();
    await rest(page);
    if (await chosen(page)) await page.keyboard.press('Escape');
    await rest(page);
    check(`${at}: and closing still leads back`, same(await view(page), home), JSON.stringify(await view(page)));

    // The full list in the same place.
    await press(game, 'Alaska Coast');
    await rest(page);
    await page.getByRole('button', { name: 'More orders', exact: true }).click();
    await rest(page);
    const list = await stand(page, 'Alaska Coast');
    check(`${at}: the full list opens and leaves the zone in view`, await page.locator('.zone-bar.is-full .zone-order').count() >= 3 && !list.covered.length, JSON.stringify(list));
    if (folder) await page.screenshot({ path: `${folder}/place-${width}-more.jpg`, type: 'jpeg', quality: 72, scale: 'css' });
    await page.getByRole('button', { name: 'Fewer orders', exact: true }).click();
    await rest(page);
    check(`${at}: and closes again`, await page.locator('.zone-bar.is-card').count() === 1);
    await page.keyboard.press('Escape');
    await rest(page);
    check(`${at}: Escape closes the zone and leads back`, !await chosen(page) && same(await view(page), home));

    // Through the planner and out again: the way back is still the first view.
    await press(game, 'Murmansk Coast');
    await rest(page);
    await page.getByRole('button', { name: 'More orders', exact: true }).click();
    await page.getByRole('button', { name: 'Plan operation', exact: true }).click();
    await rest(page);
    const sheet = page.locator('.shell__sheet-head button');
    if (await sheet.count()) await sheet.click();
    else await page.getByRole('tab', { name: /Actions/ }).click();
    await rest(page);
    const planned = await chosen(page);
    await page.keyboard.press('Escape');
    await rest(page);
    check(`${at}: the planner leads there and back`, planned === 'Murmansk Coast' && same(await view(page), home), JSON.stringify(await view(page)));

    // The keyboard alone.
    await page.locator('.living-map').focus();
    await page.keyboard.press('Tab');
    for (let i = 0; i < 60 && !await page.evaluate(() => document.activeElement.closest('.living-map__zones')); i++) await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await rest(page);
    const looked = await page.evaluate(() => document.activeElement.textContent.split(',')[0]);
    const seen = await view(page);
    await page.keyboard.press('Enter');
    await rest(page);
    const opened = await chosen(page);
    const scrolled = await page.locator('.living-map').evaluate(m => m.scrollTop + m.scrollLeft);
    await page.keyboard.press('Escape');
    await rest(page);
    check(`${at}: by keyboard only`, opened === looked && !!opened && !await chosen(page) && same(await view(page), seen) && scrolled === 0, opened);

    // Every picture wiped, as a phone may do behind the player's back. The drone shot has dozens of small ones and gives way to the flat map.
    await press(game, 'Svalbard');
    await rest(page);
    const blank = await page.evaluate(async () => {
      const layers = [...document.querySelectorAll('.living-map canvas, .place__picture')].filter(c => c.width > 1 && getComputedStyle(c).display !== 'none' && !c.matches('.living-map__flat'));
      const filled = c => { const o = document.createElement('canvas'); o.width = 24; o.height = 24; const x = o.getContext('2d'); x.drawImage(c, 0, 0, 24, 24); return x.getImageData(0, 0, 24, 24).data.some((v, i) => i % 4 === 3 && v > 0); };
      const before = layers.filter(filled).length;
      layers.forEach(c => { const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); });
      const wiped = document.querySelectorAll('.living-map__world').length;
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise(done => setTimeout(done, 700));
      const after = [...document.querySelectorAll('.living-map canvas, .place__picture')].filter(c => c.width > 1 && getComputedStyle(c).display !== 'none' && !c.matches('.living-map__flat')).filter(filled).length;
      return { before, after, wiped };
    });
    check(`${at}: wiped pictures come back`, blank.before >= 5 && blank.after >= 5, JSON.stringify(blank));

    // A turn with the zone still open.
    await page.locator('.endturn__btn').click();
    await page.locator('.shell.is-presenting').waitFor({ timeout: 4000 }).catch(() => undefined);
    await page.waitForFunction(() => !document.querySelector('.shell.is-presenting'), null, { timeout: 45000 });
    for (let i = 0; i < 12 && await page.locator('.dlg').count(); i++) {
      const pick = page.locator('.dlg').locator('.crisis-choice-calm:visible, button:is(.crisis-primary, .crisis-confirm):enabled:visible, label.crisis-choice:visible, .briefing__continue:visible, .dlg__close:visible').first();
      await pick.click({ timeout: 2000 }).catch(() => page.keyboard.press('Escape'));
      await page.waitForTimeout(500);
    }
    await rest(page);
    const after = await view(page);
    const still = await chosen(page);
    check(`${at}: after a turn the open zone is still close by`, !still || after.z >= 0.54, `${still} at ${after.z}`);
    if (still && !await page.locator('.dlg').count()) {
      const s = await stand(page, still);
      check(`${at}: and in the middle`, s.off <= 60 && !s.covered.length, JSON.stringify(s));
      await close(page);
      await rest(page);
      const end = await view(page);
      check(`${at}: and closing shows the whole board`, end.z < after.z * 0.95, JSON.stringify(end));
    }
    await game.browser.close();
  }

  // Reduced motion: a cut, there and back.
  if (!only) {
    const still = await enter(412, 915, { reducedMotion: 'reduce', power: 'eu' });
    await rest(still.page);
    const before = await view(still.page);
    await press(still, 'North Greenland');
    await still.page.waitForTimeout(110);
    const early = await view(still.page);
    await rest(still.page);
    const late = await view(still.page);
    check('reduced motion: there at once', same(early, late) && !same(before, late), JSON.stringify([early, late]));
    await close(still.page);
    await still.page.waitForTimeout(110);
    check('reduced motion: and back', same(await view(still.page), before));
    await still.browser.close();
  }

  console.log(failed.length ? `\n${failed.length} failed:\n${failed.join('\n')}` : '\nAll fine.');
  process.exitCode = failed.length ? 1 : 0;
})();
