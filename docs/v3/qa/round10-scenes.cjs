// The cut scenes in whole matches (ISS-355, 356, 357). Plays at normal speed at 412x915 and 1440x900, first visit included, and
// writes down each scene, its length, and what stood on the screen before and after it. Skips by key, by tap and with the button,
// and watches some to the end. Fails when two stand together or follow each other, when a scene has more than twelve words or no
// button "Skip", when it runs longer than eight seconds, or when the next control takes 200 ms or more after a skip.
// Run: URL=http://localhost:4204 node docs/v3/qa/round10-scenes.cjs [turns, 20] [powers, "usa,china"] [folder for screenshots]
const { open, turnOf, isOver } = require('./helpers.cjs');

const [turns = '20', powers = 'usa,china', shots] = process.argv.slice(2);
const SIZES = [[412, 915], [1440, 900]];
const WAYS = ['key', 'tap', 'button', 'watch'];
const NAMES = { usa: 'United States', russia: 'Russia', china: 'China', eu: 'European Union' };
const faults = [];
const report = [];
let way = 0;
let shot = 0;

/** Runs in the page before anything else: a diary of what has the stage, frame by frame. */
const diary = () => {
  window.__log = [];
  window.__skipAt = 0;
  window.__gaps = [];
  let last = '';
  let waiting = 0;
  const shown = e => e && e.getClientRects().length > 0;
  const next = () => [...document.querySelectorAll('.dlg button, .act-pact button, .cd button, .endturn__btn, .ending button, .splash')].some(e => shown(e) && !e.disabled);
  const look = () => {
    requestAnimationFrame(look);
    const scenes = [...document.querySelectorAll('.cutscene')];
    const windows = [...document.querySelectorAll('.dlg, .act-pact, .cd')];
    const ending = document.querySelector('.ending');
    const now = [
      ...scenes.map(e => `scene ${e.className.match(/cutscene--(?!still)(\w+)/)?.[1] ?? 'opening'}`),
      ...windows.map(e => e.querySelector('[aria-label]')?.getAttribute('aria-label') ?? e.className.split(' ')[0]),
      ...(document.querySelector('.playback') ? ['film'] : []),
      ...(ending ? [`ending ${ending.dataset.type} ${ending.dataset.phase}`] : []),
    ].join(' + ') || (document.querySelector('.shell') ? 'map' : document.querySelector('.splash') ? 'splash' : 'title');
    if (now !== last) window.__log.push({ at: performance.now(), what: now });
    last = now;
    if (waiting && scenes.length === 0 && !/ scene$/.test(now) && next()) {
      window.__gaps.push(performance.now() - waiting);
      waiting = 0;
    }
  };
  const pressed = () => { if (document.querySelector('.cutscene, .ending[data-phase="scene"]')) waiting = performance.now(); };
  window.addEventListener('keydown', pressed, true);
  window.addEventListener('click', pressed, true);
  requestAnimationFrame(look);
};

const wordsOf = text => text.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w));

