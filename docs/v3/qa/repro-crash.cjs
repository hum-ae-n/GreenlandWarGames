// ISS-001: with the browser's default autoplay policy, ending the first turns used to blank the page.
// Plays 3 turns, 10 times over, with playback on. Run: node docs/v3/qa/repro-crash.cjs [runs]
const { open, start, clearDialogs } = require('./helpers.cjs');

(async () => {
  const runs = Number(process.argv[2] || 10);
  let survived = 0;
  for (let run = 1; run <= runs; run++) {
    const { browser, page, problems } = await open({ width: 1440, height: 900, instant: false });
    await start(page);
    await clearDialogs(page, problems);
    for (let turn = 1; turn <= 3; turn++) {
      await page.locator('.endturn__btn').click();
      const sure = page.locator('.dlg').getByRole('button', { name: 'End turn', exact: true });
      if (await sure.count()) await sure.click();
      await page.waitForTimeout(700);
      // Watch the first turn, skip the others.
      if (turn > 1 && (await page.locator('.playback').count())) await page.keyboard.press('Space');
      await page.locator('.playback').waitFor({ state: 'detached', timeout: 20000 });
      await clearDialogs(page, problems);
      if (!(await page.locator('.shell, .ending').count())) problems.push(`blank page after turn ${turn}`);
    }
    if (problems.length === 0) survived++;
    else console.log(`run ${run}:`, problems);
    await browser.close();
  }
  console.log(`${survived} of ${runs} runs survived`);
  process.exit(survived === runs ? 0 : 1);
})();
