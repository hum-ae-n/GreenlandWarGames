// The main screen on its worst turn: two campaigns against the player, DEFCON 2, a crisis put off, three goals, two offers, a contest and a pact.
// Measures with element boxes, at six sizes, that the table of great powers is in full view, that messages and rising numbers
// cover nothing, and that nothing overflows. Exit code 1 when something fails.
// Run: node docs/v3/qa/round5-hud.cjs [folder for screenshots]      (URL=http://localhost:PORT for another server)
const { open, start, clearDialogs, selectZone, saved, resume } = require('./helpers.cjs');

const shots = process.argv[2];
const SIZES = [[1440, 900], [1366, 768], [1024, 768], [844, 390], [390, 844], [360, 640]];
const TURN = 11;
let bad = 0;

const say = (ok, text) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`);
};

/** Turns a fresh match into the worst turn. `patch` changes it further. */
const worst = (session, patch = {}) => {
  const { game } = session;
  const me = game.playerFaction;
  const rivals = ['usa', 'russia', 'china', 'eu'].filter(f => f !== me);
  const mine = Object.values(game.zones).filter(z => z.controller === me).map(z => z.id);
  const free = Object.values(game.zones).filter(z => !z.controller).map(z => z.id);
  const [target, other] = [...mine].reverse();
  const sides = [['usa', 402], ['china', 371], ['russia', 311], ['eu', 208]];
  sides.forEach(([f, n]) => { game.factions[f].victoryPoints = n; });
  const relation = game.relations.find(r => r.factions.includes(me) && r.factions.includes('russia'));
  Object.assign(relation, { tensionLevel: 'conflict', tensionValue: 45 });
  Object.assign(game, {
    turn: TURN, nuclearReadiness: 'defcon2', nuclearPrompt: null, trayGoals: undefined, spareGoals: undefined,
    track: { ...game.track, lastReadiness: 'defcon2' },
    log: [...(game.log ?? []), {
      id: 'qa_nuclear', kind: 'nuclear', turn: TURN - 1, actor: 'world', scope: 'world', importance: 3, title: 'DEFCON 2', text: 'Tension with Russia',
      data: { from: 'defcon3', to: 'defcon2', cause: 'Tension with Russia' },
    }],
    turnHistory: [TURN - 2, TURN - 1].map((turn, i) => ({
      turn, points: { ...Object.fromEntries(Object.keys(game.factions).map(f => [f, 0])), ...Object.fromEntries(sides.map(([f, n]) => [f, n - (1 - i) * 24])) },
      owners: Object.fromEntries(Object.values(game.zones).map(z => [z.id, z.controller])), player: { ...game.factions[me].resources }, ice: 80, notable: [],
    })),
    campaigns: [
      { zoneId: target, by: 'china', against: me, support: 70, startedTurn: TURN - 2, lastTurn: TURN - 1 },
      { zoneId: other, by: 'russia', against: me, support: 35, startedTurn: TURN - 1, lastTurn: TURN - 1 },
    ],
    pact: { against: me, members: rivals.slice(1), startedTurn: TURN - 1 },
    activeCrisis: {
      id: 'qa_crisis', type: 'nuclear_accident', title: 'Ally requests aid', description: 'Canada is facing military pressure and asks for support.',
      urgency: 'urgent', severity: 'major', turnsToRespond: 2, dueTurn: TURN + 1, deferred: 1, deferredTurn: TURN, affectedFactions: [me],
      timeout: { text: 'Your ally finds the silence easy to understand.', consequences: { legitimacyChange: -5 } },
      choices: ['Full support', 'Limited support', 'Talks only'].map((label, i) => ({ id: `c${i}`, label, description: label, consequences: { legitimacyChange: 5 - i, economicChange: -10 * i } })),
    },
    opportunities: ['Volunteers gather in Kara Sea', 'Open water off Chukchi Sea (RU)'].map((title, i) => ({
      id: `qa_offer_${i}`, templateId: 'qa', title, text: 'An offer.', expiresTurn: TURN + i,
      options: [0, 1].map(n => ({ id: `o${n}`, label: `Answer ${n + 1}`, detail: '+10 influence', cost: { ap: 1 }, effects: [{ kind: 'gain', delta: { influencePoints: 10 } }] })),
    })),
    flashpoints: [{
      id: 'qa_contest', zoneId: free[0] ?? target, title: 'Pilot rights', text: 'The lines want one flag.', prize: '45 influence', prizeId: 'pilots',
      startedTurn: TURN - 1, endsTurn: TURN, score: { [me]: 4, usa: 6 }, points: 20,
    }],
    ...patch,
  });
  return session;
};

const load = async (page, problems, session) => {
  await page.evaluate(next => {
    const key = Object.keys(localStorage).find(k => /autosave/.test(k));
    const file = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...file, session: next }));
  }, session);
  await resume(page);
  await page.waitForTimeout(700);
  await clearDialogs(page, problems);
  await page.waitForTimeout(500);
};

/** Runs in the page: watches every frame for messages and rising numbers over what they must leave free. */
const watch = () => {
  window.hits = {};
  window.most = { messages: 0, tags: 0 };
  if (window.watching) return;
  window.watching = true;
  // What a scrolling parent cuts off is not on the screen.
  const box = e => {
    const { left, top, right, bottom } = e.getBoundingClientRect();
    const b = { left, top, right, bottom };
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflowY === 'visible') continue;
      const c = p.getBoundingClientRect();
      Object.assign(b, { left: Math.max(b.left, c.left), top: Math.max(b.top, c.top), right: Math.min(b.right, c.right), bottom: Math.min(b.bottom, c.bottom) });
    }
    return { ...b, width: b.right - b.left, height: b.bottom - b.top };
  };
  const seen = e => {
    const b = box(e), s = getComputedStyle(e);
    return b.width > 1 && b.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.2;
  };
  const look = () => {
    const messages = [...document.querySelectorAll('.fb-toast')].filter(seen);
    const tags = [...document.querySelectorAll('.juice-delta')].filter(seen);
    window.most = { messages: Math.max(window.most.messages, messages.length), tags: Math.max(window.most.tags, tags.length) };
    // The map as a whole stands for its zones: the player can move them anywhere in it.
    const free = [...document.querySelectorAll('.stage__field, [data-guide="goals"], [role="tab"], .tabbar__tabs button, .shell button, .alerts, .stat-chip, .guide__card.is-ready')]
      .filter(e => !e.closest('.fb-toasts') && seen(e));
    const words = [...document.querySelectorAll('.stat-chip__label, .stat-chip__value, .stat-chip__side small, .stat-chip > svg, .topbar__date > *, .glance, [data-guide="goals"]')].filter(seen);
    const cross = (over, under, kind) => {
      for (const a of over) for (const b of under) {
        const [p, q] = [box(a), box(b)];
        const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
        if (w > 1 && h > 1) {
          const key = `${kind} over ${b.className?.baseVal ?? (b.className || b.tagName)} "${(b.textContent ?? '').trim().slice(0, 18)}"`;
          window.hits[key] = `${Math.round(w)}x${Math.round(h)}`;
        }
      }
    };
    cross(messages, free, 'message');
    cross(tags, words, 'number');
    requestAnimationFrame(look);
  };
  look();
};

/** Runs in the page: the rows of the table that a player can really see. */
const rowsInView = () => [...document.querySelectorAll('.world__power')].filter(row => {
  const b = row.getBoundingClientRect();
  if (b.height < 10 || b.top < 0 || b.bottom > innerHeight) return false;
  return [b.top + 3, b.bottom - 3].every(y => row.contains(document.elementFromPoint(b.left + b.width / 2, y)));
}).length;

const overflow = () => {
  const out = [];
  if (document.documentElement.scrollWidth > innerWidth) out.push(`page ${document.documentElement.scrollWidth} wide`);
  // Everything in the bars and in the column stays inside its frame, and no two parts of the top bar touch.
  const inside = (frame, parts) => {
    const f = document.querySelector(frame)?.getBoundingClientRect();
    if (!f) return;
    document.querySelectorAll(parts).forEach(e => {
      const b = e.getBoundingClientRect();
      if (b.width > 1 && (b.left < f.left - 1 || b.right > f.right + 1 || b.top < f.top - 1 || b.bottom > f.bottom + 1)) out.push(`${e.className || e.tagName} out of ${frame}`);
    });
  };
  inside('.topbar', '.topbar > *, .stat-chip, .topbar__tools > *, .topbar__date > *, .glance > *');
  inside('.shell__left', '.world__table, .world__power > *, .alerts, .alert *, .advisor');
  inside('.cmdbar, .tabbar', '.cmdbar button, .tabbar button, .endturn > *');
  const parts = [...document.querySelectorAll('.topbar > *:not(.topbar__stats), .stat-chip')].map(e => [e, e.getBoundingClientRect()]).filter(([, b]) => b.width > 1);
  parts.forEach(([a, p], i) => parts.slice(i + 1).forEach(([b, q]) => {
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) out.push(`${a.className} touches ${b.className}`);
  }));
  const small = [...document.querySelectorAll('.shell *')].filter(e => e.childElementCount === 0 && e.textContent.trim() && e.getBoundingClientRect().height > 1 && !e.closest('.stage__map, .stage__ticker, .act-block .zone-level') && parseFloat(getComputedStyle(e).fontSize) < 12);
  if (small.length) out.push(`text under 12 px: ${[...new Set(small.map(e => e.className))].join(', ')}`);
  return out;
};

const run = async (width, height) => {
  console.log(`${width}x${height}`);
  const { browser, page, problems } = await open({ width, height, instant: false, speed: 'fast' });
  const shot = name => shots && page.screenshot({ path: `${shots}/${width}-${name}.jpg`, type: 'jpeg', quality: 80 });
  const phone = width < 768 || height <= 500;
  await start(page, 'usa', { guided: false });
  await clearDialogs(page, problems);
  const base = await saved(page);
  await load(page, problems, worst(structuredClone(base)));

  // 1. The table. Beside the map it is always there; elsewhere one tap away.
  if (width < 1100) {
    say(await page.locator('.gt-strip').isVisible(), 'the goal strip is there');
    await shot('board');
    await page.locator(phone ? '.tabbar__tabs button' : '[role="tab"]', { hasText: 'World' }).click();
    await page.waitForTimeout(500);
  }
  await shot('world');
  let rows = await page.evaluate(rowsInView);
  if (height <= 500) {
    // Four rows for fingers are higher than a phone on its side. They must at least be in one view.
    const fits = await page.evaluate(() => document.querySelector('.world__table').offsetHeight <= document.querySelector('.world').parentElement.clientHeight);
    say(rows === 4 || fits, `${rows} of 4 rows at once${rows === 4 ? '' : ', the table fits in one view'}`);
  } else say(rows === 4, `${rows} of 4 rows in view, one tap away at most`);
  const column = await page.evaluate(() => {
    const rest = document.querySelector('.shell__left .world__rest');
    const h = s => Math.round(document.querySelector(s)?.getBoundingClientRect().height ?? 0);
    return { fit: document.querySelector('.world').dataset.fit, table: h('.world__table'), alert: h('.alerts'), goals: h('.world .gt'), cards: ['.world__table', '.world__pact', '.alert', '.alerts__folds'].map(s => document.querySelectorAll(s).length).join(), rest: rest && `${rest.scrollHeight} in ${rest.clientHeight}` };
  });
  say(column.cards === '1,1,1,1', `table ${column.table} px, alerts ${column.alert} px, goals ${column.goals} px, the rest ${column.rest ?? 'scrolls with the sheet'}, step ${column.fit}`);
  const alert = await page.locator('.world .alert').innerText();
  say(/Votes when this turn ends\. China at 70 of 100/.test(alert), `alert: ${alert.replace(/\s+/g, ' ')}`);
  const out = await page.evaluate(overflow);
  say(out.length === 0, out.length ? out.join('; ') : 'nothing overflows');
  if (phone) await page.locator('.shell__sheet-head button').click();
  else if (width < 1100) await page.locator('[role="tab"]', { hasText: 'Actions' }).click();

  // 2. Messages and numbers after ordinary orders, until no action point is left.
  await page.evaluate(watch);
  for (const name of ['Alaska Coast', 'Beaufort Sea (US)', 'Bering Strait (US)']) {
    await selectZone(page, name);
    await page.waitForTimeout(500);
    const order = page.locator('.zone-order:enabled').filter({ hasNotText: 'Plan operation' }).first();
    if (await order.count()) await order.click({ timeout: 3000 }).catch(e => problems.push(e.message.split('\n')[0]));
    await page.waitForTimeout(450);
    if (name === 'Alaska Coast') await shot('message');
    await page.waitForTimeout(700);
  }
  const { hits, most } = await page.evaluate(() => ({ hits: window.hits, most: window.most }));
  say(most.messages === 1 && most.tags > 0, `${most.messages} message at a time, ${most.tags} numbers`);
  say(Object.keys(hits).length === 0, Object.keys(hits).length ? `covered: ${JSON.stringify(hits)}` : 'messages and numbers cover nothing');

  // 3. No action points: said once in the zone bar.
  const left = await page.evaluate(() => (document.querySelector('.zone-bar')?.innerText.match(/No action points left/g) ?? []).length);
  say(left === 1, `"No action points left" ${left} time(s) in the zone bar`);
  await shot('spent');

  // 4. A turn later DEFCON 2 is one line, which opens.
  const next = worst(structuredClone(base));
  next.game.log[next.game.log.length - 1].turn = TURN - 3;
  await load(page, problems, next);
  if (width < 1100) await page.locator(phone ? '.tabbar__tabs button' : '[role="tab"]', { hasText: 'World' }).click();
  await page.waitForTimeout(400);
  const card = page.locator('.world .gt-entry', { has: page.locator('.gt-goal.is-danger') });
  const line = (await card.boundingBox())?.height ?? 0;
  await card.locator('.tell-more').click();
  await page.waitForTimeout(200);
  const full = (await card.boundingBox())?.height ?? 0;
  say(line > 0 && line <= 46 && full > line + 20, `the danger card is ${Math.round(line)} px, and ${Math.round(full)} px once opened`);
  rows = await page.evaluate(rowsInView);
  if (width >= 1100) say(rows === 4, `${rows} of 4 rows with it open`);
  await shot('opened');

  // 5. A crisis that wants its answer: the note under it lies on no tab.
  const asked = worst(structuredClone(base));
  delete asked.game.activeCrisis.deferredTurn;
  await page.evaluate(session => {
    const key = Object.keys(localStorage).find(k => /autosave/.test(k));
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), session }));
  }, asked);
  await resume(page);
  await page.waitForTimeout(700);
  for (let i = 0; i < 5 && !(await page.locator('.dlg [class*="crisis"]').count()); i++) {
    await page.locator('.briefing__continue, .leader .ui-btn').first().click({ timeout: 1500 }).catch(() => undefined);
    await page.waitForTimeout(500);
  }
  const note = await page.evaluate(() => {
    const n = document.querySelector('.dlg__note')?.getBoundingClientRect();
    if (!n || n.width === 0) return 'not shown';
    return [...document.querySelectorAll('.tabbar__tabs button, [role="tab"], .cmdbar button')].some(e => {
      const b = e.getBoundingClientRect();
      return Math.min(n.right, b.right) - Math.max(n.left, b.left) > 1 && Math.min(n.bottom, b.bottom) - Math.max(n.top, b.top) > 1;
    }) ? 'on a tab' : 'clear';
  });
  say(note !== 'on a tab' && await page.locator('.dlg').count() === 1, `"Decision required": ${note}`);
  await shot('crisis');
  say(problems.length === 0, problems.length ? problems.join('; ') : 'no errors');
  await browser.close();
};

/** The first step of the guide, when the player opens another zone than the one it names. */
const guide = async (width, height) => {
  console.log(`${width}x${height}, guide`);
  const { browser, page, problems } = await open({ width, height, instant: false });
  await start(page, 'usa', { guided: true });
  await clearDialogs(page, problems);
  for (const name of ['North Pole', 'Murmansk']) {
    await selectZone(page, name);
    await page.waitForTimeout(1200);
    const over = await page.evaluate(() => {
      const c = document.querySelector('.guide__card.is-ready')?.getBoundingClientRect();
      if (!c || !document.querySelector('.stage__zone')) return c ? 'no zone bar' : 'no card';
      return ['.stage__zone', '.tabbar', '.cmdbar'].flatMap(selector => {
        const z = document.querySelector(selector)?.getBoundingClientRect();
        const w = z ? Math.min(c.right, z.right) - Math.max(c.left, z.left) : 0, h = z ? Math.min(c.bottom, z.bottom) - Math.max(c.top, z.top) : 0;
        return w > 1 && h > 1 ? `${Math.round(w)}x${Math.round(h)} of ${selector} covered` : [];
      }).join(', ') || 'clear';
    });
    say(over === 'clear', `the guide beside the tabs and the orders of ${name}: ${over}`);
    if (shots) await page.screenshot({ path: `${shots}/${width}-guide-${name.split(' ')[0]}.jpg`, type: 'jpeg', quality: 80 });
  }
  await browser.close();
};

(async () => {
  const only = process.env.ONLY;
  for (const [width, height] of SIZES) if (!only || only === String(width)) await run(width, height);
  for (const [width, height] of SIZES) if (!only || only === String(width)) await guide(width, height);
  console.log(bad ? `${bad} failed` : 'All good');
  process.exit(bad ? 1 : 0);
})();
