// Three requirements that waited for a measurement since round 1, at 1440x900 and 390x844 (ISS-326).
//   REQ-009  the time from a press on an order to the visible answer: a toast, a changed number, a changed panel. Target 200 ms.
//            Measured in the page, from the time stamp of the click to the first frame after what can be seen has changed.
//   REQ-036  the length of the transitions and entrances of buttons, panels, cards, sheets and dialogs, from the computed
//            styles. Target 150-300 ms.
//   REQ-015  the contrast of every piece of text against what is really behind it: each screen is pictured once with the
//            letters made clear, and the pixels under each line are read from that picture, so gradients, pictures and the
//            drawn map count as they look. A text shadow is not counted. Target 4.5:1, and 3:1 for large text. Text of disabled
//            controls is counted apart. Not covered: letters that are painted on a canvas (the zone names on the map), which
//            are no text to the page.
//            Each failure comes with its colours, the nearest passing colour and the style sheet that names its class.
// It prints tables and exits with an error only on a page error, so that it can be run again after the repairs.
// Build outside the repository and serve it on a port of your own:
//   npx vite build --outDir /tmp/x && npx vite preview --outDir /tmp/x --port 4311 --strictPort
//   URL=http://localhost:4311 node docs/v3/qa/round9-proof.cjs [all|answers|looks] [file for the results as JSON]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { TURN_MS, open, start, turnOf, isOver, passCard, clearDialogs, endTurn, resume } = require('./helpers.cjs');

const [what = 'all', jsonFile] = process.argv.slice(2);
const SIZES = [[1440, 900], [390, 844]];
const RUNS = 3;
const AUTO = 'arctic_dominion_autosave';
const problems = [];
const answers = [];
const transitions = new Map();
const still = new Map();
const failures = new Map();
const tally = { texts: 0, failed: 0, disabled: 0, screens: 0 };
let chromiumVersion = '';

const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const isPhone = page => page.viewportSize().width < 768;

// ---------------------------------------------------------------- getting about

const tryClick = async locator => {
  if (!await locator.count()) return false;
  return locator.first().click({ timeout: 3000 }).then(() => true, () => false);
};
const settle = (page, ms = 500) => page.waitForTimeout(ms);

/** Closes whatever lies over the board. */
const tidy = async page => {
  for (let i = 0; i < 4; i++) {
    if (await page.locator('.dlg__close').count()) await tryClick(page.locator('.dlg__close'));
    else if (await page.locator('.shell__sheet-head button').count()) await tryClick(page.locator('.shell__sheet-head button'));
    else break;
    await settle(page, TURN_MS);
  }
};
/** A section beside the map (Actions, Military, Log), or in the bar at the foot of a phone. */
const section = async (page, name) => {
  const tab = isPhone(page) ? page.locator('.tabbar__tabs button', { hasText: name }) : page.getByRole('tab', { name });
  if (isPhone(page) && await tab.getAttribute('aria-expanded') === 'true') return true;
  const ok = await tryClick(tab);
  await settle(page);
  return ok;
};
/** A panel of its own: Economy, Technology, Reputation, Objectives, and on a phone Saved games, Settings, How to play. */
const panel = async (page, name) => {
  if (isPhone(page)) {
    if (!await section(page, 'More')) return false;
    const ok = await tryClick(page.locator('.more button', { hasText: name }));
    await settle(page, 700);
    return ok;
  }
  const ok = await tryClick(page.locator('.cmdbar__btn', { hasText: name }));
  await settle(page, 700);
  return ok;
};

const change = async (page, body, arg) => {
  await page.evaluate(({ body, arg, AUTO }) => {
    const file = JSON.parse(localStorage.getItem(AUTO));
    new Function('game', 'me', 'arg', body)(file.session.game, file.session.game.playerFaction, arg);
    localStorage.setItem(AUTO, JSON.stringify(file));
  }, { body, arg, AUTO });
};
const RICH = 'Object.assign(game.factions[me].resources, { influencePoints: 150, economicOutput: 200, legitimacy: 80 }); game.actionPoints[me] = 3; game.activeCrisis = null;';
const load = async page => {
  await resume(page);
  await settle(page, 600);
  for (let i = 0; i < 4 && await passCard(page); i++) await settle(page, 200);
  await clearDialogs(page, []);
  await tidy(page);
};

// ---------------------------------------------------------------- REQ-009

