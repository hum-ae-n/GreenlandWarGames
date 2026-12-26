// The End Turn sequence: film, briefing, front page, offers, warnings and resuming.
// Run: node docs/v3/qa/turn.cjs [width] [height] [folder for screenshots]
const { TURN_MS, open, start, turnOf, clearDialogs, isOver, passCard, pressEndTurn, saved, resume, selectZone, slipText } = require('./helpers.cjs');

const [width = 1440, height = 900] = process.argv.slice(2, 4).map(Number);
const shots = process.argv[4];
const compact = width < 768 || height < 500;

(async () => {
  const all = [];
  const results = [];
  let shotIndex = 0;
  const shot = async (page, name) => {
    if (shots) await page.screenshot({ path: `${shots}/${width}-turn-${String(++shotIndex).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 70 });
  };
  const run = async (name, options, body) => {
    const game = await open({ width, height, ...options });
    const { page, problems } = game;
    const check = (what, ok, extra = '') => {
      results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${what}${extra === '' ? '' : ` (${extra})`}`);
      if (!ok) all.push(`${name}: ${what} ${extra}`);
    };
    try {
      await start(page, options.faction ?? 'usa');
      await clearDialogs(page, problems);
      await body(game, check);
    } catch (error) {
      check('ran to the end', false, error.message.split('\n')[0]);
      await shot(page, `fail-${name.replace(/\W+/g, '-')}`);
    }
    problems.forEach(p => all.push(`${name}: ${p}`));
    await game.browser.close();
  };
  const film = page => page.locator('.playback');
  const filmOver = async page => {
    const since = Date.now();
    await film(page).waitFor({ state: 'detached', timeout: 30000 });
    return Date.now() - since;
  };
  const briefing = page => page.locator('.briefing');
  const toContinue = async page => {
    for (let i = 0; i < 4 && (await briefing(page).count()); i++) {
      await page.locator('.briefing__continue').click();
      await page.waitForTimeout(250);
    }
  };
  /** Small text, small buttons and overflow inside one element. */
  const measure = (page, selector) => page.evaluate(({ selector, touch }) => {
    const root = document.querySelector(selector);
    const bad = [];
    root.querySelectorAll('*').forEach(e => {
      const box = e.getBoundingClientRect();
      if (!box.width || e.closest('.juice-sr, svg')) return;
      if (box.right > innerWidth + 1 || box.left < -1) bad.push(`off screen: ${e.className || e.tagName}`);
      if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12) bad.push(`small text: ${e.className}`);
      if (touch && e.matches('button') && (box.height < 43.5 || box.width < 43.5)) bad.push(`small button: ${e.textContent.trim() || e.className} ${Math.round(box.width)}x${Math.round(box.height)}`);
    });
    return [...new Set(bad)];
  }, { selector, touch: compact });

  await run('full film', { instant: false }, async ({ page }, check) => {
    await shot(page, 'match');
    await pressEndTurn(page);
    await film(page).waitFor();
    // Measured while the film runs: a short one is over before the last picture below.
    await page.waitForTimeout(700);
    const map = await page.locator('.stage__map').boundingBox();
    for (let i = 0; i < 4; i++) {
      if (i) await page.waitForTimeout(1700);
      if (await film(page).count()) await shot(page, `film-${i}`);
    }
    check('the map fills the film', map.height > height * 0.6 && map.width > width * 0.95, `${Math.round(map.width)}x${Math.round(map.height)}`);
    await filmOver(page);
    await briefing(page).waitFor();
    check('one dialog', (await page.locator('.dlg').count()) === 1);
    check('no toasts', (await page.locator('.fb-toast').count()) === 0);
    await page.waitForTimeout(1500);
    await shot(page, 'briefing');
    const bad = await measure(page, '.briefing');
    check('briefing fits and can be read', bad.length === 0, bad.join('; '));
    const button = await page.locator('.briefing__continue').boundingBox();
    check('Continue is on screen', button.y + button.height <= height);
    await page.locator('.briefing__more').click();
    await page.getByRole('button', { name: 'Front page' }).click();
    await page.locator('.paper').waitFor();
    await page.waitForTimeout(400);
    await shot(page, 'front-page');
    await page.locator('.dlg__close').click();
    await briefing(page).waitFor();
    check('the briefing is back after the front page', true);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    check('one key continues', (await briefing(page).count()) === 0);
    await clearDialogs(page, []);
    check('turn 2', (await turnOf(page)) === 2);
    await shot(page, 'next-turn');
  });

  await run('stepping', { instant: false }, async ({ page }, check) => {
    await pressEndTurn(page);
    await film(page).waitFor();
    const since = Date.now();
    for (let i = 0; i < 40 && (await film(page).count()); i++) {
      await page.keyboard.press(['Space', 'Enter', 'ArrowRight'][i % 3]);
      await page.waitForTimeout(60);
    }
    await briefing(page).waitFor();
    check('keys step through the film', Date.now() - since < 5000, `${Date.now() - since} ms`);
    check('and leave the briefing open', (await briefing(page).count()) === 1);
    await toContinue(page);
    await clearDialogs(page, []);
    check('turn advanced once', (await turnOf(page)) === 2);
    await pressEndTurn(page);
    await film(page).waitFor();
    for (let i = 0; i < 40 && (await film(page).count()); i++) {
      await page.mouse.click(width / 2, height / 2);
      await page.waitForTimeout(60);
    }
    await briefing(page).waitFor();
    check('clicks step too', (await turnOf(page)) === 3);
  });

  await run('holding Space', { instant: false }, async ({ page }, check) => {
    await pressEndTurn(page);
    await film(page).waitFor();
    const since = Date.now();
    // Chromium repeats a held key only when asked to press it again.
    const hold = (async () => { while (await film(page).count()) { await page.keyboard.down('Space'); await page.waitForTimeout(40); } })();
    await hold;
    for (let i = 0; i < 15; i++) { await page.keyboard.down('Space'); await page.waitForTimeout(40); }
    check('plays fast', Date.now() - since < 8000, `${Date.now() - since} ms`);
    await page.waitForTimeout(1500);
    await page.keyboard.down('Space');
    check('a held key does not answer the briefing', (await briefing(page).count()) === 1);
    await page.keyboard.up('Space');
    check('turn advanced once', (await turnOf(page)) === 2);
  });

  await run('triple click', { instant: false }, async ({ page }, check) => {
    await page.evaluate(() => localStorage.setItem('arctic_dominion_settings', JSON.stringify({ speed: 'normal', confirmEndTurn: false, briefing: 'full', intro: 'off' })));
    await resume(page);
    await clearDialogs(page, []);
    await page.locator('.endturn__btn').evaluate(b => { b.click(); b.click(); b.click(); });
    await film(page).waitFor();
    await page.keyboard.press('Escape');
    await briefing(page).waitFor();
    check('ends one turn', (await saved(page)).game.turn === 2);
    check('Escape ends the film, not the briefing', (await briefing(page).count()) === 1);
  });

  await run('reload during the film', { instant: false }, async ({ page }, check) => {
    await pressEndTurn(page);
    await film(page).waitFor();
    await page.waitForTimeout(1500);
    const before = await saved(page);
    await resume(page);
    await briefing(page).waitFor();
    await page.waitForTimeout(1400);
    await shot(page, 'resumed');
    check('says where the player left off', /where you left off/i.test(await briefing(page).innerText()));
    const after = await saved(page);
    check('nothing was charged or granted again', JSON.stringify(before.game) === JSON.stringify(after.game));
    await toContinue(page);
    await clearDialogs(page, []);
    check('turn 2', (await turnOf(page)) === 2);
  });

  await run('reduced motion', { instant: false, init: page => page.emulateMedia({ reducedMotion: 'reduce' }) }, async ({ page }, check) => {
    await page.evaluate(() => localStorage.setItem('arctic_dominion_settings', JSON.stringify({ reducedMotion: true, confirmEndTurn: false, briefing: 'full' })));
    await resume(page);
    await clearDialogs(page, []);
    await pressEndTurn(page);
    await film(page).waitFor();
    await page.waitForTimeout(2500);
    await shot(page, 'still-film');
    const ms = await filmOver(page);
    await briefing(page).waitFor();
    check('film and briefing come', true, `${ms + 2500} ms`);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    check('one press is enough', (await briefing(page).count()) === 0);
  });

  await run('quiet turns and questions', { briefing: 'auto' }, async ({ page, problems }, check) => {
    let slips = 0;
    let questions = 0;
    let longest = 0;
    for (let i = 0; i < 14 && !(await isOver(page)); i++) {
      await pressEndTurn(page);
      await page.waitForTimeout(500);
      let screens = 0;
      for (let step = 0; step < 8 && !(await isOver(page)); step++) {
        if (await passCard(page)) { await page.waitForTimeout(500); continue; }
        const dialog = page.locator('.dlg__body');
        if (!(await dialog.count())) break;
        screens++;
        const label = await dialog.getAttribute('aria-label');
        const frame = await dialog.elementHandle();
        await page.waitForTimeout(TURN_MS);
        if (label === 'Crisis') {
          questions++;
          await page.keyboard.press('Enter');
          await page.waitForTimeout(100);
          check('Enter alone answers no crisis', (await dialog.getAttribute('aria-label')) === 'Crisis');
          await page.keyboard.press('1');
        } else if (label === 'Nuclear decision') await page.keyboard.press('1');
        else await page.locator('.briefing.is-done, .crisis-answer').first().waitFor();
        const leads = label === 'Turn briefing' && /^Answer: /.test(await page.locator('.briefing__continue').innerText());
        await page.keyboard.press('Enter');
        await page.waitForTimeout(400);
        if (leads) check('the frame stays open from the briefing to the question', await frame.evaluate(e => e.isConnected));
      }
      longest = Math.max(longest, screens);
      const text = await slipText(page);
      if (!text) continue;
      slips++;
      if (slips > 1) { await page.keyboard.press('Escape'); await page.waitForTimeout(100); check('Escape puts the slip away', !(await slipText(page))); continue; }
      await page.waitForTimeout(500);
      await shot(page, 'slip');
      const bad = await measure(page, '.slip');
      check('the slip fits and can be read', bad.length === 0, bad.join('; '));
      const covered = async () => page.evaluate(() => {
        const slip = document.querySelector('.slip').getBoundingClientRect();
        return ['.stage__zone', '.gt', '.map-legend', '.living-map__zoom', '.endturn', '.tabbar', '.cmdbar', '.shell__dock', '.shell__left', '.topbar', '.stage__ticker']
          .filter(name => [...document.querySelectorAll(name)].some(e => {
            const box = e.getBoundingClientRect();
            return box.width && slip.left < box.right - 1 && box.left < slip.right - 1 && slip.top < box.bottom - 1 && box.top < slip.bottom - 1;
          }));
      });
      check('it covers no goal, bar, legend or button', (await covered()).length === 0, (await covered()).join(' '));
      await selectZone(page, 'Alaska Coast');
      await page.locator('.stage__zone').waitFor();
      await page.waitForTimeout(400);
      await shot(page, 'slip-and-zone');
      check('nor the orders of a zone', (await covered()).length === 0, (await covered()).join(' '));
      await page.locator('.slip').getByRole('button', { name: 'More about this turn' }).click();
      await page.locator('.slip__more').click();
      await briefing(page).waitFor();
      check('it opens the full briefing', true);
      await page.waitForTimeout(TURN_MS);
      await toContinue(page);
    }
    check('a quiet turn came, and no more than three screens followed any turn', slips > 0 && longest <= 3, `${slips} slips, ${questions} questions, ${longest} screens at most`);
    await clearDialogs(page, problems);
  });

  await run('offers, warnings and the log', {}, async ({ page, problems }, check) => {
    let offered = false;
    let warned = false;
    for (let i = 0; i < 14 && !(offered && warned); i++) {
      const game = (await saved(page))?.game;
      if (!game || game.outcome || !(await page.locator('.endturn__btn').count())) break;
      if (!offered && (game.opportunities ?? []).some(o => o.expiresTurn >= game.turn)) {
        offered = true;
        if (compact) {
          check('the Actions tab counts the offers', (await page.locator('.tabbar .offer-count').count()) === 1);
          await page.locator('.tabbar__tabs button', { hasText: 'Actions' }).click();
        } else check('the left column or the dock shows the offer', (await page.locator('.offer-count').count()) === 1);
        // An offer that is not new is a single row until it is opened.
        const folded = page.locator('.offers .fold__head[aria-expanded="false"]').first();
        await page.locator('.offers').first().waitFor();
        if (!(await page.locator('.offer-card').count()) && await folded.count()) await folded.click();
        await page.locator('.offer-card').first().waitFor();
        await page.waitForTimeout(400);
        await shot(page, 'offer');
        const bad = await measure(page, '.offers');
        check('offers fit and can be read', bad.length === 0, bad.join('; '));
        const option = page.locator('.offer-option:enabled').first();
        if (await option.count()) {
          await option.click();
          await page.waitForTimeout(300);
          const now = (await saved(page)).game;
          check('an offer can be taken', now.log.some(e => e.kind === 'opportunity' && e.data.status === 'taken'));
          await clearDialogs(page, problems);
        }
        if (compact && await page.locator('.shell__sheet-head button').count()) await page.locator('.shell__sheet-head button').click();
      }
      if (!warned && (game.attackPlans ?? []).some(p => !p.calledOff && p.turn >= game.turn)) {
        warned = true;
        await shot(page, 'warned');
        if (!compact) check('the World column names the threat', (await page.locator('.alert.is-attack').count()) === 1);
      }
      await pressEndTurn(page);
      await page.locator('.dlg, .act-pact, .cd, .ending').first().waitFor();
      await clearDialogs(page, problems);
    }
    check('an offer came', offered);
    results.push(`note offers and warnings: an attack was announced: ${warned}`);
    if (await page.locator('.endturn__btn').count()) {
      if (compact) await page.locator('.tabbar__tabs button', { hasText: 'Log' }).click();
      else await page.getByRole('tab', { name: 'Log' }).click();
      await page.locator('.fb-log-page').first().click();
      await page.locator('.paper').waitFor();
      await page.getByRole('button', { name: 'Previous turn' }).click();
      check('the log opens a front page', true);
      await page.keyboard.press('Escape');
      await page.locator('.dlg').waitFor({ state: 'detached' });
      const text = await page.locator('.fb-log-scroll').innerText();
      check('the log names no spy', !/is spying on/.test(text));
      await shot(page, 'log');
    }
  });

  console.log(results.join('\n'));
  console.log('problems', all.length ? all : 'none');
  process.exit(all.length ? 1 : 0);
})();