/** Deals with a scene that is on the stage: reads it, then leaves it in the way whose turn it is. */
const seeScene = async (page, where) => {
  const scene = page.locator('.cutscene');
  const kind = await scene.evaluate(e => e.className.match(/cutscene--(?!still)(\w+)/)?.[1] ?? 'opening').catch(() => null);
  if (!kind) return;
  await page.waitForTimeout(kind === 'opening' ? 900 : 700);
  const text = (await page.locator('.cutscene__words').innerText().catch(() => '')).replace(/\s+/g, ' ');
  if (wordsOf(text).length > 12) faults.push(`${where} ${kind}: ${wordsOf(text).length} words: ${text}`);
  if (await scene.count() && !await scene.getByRole('button', { name: 'Skip', exact: true }).count()) faults.push(`${where} ${kind}: no button Skip`);
  if (shots && shot < 3 && ['opening', 'zone', 'tension', 'ambition', 'act'].includes(kind) && !report.some(r => r.kind === kind)) {
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${shots}/scene-${kind}-${page.viewportSize().width}.jpg`, type: 'jpeg', quality: 72 });
    shot += 1;
  }
  const how = WAYS[way++ % WAYS.length];
  report.push({ where, kind, how, text });
  if (how === 'key') await page.keyboard.press('Enter');
  else if (how === 'tap') await page.mouse.click(120, 300);
  else if (how === 'button') await scene.getByRole('button', { name: 'Skip', exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await scene.waitFor({ state: 'detached', timeout: 9500 }).catch(() => faults.push(`${where} ${kind}: did not end (${how})`));
};

/** Everything until the map is free or the match is over. */
const clear = async (page, where) => {
  for (let i = 0, calm = 0; i < 120 && calm < 3; i++) {
    if (await isOver(page)) return;
    if (await page.locator('.cutscene').count()) { await seeScene(page, where); calm = 0; continue; }
    if (await page.locator('.playback').count()) {
      await page.waitForTimeout(500);
      await page.locator('.playback').getByRole('button', { name: /skip/i }).first().click({ timeout: 800 }).catch(() => undefined);
      calm = 0;
      continue;
    }
    const box = page.locator('.act-pact, .cd, .dlg').first();
    if (!await box.count()) { calm += 1; await page.waitForTimeout(150); continue; }
    calm = 0;
    const picks = [
      box.getByRole('button', { name: /^Continue/ }), box.locator('.crisis-choice-calm'), box.locator('button.crisis-primary:enabled'), box.locator('label.crisis-choice'),
      box.locator('.briefing__continue'), box.locator('.battle-continue'), box.locator('.gp-finale .ui-btn'), box.getByRole('button', { name: /^(Skip|End turn)$/ }), box.locator('.dlg__close'),
    ];
    for (const pick of picks) if (await pick.count()) { await pick.first().click({ timeout: 2500 }).catch(() => undefined); break; }
    await page.waitForTimeout(320);
  }
};

const claimOne = async (page, where) => {
  const zones = await page.locator('.living-map__zones button').evaluateAll(list => list.map(b => b.textContent).filter(t => /unclaimed|nobody|no one|claim/i.test(t)).map(t => t.split(',')[0]));
  for (const name of zones.slice(0, 4)) {
    await page.locator('.living-map__zones button', { hasText: name }).first().evaluate(b => b.click());
    await page.waitForTimeout(350);
    const claim = page.locator('button[data-guide="claim"]:enabled, [data-guide="claim"] button:enabled').first();
    if (await claim.count() && await claim.getAttribute('aria-disabled') !== 'true') {
      await claim.click({ timeout: 2000 }).catch(() => undefined);
      return clear(page, where);
    }
  }
};

const match = async (width, height, power) => {
  const where = `${power} ${width}`;
  const { browser, page, problems } = await open({
    width, height, speed: null, instant: false, briefing: 'auto',
    init: async p => {
      await p.addInitScript(() => {
        // The settings of helpers.cjs switch the scenes off. Here they are what is looked at.
        const kept = JSON.parse(localStorage.getItem('arctic_dominion_settings') ?? '{}');
        if (kept.scenes !== 'on') localStorage.setItem('arctic_dominion_settings', JSON.stringify({ ...kept, scenes: 'on', intro: 'auto', confirmEndTurn: false }));
      });
      await p.addInitScript(diary);
    },
  });
  await page.getByRole('button', { name: /^New game/i }).first().click();
  await page.getByRole('button', { name: new RegExp(`^Start as .*${NAMES[power]}`) }).first().click();
  await page.locator('.cutscene').waitFor({ timeout: 20000 });
  await seeScene(page, where);
  await page.locator('.shell').waitFor({ timeout: 40000 });
  await clear(page, where);
  for (let i = 0; i < Number(turns) && !await isOver(page); i++) {
    const turn = await turnOf(page);
    if (i < 6) await claimOne(page, `${where} t${turn}`);
    await page.locator('.endturn__btn').click({ timeout: 5000 }).catch(() => undefined);
    await page.waitForTimeout(300);
    await clear(page, `${where} t${turn}`);
  }
  if (await isOver(page)) {
    const type = await page.locator('.ending').getAttribute('data-type');
    if (await page.locator('.ending[data-phase="scene"]').count()) {
      await page.waitForTimeout(800);
      await page.mouse.click(120, 300);
      await page.waitForTimeout(400);
    }
    if (!await page.locator('.ending[data-phase="result"]').count()) faults.push(`${where}: the ending ${type} did not give way to the result`);
    report.push({ where, kind: `ending ${type}`, how: 'tap', text: '' });
  }
  const { log, gaps } = await page.evaluate(() => ({ log: window.__log, gaps: window.__gaps }));
  log.forEach((entry, i) => {
    const scenes = entry.what.split(' + ').filter(w => w.startsWith('scene '));
    if (!scenes.length) return;
    if (entry.what !== scenes[0]) faults.push(`${where}: together: ${entry.what}`);
    const [before, after] = [log[i - 1]?.what ?? '-', log[i + 1]];
    if (after?.what.startsWith('scene ')) faults.push(`${where}: ${entry.what} is followed by ${after.what}`);
    const seconds = ((after?.at ?? entry.at) - entry.at) / 1000;
    if (seconds > 8.4) faults.push(`${where}: ${entry.what} ran for ${seconds.toFixed(1)} s`);
    console.log(`${where.padEnd(12)} ${entry.what.padEnd(16)} ${seconds.toFixed(1)} s  after ${before.padEnd(22)} before ${after?.what ?? '-'}`);
  });
  gaps.filter(ms => ms >= 200).forEach(ms => faults.push(`${where}: ${Math.round(ms)} ms from a skip to the next control`));
  console.log(`${where}: from a skip to the next control, ms: ${gaps.map(Math.round).join(', ')}`);
  problems.forEach(p => faults.push(`${where}: ${p}`));
  await browser.close();
};

(async () => {
  for (const [width, height] of SIZES) for (const power of powers.split(',')) await match(width, height, power).catch(e => faults.push(`${power} ${width}: ${e.message.split('\n')[0]}`));
  const count = {};
  report.forEach(({ kind }) => { count[kind] = (count[kind] ?? 0) + 1; });
  console.log('scenes', count);
  [...new Map(report.filter(r => r.text).map(r => [r.kind, r])).values()].forEach(r => console.log(`${r.kind}: ${r.text}`));
  console.log(faults.length ? `FAULTS\n${[...new Set(faults)].join('\n')}` : 'no faults');
  process.exitCode = faults.length ? 1 : 0;
})();