/** Listens for the next click and resolves with the time until what the player can see has changed. */
const arm = page => page.evaluate(() => {
  const places = ['.fb-toasts', '.topbar', '.zone-pips', '.dlg', '.zone-note-slot', '.zone-spent', '.offers-result-slot', '.stage__zone',
    '.act-panel', '.mil-notice', '.shell__left', '.shell__sheet', '.undo', '.endturn__btn', '.gt', '.amb', '.playback', '[role="status"]'];
  const read = () => places.map(q => [...document.querySelectorAll(q)]
    .map(e => e.textContent + [...e.querySelectorAll('button')].map(b => (b.disabled ? 0 : 1)).join('')).join('|'));
  window.__answer = new Promise(resolve => {
    addEventListener('click', event => {
      const before = read();
      let done = false;
      const look = () => {
        if (done) return;
        const now = read();
        const at = now.findIndex((text, i) => text !== before[i]);
        if (at < 0) return;
        done = true;
        watch.disconnect();
        requestAnimationFrame(() => setTimeout(() => resolve({ ms: performance.now() - event.timeStamp, where: places[at] })));
      };
      const watch = new MutationObserver(look);
      watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      setTimeout(() => { if (!done) { watch.disconnect(); resolve(null); } }, 3000);
    }, { capture: true, once: true });
  });
});

const zoneOrder = async (page, filter) => {
  const zones = page.locator('.living-map__zones button');
  const total = await zones.count();
  for (let k = 0; k < total; k++) {
    await zones.nth(k).evaluate(b => { if (b.getAttribute('aria-pressed') !== 'true') b.click(); });
    await settle(page, 60);
    const order = filter(page.locator('.zone-order:enabled'));
    if (await order.count()) { await settle(page, 700); return order.first(); }
  }
  return null;
};
const policy = async (page, name) => {
  await section(page, 'Actions');
  await tryClick(page.locator('.act-tab', { hasText: 'Diplomacy' }));
  const targets = page.locator('.act-panel .zone-picker-btn');
  for (let k = 0; k < await targets.count(); k++) {
    await tryClick(targets.nth(k));
    const order = page.locator('.act-order:enabled', { hasText: name });
    if (await order.count()) return order.first();
  }
  return null;
};
const first = async locator => (await locator.count() ? locator.first() : null);

/** An offer of the Economy panel, with whatever partner has one that can be pressed. */
const economy = async (page, tab) => {
  await panel(page, 'Economy');
  await tryClick(page.locator('.eco-tab', { hasText: tab }));
  await settle(page, 300);
  const offer = page.locator('.eco-offer:enabled');
  const partners = page.locator('.dlg .eco-block').first().locator('button');
  for (let k = 0; k < await partners.count() && !await offer.count(); k++) await tryClick(partners.nth(k));
  return first(offer);
};
/** Each kind of order: how to get to its button. Null when the match offers none. */
const ORDERS = {
  'claim a zone': page => zoneOrder(page, all => all.filter({ hasText: 'Claim' })),
  'other order in a zone': page => zoneOrder(page, all => all.filter({ hasNotText: /Claim|Plan operation/ })),
  'propose a treaty': page => policy(page, 'Propose treaty'),
  'council motion or protest': page => policy(page, /Arctic Council motion|Diplomatic protest/),
  'build a unit': async page => {
    await section(page, 'Military');
    await tryClick(page.locator('.mil-tabs [role="tab"]', { hasText: 'Build' }));
    await settle(page, 300);
    return first(page.locator('.mil-builds button:enabled'));
  },
  'sign a trade deal': page => economy(page, 'Deals'),
  'impose a sanction': page => economy(page, 'Sanctions'),
  'start research': async page => {
    await panel(page, 'Technology');
    const begin = page.locator('.dlg button:enabled', { hasText: 'Start research' });
    const nodes = page.locator('.dlg [class*="tech"] button, .dlg button[class*="tech"]');
    for (let k = 0; k < Math.min(30, await nodes.count()) && !await begin.count(); k++) await tryClick(nodes.nth(k));
    return first(begin);
  },
  'take an offer': async page => {
    await section(page, 'Actions');
    const heads = page.locator('.fold__head[aria-expanded="false"]');
    for (let i = 0; i < 4 && !await page.locator('.offer-option:enabled').count() && await heads.count(); i++) await tryClick(heads.first());
    return first(page.locator('.offer-option:enabled'));
  },
  'undo an order': async page => {
    const claim = await zoneOrder(page, all => all.filter({ hasText: 'Claim' }));
    if (!claim) return null;
    await claim.click({ timeout: 3000 });
    await settle(page, 1200);
    await clearDialogs(page, []);
    return first(page.locator('.undo:not([aria-disabled="true"])'));
  },
  'declare the goal': async page => {
    if (isPhone(page)) await tryClick(page.locator('.gt-strip'));
    if (!await tryClick(page.locator('button.gt-goal--match', { hasText: 'Choose what you want to win by' }))) return null;
    await settle(page, 1000);
    return first(page.locator('.amb__say:enabled'));
  },
  'end turn with orders left (asks)': async page => first(page.locator('.endturn__btn')),
};

