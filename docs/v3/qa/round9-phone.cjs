// Phones, map marks and the new-game page (ISS-320, 321, 322 and 324). At 360x640, 390x844 and 844x390, on turns 1, 7 and 15:
// no zone and no mark of the next step lies under a control, the controls are 44 px and in reach, an upright sheet leaves a
// strip with a named zone and gives the old view back, the slip never slices a line, and the new-game page shows each level
// as a list. Fails with the findings and exit code 1.
// Run: URL=http://localhost:PORT node docs/v3/qa/round9-phone.cjs [faction] [folder for screenshots]
const { TURN_MS, open, start, turnOf, isOver, passCard, pressEndTurn, saved, selectZone } = require('./helpers.cjs');

const SIZES = [[360, 640], [390, 844], [844, 390]];
const TURNS = [1, 7, 15];
const [who = 'russia', shots] = process.argv.slice(2);
const found = new Map();
const seen = { nextZones: 0, slips: 0, cutSlips: 0, leaderSlips: 0 };
const note = (where, what) => { if (!found.has(what)) found.set(what, where); };

/** Runs in the page: where each zone's mark is, and what lies over it. */
const marks = zones => {
  const map = document.querySelector('.living-map');
  const [cx, cy, z] = map.dataset.view.split(',').map(Number);
  const box = map.getBoundingClientRect();
  const next = new Set([...map.querySelectorAll('.living-map__zones button')].filter(b => /Your next step/.test(b.textContent)).map(b => b.textContent.split(',')[0]));
  const controls = [...document.querySelectorAll('.living-map__zoom, .map-legend, .shell > .gt--compact:not(.is-open)')]
    .filter(e => e.offsetWidth && getComputedStyle(e).visibility !== 'hidden')
    .map(e => ({ name: e.className.split(' ')[0], r: e.getBoundingClientRect() }));
  const out = [];
  for (const zone of zones) {
    const x = 150 * zone.q;
    const y = 100 * Math.sqrt(3) * (zone.r + zone.q / 2);
    const at = (wx, wy) => ({ x: box.left + (wx - cx) * z + box.width / 2, y: box.top + (wy - cy) * z + box.height / 2 });
    // The arrow of the next step above the zone, and the name in its middle.
    const lines = next.has(zone.name) ? [[-46, -117, 46, -60], [-45, -45, 45, 10]] : [[-45, -45, 45, 10]];
    for (const [x0, y0, x1, y1] of lines) {
      const a = at(x + x0, y + y0);
      const b = at(x + x1, y + y1);
      const what = `${next.has(zone.name) ? 'next step ' : ''}${zone.name}`;
      if (a.x < box.left - 1 || b.x > box.right + 1 || a.y < box.top - 1 || b.y > box.bottom + 1) out.push(`off the map: ${what}`);
      for (const c of controls) {
        const over = Math.min(b.x, c.r.right) - Math.max(a.x, c.r.left);
        const down = Math.min(b.y, c.r.bottom) - Math.max(a.y, c.r.top);
        if (over > 3 && down > 3) out.push(`${what} is under ${c.name} by ${Math.round(over)}x${Math.round(down)}px`);
      }
    }
  }
  return { out, next: next.size };
};

const controlsInReach = () => [...document.querySelectorAll('.living-map__zoom button, .map-legend__toggle')].flatMap(b => {
  const r = b.getBoundingClientRect();
  const name = b.getAttribute('aria-label') || b.textContent.trim();
  const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (!at || !b.contains(at)) return [`${name} cannot be reached`];
  return Math.min(r.width, r.height) < 43.5 ? [`${name} is ${Math.round(r.width)}x${Math.round(r.height)}px`] : [];
});

/** Runs in the page: what the strip above an upright sheet shows. */
const strip = ({ zones, chosen }) => {
  const out = [];
  const map = document.querySelector('.living-map');
  const sheet = document.querySelector('.shell__sheet');
  const box = map.getBoundingClientRect();
  const [cx, cy, z] = map.dataset.view.split(',').map(Number);
  const gap = sheet.offsetTop + document.querySelector('.shell').getBoundingClientRect().top - box.bottom;
  if (Math.abs(gap) > 2) out.push(`the map does not end where the sheet begins (${Math.round(gap)}px)`);
  if (box.height < 110) out.push(`the strip is ${Math.round(box.height)}px`);
  const section = sheet.querySelector('.shell__section');
  // A short list takes a short sheet. A long one has to keep room to be read in.
  if (section.clientHeight < 200 && section.scrollHeight > section.clientHeight + 1) out.push(`the sheet keeps ${section.clientHeight}px for its content`);
  // A name is readable when its zone's middle is well inside the strip, at a size at which names are drawn.
  const named = zones.filter(zone => {
    const x = (150 * zone.q - cx) * z + box.width / 2;
    const y = (100 * Math.sqrt(3) * (zone.r + zone.q / 2) - 20 - cy) * z + box.height / 2;
    return x > 30 && x < box.width - 30 && y > 12 && y < box.height - 12;
  });
  if (!named.length || z < 0.3) out.push(`no zone can be read in the strip (zoom ${z})`);
  const next = [...map.querySelectorAll('.living-map__zones button')].find(b => /Your next step is here/.test(b.textContent))?.textContent.split(',')[0];
  const wanted = chosen || next;
  if (wanted && z >= 0.3 && !named.some(zone => zone.name === wanted)) out.push(`${wanted} is not in the strip`);
  return out;
};

