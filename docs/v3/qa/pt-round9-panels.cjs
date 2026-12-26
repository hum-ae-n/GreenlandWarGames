// Round 9 regression: every screen once, the new-game page, map, military, the price of a second order, undo and reload.
// A rough tour: its treaty and undo probe does not work.
// Run: node docs/v3/qa/pt-round9-panels.cjs <width> <height> <out folder>
const { open, start, clearDialogs, saved, resume, endTurn, selectZone } = require('./helpers.cjs');
const [w = '1440', h = '900', out = '/tmp/pt'] = process.argv.slice(2);
(async () => {
  require('fs').mkdirSync(out, { recursive: true });
  const { browser, page, problems } = await open({ width: +w, height: +h, briefing: 'auto' });
  let n = 0;
  const shot = async name => { await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 72 }); };
  const txt = async sel => (await page.locator(sel).allInnerTexts()).map(s => s.replace(/\s*\n+\s*/g, ' | ')).join(' || ');
  const close = async () => { for (let i = 0; i < 2; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(350); } };
  await shot('title');
  console.log('TITLE', (await txt('body')).slice(0, 500));
  await page.locator('.title-item--main:not(.title-item--continue)').click();
  await page.locator('.pick-start').first().waitFor();
  for (const level of ['Observer', 'Commander']) {
    await page.locator('.pick-levels label', { hasText: level }).click();
    await shot(`new-${level}`);
    console.log('LEVELS', level, (await txt('.pick-levels')).slice(0, 1500));
  }
  await page.goto(page.url()); await start(page, 'china', { guided: false });
  await page.waitForTimeout(1200); await clearDialogs(page, problems);
  await shot('match');
  for (const name of ['Economy', 'Technology', 'Reputation', 'Objectives']) {
    const b = page.getByRole('button', { name: new RegExp('^' + name) }).first();
    if (!await b.isVisible().catch(() => false)) { console.log('no visible button', name); continue; }
    await b.click(); await shot(`panel-${name}`); console.log('PANEL', name, (await txt('.dlg')).slice(0, 500)); await close();
  }
  for (const label of [/save/i, /settings/i, /help|how to play/i]) {
    const b = page.locator('.topbar button').filter({ has: page.locator('xpath=.') }).and(page.getByRole('button', { name: label })).first();
    if (!await b.isVisible().catch(() => false)) { console.log('no visible button', String(label)); continue; }
    await b.click(); await shot(`top-${String(label).replace(/\W+/g, '')}`); console.log('TOPPANEL', String(label), (await txt('.dlg')).slice(0, 500)); await close();
  }
  for (const tab of ['Military', 'Log', 'Actions']) {
    await page.getByRole('button', { name: new RegExp('^' + tab) }).or(page.getByRole('tab', { name: new RegExp('^' + tab) })).first().click().catch(e => console.log('tab', tab, e.message.split('\n')[0]));
    await shot(`tab-${tab}`);
    if (tab === 'Military') {
      console.log('MIL before', (await txt('.shell')).slice(-900));
      const builds = page.getByRole('button', { name: /Build|Ground Forces/i });
      console.log('build buttons', await builds.count());
    }
    if (+w < 768) await close();
  }
  await selectZone(page, 'North Pole'); await shot('zone'); console.log('ZONE', (await txt('.stage__zone')).slice(0, 600));
  await close();
  // the price of a second treaty
  await page.getByRole('button', { name: /^Actions/ }).or(page.getByRole('tab', { name: /^Actions/ })).first().click().catch(() => {});
  await page.waitForTimeout(500);
  for (const partner of ['Norway', 'Canada', 'Greenland']) {
    await page.locator('button').filter({ hasText: new RegExp('^\\s*' + partner) }).first().click().catch(() => {});
    await page.waitForTimeout(400);
    const orders = await page.locator('.act-order').evaluateAll(es => es.map(e => (e.disabled ? '[off] ' : '') + e.innerText.replace(/\s*\n+\s*/g, ' | ')));
    console.log('ORDERS', partner, JSON.stringify(orders.filter(o => /treaty|Treaty|Pact|Accord|Talk|second|third|half/i.test(o)).slice(0, 4)));
    const treaty = page.locator('.act-order:enabled').filter({ hasText: /Treaty|Pact|Accord|Agreement/i }).first();
    if (await treaty.count()) { await treaty.click(); await page.waitForTimeout(700); await shot(`after-${partner}`); await clearDialogs(page, problems); }
  }
  const before = await saved(page);
  await page.getByRole('button', { name: /^Undo/ }).click().catch(e => console.log('undo', e.message.split('\n')[0]));
  await page.waitForTimeout(500);
  console.log('UNDO changed state', JSON.stringify(before.game) !== JSON.stringify((await saved(page)).game));
  await resume(page); await shot('resumed');
  for (let i = 0; i < 2; i++) { await clearDialogs(page, problems); await endTurn(page, problems); await page.waitForTimeout(900); }
  await shot('after-two-turns');
  await clearDialogs(page, problems);
  console.log('PROBLEMS', JSON.stringify([...new Set(problems)], null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
