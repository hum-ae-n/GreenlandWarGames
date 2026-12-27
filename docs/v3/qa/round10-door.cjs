// The proof that an agent can drive the game: a player that knows only the names in the prompt of "Let your LLM play".
// Every control is found by its role and its accessible name, and pressed with the mouse in the middle of its box.
// No CSS classes, no clicks from script, no hovering, no dragging, no keys.
// Usage: URL=http://localhost:4202 node docs/v3/qa/round10-door.cjs [usa|russia|china|eu] [width] [height] [turns, 0 for a whole match] [picture]
const { chromium } = require('playwright');

const URL = process.env.URL || 'http://localhost:4173';
const power = process.argv[2] || 'usa';
const width = Number(process.argv[3] || 1366);
const height = Number(process.argv[4] || 768);
const turns = Number(process.argv[5] || 0);
const picture = process.argv[6];
const FACES = { usa: 'USA', russia: 'Russia', china: 'China', eu: 'EU' };
const HOLDERS = 'Unclaimed|USA|Russia|China|EU|Canada|Greenland|Norway|NATO|Indigenous';

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 600, hasTouch: width < 600, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  page.setDefaultTimeout(2500);
  const problems = [];
  const notes = [];
  page.on('pageerror', e => problems.push(`page error: ${e.message}`));
  page.on('request', r => { if (/^https?:/.test(r.url()) && !r.url().startsWith(URL)) problems.push(`request to another site: ${r.url()}`); });
  let where = 'title';
  let turn = 1;
  const wait = ms => page.waitForTimeout(ms);
  const say = (list, text) => { const line = `turn ${turn}, ${where}: ${text}`; if (!list.includes(line)) list.push(line); };

  const control = (name, role = 'button') => page.getByRole(role, { name, exact: true });

  /** What a mouse at this point would press: the control itself, or the name of whatever lies over it. */
  const struck = (locator, x, y) => locator.evaluate((el, at) => {
    const hit = document.elementFromPoint(at.x, at.y);
    const target = el.closest('label') ?? el;
    if (hit && (target.contains(hit) || hit.contains(el) && hit === el.parentElement)) return null;
    const over = hit?.closest('button, a, label, [role=dialog], [role=region], section, header, footer') ?? hit;
    return over ? `${over.tagName.toLowerCase()} "${(over.getAttribute('aria-label') ?? over.textContent ?? '').trim().slice(0, 50)}"` : 'nothing';
  }, { x, y });

  /** A real click in the middle. False when there is no such control, or it is off, or something lies over it. */
  const press = async (name, role = 'button', { quiet = false } = {}) => {
    const all = control(name, role);
    const n = await all.count();
    for (let i = 0; i < n; i++) {
      const one = all.nth(i);
      if (!await one.isVisible().catch(() => false) || !await one.isEnabled().catch(() => false)) continue;
      if (await one.getAttribute('aria-disabled') === 'true') continue;
      await one.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => undefined);
      await wait(60);
      const box = await one.boundingBox();
      if (!box) continue;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const over = await struck(one, x, y).catch(() => null);
      if (over) {
        if (!quiet) say(problems, `the middle of "${name}" is under ${over}`);
        continue;
      }
      await page.mouse.click(x, y);
      return true;
    }
    return false;
  };

  const turnShown = async () => {
    const text = await page.getByText(/Turn \d+/).first().textContent({ timeout: 400 }).catch(() => null);
    return text ? Number(/Turn (\d+)/.exec(text)[1]) : null;
  };
  /** The ending offers a match of the same kind again. Nothing before it does. */
  const over = async () => await control('Rematch').isVisible().catch(() => false);
  const inWindow = async () => await page.getByRole('dialog').count() + await page.getByRole('alertdialog').count() > 0;

  /** Leaves whatever has opened, by the four rules of the prompt. */
  const settle = async () => {
    let idle = 0;
    for (let i = 0; i < 80; i++) {
      if (await over()) return;
      where = 'window';
      if (await press('Skip', 'button', { quiet: true })) { await wait(300); continue; }
      if (!await inWindow()) {
        // Between two windows there is a moment without one.
        if (++idle > 3 && await control('End turn').first().isEnabled().catch(() => false)) return;
        await wait(350);
        continue;
      }
      idle = 0;
      if (await press('Continue')) { await wait(400); continue; }
      if (await control('Keep playing').count() && await press('End turn', 'button', { quiet: true })) { await wait(500); continue; }
      const answers = page.getByRole('dialog').or(page.getByRole('alertdialog')).getByRole('radio');
      if (await answers.count()) {
        where = 'question';
        const name = await answers.first().evaluate(el => el.getAttribute('aria-label') ?? el.closest('label')?.innerText ?? el.textContent).catch(() => '');
        const box = await answers.first().boundingBox();
        if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await wait(250);
        if (await press('Confirm answer')) { notes.push(`turn ${turn}: answered "${(name ?? '').split('\n')[0].slice(0, 50)}"`); await wait(500); continue; }
      }
      // Whatever has neither: a window with buttons of its own. An agent reads them, takes the first that can be pressed, and says so.
      const buttons = await page.getByRole('dialog').or(page.getByRole('alertdialog')).first().getByRole('button').all();
      let pressed = false;
      for (const button of buttons) {
        const name = await button.evaluate(el => el.getAttribute('aria-label') ?? el.textContent.trim()).catch(() => '');
        if (!name || !await button.isEnabled().catch(() => false) || /report|again|page|map/i.test(name)) continue;
        say(notes, `no "Continue" and no "Confirm answer" here, pressed "${name.slice(0, 60)}"`);
        const box = await button.boundingBox();
        if (!box) continue;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        pressed = true;
        break;
      }
      if (!pressed) { say(problems, 'a window without a control that can be pressed'); return; }
      await wait(500);
    }
    say(problems, 'the windows do not end');
  };

  const orders = ['Claim territory', 'Answer the campaign', 'Win support', 'Extract resources', 'Fortify'];
  const given = {};
  const zoneNames = async () => (await page.getByRole('button', { name: new RegExp(`^[^,]+, (${HOLDERS})\\b`) }).evaluateAll(
    list => list.map(el => el.getAttribute('aria-label') ?? el.textContent.trim())));

  /** Goes from zone to zone and gives what can be given there until the actions are gone. */
  const play = async () => {
    const mine = FACES[power];
    const names = await zoneNames();
    if (!names.length) { say(problems, 'no zone has a button with its name'); return; }
    const held = names.filter(n => n.split(', ')[1]?.startsWith(mine));
    const free = names.filter(n => /^[^,]+, Unclaimed/.test(n));
    const rest = names.filter(n => !held.includes(n) && !free.includes(n));
    const route = [...free.slice(0, 5), ...held.slice(0, 5), ...rest].slice(0, 14);
    let left = 3;
    for (const zone of route) {
      if (left <= 0) return;
      where = 'map';
      const place = zone.split(',')[0];
      const button = page.getByRole('button', { name: new RegExp(`^${place.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, `) }).first();
      const box = await button.boundingBox().catch(() => null);
      if (!box) { say(problems, `the button of ${place} has no place`); continue; }
      if (box.y + box.height / 2 > height || box.y < 0 || box.x < 0 || box.x > width) { say(notes, `${place} is outside the picture`); if (!await press('Show the whole map')) continue; await wait(700); }
      const now = await button.boundingBox();
      const x = now.x + now.width / 2;
      const y = now.y + now.height / 2;
      const under = await struck(button, x, y).catch(() => null);
      await page.mouse.click(x, y);
      await wait(650);
      where = 'zone card';
      if (!await page.getByRole('heading', { name: place }).count() && !await page.getByRole('region', { name: `Orders for ${place}` }).count()) {
        say(problems, `a click on the button of ${place} did not open it${under ? `, it hit ${under}` : ''}`);
        await press('Close zone', 'button', { quiet: true });
        continue;
      }
      let done = false;
      for (const order of orders) if (!done && await press(order, 'button', { quiet: true })) { done = true; given[order] = (given[order] ?? 0) + 1; left--; }
      if (!done && await press('More orders', 'button', { quiet: true })) {
        await wait(250);
        for (const order of orders) if (!done && await press(order)) { done = true; given[order] = (given[order] ?? 0) + 1; left--; }
      }
      if (done) { await wait(500); if (await inWindow()) await settle(); }
      if (await over()) return;
      where = 'zone card';
      if (await control('Close zone').first().isVisible().catch(() => false) && !await press('Close zone')) say(problems, 'the zone cannot be closed');
      await wait(450);
    }
  };

  await page.goto(URL);
  await wait(1200);
  // The prompt itself, copied from its page.
  if (!await press('Let your LLM play')) say(problems, 'no "Let your LLM play"');
  await wait(900);
  where = 'prompt';
  if (!await press(FACES[power], 'radio')) say(problems, `no radio button "${FACES[power]}"`);
  await press('Copy prompt');
  await wait(200);
  if (!await control('Copied').count()) say(problems, 'the button does not say "Copied"');
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  const full = /Press "Start as ([^"]+)"/.exec(prompt)?.[1];
  if (!full || !prompt.includes(URL)) say(problems, 'the copied prompt lacks the address or the power');
  if (picture) await page.screenshot({ path: picture, type: 'jpeg', quality: 72, scale: 'css' });
  await press('Back');
  await wait(300);

  where = 'title';
  if (!await press('New Game')) say(problems, 'no "New Game"');
  await wait(900);
  where = 'new game';
  if (!await press('Diplomat', 'radio')) say(problems, 'no "Diplomat"');
  if (await control('Show me how', 'checkbox').isChecked()) await press('Show me how', 'checkbox');
  if (await control('Show me how', 'checkbox').isChecked()) say(problems, '"Show me how" stays ticked');
  if (!await press(`Start as ${full}`)) say(problems, `no "Start as ${full}"`);
  await wait(1500);
  await settle();

  const last = turns || 25;
  let stuck = 0;
  while (!await over() && stuck < 3) {
    const shown = await turnShown();
    if (shown) turn = shown;
    if (turn > last) break;
    if (turn >= 7 && !given.ambition) {
      // The prompt says that it is offered. The offer is a button with the word in it.
      where = 'ambition';
      const offer = page.getByRole('button', { name: /ambition|what you want to win by|^Choose/i }).first();
      if (await offer.isVisible().catch(() => false)) {
        const box = await offer.boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await wait(700);
        const declare = page.getByRole('button', { name: /^Declare/ }).first();
        if (await declare.isVisible().catch(() => false)) {
          await declare.scrollIntoViewIfNeeded();
          const at = await declare.boundingBox();
          await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
          given.ambition = 1;
          notes.push(`turn ${turn}: declared an ambition`);
          await wait(500);
        }
        const close = page.getByRole('button', { name: /^(Close|Back to the map)/ }).first();
        if (await inWindow() && await close.isVisible().catch(() => false)) { const at = await close.boundingBox(); await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2); await wait(400); }
      } else if (turn >= 9) say(problems, 'nothing on the screen offers an ambition');
    }
    await play();
    if (await over()) break;
    where = 'end of turn';
    if (!await press('End turn')) say(problems, 'no "End turn" to press');
    await wait(700);
    // Asked whether it is meant, it is.
    if (await control('Keep playing').count()) await press('End turn', 'button', { quiet: true });
    await wait(800);
    await settle();
    const after = await turnShown();
    if (after === turn && !await over()) { stuck++; say(problems, 'the turn did not end'); } else stuck = 0;
  }
  const ended = await over();
  if (!turns && !ended) say(problems, 'no ending was reached');
  const heading = ended ? await page.getByRole('heading').first().textContent().catch(() => '') : '';
  console.log(`${power} at ${width}x${height}: ${ended ? `an ending on turn ${turn}: ${heading}` : `played to turn ${turn}`}. Orders: ${JSON.stringify(given)}`);
  console.log(notes.length ? `Notes:\n  ${notes.join('\n  ')}` : 'No notes.');
  console.log(problems.length ? `Problems (${problems.length}):\n  ${problems.join('\n  ')}` : 'No click went elsewhere, and a known control was always there.');
  await browser.close();
  process.exitCode = problems.length ? 1 : 0;
})();
