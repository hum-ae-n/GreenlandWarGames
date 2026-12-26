// Pictures and panels on upright phones: 360x640, 390x844, 412x915 and 430x932, 2.625 device pixels to one, touch.
//   check   blanks every canvas on the title, the map, a battle, the film and the replay, brings the tab back and compares
//           pixel samples: the picture has to be whole again (the map belongs to another part and is reported as a request)
//   layout  opens every panel: nothing wider than the screen, cut off or covered, controls 40 px, type 11 px
//   perf    frame times at rest, on the move, in the film of a turn, in a battle and in a replay, at 1x and 4x slower
// Run: URL=http://localhost:4201 node docs/v3/qa/round10-pictures.cjs check|layout|perf [query, e.g. pictures=card] [folder for shots]
// Frame times depend on what else the machine does: start the old and the new build at the same moment and compare those two.
// OLD=1 is for builds without the switch in the address; it forces the same two policies on them.
// The match is round9-save-t08.json, a save of an earlier round, so that every build is measured on the same board.
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { chromium } = require('playwright');
const { TURN_MS, clearDialogs, passCard, pressEndTurn, saved } = require('./helpers.cjs');

const URL = process.env.URL || 'http://localhost:4201';
const [mode = 'check', query = '', shots] = process.argv.slice(2);
const SIZES = mode === 'perf' ? [[360, 640], [412, 915], [430, 932]] : [[360, 640], [390, 844], [412, 915], [430, 932]];
const ONLY = process.env.SIZE ? SIZES.filter(s => String(s[0]) === process.env.SIZE) : SIZES;
const AGENT = 'Mozilla/5.0 (Linux; Android 14; Phone) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const SAVE = gunzipSync(Buffer.from(JSON.parse(fs.readFileSync(path.join(__dirname, 'round9-save-t08.json'), 'utf8')).gzip, 'base64')).toString('utf8');

const failures = [];
const fail = (where, what) => { failures.push(`${where}: ${what}`); console.log(`FAIL ${where}: ${what}`); };
const pass = (where, what) => console.log(`ok   ${where}: ${what}`);

/** Runs in the page before the game. */
const spy = policy => {
  const get = HTMLCanvasElement.prototype.getContext;
  window.__canvases = new Set();
  HTMLCanvasElement.prototype.getContext = function (kind, options) {
    if (!this.probe) window.__canvases.add(this);
    return get.call(this, kind, policy ? { ...options, willReadFrequently: policy === 'memory' } : options);
  };
};

const phone = async (browser, [width, height], { save = SAVE, slow = 1, speed = 'normal' } = {}) => {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, userAgent: AGENT });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(`page error: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 200)}`); });
  const wish = /pictures=(memory|card)/.exec(query)?.[1];
  await page.addInitScript(spy, process.env.OLD ? wish : null);
  await page.addInitScript(({ save, speed }) => {
    if (localStorage.getItem('pictures-qa')) return;
    localStorage.setItem('pictures-qa', '1');
    localStorage.setItem('arctic_dominion_settings', JSON.stringify({ speed, confirmEndTurn: false, briefing: 'auto', intro: 'off' }));
    localStorage.setItem('arctic_dominion_guide', JSON.stringify({ seen: true, edition: 2, tips: [], progress: null }));
    localStorage.setItem('arctic_dominion_autosave', save);
  }, { save, speed });
  if (slow > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow });
  await page.goto(`${URL}/${query ? `?${query}` : ''}`);
  await page.locator('.title-item--continue').waitFor({ timeout: 40000 });
  return { context, page, problems };
};

const resume = async (page, problems) => {
  await page.locator('.title-item--continue').click();
  await page.locator('.shell').waitFor({ timeout: 40000 });
  await page.waitForTimeout(900);
  for (let i = 0; i < 4 && await passCard(page); i++) await page.waitForTimeout(200);
  await clearDialogs(page, problems);
};