const measureAnswers = async ([width, height]) => {
  const { browser, page, problems: seen } = await open({ width, height, speed: 'normal', briefing: 'auto' });
  chromiumVersion = browser.version();
  await start(page, 'usa', { guided: false });
  await settle(page, 1200);
  await clearDialogs(page, []);
  // Free ground is gone by the middle of a match, so claims, and taking one back, are timed from its first turn.
  await change(page, RICH);
  const early = await page.evaluate(key => localStorage.getItem(key), AUTO);
  for (let i = 0; i < 6; i++) { await endTurn(page, seen); await clearDialogs(page, seen); }
  // The last kind needs the question about unspent points, which is off in the other checks.
  await page.evaluate(() => localStorage.setItem('arctic_dominion_settings', JSON.stringify({ speed: 'normal', confirmEndTurn: true, briefing: 'auto', intro: 'off' })));
  await change(page, `${RICH} game.turn = 7;`);
  const base = await page.evaluate(key => localStorage.getItem(key), AUTO);
  for (const [kind, reach] of Object.entries(ORDERS)) {
    const times = [];
    const places = new Set();
    let silent = 0;
    for (let run = 0; run < RUNS; run++) {
      await page.evaluate(([key, file]) => localStorage.setItem(key, file), [AUTO, /claim|undo/.test(kind) ? early : base]);
      await load(page);
      const button = await reach(page).catch(() => null);
      if (!button) break;
      await settle(page, 900);
      await arm(page);
      if (!await button.click({ timeout: 3000 }).then(() => true, () => false)) break;
      const answer = await page.evaluate(() => window.__answer);
      if (answer) { times.push(answer.ms); places.add(answer.where); } else silent++;
    }
    process.stderr.write(`  ${width}: ${kind}, ${times.length} timed\n`);
    answers.push({ size: `${width}x${height}`, kind, times, silent, places: [...places] });
  }
  problems.push(...seen.filter(p => p.startsWith('page error')));
  await browser.close();
};

// ---------------------------------------------------------------- REQ-036

const readTransitions = async (page, screen) => {
  const found = await page.evaluate(() => {
    const out = [];
    const ms = v => (v.endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000);
    for (const e of document.querySelectorAll('body *')) {
      const box = e.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) continue;
      const cls = e.getAttribute('class')?.split(/\s+/).filter(Boolean) ?? [];
      const name = cls.join(' ');
      const kind = e.matches('button, [role="button"], [role="tab"]') ? 'button'
        : /sheet(?![\w-]*(head|body|grip))/i.test(cls[0] ?? '') ? 'sheet'
          : /(^|\s)dlg($|\s)|(^|\s)dlg__body/.test(name) || e.matches('[role="dialog"]') ? 'dialog'
            : /card($|\s|--)/i.test(name) ? 'card'
              : /(panel|drop|tray)($|\s|--)/i.test(name) ? 'panel' : null;
      if (!kind) continue;
      const s = getComputedStyle(e);
      const id = `${e.tagName.toLowerCase()}${cls[0] ? `.${cls[0]}` : ''}`;
      const props = s.transitionProperty.split(',').map(p => p.trim());
      const durations = s.transitionDuration.split(',').map(d => ms(d.trim()));
      let any = false;
      props.forEach((p, i) => {
        const d = durations[i % durations.length];
        if (d > 0) { any = true; out.push({ kind, id, move: `transition ${p}`, d }); }
      });
      const names = s.animationName.split(',').map(p => p.trim());
      names.forEach((n, i) => {
        const counts = s.animationIterationCount.split(',');
        const times = s.animationDuration.split(',');
        // Entrances only: what runs for ever is decoration and not an answer.
        if (n !== 'none' && counts[i % counts.length].trim() === '1') {
          any = true;
          out.push({ kind, id, move: `animation ${n}`, d: ms(times[i % times.length].trim()) });
        }
      });
      if (!any) out.push({ kind, id, move: 'none', d: 0 });
    }
    return out;
  });
  for (const f of found) {
    if (f.move === 'none') { still.set(`${f.kind} ${f.id}`, screen); continue; }
    const key = `${f.kind}|${f.id}|${f.move}|${Math.round(f.d)}`;
    if (!transitions.has(key)) transitions.set(key, { ...f, d: Math.round(f.d), screen });
  }
};

