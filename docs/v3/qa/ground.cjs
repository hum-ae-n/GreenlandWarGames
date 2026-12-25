// Ground that changes hands: campaigns and votes, an attack on a treaty partner, a capture, and saves from older rounds.
// Run: node docs/v3/qa/ground.cjs [width] [height] [folder for screenshots] [save file ...]
const { readFileSync } = require('node:fs');
const { open, start, turnOf, passCard, clearDialogs, pressEndTurn, saved, resume, selectZone } = require('./helpers.cjs');

const [width = 1366, height = 768] = process.argv.slice(2, 4).map(Number);
const shots = process.argv[4];
const files = process.argv.slice(5);
const compact = width < 768 || height < 500;

(async () => {
  const { browser, page, problems } = await open({ width, height, speed: 'normal' });
  const shot = name => (shots ? page.screenshot({ path: `${shots}/${width}-${name}.jpg`, type: 'jpeg', quality: 75 }) : undefined);
  const step = async (name, run) => {
    try {
      const [ok, extra = ''] = [].concat((await run()) ?? true);
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `: ${extra}` : ''}`);
      if (!ok) problems.push(`${name} ${extra}`);
    } catch (error) {
      console.log(`FAIL ${name}: ${error.message.split('\n')[0]}`);
      problems.push(`${name}: ${error.message.split('\n')[0]}`);
      await shot(`fail-${name.replace(/\W+/g, '-')}`);
    }
  };
  /** Changes the saved match, reloads the page and continues from it. */
  const change = async body => {
    await page.evaluate(body => {
      const key = Object.keys(localStorage).find(k => /autosave/.test(k));
      const file = JSON.parse(localStorage.getItem(key));
      const { game } = file.session;
      const me = game.playerFaction;
      const give = (id, to) => {
        const from = game.zones[id].controller;
        if (from) game.factions[from].controlledZones = game.factions[from].controlledZones.filter(z => z !== id);
        game.zones[id].controller = to;
        if (to) game.factions[to].controlledZones.push(id);
      };
      Object.assign(game, { actionPoints: {}, usedThisTurn: [], activeCrisis: null, nuclearPrompt: null });
      Object.assign(game.factions[me].resources, { influencePoints: 190, economicOutput: 290, legitimacy: 90 });
      new Function('game', 'me', 'give', body)(game, me, give);
      localStorage.setItem(key, JSON.stringify(file));
    }, body);
    await resume(page);
    await clearDialogs(page, problems);
  };
  const nameOf = async id => (await saved(page)).game.zones[id].name;
  const filmed = async label => {
    // The question whether to end the turn may still be fading out.
    await page.locator('.playback').waitFor({ timeout: 4000 }).catch(() => undefined);
    for (let i = 0; i < 60 && !(await page.locator('.dlg, .ending, .act-card, .act-pact, .cd').count()); i++) {
      if (/vote/i.test(await page.locator('.playback').innerText({ timeout: 500 }).catch(() => ''))) await shot(`${label}-${i}`);
      await page.waitForTimeout(500);
    }
  };

  await start(page, 'eu');
  await clearDialogs(page, problems);

  await step('campaign, threat, plan, project and contest on one map', async () => {
    await change(`game.turn = 9; game.season = 'summer'; give('fram_strait', me); give('high_arctic_east', 'russia');
      // Without influence Russia cannot answer, so the vote below is certain.
      game.factions.russia.resources.influencePoints = 0;
      game.campaigns = [
        { zoneId: 'kara', by: me, against: 'russia', support: 65, startedTurn: 7, lastTurn: 8 },
        { zoneId: 'fram_strait', by: 'russia', against: me, support: 70, startedTurn: 7, lastTurn: 8 },
        { zoneId: 'fram_strait', by: 'usa', against: me, support: 35, startedTurn: 8, lastTurn: 8 }];
      game.attackPlans = [{ by: 'russia', target: me, zoneId: 'fram_strait', turn: 9, announcedTurn: 8 }];
      const contest = (game.flashpoints || [])[0]; if (contest) contest.zoneId = 'fram_strait';
      game.grandProjects = [{ id: 'polar_city', zoneId: 'fram_strait', paid: { [me]: 2 }, lastPaid: { [me]: 8 } }];`);
    await page.waitForTimeout(1500);
    await selectZone(page, await nameOf('fram_strait'));
    await page.waitForTimeout(1200);
    await shot('marks');
    return (await page.locator('.zone-support').count()) > 0;
  });
  await step('answering a campaign', async () => {
    const before = (await saved(page)).game.campaigns;
    await page.locator('.zone-order-support.is-answer:enabled').first().click();
    await page.waitForTimeout(900);
    await shot('answered');
    const after = (await saved(page)).game.campaigns;
    const at = (list, by) => list.find(c => c.by === by && c.zoneId === 'fram_strait')?.support ?? 0;
    return [at(after, 'russia') === at(before, 'russia') - 25, `${at(before, 'russia')} to ${at(after, 'russia')}`];
  });
  await step('winning support, then the vote', async () => {
    if (compact && await page.locator('.stage__handle button[aria-label="Close zone"]').count()) await page.locator('.stage__handle button[aria-label="Close zone"]').click();
    const name = await nameOf('kara');
    await selectZone(page, name);
    await page.waitForTimeout(700);
    await page.locator('.zone-order-support:enabled').first().click();
    await page.waitForTimeout(700);
    await shot('campaign');
    if ((await saved(page)).game.campaigns.find(c => c.zoneId === 'kara').support !== 100) return [false, 'support is not 100'];
    await pressEndTurn(page);
    await filmed('vote');
    await page.waitForTimeout(800);
    if (await passCard(page)) await page.waitForTimeout(1500);
    await shot('vote-briefing');
    const { game } = await saved(page);
    const told = game.log.find(e => e.kind === 'capture' && e.data.peaceful && e.zoneId === 'kara');
    return [game.zones.kara.controller === 'eu' && !!told && !game.track.captured.includes('kara'), told?.title ?? `turn ${game.turn}, Kara Sea: ${game.zones.kara.controller}`];
  });
  await clearDialogs(page, problems);

  /** Opens the planner on a zone, picks an invasion and sends everything. */
  const plan = async id => {
    await selectZone(page, await nameOf(id));
    await page.locator('.zone-order', { hasText: 'Plan operation' }).first().click();
    await page.waitForTimeout(600);
    const invasion = page.locator('.shell__section button', { hasText: 'Invasion' }).first();
    if (await invasion.count()) await invasion.click();
    const idle = page.locator('.shell__section input[type=checkbox]:enabled:not(:checked)');
    for (let i = 0; i < 20 && await idle.count(); i++) await idle.first().check({ timeout: 2000 }).catch(() => undefined);
    await page.waitForTimeout(500);
  };
  const army = `game.militaryUnits.filter(u => u.location === 'barents_no').forEach(u => { u.location = 'norwegian_sea'; });
    game.zones.barents_no.controller !== me && give('barents_no', me);
    ['ground_forces', 'surface_fleet', 'aircraft', 'icebreaker_combat'].forEach((type, i) => [1, 2].forEach(n => game.militaryUnits.push(
      { id: 'qa' + i + n, type, owner: me, location: 'barents_no', strength: 100, experience: 80, morale: 100, status: 'ready', stealthed: false })));`;
  await step('an attack on a treaty partner asks first', async () => {
    await change(`${army} game.zones.svalbard.militaryPresence = { norway: 1 };
      const r = game.relations.find(r => r.factions.includes(me) && r.factions.includes('norway'));
      r.treaties = ['Arctic Security Pact']; r.tensionLevel = 'confrontation'; r.tensionValue = 60;`);
    await plan('svalbard');
    await shot('treaty-planner');
    await page.locator('.mil-go').click();
    await page.waitForTimeout(500);
    await shot('treaty-question');
    const { game } = await saved(page);
    if (game.log.some(e => e.kind === 'battle' && e.zoneId === 'svalbard' && e.turn === game.turn)) return [false, 'the first click attacked'];
    const words = await page.locator('.shell').innerText();
    await page.getByRole('button', { name: 'Keep the treaty' }).click();
    return /Arctic Security Pact/.test(words) && (await page.locator('.playback').count()) === 0;
  });
  await step('a capture, from the order to the leader who answers', async () => {
    await change(`${army} game.zones.kara.controller !== 'russia' && give('kara', 'russia');
      game.militaryUnits = game.militaryUnits.filter(u => u.location !== 'kara'); game.zones.kara.militaryPresence = { russia: 1 };
      const r = game.relations.find(r => r.factions.includes(me) && r.factions.includes('russia'));
      r.treaties = []; r.tensionLevel = 'conflict'; r.tensionValue = 60;`);
    await plan('kara');
    const odds = (await page.locator('.mil-confirm').innerText()).replace(/\s+/g, ' ');
    await page.locator('.mil-go').click();
    // Until the report opens nothing on the screen may give the result away.
    const early = [];
    for (let i = 0; i < 60 && !(await page.locator('.battle-continue').count()); i++) {
      early.push((await page.locator('body').innerText()).replace(/\s+/g, ' '));
      if (i % 3 === 0) await shot(`film-${String(i).padStart(2, '0')}`);
      await page.waitForTimeout(120);
    }
    const leak = early.find(words => /(took|taken|captured|lost) (the )?Kara Sea|Kara Sea (is|was) (taken|lost)/i.test(words));
    if (leak) return [false, `the result showed before the report: ${/.{40}Kara Sea.{40}/.exec(leak)?.[0]}`];
    await page.locator('.battle-continue').waitFor({ timeout: 20000 });
    for (const at of [1500, 2500, 2500]) {
      await page.waitForTimeout(at);
      await shot(`capture-${at}-${Date.now() % 1000}`);
    }
    await page.waitForTimeout(4500);
    await shot('capture-result');
    const text = (await page.locator('.dlg__body').innerText()).replace(/\s+/g, ' ');
    const { game } = await saved(page);
    const won = game.zones.kara.controller === 'eu';
    await clearDialogs(page, problems);
    return [!/inevitable/i.test(text) && (await page.locator('.dlg').count()) === 0, `${won ? 'taken' : 'not taken'}. ${odds.slice(0, 90)} => ${text.slice(0, 260)}`];
  });

  for (const file of files) await step(`an older save: ${file.split('/').pop()}`, async () => {
    await page.evaluate(raw => localStorage.setItem('arctic_dominion_autosave', raw), readFileSync(file, 'utf8'));
    await resume(page);
    await clearDialogs(page, problems);
    const first = await turnOf(page);
    for (let i = 0; i < 3 && !(await page.locator('.ending').count()); i++) {
      await pressEndTurn(page);
      for (let k = 0; k < 40 && !(await page.locator('.dlg, .ending, .act-card, .act-pact, .cd').count()); k++) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(250);
      }
      await clearDialogs(page, problems);
      await page.waitForTimeout(300);
    }
    if (!(await page.locator('.ending').count())) return [(await turnOf(page)) > first, `turn ${first} to ${await turnOf(page)}`];
    await page.keyboard.press('Space');
    await page.locator('.ending[data-phase=result] h1').waitFor();
    await page.locator('.ending .replay').waitFor({ timeout: 8000 });
    return [true, `turn ${first} to the end: ${await page.locator('.ending h1').innerText()}`];
  });

  console.log(`${width}x${height}`);
  console.log('problems', problems.length ? problems : 'none');
  await browser.close();
  process.exit(problems.length ? 1 : 0);
})();
