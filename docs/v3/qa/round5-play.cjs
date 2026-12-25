// What round 5 put into a match, played through the interface: the card of an act (once, also after a reload), a pact against the
// player, a vote fought off and one lost, DEFCON 2 and down again, a pact bought off, the Greenland story to its end, a saved photo.
// Run: node docs/v3/qa/round5-play.cjs [width] [height] [folder for screenshots]      (URL=http://localhost:PORT for another server)
const fs = require('node:fs');
const { open, start, turnOf, passCard, clearDialogs, endTurn, saved, resume } = require('./helpers.cjs');

const [width = 1440, height = 900] = process.argv.slice(2, 4).map(Number);
const shots = process.argv[4];
const compact = width < 768 || height <= 500;
let bad = 0;
const say = (ok, text) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`);
};

(async () => {
  const { browser, page, problems } = await open({ width, height, instant: true });
  const shot = async name => { if (shots) await page.screenshot({ path: `${shots}/${width}-${name}.png` }); };
  const calm = () => page.waitForTimeout(700);
  /** Changes the saved match and loads it again. */
  const change = async (body, { clear = true } = {}) => {
    await page.evaluate(code => {
      const key = Object.keys(localStorage).find(k => /autosave/.test(k));
      const file = JSON.parse(localStorage.getItem(key));
      new Function('game', 'me', 'file', code)(file.session.game, file.session.game.playerFaction, file);
      localStorage.setItem(key, JSON.stringify(file));
    }, body);
    await resume(page);
    if (clear) await clearDialogs(page, problems);
  };
  const game = async () => (await saved(page)).game;
  const RICH = 'Object.assign(game.factions[me].resources, { influencePoints: 150, economicOutput: 200, legitimacy: 80 }); game.actionPoints[me] = 3; game.activeCrisis = null;';
  /** Phones keep the World section and the orders in sheets. */
  const sheet = async name => {
    if (!compact) return name === 'World' ? undefined : page.getByRole('tab', { name }).click();
    const tab = page.locator('.tabbar__tabs button', { hasText: name });
    if ((await tab.getAttribute('aria-expanded')) !== 'true') await tab.click();
    await page.waitForTimeout(300);
  };
  /** Opens the folded card with this title. */
  const unfold = async title => {
    const head = page.locator('.fold__head', { hasText: title }).first();
    if (await head.count() && await head.getAttribute('aria-expanded') === 'false') await head.click();
    await page.waitForTimeout(250);
  };
  const closeSheet = async () => {
    const close = page.locator('.shell__sheet-head button');
    if (await close.count()) await close.click();
  };
  /** The first press may only finish the entrance. */
  const passBriefing = async () => {
    const go = page.locator('.briefing__continue');
    await page.waitForTimeout(400);
    await passCard(page);
    await go.waitFor({ timeout: 8000 }).catch(() => undefined);
    for (let i = 0; i < 6 && await go.count(); i++) {
      await go.click({ timeout: 1500 }).catch(() => undefined);
      await page.waitForTimeout(400);
    }
  };
  const card = () => page.locator('.act-card, .act-pact, .cd').first();
  /** Ends the turn and stops at the first thing that comes up. */
  const toNext = async () => {
    await closeSheet();
    await endTurn(page, problems);
  };

  await start(page, 'usa', { guided: false });
  await clearDialogs(page, problems);

  /** The match as it began. Each part below starts from it, so that none depends on what rivals did in the one before. */
  const base = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find(k => /autosave/.test(k))));
  const fresh = async body => {
    await page.evaluate(file => localStorage.setItem(Object.keys(localStorage).find(k => /autosave/.test(k)), file), base);
    await change(body);
  };

  // --- An act ---
  await change('game.turn = 6;');
  await toNext();
  say(/act-card/.test(await card().getAttribute('class')), 'turn 7 opens with the card of Act II');
  say(await page.locator('.dlg').count() === 0, 'nothing else is open beside it');
  await page.waitForTimeout(1500);
  await shot('act');
  await resume(page);
  say(await page.locator('.act-card').waitFor({ timeout: 4000 }).then(() => true, () => false), 'a reload before it has been seen shows it again');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await page.locator('.briefing__continue').waitFor({ timeout: 5000 });
  say(true, 'the briefing follows');
  await resume(page);
  await page.locator('.briefing__continue').waitFor({ timeout: 5000 });
  say(await page.locator('.act-card').count() === 0, 'after it has been closed a reload does not show it again');
  await clearDialogs(page, problems);

  // --- A pact against the player ---
  // Points follow the zones, so the player gets most of Russia.
  await fresh(`${RICH} game.turn = 12; const theirs = Object.values(game.zones).filter(z => z.controller === 'russia');
    theirs.slice(2).forEach(z => { z.controller = me; game.militaryUnits.filter(u => u.location === z.id && u.owner !== me).forEach(u => { u.location = theirs[0].id; }); });
    game.campaigns = []; game.log = game.log.filter(e => e.turn < 7);
    game.relations.forEach(r => { r.tensionLevel = 'competition'; r.tensionValue = 25; });`);
  await toNext();
  const pact = await page.locator('.act-pact').waitFor({ timeout: 5000 }).then(() => true, () => false);
  say(pact, 'a lead of hundreds of points brings the card of a pact');
  if (pact) {
    await page.waitForTimeout(1600);
    await shot('pact');
    await page.locator('.act-go').click();
    await page.locator('.briefing__continue').waitFor({ timeout: 5000 });
    // The card has just said it, so on a turn with much news the note is under "more".
    if (await page.locator('.briefing .cards__more').count()) await page.locator('.briefing .cards__more').click();
    say(await page.locator('.briefing', { hasText: 'stand together against' }).count() === 1, 'the briefing says who stands together');
    await page.waitForTimeout(1500);
    await shot('pact-briefing');
    await clearDialogs(page, problems);
    await sheet('World');
    say(/ vs you/.test(await page.locator('.world__pact').first().innerText()), 'the main screen names the pact');
    await change(RICH);
    await sheet('Actions');
    await unfold('A way out of the pact');
    await shot('pact-offer');
    const buy = page.locator('.offer-card', { hasText: 'A way out of the pact' }).locator('.offer-option:enabled');
    say(await buy.count() > 0, `${await buy.count()} ways out are on the desk`);
    // The dearest in influence ends it at once.
    const all = await buy.allInnerTexts();
    await buy.nth(Math.max(0, all.findIndex(t => /45 influence/.test(t)))).click();
    await calm();
    await clearDialogs(page, problems);
    say(!(await game()).pact, 'and one of them ends it');
    await closeSheet();
  }

  // --- A vote fought off ---
  const ZONE = 'bering_us';
  const campaign = support => `${RICH} game.turn = 9;
    game.campaigns = [{ zoneId: '${ZONE}', by: 'russia', against: me, support: ${support}, startedTurn: 7, lastTurn: 8 }];`;
  await fresh(campaign(60));
  let answers = 0;
  for (let i = 0; i < 6 && ((await game()).campaigns ?? []).some(c => c.zoneId === ZONE); i++) {
    await sheet('World');
    const answer = page.locator('.alert.is-vote button', { hasText: 'Answer' });
    if (!await answer.count()) break;
    if (i === 0) await shot('vote');
    if (await answer.isEnabled()) { await answer.click(); answers++; }
    await calm();
    if (!((await game()).campaigns ?? []).some(c => c.zoneId === ZONE)) break;
    await toNext();
    await clearDialogs(page, problems);
    await change(RICH);
  }
  let now = await game();
  say(now.zones[ZONE].controller === 'usa' && !(now.campaigns ?? []).some(c => c.zoneId === ZONE), `a campaign at 60 is beaten with ${answers} answers`);

  // --- And one lost ---
  await fresh(campaign(95));
  for (let i = 0; i < 4 && (await game()).zones[ZONE].controller === 'usa'; i++) {
    if (i === 1) { await sheet('World'); await shot('vote-last'); }
    await toNext();
    await clearDialogs(page, problems);
  }
  now = await game();
  say(now.zones[ZONE].controller !== 'usa', `one that nobody answers takes the zone (now ${now.zones[ZONE].controller})`);

  // --- DEFCON 2 and down again ---
  /** Ends the turn and passes the briefing. A crisis that comes at the same time is taken out of the way. */
  const toStandoff = async () => {
    await toNext();
    await change('game.activeCrisis = null;', { clear: false });
    await passBriefing();
    return page.locator('.crisis-nuclear').waitFor({ timeout: 2000 }).then(() => true, () => false);
  };
  const HOT = `Object.assign(game.relations.find(r => r.factions.includes(me) && r.factions.includes('russia')), { tensionLevel: 'conflict', tensionValue: 70 });`;
  await fresh(`${RICH} game.turn = 11; game.nuclearReadiness = 'defcon3'; game.track.lastReadiness = 'defcon3'; ${HOT}`);
  let asked = await toStandoff();
  for (let i = 0; i < 3 && !asked; i++) { await change(`${RICH} ${HOT}`); asked = await toStandoff(); }
  say(asked, `readiness reaches ${(await game()).nuclearReadiness} and asks for a decision`);
  if (asked) {
    await page.waitForTimeout(600);
    await shot('nuclear');
    const words = await page.locator('.crisis-nuclear').innerText();
    say(/turn \d of 3/.test(words) && /% chance/.test(words) && /influence/.test(words), 'the card shows the clock, the chance and the price');
    say(await page.locator('.crisis-nuclear').evaluate(el => el.scrollWidth - el.clientWidth) <= 0, 'nothing on it is cut off at the side');
    await page.locator('.crisis-choice', { hasText: 'Hold for a turn' }).click();
    await calm();
    await clearDialogs(page, problems);
    // The rival may step back first. If it does not, the player does.
    if (await toStandoff()) {
      await page.locator('.crisis-choice-calm').click();
      await calm();
      await shot('nuclear-over');
    }
    await clearDialogs(page, problems);
    say(!/defcon[12]/.test((await game()).nuclearReadiness), `it is over: ${(await game()).nuclearReadiness}`);
  }

  // --- Greenland, to its end ---
  await fresh(`${RICH} game.turn = 4;`);
  const chapters = [];
  for (let i = 0; i < 16 && !(await game()).stories?.ended?.greenland; i++) {
    const g = await game();
    if ((g.opportunities ?? []).some(o => o.story?.id === 'greenland' && o.expiresTurn >= g.turn)) {
      await change(RICH);
      await sheet('Actions');
      const story = page.locator('.offer-card', { hasText: 'Greenland, chapter' });
      await unfold('Greenland, chapter');
      await story.first().scrollIntoViewIfNeeded().catch(() => undefined);
      chapters.push((await story.first().locator('.offer-chapter').innerText()).trim());
      if (chapters.length === 1) await shot('story');
      await story.first().locator('.offer-option:enabled').first().click({ timeout: 5000 });
      await calm();
      await clearDialogs(page, problems);
      await closeSheet();
    }
    // Nobody may win early here: the story needs its turns.
    if ((await game()).turn >= 12) await change('if (game.track) game.track.streaks = {};');
    await toNext();
    await clearDialogs(page, problems);
  }
  say(!!(await game()).stories?.ended?.greenland, `Greenland ends as "${(await game()).stories?.ended?.greenland}" after ${chapters.join('; ')}`);

  // --- A photo ---
  await page.getByRole('button', { name: 'Photo mode' }).click();
  await page.locator('.photo').waitFor();
  await page.waitForTimeout(900);
  await shot('photo');
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), page.locator('.photo__save').click()]);
  const path = file && await file.path();
  say(!!path && fs.statSync(path).size > 50000, `a picture is saved${path ? `: ${file.suggestedFilename()}, ${Math.round(fs.statSync(path).size / 1024)} KB` : ''}`);
  if (shots && path) fs.copyFileSync(path, `${shots}/${width}-photo-file.png`);
  await page.keyboard.press('Escape');
  await page.locator('.photo').waitFor({ state: 'detached' });

  console.log(`turn ${await turnOf(page)}, problems`, problems.length ? problems : 'none');
  await browser.close();
  process.exit(bad || problems.length ? 1 : 0);
})();