/** Changes the saved match and opens it. */
const change = async (page, problems, how) => {
  await page.evaluate(text => {
    const key = 'arctic_dominion_autosave';
    const file = JSON.parse(localStorage.getItem(key));
    new Function('game', 'session', text)(file.session.game, file.session);
    localStorage.setItem(key, JSON.stringify(file));
  }, how);
  await page.reload();
  await page.locator('.title-item--continue').waitFor({ timeout: 40000 });
  await resume(page, problems);
};

/** A match on its last turn that the player wins, so that the ending with its film and replay comes. */
const LAST_TURN = `
  const me = game.playerFaction;
  Object.assign(game, { turn: 20, activeCrisis: null, nuclearPrompt: null });
  game.factions[me].resources.influencePoints = 200;
  ['usa', 'russia', 'china', 'eu'].filter(f => f !== me).forEach(f => {
    game.factions[f].controlledZones.slice(1).forEach(z => { game.zones[z].controller = me; game.factions[me].controlledZones.push(z); });
    game.factions[f].controlledZones = game.factions[f].controlledZones.slice(0, 1);
  });`;

const toEnding = async (page, problems) => {
  await change(page, problems, LAST_TURN);
  await pressEndTurn(page);
  for (let i = 0; i < 60 && !await page.locator('.ending[data-phase=result] h1').count(); i++) {
    if (await page.locator('.playback, .ending[data-phase=scene], .scene').count()) await page.keyboard.press('Escape');
    if (await page.locator('.dlg').count()) await clearDialogs(page, problems);
    await page.waitForTimeout(400);
  }
  await page.locator('.ending[data-phase=result] h1').waitFor({ timeout: 8000 });
  await page.waitForTimeout(800);
};

/** Opens an attack, orders it, and stands in its scene. False when this board has none to offer. */
const toBattle = async (page, problems) => {
  await change(page, problems, `
    const me = game.playerFaction;
    game.actionPoints = 3; game.activeCrisis = null;
    Object.keys(game.factions[me].resources).forEach(k => { game.factions[me].resources[k] = 400; });
    game.militaryUnits.filter(u => u.owner === me).forEach(u => Object.assign(u, { status: 'ready', strength: 100, acted: false, location: 'chukchi_ru' }));`);
  const zones = page.locator('.living-map__zones button');
  for (const name of ['East Siberian Sea', 'Northern Sea Route East']) {
    const zone = zones.filter({ hasText: name }).first();
    if (!await zone.count()) continue;
    await zone.evaluate(b => b.click());
    await page.waitForTimeout(700);
    const more = page.getByRole('button', { name: 'More orders' });
    if (await more.count()) { await more.first().click(); await page.waitForTimeout(400); }
    const plan = page.locator('button', { hasText: 'Plan operation' }).first();
    if (!await plan.count() || await plan.isDisabled()) continue;
    await plan.click();
    await page.waitForTimeout(700);
    const invade = page.locator('button', { hasText: /Invasion/ }).first();
    if (await invade.count()) await invade.click();
    for (const box of await page.locator('input[type=checkbox]:not(:checked)').all()) await box.check().catch(() => undefined);
    const go = page.locator('.mil-go');
    await page.locator('.mil-go:enabled').waitFor({ timeout: 5000 }).catch(() => undefined);
    if (!await go.count() || await go.isDisabled()) { console.log('no attack on', name); continue; }
    await go.click();
    for (let i = 0; i < 80 && !await page.locator('.bstage').count(); i++) {
      if (i % 5 === 4) await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    }
    if (await page.locator('.bstage').count()) return true;
  }
  return false;
};

// --- Frame times ---

/** Processor time of this script's browser, all its processes, in ms. Tells two builds apart on a busy machine, where the gaps cannot. */
const spent = () => {
  if (process.platform !== 'linux') return NaN;
  const all = fs.readdirSync('/proc').filter(n => /^\d+$/.test(n)).flatMap(pid => {
    try {
      const rest = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /, '').split(' ');
      return [{ pid: Number(pid), parent: Number(rest[1]), ms: (Number(rest[11]) + Number(rest[12])) * 10 }];
    } catch {
      return [];
    }
  });
  const mine = new Set([process.pid]);
  for (let grew = true; grew;) {
    grew = false;
    for (const p of all) if (!mine.has(p.pid) && mine.has(p.parent)) { mine.add(p.pid); grew = true; }
  }
  return all.filter(p => mine.has(p.pid) && p.pid !== process.pid).reduce((sum, p) => sum + p.ms, 0);
};

