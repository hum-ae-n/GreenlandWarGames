// Looks at every panel once, then plays a match with normal films and photographs what a player sees.
// Run: URL=... node docs/v3/qa/round3-explore.cjs panels
const { open, start, clearDialogs } = require('./helpers.cjs');
const OUT = __dirname + '/round-3/play';
(async () => {
  const [width = 1440, height = 900] = process.argv.slice(2, 4).map(Number);
  const { browser, page, problems } = await open({ width, height, instant: false });
  const shot = async name => { await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/${width}-p-${name}.jpg`, type: 'jpeg', quality: 75 }); };
  await start(page, 'usa', { guided: false });
  await page.locator('.leader').waitFor().catch(() => {});
  await page.waitForTimeout(2500);
  await shot('00-greeting');
  await clearDialogs(page, problems);
  await shot('01-match');
  const esc = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(300); };
  const tryit = async (name, f) => { try { await f(); } catch (e) { console.log('FAILED', name, e.message.split('\n')[0]); } };
  await tryit('dossier', async () => { await page.getByRole('button', { name: /Russia: Confrontation/ }).click(); await page.locator('.dlg').waitFor({ timeout: 6000 }); await shot('02-dossier-ru'); await esc(); });
  await tryit('dossier cn', async () => { await page.getByRole('button', { name: /China: Confrontation/ }).click(); await page.locator('.dlg').waitFor({ timeout: 6000 }); await shot('02-dossier-cn'); await esc(); });
  await tryit('dossier nato', async () => { await page.getByRole('button', { name: /^NATO: / }).click(); await page.locator('.dlg').waitFor({ timeout: 6000 }); await shot('02-dossier-nato'); await esc(); });
  for (const n of ['Economy', 'Technology', 'Reputation', 'Objectives', 'How to play', 'Settings', 'Saved games']) {
    await tryit(n, async () => {
      await page.getByRole('button', { name: n === 'Economy' || n==='Technology' || n==='Reputation' || n==='Objectives' ? new RegExp('^' + n) : n }).last().click();
      await page.locator('.dlg').waitFor({ timeout: 6000 }); await shot('03-' + n.replace(/ /g,'-')); await esc();
      if (await page.locator('.dlg').count()) { console.log('escape did not close', n); await clearDialogs(page, problems); }
    });
  }
  await tryit('military', async () => { await page.getByRole('button', { name: 'Military', exact: true }).first().click(); await shot('04-military'); });
  await tryit('log', async () => { await page.getByRole('button', { name: 'Log', exact: true }).click(); await shot('05-log'); });
  await tryit('actions', async () => { await page.getByRole('button', { name: 'Actions', exact: true }).click(); });
  await tryit('legend', async () => { await page.getByRole('button', { name: 'Legend' }).click(); await shot('06-legend'); await page.getByRole('button', { name: 'Legend' }).click(); });
  await tryit('zoom', async () => { for (let i=0;i<3;i++) await page.getByRole('button', { name: 'Zoom in' }).click(); await shot('07-zoom'); await page.getByRole('button', { name: 'Show the whole map' }).click(); });
  await tryit('tooltip', async () => { const b = await page.locator('canvas, svg.living-map__svg').first().boundingBox(); await page.mouse.move(b.x + b.width/2, b.y + b.height*0.75); await shot('08-hover'); });
  await tryit('3d', async () => { await page.getByRole('button', { name: '3D' }).click(); await page.waitForTimeout(3000); await shot('09-3d'); await page.getByRole('button', { name: '2D' }).click(); });
  await browser.close();
  console.log(problems);
})();
