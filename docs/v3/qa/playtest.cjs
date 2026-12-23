// Plays whole matches through the interface and reports anything that breaks.
// Run: node docs/v3/qa/playtest.cjs [width] [height] [faction ...]
// SPEED=normal plays every film in full and reports how long the turns took.
const { open, start, turnOf, isOver, clearDialogs, endTurn } = require('./helpers.cjs');

const [width = 1366, height = 768] = process.argv.slice(2, 4).map(Number);
const factions = process.argv.length > 4 ? process.argv.slice(4) : ['usa', 'russia', 'china', 'eu'];

const play = async faction => {
  const { browser, page, problems, requests } = await open({ width, height, speed: process.env.SPEED || 'instant' });
  await start(page, faction);
  const seen = {};
  const orders = {};
  const waits = [];
  const note = list => list.forEach(label => { seen[label] = (seen[label] || 0) + 1; });
  note(await clearDialogs(page, problems));

  for (let guard = 0; guard < 25 && !(await isOver(page)); guard++) {
    const turn = await turnOf(page);
    // Spend the action points on whatever the zones offer, a different corner of the map each turn.
    const zones = page.locator('.living-map__zones button');
    const total = await zones.count();
    let done = 0;
    for (let i = 0; i < total && done < 3 && !(await isOver(page)); i += 1) {
      await zones.nth((i * 7 + turn * 3) % total).evaluate(b => {
        if (b.getAttribute('aria-pressed') !== 'true') b.click();
      });
      const offered = page.locator('.zone-order:enabled').filter({ hasNotText: 'Plan operation' });
      const choices = await offered.count();
      if (!choices) continue;
      const order = offered.nth((turn + done) % choices);
      const name = await order.locator('.zone-order-name').innerText();
      await order.click({ timeout: 3000 }).catch(e => problems.push(`turn ${turn}, ${name}: ${e.message.split('\n')[0]}`));
      orders[name] = (orders[name] || 0) + 1;
      done++;
      note(await clearDialogs(page, problems));
    }
    if (await isOver(page)) break;
    const scroll = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
    if (scroll.some(n => n > 0)) problems.push(`turn ${turn}: the page scrolls by ${scroll}`);
    const pressed = Date.now();
    await endTurn(page, problems);
    waits.push(Date.now() - pressed);
    note(await clearDialogs(page, problems));
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(500);
  const ending = (await isOver(page)) ? (await page.locator('.ending h1, .ending h2').first().innerText()) : 'NO ENDING';
  if (ending === 'NO ENDING') problems.push('the match never ended');
  if (requests.some(url => /three|ArcticMap3D/i.test(url))) problems.push('3D code was downloaded without opening 3D');
  console.log(`${faction} ${width}x${height}: ${ending}`);
  console.log('  dialogs', JSON.stringify(seen));
  console.log('  orders ', JSON.stringify(orders));
  console.log(`  turn    ${Math.round(waits.reduce((a, b) => a + b, 0) / waits.length)} ms from End turn to the briefing on average, ${Math.max(...waits)} at most`);
  console.log('  problems', problems.length ? problems : 'none');
  await browser.close();
  return problems.length;
};

(async () => {
  let bad = 0;
  for (const faction of factions) bad += await play(faction);
  process.exit(bad ? 1 : 0);
})();