const record = async (page, ms) => {
  const from = spent();
  const gaps = await gapsOf(page, ms);
  return Object.assign(gaps, { cpu: (spent() - from) / gaps.length });
};
const gapsOf = (page, ms) => page.evaluate(ms => new Promise(done => {
  const gaps = [];
  const from = performance.now();
  let last = 0;
  requestAnimationFrame(function tick(now) {
    if (last) gaps.push(now - last);
    last = now;
    if (performance.now() - from < ms) requestAnimationFrame(tick);
    else done(gaps);
  });
}), ms);

const rows = [];
const note = (size, slow, name, gaps) => {
  const sorted = [...gaps].sort((a, b) => a - b);
  const at = share => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const row = { size: size.join('x'), slow, name, median: at(0.5), p95: at(0.95), worst: sorted[sorted.length - 1], mean, cpu: gaps.cpu };
  rows.push(row);
  console.log(`${row.size} ${slow}x ${name.padEnd(12)} median ${row.median.toFixed(1)}  95% ${row.p95.toFixed(1)}  worst ${row.worst.toFixed(1)}  mean ${mean.toFixed(1)}  processor ${row.cpu.toFixed(1)}  (${gaps.length})`);
};

const perf = async (browser, size, slow) => {
  const { context, page, problems } = await phone(browser, size, { slow });
  await page.waitForTimeout(2500);
  note(size, slow, 'title', await record(page, 4000));
  await resume(page, problems);
  await page.waitForTimeout(2500);
  note(size, slow, 'map', await record(page, 4000));

  const box = await page.locator('.living-map').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const moving = record(page, 5000);
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, -500);
    await page.waitForTimeout(300);
    await page.mouse.down();
    for (let k = 1; k <= 14; k++) await page.mouse.move(x + Math.sin(k / 3) * 110, y + k * 7, { steps: 2 });
    await page.mouse.up();
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(200);
  }
  note(size, slow, 'map moving', await moving);

  await pressEndTurn(page).catch(() => undefined);
  await page.locator('.playback').waitFor({ timeout: 8000 }).catch(() => undefined);
  if (await page.locator('.playback').count()) note(size, slow, 'turn film', await record(page, 5000));
  if (await toBattle(page, problems)) note(size, slow, 'battle', await record(page, 4500));
  else console.log('no battle on this board');
  await toEnding(page, problems);
  await page.locator('.replay__play').scrollIntoViewIfNeeded();
  await page.locator('.replay__play').click();
  note(size, slow, 'replay', await record(page, 5000));
  problems.forEach(p => fail(`perf ${size.join('x')}`, p));
  await context.close();
};

// --- A picture that is lost and comes back ---

/** Runs in the page: 24 by 24 samples of a canvas as text, and how much of it is the most common colour. */
const sample = selector => {
  const c = document.querySelector(selector);
  if (!c || !c.width) return null;
  const small = document.createElement('canvas');
  small.probe = true;
  small.width = small.height = 24;
  const pen = small.getContext('2d');
  pen.imageSmoothingEnabled = false;
  pen.drawImage(c, 0, 0, 24, 24);
  const { data } = pen.getImageData(0, 0, 24, 24);
  return Array.from({ length: 576 }, (_, i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]]);
};
const empty = s => (s ? s.filter(p => p[3] === 0 || p[0] + p[1] + p[2] === 0).length / s.length : 1);
/** Share of samples that differ clearly: scenes move on, so a few may. */
const apart = (a, b) => a.filter((p, i) => Math.abs(p[0] - b[i][0]) + Math.abs(p[1] - b[i][1]) + Math.abs(p[2] - b[i][2]) + Math.abs(p[3] - b[i][3]) > 90).length / a.length;