/** Runs in the page: every line of the slip is whole or not there, and "More" stands when one is left out. */
const slipLines = () => {
  const body = document.querySelector('.slip:not(.is-open) .slip__body');
  if (!body) return null;
  const box = body.getBoundingClientRect();
  const range = document.createRange();
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const out = [];
  let left = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const holder = node.parentElement;
    // Not the copy for screen readers, a box of one pixel.
    if (!node.textContent.trim() || (holder.offsetWidth <= 1 && getComputedStyle(holder).position === 'absolute')) continue;
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.height <= 2 || r.width <= 2) continue;
      if (r.top < box.bottom - 1 && r.bottom > box.bottom + 1) out.push(`sliced: "${node.textContent.slice(0, 40)}" line ${Math.round(r.top - box.top)}-${Math.round(r.bottom - box.top)} of ${Math.round(box.height)}, cut ${body.style.maxHeight || "none"}, scrolled ${body.scrollTop}`);
      if (r.top >= box.bottom - 1) left += 1;
    }
  }
  if (left && !document.querySelector('.slip__rest')) out.push('lines are left out and there is no "More"');
  return { out, left, leader: !!body.querySelector('.leader-says') };
};

const newGame = async (width, height) => {
  const { browser, page, problems } = await open({ width, height });
  await page.locator('.title-item--main:not(.title-item--continue)').click();
  await page.locator('.pick-start').first().waitFor();
  for (const level of ['Commander', 'Observer', 'Diplomat']) {
    await page.locator('.pick-levels label', { hasText: level }).click();
    await page.waitForTimeout(350);
    const faults = await page.evaluate(() => {
      const out = [];
      const labels = [...document.querySelectorAll('.pick-levels label')];
      for (const label of labels) {
        const on = label.classList.contains('on');
        const rules = label.querySelectorAll('[role="listitem"]').length;
        if (on && rules < 3) out.push(`the chosen level shows ${rules} rules`);
        if (!on && !label.querySelector('.pick-first')?.textContent) out.push('a level shows no first rule');
      }
      const rulesBox = document.querySelector('.pick-rules').getBoundingClientRect();
      if (rulesBox.height > innerHeight * 1.2) out.push(`difficulty takes ${Math.round(rulesBox.height)}px of a ${innerHeight}px window`);
      const pick = document.querySelector('.pick');
      if (pick.scrollWidth > pick.clientWidth + 1) out.push('the page scrolls sideways');
      return out;
    });
    faults.forEach(f => note(`new game ${width}x${height} ${level}`, `new game: ${f}`));
    if (shots && level === 'Commander') {
      await page.locator('.pick-rules').evaluate(e => e.scrollIntoView({ block: 'start' }));
      await page.screenshot({ path: `${shots}/levels-${width}.jpg`, type: 'jpeg', quality: 70 });
    }
  }
  problems.forEach(p => note(`new game ${width}x${height}`, p));
  await browser.close();
};

