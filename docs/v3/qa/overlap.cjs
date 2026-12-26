// What lies over what in the first turn: messages and rising numbers against the guide's card and the goals, and the left column's height.
// Run: node docs/v3/qa/overlap.cjs [folder for screenshots]
const { open, start, clearDialogs, selectZone } = require('./helpers.cjs');

const shots = process.argv[2];
const sizes = [[1440, 900], [1366, 768], [844, 390], [390, 844]];
let bad = 0;

const run = async (width, height, guided) => {
  const { browser, page, problems } = await open({ width, height, instant: false });
  const name = `${width}x${height} ${guided ? 'with the guide' : 'without the guide'}`;
  await start(page, 'usa', { guided });
  await page.waitForTimeout(1500);
  await clearDialogs(page, problems);
  await page.waitForTimeout(800);
  const column = await page.evaluate(() => {
    const el = [...document.querySelectorAll('.shell *')].find(e => /world|left/.test(e.className) && e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY));
    return el ? `${el.className}: ${el.scrollHeight} in ${el.clientHeight}` : 'fits';
  });
  await page.evaluate(() => {
    window.hits = {};
    const box = e => e.getBoundingClientRect();
    const seen = e => box(e).width > 0 && Number(getComputedStyle(e).opacity) > 0.2;
    const look = () => {
      const over = [...document.querySelectorAll('.fb-toast, .juice-delta')].filter(seen);
      window.most = Math.max(window.most ?? 0, over.length);
      const under = [...document.querySelectorAll('.guide__card.is-ready, [data-guide="goals"]')].filter(seen);
      for (const a of over) for (const b of under) {
        const [p, q] = [box(a), box(b)];
        const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
        if (w <= 4 || h <= 4) continue;
        const key = `${a.className.split(' ')[0]} over the ${b.matches('.guide__card') ? 'guide' : 'goals'}`;
        window.hits[key] = { frames: (window.hits[key]?.frames ?? 0) + 1, size: `${Math.round(w)}x${Math.round(h)}` };
      }
      requestAnimationFrame(look);
    };
    look();
  });
  // The first claim, the way the guide leads there.
  if (guided) for (const name of ['Next', 'Show me']) {
    await page.locator('.guide__card.is-ready').getByRole('button', { name, exact: true }).click();
    await page.waitForTimeout(800);
  }
  else await selectZone(page, 'Fram Strait');
  await page.waitForTimeout(1200);
  await page.locator('.zone-order:enabled', { hasText: 'Claim' }).first().click({ timeout: 5000 }).catch(e => problems.push(e.message.split('\n')[0]));
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(600);
    if (shots && i === 1) await page.screenshot({ path: `${shots}/overlap-${width}-${guided ? 'guide' : 'plain'}.jpg`, type: 'jpeg', quality: 75 });
  }
  const { hits, most } = await page.evaluate(() => ({ hits: window.hits, most: window.most }));
  // A few frames while something slides or jumps are fine. A message may cover the goals for a moment, never the guide.
  const ok = !Object.entries(hits).some(([key, { frames }]) => /guide/.test(key) && frames > 12) && !problems.length && most > 0;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${most} messages and numbers at most, ${JSON.stringify(hits)}; left column ${column}`, problems.length ? problems : '');
  await browser.close();
};

(async () => {
  for (const [width, height] of sizes) for (const guided of [true, false]) await run(width, height, guided);
  process.exit(bad ? 1 : 0);
})();