/** Stops the clock of the page's drawing, wipes what is on the page, and then says one of the three things the game listens for. */
const lose = (page, how) => page.evaluate(async how => {
  const shown = [...document.querySelectorAll('canvas')];
  for (const c of shown) {
    const pen = c.getContext('2d');
    if (!pen) continue;
    pen.save();
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, c.width, c.height);
    pen.restore();
  }
  if (how === 'context') shown.forEach(c => c.dispatchEvent(new Event('contextrestored')));
  else if (how === 'tab') document.dispatchEvent(new Event('visibilitychange'));
  else window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
}, how);

const survives = async (page, where, selector, request = false) => {
  const before = await page.evaluate(sample, selector);
  if (!before) return fail(where, `no canvas at ${selector}`);
  for (const how of ['context', 'tab', 'page']) {
    await lose(page, how);
    const after = await page.evaluate(sample, selector);
    const [gone, was, off] = [empty(after), empty(before), after ? apart(before, after) : 1];
    if (gone > was + 0.1 || off > 0.35) {
      if (request) console.log(`REQUEST ${where}: not painted again after ${how} (${Math.round(gone * 100)}% empty)`);
      else fail(where, `not painted again after ${how}: ${Math.round(gone * 100)}% empty (${Math.round(was * 100)}% before), ${Math.round(off * 100)}% different`);
    } else pass(where, `whole again after ${how}`);
  }
};

/** Whole numbers, and every canvas of the game asked for with a choice of its own. */
const sizes = async (page, where) => {
  const odd = await page.evaluate(() => [...document.querySelectorAll('canvas')].filter(c => {
    const style = getComputedStyle(c);
    return style.display !== 'none' && c.offsetWidth > 0 && (c.width < 2 || c.height < 2);
  }).length);
  if (odd) fail(where, `${odd} canvases on the page have no size`);
  const kinds = await page.evaluate(() => [...window.__canvases].map(c => c.getContext('2d')?.getContextAttributes().willReadFrequently)
    .reduce((n, memory) => ({ ...n, [memory ? 'memory' : 'card']: (n[memory ? 'memory' : 'card'] ?? 0) + 1 }), {}));
  console.log(`     ${where}: canvases so far ${JSON.stringify(kinds)}`);
};

const check = async (browser, size) => {
  const at = size.join('x');
  for (const still of [false, true]) {
    const { context, page, problems } = await phone(browser, size);
    if (still) {
      await page.evaluate(() => {
        const key = 'arctic_dominion_settings';
        localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), reducedMotion: true }));
      });
      await page.reload();
    }
    const name = still ? `${at} without motion,` : at;
    await page.waitForTimeout(3500);
    await survives(page, `${name} title`, '.title-scene canvas');
    await survives(page, `${name} name of the game`, '.title-logo canvas');
    // Hidden and shown again, at the size it had.
    await page.evaluate(async () => {
      const box = document.querySelector('.title-logo canvas') && [...document.querySelectorAll('canvas')].find(c => !c.closest('.title-logo'))?.parentElement;
      box.style.display = 'none';
      await new Promise(r => setTimeout(r, 150));
      const c = box.querySelector('canvas');
      c.getContext('2d').clearRect(0, 0, c.width, c.height);
      box.style.display = '';
      await new Promise(r => setTimeout(r, 150));
    });
    if (empty(await page.evaluate(sample, '.title-scene canvas')) > 0.2) fail(`${name} title`, 'empty after it was hidden and shown');
    else pass(`${name} title`, 'whole after it was hidden and shown');
    await sizes(page, `${name} title`);
    await resume(page, problems);
    await page.waitForTimeout(1200);
    for (const layer of ['base', 'names']) await survives(page, `${name} map, ${layer}`, `.living-map__canvas--${layer}`, true);
    if (await toBattle(page, problems)) {
      await page.locator('.bstage-told').waitFor({ timeout: 25000 }).catch(() => undefined);
      await page.waitForTimeout(1200);
      await survives(page, `${name} battle`, '.bstage-canvas');
      if (shots && !still) await page.screenshot({ path: `${shots}/${size[0]}-battle.jpg`, type: 'jpeg', quality: 70, scale: 'css' });
    } else fail(`${name} battle`, 'none came');
    await toEnding(page, problems);
    await survives(page, `${name} ending`, '.ending-picture canvas');
    await survives(page, `${name} replay`, '.replay__stage canvas');
    await survives(page, `${name} share picture`, '.share__picture canvas');
    const film = page.locator('.ending button', { hasText: 'Watch the match' }).first();
    if (await film.count()) {
      await film.click();
      await page.locator('.recap canvas').waitFor();
      await page.waitForTimeout(still ? 900 : 1500);
      await survives(page, `${name} film`, '.recap canvas');
      // Another number of device pixels. One line less as well: emulation tells the page of a new ratio only with a new size.
      const sharp = () => page.locator('.recap canvas').evaluate(c => c.width / c.clientWidth);
      await (await context.newCDPSession(page)).send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1] - 1, deviceScaleFactor: 1, mobile: true });
      await page.waitForTimeout(400);
      const now = await sharp();
      if (Math.abs(now - 1) > 0.02) fail(`${name} film`, `keeps ${now.toFixed(2)} pixels to one after the screen has 1`);
      else pass(`${name} film`, 'follows a change of device pixels');
      if (empty(await page.evaluate(sample, '.recap canvas')) > 0.5) fail(`${name} film`, 'empty after a change of device pixels');
    } else fail(`${name} film`, 'no button for it');
    await sizes(page, `${name} ending`);
    problems.forEach(p => fail(name, p));
    await context.close();
  }
};