// ---------------------------------------------------------------- REQ-015

/** Every line of text that can be seen now, with its colour and size. */
const readTexts = page => page.evaluate(() => {
  const all = document.createElement('style');
  all.textContent = '*{pointer-events:auto !important}';
  document.head.append(all);
  const ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = colour => {
    ink.clearRect(0, 0, 1, 1);
    ink.fillStyle = '#000';
    ink.fillStyle = colour;
    ink.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ink.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const out = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const text = node.textContent.trim();
    const el = node.parentElement;
    if (!el || !/[\p{L}\p{N}]/u.test(text) || el.closest('script, style, title')) continue;
    const s = getComputedStyle(el);
    if (s.visibility !== 'visible') continue;
    let opacity = 1;
    let clipped = false;
    const range = document.createRange();
    range.selectNodeContents(node);
    let rect = [...range.getClientRects()].find(r => r.width > 3 && r.height > 5);
    if (!rect) continue;
    for (let a = el; a; a = a.parentElement) {
      const as = getComputedStyle(a);
      opacity *= parseFloat(as.opacity);
      if (a.getBoundingClientRect().width < 3 || as.clipPath === 'inset(50%)') clipped = true;
    }
    if (opacity < 0.1 || clipped) continue;
    const left = Math.max(0, rect.left);
    const top = Math.max(0, rect.top);
    const right = Math.min(innerWidth, rect.right);
    const bottom = Math.min(innerHeight, rect.bottom);
    if (right - left < 4 || bottom - top < 5) continue;
    // Only the part that is on top: a label, a fixed button or the edge of a scrolling box may lie over the rest.
    const mine = (x, y) => {
      const hit = document.elementFromPoint(x, y);
      return !!hit && (el === hit || el.contains(hit) || hit.contains(el));
    };
    const along = [0.02, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 0.98];
    const xs = along.map(f => left + (right - left) * f).filter(x => mine(x, (top + bottom) / 2));
    if (!xs.length) continue;
    const mid = xs[Math.floor(xs.length / 2)];
    const ys = along.map(f => top + (bottom - top) * f).filter(y => mine(mid, y));
    if (!ys.length) continue;
    rect = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    if (rect.right - rect.left < 3 || rect.bottom - rect.top < 3) continue;
    const svg = el instanceof SVGElement;
    const fill = svg ? s.fill : s.color;
    if (fill === 'none' || fill.startsWith('url(')) continue;
    const colour = rgba(fill);
    colour[3] *= opacity * (svg ? parseFloat(s.fillOpacity) : 1);
    if (colour[3] < 0.05) continue;
    // An outline drawn under the letters of a map label is what they are read against.
    const halo = svg && s.stroke !== 'none' && /^stroke/.test(s.paintOrder) && parseFloat(s.strokeWidth) >= 2 ? rgba(s.stroke) : null;
    const size = parseFloat(s.fontSize) * (svg && el.getScreenCTM ? Math.abs(el.getScreenCTM().a) || 1 : 1);
    const cls = n => (n.getAttribute('class') ?? '').split(/\s+/).filter(Boolean)[0];
    const chain = [];
    for (let a = el; a && chain.length < 2; a = a.parentElement) if (cls(a)) chain.unshift(`.${cls(a)}`);
    out.push({
      text: text.slice(0, 48), where: `${chain.join(' ')}${cls(el) ? '' : ` ${el.tagName.toLowerCase()}`}`, classes: chain.map(c => c.slice(1)),
      rect, colour, halo: halo && halo[3] > 0.6 ? halo : null,
      large: size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700), size: Math.round(size * 10) / 10,
      disabled: !!el.closest(':disabled, [aria-disabled="true"]'),
      shadow: s.textShadow !== 'none',
    });
  }
  all.remove();
  return out;
});

