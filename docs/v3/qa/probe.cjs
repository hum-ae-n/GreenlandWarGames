// Targeted probes: reload exploits, double input, phone playback size, toast overlap. Run: URL=... node docs/v3/qa/probe.cjs
const { open, start, turnOf, isOver, clearDialogs, selectZone } = require('./helpers.cjs');
const out = process.argv[2] || 'docs/v3/qa/round-1';
const log = (...a) => console.log(...a);
const cont = async page => { await page.reload(); await page.getByRole('button', { name: /Continue your match/ }).click(); await page.locator('.shell, .ending').first().waitFor(); };
const probe = async (name, opts, run) => {
  const s = await open(opts);
  try { await run(s.page, s.problems); } catch (e) { log(name, 'ERR', e.message.split('\n')[0]); }
  log(name, 'problems', s.problems.length ? s.problems : 'none');
  await s.browser.close();
};
const resources = page => page.locator('.topbar').innerText().then(t => t.replace(/\s+/g, ' '));
(async () => {
  await probe('double-end', { width: 1440, height: 900 }, async (page, problems) => {
    await start(page); await clearDialogs(page, problems);
    await page.locator('.endturn__btn').evaluate(b => { b.click(); b.click(); b.click(); });
    await page.waitForTimeout(800); await clearDialogs(page, problems);
    log('turn after triple click', await turnOf(page));
    await page.locator('.endturn__btn').focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
    await page.waitForTimeout(800); await clearDialogs(page, problems);
    log('turn after enter x3', await turnOf(page));
  });
  await probe('reload-modal', { width: 1440, height: 900 }, async (page, problems) => {
    await start(page); await clearDialogs(page, problems);
    for (let i = 0; i < 19; i++) {
      await page.locator('.endturn__btn').click(); await page.waitForTimeout(400);
      if (await page.locator('.crisis-choice-calm, label.crisis-choice').count()) {
        const before = (await page.locator('.dlg').innerText()).slice(0, 60).replace(/\n/g, ' ');
        const r1 = await resources(page);
        await cont(page); await page.waitForTimeout(500);
        const after = (await page.locator('.dlg').count()) ? (await page.locator('.dlg').first().innerText()).slice(0, 60).replace(/\n/g, ' ') : 'NO DIALOG';
        log('turn', await turnOf(page), '\n before reload:', before, '\n after reload:', after, '\n', r1, '\n', await resources(page));
        break;
      }
      await clearDialogs(page, problems);
      if (await isOver(page)) break;
    }
  });
  await probe('reload-playback', { width: 1440, height: 900, instant: false }, async (page, problems) => {
    await start(page); await clearDialogs(page, problems);
    await page.locator('.endturn__btn').click();
    const sure = page.locator('.dlg').getByRole('button', { name: 'End turn', exact: true });
    if (await sure.count()) await sure.click();
    await page.waitForTimeout(1200);
    await cont(page); await page.waitForTimeout(600);
    log('after reload in playback: turn', await turnOf(page), 'dialogs', await page.locator('.dlg').count(), 'playback', await page.locator('.playback').count());
    await clearDialogs(page, problems);
    // time full playbacks and sample the frame gaps
    for (let t = 0; t < 4; t++) {
      await page.locator('.endturn__btn').click();
      const s = page.locator('.dlg').getByRole('button', { name: 'End turn', exact: true });
      if (await s.count()) await s.click();
      const a = Date.now();
      await page.locator('.playback').waitFor({ timeout: 4000 }).catch(() => {});
      await page.locator('.playback').waitFor({ state: 'detached', timeout: 25000 });
      log('playback ms', Date.now() - a);
      await clearDialogs(page, problems);
    }
  });
  for (const [w, h] of [[390, 844], [1440, 900]]) await probe(`layout ${w}`, { width: w, height: h, instant: false }, async (page, problems) => {
    await start(page, 'usa'); await clearDialogs(page, problems);
    const box = () => page.locator('.living-map canvas').first().boundingBox();
    log('map box idle', JSON.stringify(await box()));
    await selectZone(page, 'Alaska'); await page.waitForTimeout(500);
    log('map box with zone', JSON.stringify(await box()));
    await page.locator('.endturn__btn').click();
    const sure = page.locator('.dlg').getByRole('button', { name: 'End turn', exact: true });
    if (await sure.count()) await sure.click();
    await page.waitForTimeout(2500);
    log('map box in playback', JSON.stringify(await box()));
    await page.screenshot({ path: `${out}/${w}-playback.jpg`, type: 'jpeg', quality: 70 });
    await page.keyboard.press('Space'); await page.locator('.playback').waitFor({ state: 'detached' });
    await page.waitForTimeout(700);
    await clearDialogs(page, problems);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${w}-turn-start-toasts.jpg`, type: 'jpeg', quality: 70 });
    const toasts = await page.evaluate(() => [...document.querySelectorAll('[class*=toast]')].filter(e => e.querySelector('button') && e.getBoundingClientRect().height > 40).map(e => { const r = e.getBoundingClientRect(); return [e.className, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }));
    log('toasts', JSON.stringify(toasts));
    await page.waitForTimeout(9000);
    log('toasts left after 9s', await page.locator('.toast').count());
    // keys and wheel on the map
    await page.locator('.living-map canvas').first().hover().catch(() => {});
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -300);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/${w}-zoomed.jpg`, type: 'jpeg', quality: 70 });
  });
})();
