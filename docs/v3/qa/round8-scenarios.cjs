// Starts each of the four scenarios from the title, on a desk and on a phone, plays it to the end and looks for the stars.
// URL=http://localhost:4190 node docs/v3/qa/round8-scenarios.cjs   (one size: WIDTH=360; one scenario: ONLY=winter_convoy; pictures: SHOTS=folder)
const { open, clearDialogs, passCard, endTurn, isOver, saved } = require('./helpers.cjs');

const SIZES = [[1440, 900], [360, 640]].filter(([width]) => !process.env.WIDTH || Number(process.env.WIDTH) === width);
const CARDS = 4;
const shots = process.env.SHOTS;

const wide = page => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
/** Texts that are cut off or stick out of the card they belong to. */
const cutOff = (page, root) => page.evaluate(selector => [...document.querySelectorAll(`${selector} :is(p, li, h3, h4, small, button)`)]
  .filter(el => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline').map(el => el.textContent.slice(0, 50)), root);

(async () => {
  let failed = false;
  for (const [width, height] of SIZES) {
    for (let i = 0; i < CARDS; i++) {
      const { browser, page, problems } = await open({ width, height, instant: true });
      const note = text => problems.push(text);
      const shoot = name => shots && page.screenshot({ path: `${shots}/scn-${width}-${i}-${name}.png` });
      if (i === 0) {
        await page.waitForTimeout(1500);
        const box = await page.locator('.title-item').last().boundingBox();
        if (box.y + box.height > height) note(`the menu ends at ${Math.round(box.y + box.height)} of ${height}`);
        await shoot('title');
        await page.getByRole('button', { name: 'Daily operation' }).click();
        await page.locator('.daily-news h3').waitFor();
        if ((await cutOff(page, '.daily')).length) note(`daily, cut off: ${await cutOff(page, '.daily')}`);
        await shoot('daily');
        await page.keyboard.press('Escape');
      }
      await page.getByRole('button', { name: 'Scenarios' }).click();
      const cards = page.locator('.scn-pick');
      await cards.first().waitFor();
      if (await cards.count() !== CARDS) note(`${await cards.count()} cards`);
      if (await wide(page) > 0) note(`the page is ${await wide(page)} px too wide`);
      if ((await cutOff(page, '.scn-page')).length) note(`cut off: ${await cutOff(page, '.scn-page')}`);
      if (i === 0) await shoot('cards');
      const name = await cards.nth(i).locator('h3').innerText();
      await cards.nth(i).locator('.pick-start').click();
      await page.locator('.shell').waitFor({ timeout: 40000 });
      await page.locator('.act-card').waitFor({ timeout: 5000 }).catch(() => note('no card of the act'));
      const act = await passCard(page);
      if (!/^Act II\b/.test(act ?? '')) note(`opens with ${act}`);
      await page.locator('.dlg').first().waitFor({ timeout: 5000 }).catch(() => note('no greeting'));
      if (i === 0) await shoot('greeting');
      await clearDialogs(page, problems);
      const { game } = await saved(page);
      if (!game.scenario || (process.env.ONLY && game.scenario !== process.env.ONLY)) { await browser.close(); continue; }
      // The integrator mounts it, so an older build has none.
      const card = page.locator('.scn');
      // On a phone the orders are behind a tab of their own.
      if (width < 760) await page.getByRole('button', { name: /^Actions/ }).or(page.getByRole('tab', { name: /^Actions/ })).first().click({ timeout: 3000 }).catch(() => note('no way to the Actions'));
      await card.waitFor({ timeout: 2500 }).catch(() => undefined);
      const mounted = await card.count() > 0;
      if (mounted) {
        if (await card.locator('.scn__orders li').count() !== 3) note('not three orders');
        if ((await cutOff(page, '.scn')).length) note(`card, cut off: ${await cutOff(page, '.scn')}`);
        await card.scrollIntoViewIfNeeded();
        await shoot('match');
      }
      if (width < 760) await page.keyboard.press('Escape');
      let turns = 0;
      while (!await isOver(page) && turns < 12) {
        await endTurn(page, problems);
        await clearDialogs(page, problems);
        turns++;
      }
      if (!await isOver(page)) note('the match did not end');
      const stars = page.locator('.career-stars');
      // The scene of the ending comes first.
      for (let n = 0; n < 20 && !await stars.isVisible().catch(() => false); n++) {
        await page.keyboard.press('Enter');
        await page.waitForTimeout(600);
      }
      if (!await stars.count()) note('no stars at the end');
      else {
        await stars.scrollIntoViewIfNeeded();
        await page.waitForTimeout(2200);
        if (!/of 3/.test(await stars.locator('h3').innerText())) note('the stars have no number');
        await shoot('stars');
      }
      if (await wide(page) > 0) note(`the end is ${await wide(page)} px too wide`);
      const result = await stars.locator('h3').innerText().catch(() => '');
      const career = await page.evaluate(() => JSON.parse(localStorage.getItem('arctic_dominion_career') ?? '{}').scenarios);
      if (career?.[game.scenario] === undefined) note('the career has forgotten it');
      failed ||= problems.length > 0;
      console.log(`${width}x${height} ${name}: ${turns} turns, card in the match: ${mounted ? 'yes' : 'not mounted'}, ${result.replace(/\n/g, ' ')}`
        + (problems.length ? `\n  ${problems.join('\n  ')}` : ''));
      await browser.close();
    }
  }
  process.exit(failed ? 1 : 0);
})();