/** Pictures the screen without its letters and reads what is behind each of them. */
const judge = async (page, texts) => {
  const hide = await page.addStyleTag({ content: '*{-webkit-text-fill-color:transparent !important;text-shadow:none !important;caret-color:transparent !important;transition:none !important}'
    + 'svg text, svg tspan{fill:transparent !important;stroke:transparent !important}input::placeholder{color:transparent !important}' });
  await settle(page, 80);
  const png = (await page.screenshot()).toString('base64');
  await hide.evaluate(e => e.remove());
  return page.evaluate(async ({ png, texts }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const ink = canvas.getContext('2d', { willReadFrequently: true });
    ink.drawImage(image, 0, 0);
    const light = ([r, g, b]) => [r, g, b].map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const over = (fg, bg) => [0, 1, 2].map(i => Math.round(fg[i] * fg[3] + bg[i] * (1 - fg[3])));
    const hex = c => `#${c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
    return texts.map(t => {
      const { left, top, right, bottom } = t.rect;
      const w = Math.max(1, Math.floor(right - left));
      const h = Math.max(1, Math.floor(bottom - top));
      const data = ink.getImageData(Math.floor(left), Math.floor(top), w, h).data;
      const pixels = [];
      const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 600)));
      for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) pixels.push([data[(y * w + x) * 4], data[(y * w + x) * 4 + 1], data[(y * w + x) * 4 + 2]]);
      const backs = t.halo ? [t.halo] : pixels;
      const judged = backs.map(bg => ({ bg, r: ratio(over(t.colour, bg), bg) })).sort((a, b) => a.r - b.r);
      // The tenth worst in a hundred, so that a border or an icon inside the box does not decide it.
      const { bg, r } = judged[Math.floor(judged.length * 0.1)];
      const need = t.large ? 3 : 4.5;
      const fg = over(t.colour, bg);
      let fix = null;
      if (r < need) {
        // The smallest step towards white or black that passes, solid.
        for (let k = 1; k <= 100 && !fix; k++)
          for (const end of light(bg) < 0.18 ? [255, 0] : [0, 255]) {
            const c = fg.map(v => Math.round(v + (end - v) * (k / 100)));
            if (!fix && ratio(c, bg) >= need) fix = hex(c);
          }
      }
      return { text: t.text, where: t.where, shadow: t.shadow, classes: t.classes, disabled: t.disabled, size: t.size, need, ratio: Math.round(r * 100) / 100, fg: hex(fg), bg: hex(bg), fix };
    });
  }, { png, texts });
};

// ---------------------------------------------------------------- the walk over the screens

const sheets = fs.readdirSync(path.join(__dirname, '../../../src'), { recursive: true }).filter(f => String(f).endsWith('.css'))
  .map(f => ({ file: `src/${f}`, css: fs.readFileSync(path.join(__dirname, '../../../src', String(f)), 'utf8') }));
const sheetOf = classes => {
  for (const c of [...classes].reverse()) {
    const own = new RegExp(`\\.${c.replace(/[^\w-]/g, '')}(?![\\w-])`);
    const hit = sheets.find(s => own.test(s.css));
    if (hit) return hit.file;
  }
  return 'unknown';
};

/** One screen: its transitions, and the contrast of its text, scrolled to the end of what scrolls. */
const look = async (page, name) => {
  await settle(page, 1300);
  tally.screens++;
  process.stderr.write(`  ${name} ${page.viewportSize().width}\n`);
  const screen = `${name} ${page.viewportSize().width}`;
  await readTransitions(page, screen);
  const done = new Set();
  for (let pass = 0; pass < 4; pass++) {
    // Everything stands still from the reading of the places to the picture, or a ticker moves out from under its own box.
    const frozen = await page.addStyleTag({ content: '*, *::before, *::after{animation-play-state:paused !important}' });
    const texts = (await readTexts(page)).filter(t => !done.has(`${t.where}|${t.text}`));
    texts.forEach(t => done.add(`${t.where}|${t.text}`));
    if (texts.length) {
      for (const t of await judge(page, texts)) {
        if (t.disabled) { tally.disabled++; continue; }
        tally.texts++;
        if (t.ratio >= t.need) continue;
        tally.failed++;
        const key = `${t.where}|${t.fg}|${t.need}`;
        const known = failures.get(key);
        if (!known) failures.set(key, { ...t, file: sheetOf(t.classes), screens: new Set([screen]) });
        else {
          known.screens.add(screen);
          if (t.ratio < known.ratio) Object.assign(known, { ratio: t.ratio, bg: t.bg, fix: t.fix, text: t.text });
        }
      }
    }
    await frozen.evaluate(e => e.remove());
    const moved = await page.evaluate(() => {
      // The front layer only: what lies under a dialog or a sheet cannot be seen anyway.
      const root = document.querySelector('.dlg') ?? document.querySelector('.shell__sheet') ?? document.body;
      let any = false;
      for (const e of [root, ...root.querySelectorAll('*')]) {
        if (e.scrollHeight <= e.clientHeight + 20 || e.clientHeight < 80 || !/(auto|scroll)/.test(getComputedStyle(e).overflowY)) continue;
        const before = e.scrollTop;
        e.scrollTop += e.clientHeight - 30;
        if (e.scrollTop > before) any = true;
      }
      return any;
    });
    if (!moved) break;
  }
};

const walk = async ([width, height]) => {
  const { browser, page, problems: seen } = await open({ width, height, speed: 'normal', briefing: 'auto' });
  chromiumVersion = browser.version();
  await page.locator('.title-menu').waitFor();
  await look(page, 'title');
  await page.locator('.title-item--main:not(.title-item--continue)').click();
  await page.locator('.pick-start').first().waitFor();
  await look(page, 'new game');
  await page.locator('.pick-guide input').setChecked(false).catch(() => undefined);
  await page.locator('.pick-start').first().click();
  await page.locator('.shell').waitFor({ timeout: 40000 });
  await settle(page, 1200);
  await clearDialogs(page, []);
  await look(page, 'board turn 1');

  const advance = async to => {
    for (let i = 0; i < 20 && !(await isOver(page)) && await turnOf(page) < to; i++) {
      // Nobody may win early: the screens of the late turns are wanted.
      await change(page, 'if (game.track) game.track.streaks = {}; game.activeCrisis = null; delete game.countdown;');
      await load(page);
      await endTurn(page, seen);
      await clearDialogs(page, seen);
      await tidy(page);
    }
  };
  await advance(8);
  await look(page, `board turn ${await turnOf(page)}`);
  const PANELS = ['Economy', 'Technology', 'Reputation', 'Objectives', ...(width < 768 ? ['Saved games', 'Settings', 'How to play'] : [])];
  for (const name of PANELS) {
    if (!await panel(page, name)) continue;
    await look(page, name);
    const tabs = page.locator('.dlg [role="tab"], .dlg .eco-tab');
    for (let k = 1; k < Math.min(5, await tabs.count()); k++) {
      await tryClick(tabs.nth(k));
      await look(page, `${name}, tab ${k + 1}`);
    }
    await tidy(page);
  }
  if (width < 768) {
    for (const name of ['World', 'Actions', 'Military', 'Log', 'More']) {
      await section(page, name);
      await look(page, `sheet ${name}`);
      await tidy(page);
      if (name === 'More') await tryClick(page.locator('.tabbar__tabs button[aria-expanded="true"]'));
    }
  } else {
    for (const name of ['Military', 'Log', 'Actions']) { await section(page, name); await look(page, `section ${name}`); }
  }
  await section(page, 'Actions');
  for (const name of ['Economy', 'Military', 'Covert']) {
    if (await tryClick(page.locator('.act-tab', { hasText: name }))) await look(page, `orders ${name}`);
  }
  await tidy(page);
  await page.locator('.living-map__zones button').first().evaluate(b => b.click());
  await look(page, 'a zone');

  // The briefing, whole.
  await page.evaluate(() => localStorage.setItem('arctic_dominion_settings', JSON.stringify({ speed: 'instant', confirmEndTurn: false, briefing: 'full', intro: 'off' })));
  await load(page);
  await endTurn(page, seen);
  for (let i = 0; i < 4 && await passCard(page); i++) await settle(page, 200);
  if (await page.locator('.briefing').count()) await look(page, 'briefing');
  await clearDialogs(page, seen);
  await advance(16);
  if (!await isOver(page)) {
    await look(page, `board turn ${await turnOf(page)}`);
    await change(page, 'game.turn = 20; game.activeCrisis = null;');
    await load(page);
    await endTurn(page, seen);
    for (let i = 0; i < 6 && !(await isOver(page)); i++) await clearDialogs(page, seen);
  }
  await page.locator('.ending-result h1').waitFor({ state: 'attached', timeout: 40000 }).catch(() => undefined);
  if (await isOver(page)) {
    await settle(page, 4000);
    await look(page, 'ending');
  }
  problems.push(...seen.filter(p => p.startsWith('page error')));
  await browser.close();
};

// ---------------------------------------------------------------- the report

const report = () => {
  console.log(`Machine: ${os.cpus()[0].model.trim()}, ${os.cpus().length} cores, ${Math.round(os.totalmem() / 2 ** 30)} GB, ${os.type()}; headless Chromium ${chromiumVersion}, no graphics card.`
    + ` Load average over the last quarter of an hour ${os.loadavg()[2].toFixed(1)}.`);
  if (answers.length) {
    console.log('\nREQ-009: from a press to the visible answer, ms (target 200)');
    console.log(`${'order'.padEnd(34)}${'size'.padEnd(10)}${'runs'.padStart(5)}${'median'.padStart(8)}${'worst'.padStart(7)}  answered in`);
    for (const a of answers) {
      const n = a.times.length;
      console.log(`${a.kind.padEnd(34)}${a.size.padEnd(10)}${String(n).padStart(5)}`
        + (n ? `${String(Math.round(median(a.times))).padStart(8)}${String(Math.round(Math.max(...a.times))).padStart(7)}  ${a.places.join(' ')}` : '   not offered by this match')
        + (a.silent ? `  NO ANSWER ${a.silent} times` : ''));
    }
    for (const [w, h] of SIZES) {
      const all = answers.filter(a => a.size === `${w}x${h}`).flatMap(a => a.times);
      if (all.length) console.log(`all orders ${w}x${h}: ${all.length} presses, median ${Math.round(median(all))}, worst ${Math.round(Math.max(...all))}, over 200 ms: ${all.filter(t => t > 200).length}`);
    }
  }
  if (tally.screens) {
    const outside = [...transitions.values()].filter(t => t.d < 150 || t.d > 300).sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
    console.log(`\nREQ-036: ${transitions.size} different transitions and entrances, ${outside.length} outside 150-300 ms`);
    const grouped = new Map();
    for (const t of outside) {
      const key = `${t.kind.padEnd(7)} ${t.id}`;
      grouped.set(key, [...grouped.get(key) ?? [], `${t.move} ${t.d}`]);
    }
    for (const [key, moves] of grouped) console.log(`  ${key}: ${moves.join(', ')}  (${sheetOf([key.split('.').pop()])})`);
    console.log(`without any transition or entrance (${still.size}): ${[...still.keys()].sort().join(', ')}`);
    console.log(`\nREQ-015: ${tally.screens} screens, ${tally.texts} lines of text, ${tally.failed} below the target (${failures.size} different), ${tally.disabled} more on disabled controls, not judged`);
    const list = [...failures.values()].sort((a, b) => a.file.localeCompare(b.file) || a.ratio - b.ratio);
    for (const f of list) console.log(`  ${String(f.ratio).padEnd(5)}<${f.need}  ${f.fg} on ${f.bg} -> ${f.fix}  ${f.where} "${f.text}" ${f.size}px  [${f.file}]${f.shadow ? ' (has a text shadow, which is not counted)' : ''}  ${[...f.screens].slice(0, 3).join('; ')}${f.screens.size > 3 ? ` +${f.screens.size - 3}` : ''}`);
  }
  if (jsonFile) fs.writeFileSync(jsonFile, JSON.stringify({ answers, transitions: [...transitions.values()], still: [...still.keys()], failures: [...failures.values()].map(f => ({ ...f, screens: [...f.screens] })), tally }, null, 1));
  console.log(problems.length ? `\npage errors: ${problems.join('\n')}` : '\nno page errors');
};

(async () => {
  for (const size of SIZES) {
    if (what !== 'looks') await measureAnswers(size).catch(e => problems.push(`answers ${size}: ${e.message.split('\n')[0]}`));
    if (what !== 'answers') await walk(size).catch(e => problems.push(`looks ${size}: ${e.message.split('\n')[0]}`));
  }
  report();
  process.exitCode = problems.length ? 1 : 0;
})();
