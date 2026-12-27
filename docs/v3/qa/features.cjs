// Walks through every main feature once and reports what did not work.
// Run: node docs/v3/qa/features.cjs [width] [height] [folder for screenshots]
const { TURN_MS, allOrders, open, start, turnOf, isOver, passCard, clearDialogs, endTurn, resume } = require('./helpers.cjs');

const [width = 1366, height = 768] = process.argv.slice(2, 4).map(Number);
const shots = process.argv[4];
const phone = width < 768 || height < 500;

(async () => {
  const { browser, page, problems } = await open({ width, height });
  const results = [];
  const shot = name => (shots ? page.screenshot({ path: `${shots}/${width}-${name}.png` }) : undefined);
  const check = (name, ok, extra = '') => {
    results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `: ${extra}` : ''}`);
    if (!ok) problems.push(`${name} ${extra}`);
  };
  const step = async (name, run) => {
    try {
      check(name, ...[].concat((await run()) ?? true));
    } catch (error) {
      check(name, false, error.message.split('\n')[0]);
      await shot(`fail-${name.replace(/\W+/g, '-')}`);
    }
    await clearDialogs(page, problems);
  };
  const clear = () => clearDialogs(page, problems);
  const saved = () => page.evaluate(() => {
    const key = Object.keys(localStorage).find(k => /autosave/.test(k));
    return key ? JSON.parse(localStorage.getItem(key)).session : null;
  });
  /** Changes the saved match, reloads the page and continues from it. */
  const resumeWith = async change => {
    await page.evaluate(body => {
      const key = Object.keys(localStorage).find(k => /autosave/.test(k));
      const file = JSON.parse(localStorage.getItem(key));
      new Function('session', body)(file.session);
      localStorage.setItem(key, JSON.stringify(file));
    }, change);
    await page.reload();
    await resume(page, { reload: false });
    await clear();
  };
  const section = async name => {
    if (!phone) return page.getByRole('tab', { name }).click();
    const tab = page.locator('.tabbar__tabs button', { hasText: name });
    if ((await tab.getAttribute('aria-expanded')) !== 'true') await tab.click();
  };
  const closeSheet = async () => {
    const close = page.locator('.shell__sheet-head button');
    if (await close.count()) await close.click();
  };
  const panel = async name => {
    if (phone) {
      await section('More');
      await page.locator('.more button', { hasText: name }).click();
    } else if (await page.locator('.cmdbar__btn', { hasText: name }).count()) {
      await page.locator('.cmdbar__btn', { hasText: name }).click();
    } else await page.locator(`.topbar__tools button[aria-label="${name}"]`).click();
    await page.locator('.dlg').waitFor();
    await page.waitForTimeout(300);
  };
  const closePanel = async () => {
    await page.locator('.dlg__close').click();
    await page.locator('.dlg').waitFor({ state: 'detached' });
  };
  const zone = async id => {
    await closeSheet();
    const name = await page.evaluate(id => {
      const key = Object.keys(localStorage).find(k => /autosave/.test(k));
      return JSON.parse(localStorage.getItem(key)).session.game.zones[id].name;
    }, id);
    const button = page.locator('.living-map__zones button', { hasText: name }).first();
    if ((await button.getAttribute('aria-pressed')) !== 'true') await button.evaluate(b => b.click());
    await page.locator('.zone-bar').waitFor();
  };
  const orderIn = async (action, ids) => {
    for (const id of ids) {
      await zone(id);
      const order = page.locator('.zone-order:enabled', { hasText: action });
      if (await order.count()) {
        const before = await saved();
        await order.first().click();
        await clear();
        const after = await saved();
        return { id, before, after };
      }
    }
    throw new Error(`no zone offers ${action}`);
  };
  const RICH = `const me = session.game.playerFaction; session.game.actionPoints = {}; session.game.usedThisTurn = [];
    Object.assign(session.game.factions[me].resources, { influencePoints: 190, economicOutput: 290, legitimacy: 90 });`;
  const ap = s => s.game.actionPoints?.[s.game.playerFaction] ?? 3;

  await start(page, 'usa');
  await clear();
  const ids = Object.keys((await saved()).game.zones);

  for (const action of ['Claim', 'Survey', 'Fortify']) {
    await step(action, async () => {
      const { id, before, after } = await orderIn(action, ids);
      const owned = action !== 'Claim' || after.game.zones[id].controller === 'usa';
      return [owned && ap(after) === ap(before) - 1, `${id}, ${ap(after)} points left`];
    });
  }
  await step('no action points left', async () => {
    await zone('alaska_coast' in (await saved()).game.zones ? 'alaska_coast' : ids[0]);
    return (await page.locator('.zone-order:enabled').count()) === 0;
  });

  await resumeWith(RICH);
  await step('build a unit', async () => {
    const own = ids.find(id => id.includes('alaska')) ?? ids[0];
    await zone(own);
    await section('Military');
    await page.locator('.mil-tabs').getByRole('tab', { name: /Build/ }).click();
    const before = await saved();
    await page.getByRole('button', { name: 'Build Ground Forces' }).click();
    await clear();
    const after = await saved();
    await shot('build');
    return after.game.militaryUnits.length === before.game.militaryUnits.length + 1;
  });
  await step('move a unit', async () => {
    await section('Military');
    await page.locator('.mil-tabs').getByRole('tab', { name: /Forces/ }).click();
    await page.locator('.mil-forces input[type=checkbox]:enabled, .shell__section input[type=checkbox]:enabled').first().check({ force: true });
    await page.waitForTimeout(200);
    const goal = page.locator('.shell__section select');
    if (await goal.count()) await goal.selectOption({ index: 1 });
    await shot('move');
    const before = await saved();
    await page.locator('.shell__section .mil-go:enabled').first().click();
    await clear();
    const after = await saved();
    return after.game.militaryUnits.some(u => u.location !== before.game.militaryUnits.find(b => b.id === u.id)?.location);
  });

  // An army on the border and a weak garrison: the planner, the battle and the capture are what is being checked.
  const TARGET = 'chukchi_ru';
  await resumeWith(`${RICH}
    session.game.zones.${TARGET}.militaryPresence = { russia: 1 };
    session.game.militaryUnits.filter(u => u.location === '${TARGET}').forEach(u => { u.status = 'destroyed'; u.strength = 0; });
    const mine = session.game.militaryUnits.find(u => u.owner === me);
    for (let i = 0; i < 4; i++) session.game.militaryUnits.push(
      { ...mine, id: 'qa_' + i, type: 'ground_forces', strength: 100, status: 'ready', location: 'alaska', stealthed: false, acted: false });`);
  await step('invade', async () => {
    const before = await saved();
    const target = before.game.zones[TARGET];
    await zone(target.id);
    await shot('enemy-zone');
    await allOrders(page);
    await page.locator('.zone-bar').getByRole('button', { name: /Plan operation/ }).click();
    await page.getByRole('radio', { name: /Invasion/ }).click();
    await page.waitForTimeout(400);
    await shot('planner');
    await page.locator('.mil-go:enabled').click();
    await page.locator('.battle-report').waitFor();
    await page.waitForTimeout(2500);
    await shot('battle');
    // The odds are good but not certain, so either result is right as long as the report tells the truth about it.
    const lost = /failed/i.test(await page.locator('.battle-report').innerText());
    const seen = await clear();
    const after = await saved();
    const owner = after.game.zones[target.id].controller;
    const lists = Object.values(after.game.factions).every(f => f.controlledZones.every(z => after.game.zones[z].controller === f.id));
    return [seen[0] === 'Battle report' && lists && owner === (lost ? 'russia' : 'usa'), `${lost ? 'beaten back' : 'won'}, ${target.name} belongs to ${owner}`];
  });

  await resumeWith(`${RICH}`);
  await step('sign a deal', async () => {
    for (let i = 0; i < 12; i++) {
      await panel('Economy');
      await page.locator('.eco-tab', { hasText: 'Deals' }).click();
      const partners = page.locator('.dlg .zone-picker-btn');
      await partners.nth(i % (await partners.count())).click();
      const offer = page.locator('.eco-offer:enabled').first();
      if (await offer.count()) {
        const before = (await saved()).economy.tradeDeals.length;
        await offer.click();
        await page.waitForTimeout(100);
        await shot('deals');
        if ((await saved()).economy.tradeDeals.length > before) {
          await closePanel();
          return [true, `attempt ${i + 1}`];
        }
      }
      await closePanel();
      await resumeWith(`${RICH} session.game.rng.cursor += 12345;`);
    }
    return [false, 'never accepted'];
  });
  await step('cancel a deal', async () => {
    const before = (await saved()).economy.tradeDeals.filter(d => d.isActive).length;
    await panel('Economy');
    // A deal is cancelled on its card under Contracts, and asks once more.
    await page.locator('.eco-tab', { hasText: 'Contracts' }).click();
    const paper = page.locator('.ct-paper', { hasText: 'Deal with' }).filter({ has: page.locator('.ct-btn--hurts:enabled') }).first();
    await paper.locator('.ct-btn--hurts').click();
    await paper.locator('.ct-btn--sure', { hasText: 'Tear it up now' }).click();
    await closePanel();
    return (await saved()).economy.tradeDeals.filter(d => d.isActive).length === before - 1;
  });
  await step('sanction a rival', async () => {
    await panel('Economy');
    await page.locator('.eco-tab', { hasText: 'Sanctions' }).click();
    await page.locator('.dlg .zone-picker-btn').first().click();
    await page.locator('.eco-offer:enabled').first().click();
    await shot('sanctions');
    await closePanel();
    return (await saved()).economy.activeSanctions.some(s => s.imposedBy.includes('usa'));
  });
  await step('research', async () => {
    await panel('Technology');
    await page.locator('.tech__card.is-open').first().click();
    // Half of a pair asks twice, because it closes the other half for good.
    const half = page.getByRole('button', { name: 'Choose this one' }).first();
    if (await half.isVisible().catch(() => false)) {
      await half.click();
      await page.getByRole('button', { name: 'Yes, start this one' }).click();
    } else await page.getByRole('button', { name: 'Start research' }).first().click();
    await shot('tech');
    await closePanel();
    return !!(await saved()).tech.currentResearch;
  });
  for (const name of ['Reputation', 'Objectives', 'How to play']) {
    await step(`open ${name}`, async () => {
      await panel(name);
      await shot(name.replace(/\W/g, ''));
      await page.keyboard.press('Escape');
      await page.locator('.dlg').waitFor({ state: 'detached' });
    });
  }

  await step('policy', async () => {
    await section('Actions');
    await page.locator('.act-panel .zone-picker-btn').first().click();
    const before = ap(await saved());
    await page.locator('.act-order:enabled').first().click();
    await clear();
    await shot('policy');
    return ap(await saved()) === before - 1;
  });

  await step('crisis', async () => {
    for (let i = 0; i < 14 && !(await isOver(page)); i++) {
      await closeSheet();
      await endTurn(page, problems);
      // Without the film the turn can be over a moment before its first window stands.
      await page.waitForTimeout(500);
      if (await passCard(page)) await page.waitForTimeout(TURN_MS);
      for (let k = 0; k < 10 && (await page.locator('.dlg').count()); k++) {
        if (await page.locator('.crisis-choice input').count()) {
          await page.keyboard.press('Escape');
          await page.waitForTimeout(200);
          const still = (await page.locator('.dlg').count()) === 1;
          await shot('crisis');
          await page.waitForTimeout(TURN_MS);
          // A choice without risk is one click. One with risk, and any choice on a phone, is confirmed with the button.
          await page.locator('label.crisis-choice').first().click();
          await page.waitForTimeout(300);
          const confirm = page.locator('.crisis-choice input').first();
          if (await confirm.count()) await page.locator('button:is(.crisis-primary, .crisis-confirm)').click();
          // A plain answer is told by the slip over the map, anything bigger by a page.
          await page.locator('.crisis-answer, .slip__result').first().waitFor();
          await page.waitForTimeout(300);
          await shot('crisis-answer');
          return [still, `turn ${await turnOf(page)}, Escape refused: ${still}`];
        }
        const label = await page.locator('.dlg__body').getAttribute('aria-label');
        await page.locator('.dlg').locator('.briefing__continue, .battle-continue, .crisis-choice-calm, .crisis-primary, .leader .ui-btn').first().click();
        await page.waitForTimeout(TURN_MS);
        if (await page.locator('.dlg').count() > 1) problems.push(`two dialogs after ${label}`);
      }
    }
    return [false, 'no crisis in 14 turns'];
  });

  await step('save, reload, continue, load', async () => {
    const turn = await turnOf(page);
    await panel('Saved games');
    await page.getByRole('button', { name: 'Save to slot 1' }).click();
    await shot('saves');
    await closePanel();
    await page.reload();
    await resume(page, { reload: false });
    await clear();
    const resumed = await turnOf(page);
    await endTurn(page, problems);
    await clear();
    await panel('Saved games');
    await page.getByRole('button', { name: 'Load slot 1' }).click();
    await page.locator('.dlg').waitFor({ state: 'detached' }).catch(() => undefined);
    await clear();
    const loaded = await turnOf(page);
    return [resumed === turn && loaded === turn, `turn ${turn}, continued at ${resumed}, loaded ${loaded}`];
  });

  await step('settings', async () => {
    await panel('Settings');
    await page.getByRole('checkbox', { name: /motion/i }).or(page.getByRole('switch', { name: /motion/i })).first().click();
    const calm = await page.evaluate(() => document.documentElement.classList.contains('calm'));
    await shot('settings');
    await page.getByRole('checkbox', { name: /motion/i }).or(page.getByRole('switch', { name: /motion/i })).first().click();
    await page.keyboard.press('Escape');
    return calm;
  });

  await resumeWith(`${RICH} session.game.turn = 20; session.game.factions[me].resources.influencePoints = 200;
    ['russia', 'china', 'eu'].forEach(f => session.game.factions[f].controlledZones.slice().forEach(z => {
      session.game.zones[z].controller = me; session.game.factions[me].controlledZones.push(z); session.game.factions[f].controlledZones = [];
    }));`);
  await step('win', async () => {
    await endTurn(page, problems);
    await clear();
    await page.locator('.ending').waitFor();
    await page.waitForTimeout(2500);
    await shot('win');
    return [/victor|win|won/i.test(await page.locator('.ending').innerText()), (await page.locator('.ending h1').innerText())];
  });
  await step('rematch', async () => {
    await page.getByRole('button', { name: /Rematch/ }).click();
    await page.locator('.shell').waitFor();
    await clear();
    return (await turnOf(page)) === 1;
  });
  await resumeWith('session.game.factions[session.game.playerFaction].resources.legitimacy = 0;');
  await step('lose', async () => {
    await orderIn('Intelligence', ids);
    await page.locator('.ending').waitFor();
    await page.waitForTimeout(2500);
    await shot('lose');
    await page.getByRole('button', { name: 'New game' }).click();
    await page.locator('.title-menu').first().waitFor();
    return !(await isOver(page));
  });

  console.log(results.join('\n'));
  console.log('problems', problems.length ? problems : 'none');
  await browser.close();
  process.exit(problems.length ? 1 : 0);
})();