const match = async (width, height) => {
  const { browser, page, problems } = await open({ width, height, briefing: 'auto' });
  await start(page, who);
  const upright = height > 500;
  let turn = 1;
  const label = () => `${who} ${width}x${height} turn ${turn}`;
  const shot = async name => { if (shots) await page.screenshot({ path: `${shots}/${width}-t${turn}-${name}.jpg`, type: 'jpeg', quality: 70 }); };
  const clear = async () => {
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(i ? TURN_MS : 600);
      if (await page.locator('.act-card, .act-pact, .cd').count()) { await passCard(page); continue; }
      if (!await page.locator('.dlg').count()) return;
      const dialog = page.locator('.dlg__body').first();
      const picks = ['.briefing__continue', '.crisis-choice-calm', 'button.crisis-primary:enabled', 'label.crisis-choice', '.battle-continue', '.gp-finale .ui-btn', '.leader .ui-btn']
        .map(s => dialog.locator(s)).concat(dialog.getByRole('button', { name: /^(Continue|Skip|Keep playing|End turn)$/ }), dialog.locator('.dlg__close'));
      for (const pick of picks) {
        if (await pick.count()) { await pick.first().click({ timeout: 4000 }).catch(() => undefined); break; }
      }
    }
  };
  const slip = async () => {
    await page.waitForTimeout(250);
    const result = await page.evaluate(slipLines);
    if (!result) return;
    seen.slips += 1;
    if (result.left) seen.cutSlips += 1;
    if (result.leader) seen.leaderSlips += 1;
    result.out.forEach(f => note(label(), `slip: ${f}`));
    await shot('slip');
    // A long speech, the worst that a turn can bring: a hook, odds and a leader together with more words than fit.
    await page.locator('.slip__body').evaluate(body => {
      const extra = document.createElement('p');
      extra.id = 'qa-long';
      extra.textContent = 'For the ship under arrest we have prepared a statement of the utmost restraint, a second ship, and a third statement. '.repeat(3);
      body.appendChild(extra);
    });
    await page.waitForTimeout(250);
    const long = await page.evaluate(slipLines);
    long?.out.forEach(f => note(label(), `slip with a long speech: ${f}`));
    await page.evaluate(() => document.getElementById('qa-long')?.remove());
  };
  const zonesOfMatch = async () => Object.values((await saved(page)).game.zones).map(z => ({ name: z.name, q: z.hex.q, r: z.hex.r }));
  const view = () => page.locator('.living-map').getAttribute('data-view');

  for (const goal of TURNS) {
    while (turn < goal && !await isOver(page)) {
      await clear();
      await pressEndTurn(page).catch(() => undefined);
      await page.waitForTimeout(900);
      await clear();
      turn = await turnOf(page).catch(() => goal);
      await slip();
    }
    await clear();
    if (await isOver(page)) break;
    const close = page.locator('.slip__close');
    if (await close.count()) await close.click({ timeout: 3000 }).catch(() => undefined);
    await page.locator('.living-map button[aria-label="Show the whole map"]').click({ timeout: 4000 });
    await page.waitForTimeout(900);
    const zones = await zonesOfMatch().catch(() => null);
    if (!zones) { note(label(), 'no saved match to read the zones from'); break; }

    const whole = await page.evaluate(marks, zones);
    seen.nextZones += whole.next;
    whole.out.forEach(f => note(label(), `whole map: ${f}`));
    (await page.evaluate(controlsInReach)).forEach(f => note(label(), f));
    await shot('map');

    for (const chosen of [null, 'Murmansk Coast']) {
      if (chosen) {
        await selectZone(page, chosen);
        await page.waitForTimeout(900);
      }
      for (const name of chosen ? ['Actions'] : ['World', 'Actions', 'Military', 'Log', 'More']) {
        const before = await view();
        await page.locator('.tabbar button:not(.endturn__btn)', { hasText: name }).click({ timeout: 4000 });
        await page.locator('.shell__sheet').waitFor();
        await page.waitForTimeout(900);
        if (upright) (await page.evaluate(strip, { zones, chosen })).forEach(f => note(label(), `${name} sheet: ${f}`));
        if (name === 'Actions') await shot(chosen ? 'actions-zone' : 'actions');
        // Closed by the button, and once by dragging it down.
        if (name === 'Log' && upright) {
          const head = await page.locator('.shell__sheet-head h2').boundingBox();
          await page.mouse.move(head.x + 10, head.y + 5);
          await page.mouse.down();
          await page.mouse.move(head.x + 10, head.y + 230, { steps: 8 });
          await page.mouse.up();
        } else await page.locator('.shell__sheet-head button').click({ timeout: 4000 });
        if (!await page.locator('.shell__sheet').waitFor({ state: 'detached', timeout: 3000 }).then(() => true, () => false)) {
          note(label(), `${name} sheet did not close`);
        }
        await page.waitForTimeout(900);
        const after = await view();
        const [a, b] = [before, after].map(v => v.split(',').map(Number));
        // With a zone open the map is smaller than before the sheet came only where the zone bar had not been there.
        if (!chosen && (Math.abs(a[0] - b[0]) > 6 || Math.abs(a[1] - b[1]) > 6 || Math.abs(a[2] - b[2]) > 0.01)) {
          note(label(), `${name} sheet: the old view did not come back (${before} then ${after})`);
        }
      }
    }
    const closeZone = page.locator('.stage__handle button[aria-label="Close zone"]');
    if (await page.locator('.stage__zone').count()) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      if (await closeZone.count()) await closeZone.click().catch(() => undefined);
    }
  }
  problems.forEach(p => note(`${who} ${width}x${height}`, p));
  console.log(`${who} ${width}x${height}: checked to turn ${turn}`);
  await browser.close();
};

(async () => {
  for (const [width, height] of [...SIZES, [1366, 768]]) await newGame(width, height);
  for (const [width, height] of SIZES) await match(width, height);
  console.log(`next-step zones checked: ${seen.nextZones}; slips: ${seen.slips}, with something behind "More": ${seen.cutSlips}, with a leader: ${seen.leaderSlips}`);
  for (const [what, where] of found) console.log(`FAIL ${what}  [first at ${where}]`);
  console.log(found.size ? `${found.size} findings` : 'clean');
  process.exitCode = found.size ? 1 : 0;
})();