// --- Panels ---

/** Runs in the page: what a player cannot read, reach or press inside `selector`. */
const ruler = ({ selector, main }) => {
  const out = new Set();
  const root = [...document.querySelectorAll(selector)].pop();
  if (!root) return [`${selector} is not there`];
  const box = e => e.getBoundingClientRect();
  const name = e => `${e.tagName.toLowerCase()}${typeof e.className === 'string' && e.className ? `.${e.className.trim().split(/\s+/)[0]}` : ''} "${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 34)}"`;
  const seen = e => { const b = box(e); const s = getComputedStyle(e); return b.width > 1 && b.height > 1 && s.visibility !== 'hidden' && s.opacity !== '0' && !e.closest('.mil-sr, .title-sr, .sr-only, .recap__spoken, [class*="-sr"], [inert]'); };
  const slides = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1 && p !== root && !p.matches('.dlg__content')) return true; return false; };
  if (document.documentElement.scrollWidth > innerWidth + 1) out.add(`the page is ${document.documentElement.scrollWidth}px wide`);
  const content = root.matches('.dlg__body') ? root.querySelector('.dlg__content') : root;
  if (content && content.scrollWidth > content.clientWidth + 1) out.add(`scrolls sideways: ${content.scrollWidth} in ${content.clientWidth}`);
  const all = [root, ...root.querySelectorAll('*')].filter(e => !e.closest('svg') && seen(e));
  for (const e of all) {
    const b = box(e);
    const s = getComputedStyle(e);
    if (!e.matches('canvas') && (b.right > innerWidth + 1 || b.left < -1) && !slides(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) out.add(`past the edge: ${name(e)}`);
    if ([...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) {
      if (parseFloat(s.fontSize) < 11) out.add(`type of ${s.fontSize}: ${name(e)}`);
      if (/hidden|clip/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 && s.position !== 'absolute') out.add(`cut off sideways: ${name(e)}`);
      if (/hidden|clip/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 3 && s.position !== 'absolute') out.add(`cut off below: ${name(e)}`);
    }
  }
  const controls = all.filter(e => e.matches('button, select, summary, a[href], input:not([type=hidden]), textarea, [role=button], [role=slider]'));
  for (const e of controls) {
    // A box to tick is as large as the label around it.
    const area = e.matches('input[type=checkbox], input[type=radio]') ? e.closest('label') ?? e : e;
    const b = box(area);
    if (b.width < 39.5 || b.height < 39.5) out.add(`${Math.round(b.width)}x${Math.round(b.height)}px: ${name(area)}`);
    const [x, y] = [b.left + b.width / 2, b.top + b.height / 2];
    const frame = content ? box(content) : { top: 0, bottom: innerHeight };
    if (y < Math.max(0, frame.top) || y > Math.min(innerHeight, frame.bottom) || x < 0 || x > innerWidth) continue;
    const at = document.elementFromPoint(x, y);
    if (at && !area.contains(at) && !at.contains(area) && !at.closest('[class*="sticky"], .mil-confirm, .tech__action, .tech__detail, .ending-actions, .shell__foot')) out.add(`covered by ${name(at)}: ${name(area)}`);
  }
  if (main) {
    const button = [...root.querySelectorAll(main)].filter(seen).pop();
    if (!button) out.add(`no main button ${main}`);
    else if (box(button).bottom > innerHeight + 1 || box(button).top < 0) out.add(`main button out of reach at ${Math.round(box(button).top)}: ${name(button)}`);
  }
  return [...out];
};

const layout = async (browser, size) => {
  const at = size.join('x');
  const { context, page, problems } = await phone(browser, size, { speed: 'normal' });
  const look = async (where, selector = '.dlg__body', main) => {
    await page.waitForTimeout(450);
    const found = await page.evaluate(ruler, { selector, main });
    // A film can end while it is looked at.
    if (/captions|film/.test(where) && !await page.locator(selector).count()) return;
    if (shots) await page.screenshot({ path: `${shots}/${size[0]}-${where.replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
    if (found.length) found.slice(0, 12).forEach(f => fail(`${at} ${where}`, f));
    else pass(at, where);
  };
  /** One part of the script: a control that is missing is a finding, and the rest goes on. */
  const part = async (where, run) => {
    try {
      await run();
    } catch (error) {
      fail(`${at} ${where}`, `could not be looked at: ${error.message.split('\n')[0]}`);
      await page.screenshot({ path: `${shots || '/tmp'}/${size[0]}-lost-${where.replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
    }
  };
  const close = async () => {
    for (let i = 0; i < 4 && await page.locator('.dlg, .shell__sheet-head').count(); i++) {
      await page.locator('.dlg__close, .shell__sheet-head button').last().click({ timeout: 2000 }).catch(() => page.keyboard.press('Escape'));
      await page.waitForTimeout(350);
    }
  };
  page.setDefaultTimeout(6000);

  await part('career', async () => {
    await page.getByRole('button', { name: 'Career', exact: true }).first().click();
    for (const tab of ['Record', 'Achievements', 'Unlocks', 'Ladder', 'Matches']) {
      await page.locator(`#career-tab-${tab}`).click();
      await look(`career ${tab}`);
    }
    await close();
  });
  await resume(page, problems);
  await part('economy', async () => {
    await page.keyboard.press('4');
    const tabs = page.locator('.eco-tab');
    await tabs.first().waitFor();
    for (let i = 0; i < await tabs.count(); i++) { await tabs.nth(i).click(); await look(`economy ${i}`); }
    await close();
  });
  await part('technology', async () => {
    await page.keyboard.press('5');
    const tabs = page.locator('.tech__cats [role=tab]');
    await tabs.first().waitFor();
    for (let i = 0; i < await tabs.count(); i++) { await tabs.nth(i).click(); await look(`technology ${i}`); }
    await close();
  });
  for (const name of ['Reputation', 'Saved games']) await part(name, async () => {
    await page.getByRole('button', { name: 'More', exact: true }).last().click();
    await page.locator('.more button', { hasText: name }).first().click();
    await page.locator('.dlg__body').waitFor();
    await look(name);
    if (name === 'Saved games') {
      const save = page.locator('.save-actions button', { hasText: /Save/ }).first();
      if (await save.count()) { await save.click(); await look('saved games, one more'); }
      const remove = page.locator('.save-actions button', { hasText: /Delete/ }).first();
      if (await remove.count()) { await remove.click(); await look('saved games, the question'); }
    }
    await close();
  });
  await part('rules and dossier', async () => {
    await change(page, problems, "game.modifiers = ['early_thaw', 'fragile_markets', 'restless_world']; game.ladderRank = 4;");
    await page.getByRole('button', { name: 'World', exact: true }).last().click();
    await page.locator('.match-rules').waitFor();
    await look('rules of the match', '.match-rules');
    await page.locator('.world__power', { hasText: 'Russia' }).locator('button').or(page.locator('button.world__power', { hasText: 'Russia' })).first().click();
    await page.locator('.dlg__body').waitFor();
    await look('dossier');
    await close();
  });
  await part('military', async () => {
    await page.keyboard.press('2');
    const tabs = page.locator('.mil-tabs button');
    await tabs.first().waitFor();
    for (let i = await tabs.count() - 1; i >= 0; i--) { await tabs.nth(i).click(); await look(`military ${i}`, '.shell__section'); }
    await page.locator('.mil-target').first().click();
    await look('planner', '.shell__section');
    for (const name of ['Blockade', 'Invasion', 'Intercept']) {
      const op = page.locator('.mil-op', { hasText: name }).first();
      if (!await op.count() || await op.isDisabled()) continue;
      await op.click();
      for (const unit of await page.locator('.mil-unit input:not(:checked)').all()) await unit.check({ timeout: 1000 }).catch(() => undefined);
      await look(`planner ${name}`, '.shell__section', '.mil-go');
    }
    await close();
  });
  await part('photo mode', async () => {
    await page.keyboard.press('p');
    await page.locator('.photo').waitFor();
    await look('photo mode', '.photo', '.photo__save');
    await page.locator('.photo__save').click();
    await page.locator('.photo__print').waitFor({ timeout: 15000 });
    await look('photo saved', '.photo', '.photo__save');
    await page.locator('.photo__close').click();
    await page.waitForTimeout(400);
  });
  await part('captions', async () => {
    await pressEndTurn(page);
    await page.locator('.playback').waitFor({ timeout: 8000 });
    for (let i = 0; i < 6 && await page.locator('.playback').count(); i++) {
      await look(`captions ${i}`, '.playback');
      await page.waitForTimeout(700);
    }
    await page.waitForTimeout(500);
  });
  await part('battle report', async () => {
    if (!await toBattle(page, problems)) throw new Error('no battle');
    await look('battle scene', '.dlg__body');
    await page.locator('.bstage-told').waitFor({ timeout: 25000 });
    await page.waitForTimeout(2500);
    await look('battle report', '.dlg__body', '.battle-continue');
  });
  await part('ending', async () => {
    await toEnding(page, problems);
    // The parts of the page rise one after the other.
    await page.waitForTimeout(3000);
    await page.locator('.replay').scrollIntoViewIfNeeded();
    await look('replay', '.replay');
    await page.locator('.share').scrollIntoViewIfNeeded();
    await look('share picture', '.share');
    await page.locator('.ending button', { hasText: 'Watch the match' }).first().click();
    await page.locator('.recap canvas').waitFor();
    for (let i = 0; i < 4 && await page.locator('.recap').count(); i++) { await look(`film ${i}`, '.recap', '.recap__foot button'); await page.waitForTimeout(3500); }
  });
  problems.forEach(p => fail(at, p));
  await context.close();
};

module.exports = { phone, resume, change, toBattle, toEnding, TURN_MS, saved };

(async () => {
  const browser = await chromium.launch();
  if (mode === 'perf') {
    for (const slow of process.env.SLOW ? [Number(process.env.SLOW)] : [1, 4]) for (const size of ONLY) await perf(browser, size, slow);
    if (shots) fs.writeFileSync(shots, JSON.stringify(rows));
  } else if (mode === 'check') for (const size of ONLY) await check(browser, size);
  else if (mode === 'layout') for (const size of ONLY) await layout(browser, size);
  await browser.close();
  console.log(failures.length ? `${failures.length} faults` : 'all fine');
  process.exitCode = failures.length ? 1 : 0;
})();
