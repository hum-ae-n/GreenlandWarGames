# Arctic Dominion v3: product requirements

Status: all eleven rounds are built. Of 69 requirements 57 are verified, 9 done but not confirmed, 3 partial (REQ-006, REQ-061, REQ-069). The evidence for each is in [AUDIT.md](AUDIT.md). Facts about the real Arctic come from [GEOPOLITICS.md](GEOPOLITICS.md) and from nowhere else. Issues are tracked in [ISSUES.md](ISSUES.md), evidence in [RESEARCH.md](RESEARCH.md), results in [CHANGELOG.md](CHANGELOG.md), shared code interfaces in [CONTRACTS.md](CONTRACTS.md).

**70 requirements: 34 P0, 29 P1, 7 P2, 69 of them delivered in 11 rounds and REQ-070 after them.**

## 1. Vision

Arctic Dominion v3 is a 20-turn strategy game about the scramble for a melting Arctic that plays like a political thriller. You make three hard choices, press End Turn, and watch the world answer: ships cross the ice, a rival leader gloats, the news spins it. A match fits in one sitting, always ends with a story, and leaves you wanting one more.

### Where we start

The baseline playtest scored playability 3, depth 5, visuals 5, fun 4 and cinematic feel 2 out of 10. The content is there: 26 technologies, 11 crises, 16+ leaders with pixel portraits. Four things waste it:

1. **Rival moves are calculated and never shown.** The notification queue is never rendered.
2. **Acting costs nothing.** Actions are unlimited and two are free money.
3. **Goals and endings are not real.** Most victories never trigger, and losing can look like winning.
4. **The shell breaks.** The game can blank on turn 1, panels push the page around, and phones are unusable.

So v3 makes the game honest first, then visible, then spectacular.

### Target player

- **Primary: the curious strategist.** Likes strategy and geopolitics, plays in a browser for 20-40 minutes, will not read a manual. Needs clear cause and effect and a reason to finish.
- **Secondary: the link-clicker.** Arrives on a phone from a shared result. Needs to be playing within a minute.
- **Returning: the optimiser.** Has won once. Needs variety, difficulty and a daily puzzle.

## 2. Design pillars

| Pillar | Promise | Test question |
|---|---|---|
| Playable | It never breaks, always answers, and fits your screen | Can a new player finish three turns without help? |
| Deep | Few actions, real trade-offs, every system counts | Did the player hesitate between two good options? |
| Beautiful | One living map, one visual language | Is a random screenshot worth sharing? |
| Entertaining | Juicy actions, a talking world, rivals with character | Can the player describe a rival's personality? |
| One more turn | Something now, something soon, something building | Does the player know why to press End Turn again? |
| Cinematic | Changes are staged, short and skippable | Can the player say what each rival just did? |

A Foundations group sits underneath. When pillars conflict, Playable wins, then Deep.

### The core loop

1. **Read** (seconds): goals, rival intent, what changed.
2. **Decide**: spend 3 action points; previews show cost, odds and who will object.
3. **Commit**: press End Turn.
4. **Watch** (4-10 seconds, skippable): rival moves, battles, events and income play on the map.
5. **Respond**: at most one crisis decision.
6. **Look ahead**: summary, one teaser line, saved.

## 3. Non-goals and constraints

**Not in v3:** multiplayer, accounts, a backend, online leaderboards, analytics, notifications, purchases, real-world map tiles, a realistic military simulation, or translations.

**Constraints**
- React 18, TypeScript, Vite. Do not upgrade React or move to a React 19-only library.
- Everything is procedural and self-contained: no paid assets, API keys or runtime network calls. Audio is generated in the browser.
- New runtime packages need a strong reason. The only planned addition is a test runner, used in development only.
- Genre mechanics may inspire. Never copy another game's name, characters, art, music or levels.
- `npm run build` passes at the end of every round.

**Fair-play rules for retention:** no lost streaks, countdown pressure or energy timers. Every turn is a safe place to stop. Unlocks never add power.

**Product decisions made here**
- **Primary map: 2D polar hex.** It is the clearest and lightest, fits the pixel style and works without a network.
- **World map: removed.** It has failing tiles, distorted zones and an external dependency.
- **3D view: optional and loaded on demand**, reviewed in round 5 (REQ-033).
- **Leaders on shared content:** shares use faction emblems, news uses fictional outlets, and both carry a satire line. The owner can change this; it does not block work.

## 4. Requirements

Priority: **P0** the game is not honest or playable without it, **P1** the v3 step change, **P2** depth and polish. Size is scope: **S** one component, **M** several files, **L** a new subsystem. Status: **todo** (nothing built), **partial** (in the game, but at least one criterion is missing or missed), **done** (built, but a criterion has not been confirmed), **verified** (seen working in a browser, or held by a test or simulation). Round is the planned round from section 7.

### Foundations

Player-invisible work that every other requirement stands on. It comes first and changes no rules by itself.

#### REQ-001: One game state, one store

**P0** · size **L** · round 1 · status: **verified**

- Game, economy and technology state live in one typed, serialisable object behind a single reducer-style store. The stale `gameState.economicState` copy is gone.
- Rules never run inside React components: components dispatch an action and render the result.
- Tester check: cancel a trade deal or lift a sanction. The relation's tension changes by the amount shown and is still changed after the next End Turn.
- Playing 20 turns as each faction gives no console errors.

#### REQ-002: App.tsx broken into maintainable pieces

**P0** · size **L** · round 1 · status: **done** (`App.tsx` is 120 lines and no file in `src/app` is over 454; nobody has gone through every old action one by one)

- `src/App.tsx` is under 300 lines and only wires screens together. No file created by the split is over 500 lines.
- Separate modules exist for: zone actions, combat resolution, the store, the modal host, the game layout, the map stage and shared faction visuals (colour, flag, emblem, leader).
- Tester check: every action reachable before the split is still reachable after it (except those removed on purpose, listed in CHANGELOG.md).

#### REQ-003: Seeded randomness

**P0** · size **M** · round 1 · status: **verified**

- All rules randomness comes from one seeded generator whose position is stored in game state. No `Math.random()` or `Date.now()` in `src/game/`; cosmetic randomness is separate.
- The seed is shown on the new-game screen and end screen, and can be typed in.
- Tester check: start two games with the same seed, faction and difficulty (once added) and make the same choices for 5 turns. Events, rival moves, resources and points match.

#### REQ-004: Typed event stream and match history

**P0** · size **M** · round 1 · status: **verified** (kept under 200 KB by a test, and `tests/proof` rebuilds the map of twelve matches from the log alone)

- Resolving a turn returns an ordered list of typed events (claim, build, move, battle, tension, crisis, discovery, research, income, ice, achievement, end). Toasts, log, animation, news, audio and recap all read this list.
- `history` holds one compact record per turn: zone owners, points, key resources and notable events. A 20-turn history adds less than 200 KB to a save.
- Tester check: every rival claim, build and battle in the log matches a change on the map.

#### REQ-005: Automated tests and headless simulation

**P0** · size **M** · round 1 · status: **verified** (ISS-014, 026, 027, 028, 054, 175 and 208 are not named in a test)

- `npm test` runs without a browser and passes. It covers turn advance, victory and defeat, combat, zone actions, action points, AI legality, save round-trip and seed determinism (each area added with its feature).
- `npm run sim` plays at least 200 seeded matches per playable faction and prints win rates, victory types, battles per game and turn-one alarms.
- Each fixed rules bug gets a regression test naming its ISS ID.
- `npm run build` passes with strict TypeScript.

#### REQ-006: Fast load and smooth play

**P0** · size **M** · round 1 · status: **partial** (title 76 KB of 150; the first turn of a match is 448 KB, against 300; frame rates never measured on real hardware: ISS-196, ISS-082)

- Three.js code is not downloaded until the 3D view is opened (check the Network tab).
- Initial JavaScript for the title screen is at most 150 KB gzip; the whole game excluding 3D is at most 300 KB gzip. Baseline: 377 KB gzip in the main file.
- The primary map holds 50+ frames per second on a mid-range laptop and 30+ under 4x CPU throttling while a rival move plays (re-tested in round 2 as the map gains staged turns).
- Animation stops when the tab is hidden.

### Playable

It never breaks, it always answers, and it fits the screen you have.

#### REQ-007: No blank screens

**P0** · size **M** · round 1 · status: **verified** (10 of 10 runs; the recovery screen was seen with a damaged save)

- The audio engine never schedules a time in the past or a negative time. `docs/v3/qa/repro-crash.cjs` survives 3 End Turns in 10 out of 10 runs under the default autoplay policy.
- Any audio failure is silent to the player and never stops the game.
- A top-level error screen replaces a blank page. It offers "Resume last save" (once saves exist) and "New game".

#### REQ-008: One modal system with a queue

**P0** · size **M** · round 1 · status: **verified**

- Reputation, Objectives, Economy and Tech open as centred panels over a dimmed game. Nothing behind them moves.
- Escape, the close button and clicking outside all close a panel. Decisions that need an answer (crisis, nuclear) say so instead of closing.
- Only one modal or full-screen moment is visible at any time. Crisis, discovery, environment, combat, nuclear, achievement and leader moments wait their turn.
- No map label, flag or button draws on top of a modal in any map mode.

#### REQ-009: Every action answers back

**P0** · size **M** · round 1 · status: **verified** (`qa/round9-proof.cjs`: median 47 ms and 58 at worst at 1440x900, 27 and 40 at 390x844, against 200 (headless Chromium, no graphics card). Not measured on a real phone)

- Every player action produces a toast within 200 ms saying what happened and what changed, or why it could not happen.
- All events go to a persistent, scrollable log grouped by turn, with filters for You / Rivals / World.
- Gather Intelligence shows its result to the player. Research completion is announced.
- Unaffordable or illegal actions are visibly disabled and state the reason.

#### REQ-010: A HUD that shows the game

**P0** · size **L** · round 2 · status: **verified** (the left column overflows on a busy turn: ISS-268, ISS-270)

- At 1366x768 with no scrolling the player sees: the map, turn and date, their resources with next-turn income, action points, tension with major rivals, victory progress and End Turn.
- End Turn is pinned in one place and never moves.
- Economy, Tech, Diplomacy, Military and Objectives are each one click away from a permanent bar.
- There is one action system: choosing a zone, a rival or a category leads to the same actions, costs and feedback. Duplicate date, points and relation displays are gone.
- No floating element covers the map legend, event log or zone bar. The zone bar's close button works with a normal click.

#### REQ-011: Save and resume

**P0** · size **M** · round 1 · status: **verified**

- The match autosaves to localStorage after every End Turn and every player action.
- Reloading or closing the tab, then choosing Continue, restores turn, map, resources, research, deals, pending decisions and the random sequence. Reloading does not re-roll a result.
- Saves carry a version number. A corrupt or incompatible save shows a clear message and a New game option, never a crash.
- At least 3 manual slots, each with faction, turn, date and points. Overwriting and deleting ask for confirmation.
- If localStorage is unavailable or full, the game still plays and says that saving is off.

#### REQ-012: Difficulty levels

**P1** · size **M** · round 3 · status: **verified** (the levels are written out and work; wins of 54-79% on Observer and 39-45% on Commander)

- New game offers three named levels (working names: Observer, Diplomat, Commander) with one plain sentence each on exactly what changes.
- Difficulty changes rival planning quality, starting resources and event severity. Any rival bonus is stated on the selection screen, never hidden.
- Each faction shows its own challenge rating, based on simulation results.
- Difficulty is shown on the end screen and stored with the result.

#### REQ-013: Learn by doing

**P1** · size **M** · round 3 · status: **verified** (round 8: an ignored card leaves after two turns, ISS-298)

- First-time players get a guided first three turns on the real map: claim a zone, read a rival's move, answer a small crisis, set a goal. Each step completes by doing it.
- No step has more than 30 words. The guide can be skipped at any time and replayed from the menu. A step that is ignored leaves after two turns.
- Returning players do not see it automatically. (The baseline bug that shows the tutorial on every load is fixed in round 1.)
- Later systems introduce themselves with one short tip the first time they matter.
- All text matches the real rules: match length, dates, features.

#### REQ-014: Plays well on a phone

**P0** · size **L** · round 2 · status: **done** (whole matches at 360x640, 390x844 and 844x390 by script; never on a real phone or by touch: ISS-152. Round 8: `qa/round8-fit.cjs` opens and measures every sheet, panel and dialog at three phone sizes)

- At 360x640, 390x844 and 844x390 a full match can be finished by touch. There is no horizontal page scroll and nothing is clipped.
- Below 768 px the map fills the screen, zone details open as a bottom sheet, sections sit in a bottom tab bar and End Turn is always within thumb reach.
- Pinch zooms the map and one finger pans it; the page itself does not zoom or scroll.
- Primary touch targets are at least 44x44 px. Body text is at least 14 px and nothing is under 12 px.
- Tablet widths (768-1100 px) have a working layout too.

#### REQ-015: Keyboard, screen reader and colour support

**P1** · size **M** · round 5 · status: **done** (shortcuts, a spoken turn and owner signs are in; contrast is measured by `qa/round9-proof.cjs`, except for the names painted on the map; nobody has tried a real screen reader: ISS-152)

- A full turn can be played with the keyboard. Shortcuts cover End Turn, panels, next zone and close, and are listed under `?`.
- Focus is visible, is trapped inside open modals and returns to its origin on close.
- A zone list gives the same information and actions as the map. Turn results are announced through a live region.
- Factions differ by pattern or emblem as well as colour. Text contrast is at least 4.5:1.

#### REQ-016: Comfort and audio settings

**P0** · size **S** · round 1 · status: **verified**

- A settings panel, reachable from the title and in-game, has: reduced motion, screen shake, flashes, animation speed (normal / fast / instant), music volume, effects volume and mute.
- The system reduced-motion preference is respected by default.
- Settings survive a reload. The music button always shows the true state and works on the first click.
- No effect flashes more than three times a second.

#### REQ-017: Undo a safe action

**P2** · size **S** · round 7 · status: **verified** (one order back, key U; every order taken back in whole browser matches gave the same save, `tests/undo`)

- An Undo button reverses the last action in the current turn when it rolled no dice and revealed nothing.
- When undo is not available, the button says why.

### Deep

Fewer numbers, more decisions. Every system shown on screen changes the outcome.

#### REQ-018: Action points

**P0** · size **M** · round 1 · status: **verified**

- Each turn gives 3 action points (starting value, tunable), shown as pips. Zone actions, diplomacy, deals, sanctions, building and operations cost points. Answering a crisis and choosing research do not.
- Extract Resources and Control Shipping work once per zone per turn and cost a point. Repeated clicking can no longer create money.
- Ending a turn with unspent points asks for confirmation; this prompt can be turned off.
- Rival factions spend points under the same rules.

#### REQ-019: Goals that end the game, and endings that are true

**P0** · size **M** · round 1 · status: **verified** (every ending is held by a test, and 41-47% of simulated matches do not end on points; peace never ended a competent one: ISS-292)

- One function decides the outcome after every turn and nuclear decision, stores it in state and is the only source for the end screen. Defeat is checked first.
- Every victory type shown to the player can end a match. Multi-turn goals show "held 2 of 3 turns". None starts complete on turn 1.
- Rivals can win too, and the player gets at least one turn of warning.
- Losing on points at turn 20 shows a defeat screen naming the winner and the margin. A first strike is always a defeat. Regime collapse and total defeat end the match.
- Tests cover every victory and defeat type.

#### REQ-020: Military operations that work

**P0** · size **M** · round 1 · status: **verified**

- Invasion is available when legal. Success transfers the zone everywhere: map, counts, income and points.
- The zone's Military Operation button opens the operation planner with that target filled in.
- Any faction that controls the zone or has units there can be targeted; one that has neither cannot.
- Units have a range, move between zones, act once per turn and recover over time. Unit influence and economic costs are both checked before building.
- Legitimacy and tension costs shown are the costs charged. Resources never go below zero.
- Results are told from the player's side: losing a zone reads as a loss, and casualties are listed by side.

#### REQ-021: See the odds before you commit

**P1** · size **M** · round 2 · status: **verified**

- Before confirming, an action shows its cost, expected change, success chance and which rivals will object.
- Operations show odds and the main factors for and against. Over 1,000 simulated battles, results match the shown odds within 5 points.
- The player picks a stance (cautious / standard / all-out) that trades odds against losses.

#### REQ-022: Rivals that play the same game

**P0** · size **M** · round 1 · status: **verified** (round 8: an attack on the player comes with a demand, a price and a stated chance that it is meant)

- Rivals use the same costs, range, action points and tension effects as the player.
- The adjacency map is built from hex positions, so every zone has neighbours and no unknown zone IDs remain (checked by a test).
- Rival openings vary by seed. In 200 simulated games each major rival makes at least three different first-turn choices.
- Unclaimed zones do not sit empty all match: on average at most 2 are left by turn 10 with a passive player.
- When several rivals attack in one turn, every battle is reported.

#### REQ-023: A nuclear ladder that means something

**P0** · size **S** · round 1 · status: **verified**

- No faction starts turn 1 or 2 at DEFCON 2 without a player or rival action causing it (0 of 200 simulated games per faction).
- Readiness rises and falls with tension and is always visible with its cause.
- Rising readiness has a stated effect before it can end the game.

#### REQ-024: Rival intent and useful intelligence

**P1** · size **M** · round 3 · status: **verified**

- Each major rival shows a likely next move on the map: an icon and a target zone.
- Gather Intelligence reveals more: exact target, forces or a hidden agenda.
- In simulation shown intent comes true at least 70% of the time; otherwise the log says what changed.

#### REQ-025: Crises with real clocks

**P1** · size **S** · round 3 · status: **verified** (the same crisis comes back in 35 to 48% of matches: ISS-389)

- A crisis shows turns remaining and the number goes down each turn.
- The player can defer. Deferring has a stated, rising cost, and running out of time has its own outcome.
- Every choice applies all the consequences it lists, including unit losses, combat and failure results.

#### REQ-026: Technology and reputation that count

**P1** · size **L** · round 5 · status: **verified** (every technology and reputation effect counts; two pairs of technologies exclude each other, `tests/tech`)

- Every technology's stated effect changes something measurable. Any that cannot be wired up is removed.
- The panel shows the actual gain ("+6 per turn with your current zones").
- Reputation changes deal acceptance, treaty terms, action costs and rival behaviour, with the reason shown.
- At two or more tiers the player picks one of two exclusive upgrades.

#### REQ-027: Factions that play differently

**P1** · size **L** · round 5 · status: **verified**

- Each playable faction has one unique action, one weakness and one opening problem, all enforced by rules rather than described.
- The selection screen explains each in one sentence, and each is visible within the first three turns.
- Final win-rate targets in section 6 are met.

#### REQ-028: Ice that shapes the map

**P1** · size **M** · round 6 · status: **verified** (four whole matches; two routes opened in three of them, one in the fourth; `tests/ice`)

- Ice cover and season decide where ships move, which routes pay and which zones can be claimed. Icebreakers matter.
- Falling ice opens at least two named routes during a match, each with an announcement.
- Player choices measurably change the final ice level.

#### REQ-029: Treaties, deals and sanctions as real contracts

**P2** · size **M** · round 7 · status: **verified** (terms, renewal, notice, a list, and deals and sanctions from rivals; `tests/contracts`, seen in whole matches)

- Treaties can be refused, last a set time, appear in a list and cost reputation when broken.
- Rivals propose deals and impose sanctions too.
- Deals charge their listed price. Duplicates do not stack, and a refused proposal cannot be retried in the same turn.

#### REQ-030: Event chains with memory

**P2** · size **L** · round 5 · status: **verified** (eight stories, Greenland among them; `tests/acts/stories.test.ts`)

- At least 8 chains of 2-3 events depend on earlier player choices, including a Greenland self-determination arc.
- Follow-up events name the earlier choice that caused them.
- No random event repeats within 5 turns.

### Beautiful

One map worth staring at, one visual language.

#### REQ-031: A living primary map

**P0** · size **L** · round 1 · status: **verified**

- The 2D polar hex map is the primary map. It pans and zooms smoothly with mouse, wheel and touch, and is sharp on high-density screens.
- It shows recognisable coastlines, full zone names, faction borders, units with type and strength, resources and chokepoints.
- It feels alive when idle: drifting ice, moving water, aurora in winter, changing light by season, and shipping on open routes.
- Sea ice visibly shrinks and grows with the season and global ice level. Zones without player presence sit under a light fog that hides exact forces, not ownership.
- Hover, selected and valid-target states are each clearly different.

#### REQ-032: Map changes you can watch

**P0** · size **M** · round 2 · status: **verified**

- Units travel along a path between zones instead of jumping.
- A captured zone's colour sweeps across it from the attacker's side and its border redraws.
- Combat, claims, builds, discoveries and crises each have a distinct map effect at their zone.
- The camera can pan and zoom to a zone, hold and return. With reduced motion, changes appear with a simple highlight.

#### REQ-033: One map done well

**P0** · size **S** · round 1 · status: **verified** (the 3D view and its packages are gone, and no request leaves the game)

- The World (tile) map is removed, along with its libraries and external tile requests. During play no request leaves the game's own origin.
- The 3D view is optional, loads on demand, and never blocks or breaks the 2D game if it fails.
- 3D zones use the same positions and colours as the 2D map. If this is not cheap by round 5, the 3D view is removed.

#### REQ-034: One visual language

**P1** · size **M** · round 2 · status: **verified**

- Colours, type sizes, spacing, layers and motion come from shared tokens. Each faction has the same colour and emblem everywhere.
- Emoji used as interface icons are replaced by one pixel-style icon set, so Windows players see flags and icons correctly.
- Fonts are bundled or use a deliberate system stack. No component refers to a font that is never loaded.
- Faction names are readable on every panel, including EU, Norway and NATO.

#### REQ-035: Leaders with expressions

**P1** · size **M** · round 3 · status: **done** (nobody has heard the voices: ISS-152)

- Pixel portraits have at least three expressions (neutral, pleased, angry), blink, and move their mouth while text appears.
- One click completes the text and a second click continues. Each leader has a distinct synthesised voice blip.
- Dialogue is caused by something that just happened, and names it.

### Entertaining

Actions feel good, the world talks back, rivals become characters.

#### REQ-036: Juice in proportion

**P1** · size **M** · round 2 · status: **verified** (the length of transitions is measured by `qa/round9-proof.cjs`)

- Changed resources count up or down with a floating number at the counter and at the zone.
- Buttons, panels and cards have short, consistent transitions (150-300 ms).
- Particles and screen shake scale with stakes: a claim pulses, a battle shakes, a victory bursts. Routine clicks never shake the screen.
- All of it follows the comfort settings.

#### REQ-037: Sound for every meaningful moment

**P1** · size **M** · round 2 · status: **done** (nobody has listened to it: ISS-152)

- Distinct synthesised sounds exist for: click, claim, move, battle, win, loss, money in, money out, alert, crisis, turn end, research, achievement, and victory and defeat stingers.
- Sound starts after the first user gesture in Chromium, Firefox and Safari-class browsers.
- Music does not stutter or pile up notes after 60 seconds in a background tab.

#### REQ-038: Adaptive music

**P2** · size **M** · round 5 · status: **done** (nobody has listened to it: ISS-152)

- Music adds and removes layers with tension, without restarting the song.
- Menu, victory and defeat have their own themes. The final three turns have their own intensity.

#### REQ-039: Rivals with a face, a goal and a memory

**P1** · size **L** · round 3 · status: **verified** (one of the secret agendas shows only a little: ISS-199)

- Each rival has a public agenda and a hidden one drawn per match. Both change what it does, confirmed by simulation action counts per agenda.
- Rivals react within one turn to what the player did to them, in behaviour and in words.
- Each rival remembers up to five favours and slights. The diplomacy panel lists them with their effect.
- In simulation the aggressive rival starts at least twice as many military actions as the diplomatic one.

#### REQ-040: The Arctic on air

**P1** · size **M** · round 2 · status: **verified**

- Major events appear as a broadcast: lower-third banner, fictional outlet name, headline and small animated scene. Smaller ones run in a ticker.
- At least three fictional outlets report the same event with a different slant.
- Headlines use real match facts (who, where, what). Repeats of a headline template within one match are rare (at most 2).
- A daily front page can be opened from the log for each past turn.

### One more turn

Always something resolving now, something landing soon and something building. No dark patterns.

#### REQ-041: Three goals and a victory race

**P1** · size **M** · round 3 · status: **verified** (goals fit and can be reached, and one press on the goal of the match opens the choice; `qa/round7-fit.cjs`)

- A tray always shows one goal for this turn, one for the next 2-4 turns and one for the match, with progress and a small reward.
- A race view compares the player with each rival's closest path to victory.
- Completing a goal gives a visible reward moment and a new goal.

#### REQ-042: Turn summary and teaser

**P1** · size **S** · round 2 · status: **verified** (the briefing shows all four powers without scrolling at 1366x768; `qa/round7-fit.cjs`)

- After each turn a short summary shows the player's changes in resources, zones, points and rank, and each major rival's main move.
- It ends with one line about something true and close, such as research due next turn or a rival one zone from a goal.
- It says "Saved. Safe to leave." One key or tap continues.

#### REQ-043: Career profile and achievements

**P1** · size **M** · round 4 · status: **verified**

- Matches played, wins by faction and type, endings seen, best scores and achievements persist across matches and reloads.
- At least 25 achievements exist, all reachable, each with a progress hint. The broken ones (Nuclear Brinksman, Peacemaker, Zone Conqueror, First Blood) work as described.
- The profile can be exported to and imported from a file, and reset with confirmation.

#### REQ-044: Match modifiers

**P1** · size **M** · round 4 · status: **verified**

- At least 12 modifiers change the rules (such as early thaw, fragile markets, no covert actions). Each has a one-line explanation.
- New game can add up to three. Active modifiers are visible during play.

#### REQ-045: Seeded daily operation

**P1** · size **M** · round 4 · status: **verified** (round 8: each day has a headline and a briefing of its own)

- Everyone who plays on the same UTC date and game version gets the same seed, faction, difficulty and modifiers, with no network call.
- The first finished attempt is recorded as today's result; later ones are marked practice.
- The screen shows today's result and personal history. Scores are described as local and unverified, never as a ranking.
- Missing a day costs nothing. There are no streak penalties, timers or notifications.

#### REQ-046: Unlocks that widen, and an opt-in ladder

**P2** · size **M** · rounds 4 and 8 · status: **done** (round 8: four scenarios and three looks for the map. Music tracks are left out: ISS-220)

- Playing unlocks modifiers, map styles, portrait frames, music tracks and scenarios. None gives a rules advantage.
- Locked items show how to unlock them. All factions and difficulty levels are available from the start.
- Winning at the top difficulty opens a ladder of at least 8 ranks, each adding one named rule. Failing never loses a rank.
- Four scenarios, one for each power, start in the middle of a situation and last at most ten turns. Each has three orders from above, readable at any time, and its result is one to three stars in the career. All four are open from the start.
- At least three looks for the map besides the usual one, opened by playing, with the owner of every zone as easy to tell as before.

#### REQ-047: Three acts and a contested ending

**P2** · size **L** · round 5 · status: **verified**

- Turns 1-6, 7-14 and 15-20 each open with a title card, one announced rule change and a music shift.
- Notable turns get generated chapter titles, which the recap lists.
- When any power, including the player, nears victory, rivals announce a pact and state the cause. The pact has a visible effect and at least one diplomatic way to break it.

#### REQ-056: Grand projects and contested objectives

**P0** · size **L** · round 3 · status: **verified** (projects and contests work, and landmarks take what is left over. A competent player on Diplomat is at a cap on 12, 4, 10 and 8% of turns, the line alone on 14 to 18%: ISS-338)

- From about turn 4 there is always something large to save up for. Five or more grand projects are paid for in stages over several turns, stand on the map while they grow, and give each a benefit nothing else gives.
- A project can be finished by one power only. Rivals start and race for them, and the player can see how far each has come.
- From about turn 5 there is usually a contested objective: a marked zone, a date, a prize, and who is ahead. Rivals go for it too.
- In simulation competent play has economy or influence at its cap on fewer than 20% of turns, against 37-74% before.
- Neither makes passive play stronger: no passive win rate rises by more than 2 points.

#### REQ-057: Ground that changes hands without war

**P0** · size **L** · round 4 · status: **verified** (54, 62, 59 and 62% of turns from turn 8 without a change, target 65%)

Added after the round 3 playtest. Once the free zones are gone the map stands still: in simulation a competent player's zone count does not change on 81-86% of turns from turn 8, and a power that is behind can only watch.

- A power can win the support of a zone held by a great power that is ahead of it on points. It takes several turns, and at full support the zone changes hands peacefully. The leader has nobody to use it on.
- Every campaign is public: who runs it, where, how far it is and when it could succeed. It shows on the map, in the film and in the briefing. No zone is ever lost this way without at least two turns of warning.
- The holder can answer. Campaigns left alone fade.
- Rivals use it too, against each other and against a player who is ahead.
- In simulation a competent EU or China wins at least one zone this way in an average match, the share of turns with an unchanged zone count from turn 8 is at most 65%, and no passive win rate rises by more than 2 points.

#### REQ-058: The Arctic as it is today

**P0** · size **L** · round 6 · status: **verified** (every criterion is held by a test or was seen in the playtest of round 6; nobody outside the project has read it for tone)

Added on the owner's request. The brief with sources is [GEOPOLITICS.md](GEOPOLITICS.md).

- A match runs from summer 2027 to winter 2036. The start year stands in one place. Saves and careers from before keep the years they were played in.
- Leaders and titles are those of December 2026, and the credits say so. Greenland speaks for itself.
- Starting relations, treaties and deals follow the brief, and no balance target that was met is missed because of them.
- Events, crises, headlines and zone facts use only facts that the brief gives with a source. What is invented reads as fiction. There are no real quotes and no real newsrooms.
- The tone limits in section 4 of the brief hold: every great power gets its turn, no people is the joke, and a disputed claim is never settled in a neutral voice.

#### REQ-059: Comedy that remembers

**P0** · size **M** · round 6 · status: **verified** (13 to 16 jokes a match, none told twice, judged funnier by the playtest of round 6; its flattest lines are ISS-278)

Added on the owner's request.

- New or changed text is at least as funny as what it replaces, and no joke hides a number, a price or a risk.
- At least six running jokes start from something that happened in the match, come back at least once, and name the earlier event.
- Jokes fall evenly on the four great powers: in no set of texts has one power more than twice the jokes of another.
- The playtest of every round lists the five best and the five flattest lines. The flattest are rewritten in the next round.

#### REQ-060: A finish line

**P0** · size **L** · round 7 · status: **verified** (countdown, emergency session and ambitions seen in whole matches of all four powers; 41-47% of matches do not end on points, six of seven ways to win in 800 matches. Peace came in round 8: ISS-292. On an upright phone the choice of an ambition is easily missed: ISS-333)

Added after the playtest of round 6. Every whole match in the browser ends on points at turn 20, and until then the goal for the match says "Overtake EU on points", even with 83 points against 459.

- When any great power, the player included, is three turns or fewer from a win that is not on points, one prominent countdown says who, how, in how many turns, and what stops it or what is still needed. It takes the place of the goal for the match, on every screen size.
- The player can act on it: at least one order that sets a rival back is named with its price and is one click away, or the countdown says honestly that there is none.
- In Act II every great power declares an ambition: the goal it wants to win by. The player chooses from three, with numbers. A declared ambition has steps with rewards, and rivals can see it, react to it and help to bring it down. The rules are the same for all four.
- The goal for the match is always one that can still be reached, or says plainly that the match is lost on points and what else is open.
- In simulation 35-60% of competent matches on Diplomat end on something other than points for each power, at least five of the seven ways to win come up in 800 matches, no win rate leaves 35-60%, and no passive win rate rises by more than 2 points.

#### REQ-061: One line to win by

**P0** · size **M** · round 8 · status: **partial** (it works and is tested: `qa/round10-goal.cjs`, `qa/round9-desk.cjs`, `tests/spine`, `tests/countermoves`. The last criterion is missed: with the goal on top of the choice and the button alone the EU wins 89% on Diplomat and China 12%, against 15-45%: ISS-390, ISS-329. An order that is opened and not finished is asked for again and again: ISS-344)

Added after the playtest of round 7, which calls it the most useful single change. The countdown gives the last turns their tension. Between the declaration on turn 7 and the countdown the screen still asks for many things at once.

- From the declaration on, the goal for the match shows one line of progress with its number and its reward ("5 of 7 zones, next step +40 influence"), and under it the one order that brings it closer now, with its price and what it adds.
- That order is one press away: it is given, or its zone or panel opens. It can always be carried out, or the line says in one sentence what is missing and when it will not be.
- The zone it is about is marked on the map in a way no other mark uses, and never more than three zones at once.
- It stands above offers, projects and the other goals on every screen size, and what it pushes down is folded, not lost.
- When a countdown runs, the countdown has the place, and the line comes back after it.
- A scripted player who only follows this line from turn 7 on does better than one who gives sensible orders at random.
- *Added in round 9:* the line carries one order a turn. When it is given, or the goal is met, the line says so and names two different uses for the rest of the turn.
- *Added in round 9:* a rival works against a declared goal every few turns. What it does is named with its number, and there are two ways to meet it, each with a price of another kind. Doing nothing sets the goal back.
- *Added in round 9:* repeating the same order in one turn costs more each time, for every power. Whoever only presses the button wins 15-45% of matches on Diplomat, and whoever repeats the order of the goal by hand no more than 70%.

#### REQ-062: The odds on you

**P1** · size **M** · round 8 · status: **done** (ISS-305; the favourite of turn 16 is right in 53% of the matches still open, and 60% cannot be had honestly: ISS-312)

Added after the playtest of round 7: weak play only feels lost at the very end.

- After every turn an invented bookmaker names the odds of all four powers, and says what moved them and whether yours got longer or shorter.
- They are worked out from the match alone: points, trend, running clocks, turns left. The same match gives the same odds. In simulation the favourite of turn 10 wins more often than chance, the favourite of turn 16 at least 60% of the time.
- A player who is losing knows it by turn 12 at the latest, together with one way back or the plain statement that there is none.
- The ending recalls the worst odds the winner ever had. It stays a joke about forecasters: no money, no bets by the player, no real firm.

### What the owner asked for (rounds 10 and 11)

These six come before everything else that is open. Evidence so far is in ISS-345 to ISS-360.

#### REQ-063: Whole pictures on every phone

**P0** · size **M** · round 10 · status: **done**, not confirmed (built and checked in an emulated phone; the fault was only ever seen on the owner's phone, ISS-345. Since round 11 the way pictures are kept can be changed in Settings)

- No picture has missing or stale parts on a real Android phone: title, map, battle, scenes, portraits, recap.
- Sprites and other hidden pictures are kept in memory. The choice between memory and graphics card is made in one place, and can be changed from the address bar so that the owner can compare on the phone.
- Everything is painted again after a lost context, when the tab comes back, and when the page returns from the browser's cache. No scene counts on an old picture still being there.
- Canvases have whole-number sizes at any device pixel ratio. Frame times at phone size are measured before and after, and are no worse.
- At 360, 390, 412 and 430 px upright nothing is cut off, covered, or wider than the screen, on any screen of the game.

#### REQ-064: Let your LLM play

**P0** · size **M** · round 10 · status: **verified** (by a script that knows only the names in the prompt; the real extension has not been tried, ISS-362)

- The title and How to play open a page with a power picker, a prompt and a Copy button. A player pastes it into an LLM that can use a browser and watches the match being played.
- The prompt names the buttons and rules that are really in the game. A test renders the real controls and fails when a name in the prompt is not among them.
- Every control has a name that stays the same from turn to turn, and lies where a click on it lands. Nothing needs hovering or dragging.
- A script that knows only the names in the prompt plays from the title to an ending.

#### REQ-065: Show me

**P0** · size **L** · round 10 · status: **verified** (`qa/round11-guide.cjs`: six sizes, by touch, mouse and keys; the card covers neither the chosen zone nor what is needed next. The first zone was still held on turn 5 in 480 guided matches)

- On the first launch, and at any time from How to play, the game shows itself on the real screen: a light on the real control, one short sentence, and the player does it.
- It covers the goal of the match, the top bar, claiming a zone, action points, a policy, ending the turn, the briefing, and tension and how you lose.
- One press leaves it at any step. It never blocks a control that the player needs, survives a reload, and works by touch at 360 px and by keyboard.
- Whoever follows it does not lose the zone it told them to claim before it is over.

#### REQ-066: Cut scenes

**P0** · size **L** · round 10 · status: **verified** (nobody has listened to the sound, ISS-152)

- Pixel scenes of 3 to 8 seconds with sound for: the opening per power, the first zone, the first battle, tension at the danger level, a sea route, a new act, a rival's ambition, a treaty signed, a treaty broken, victory, and each kind of defeat.
- Any key, click or tap ends a scene at once. A setting turns them off. Reduced motion shows one still picture.
- One window at a time: never two scenes in a row, never more than one a turn, and never a scene beside another window.
- At most twelve words on the screen.

#### REQ-067: Show, do not tell

**P0** · size **L** · round 10, tracked in every later one · status: **verified** (145 to 149 new words before the first order, 298 to 313 until turn 4)

- Counted by `qa/round10-words.cjs` at 412x915: at most 150 new words before the first order and 500 until turn 4 begins (359 and 998 for the USA before round 10).
- In the first three turns no window has more than 30 words in view before the player can act.
- A card has one short line. Numbers and icons come before sentences, and detail opens with "More". Nothing that decides an order is hidden without a number or an icon for it.
- The jokes stay, as punchlines.

#### REQ-068: Tap a hex, fly there

**P0** · size **L** · round 10 · status: **verified**

- Choosing a zone glides the camera to it in under half a second and centres it in what the controls leave free. Closing it glides back, unless the player has moved the map in between. Reduced motion cuts instead.
- A small card shows a pixel picture of the place, what it is in a few words, who holds it, what it yields, who threatens it, and the one or two best orders with their price.
- It works by touch, mouse and keyboard, and from every "Show on map".

### What the last playtest asked for (round 11)

#### REQ-069: Landmarks

**P1** · size **M** · round 11 · status: **partial** (built, seen and tested: `qa/round11-match.cjs`, `tests/landmarks`, 200 simulated matches a row. "It can always be done again" is not met: one stands in a zone, so whoever holds few zones still sits on a full treasury, ISS-338. The film of the match does not show them, ISS-387)

From about turn 3 on money and influence buy nothing that shows, and points hardly move (ISS-376). A landmark is a large, useless and dear building that is worth points.

- From turn 4 a power can build a landmark in one of its own zones: one action, a price in economy that rises with each one it has built (up to what a full treasury can pay), and points at once. It can always be done again, so late money always has a use.
- The points belong to whoever holds the zone. A zone with a landmark is worth more to everybody, and rivals go for it.
- Rivals build them too, by the same rules.
- It stands on the map and on the card of its place as a pixel picture, and the briefing, the news and the awards mention it. Each kind has its own joke.
- In simulation on Diplomat a competent player is at a cap on fewer than 20% of turns with every power, and whoever only follows the line on fewer than 30%. No win rate leaves its band, and passive play does not get stronger by more than 2 points.

### Asked for after round 11

#### REQ-070: The race for orbit

**P1** · size **M** · after round 11 · status: **built** (`tests/space`, simulation, whole matches in the browser; not audited by anybody else, never seen on a real phone)

"Add a space element to it, i.e. Starlink vs Russian vs China vs EU equivalent." Money still runs out of uses late in a match, above all for whoever holds little land (ISS-338). Satellites are the second thing that money buys, and need no zone.

- Every great power has a programme of its own with four tiers. Launches cost one action and a price that rises, with a turn in between. After the last tier there are three spare batches.
- Coverage begins at the North Pole and each tier widens it by one zone. It works through rules that are there already: forces are seen, battles and covert orders go better, extraction and tolls pay more. Each tier brings points.
- There is an answer to it: a jammer blinds one rival over a zone and its neighbours for some turns, and a launch of the victim ends it. Norway, Greenland and Canada can be won as customers, for points, legitimacy and better odds of a treaty, and can be taken over.
- Rivals launch, jam and court customers by the same rules. Before an attack they try to blind the zone.
- One door: Space, beside Technology on a desk and under More on a phone. No new strip or bar. One line a tier, the rest behind More.
- No must-buy: no win rate of the competent player leaves 35-60%, and a player who puts satellites first or never launches does not leave it by more than chance either. The first turn of a match does not download more than before.
- Old saves load. The first launch has a cut scene, and the panel a picture of the globe with every footprint.

### Cinematic

Stage the change, show a face, give control back. Every sequence is skippable.

#### REQ-048: Staged turn resolution

**P0** · size **L** · round 2 · status: **verified**

- End Turn plays an ordered sequence on the map: date and season card, each major rival's move, battles, world events, income, then the summary.
- Each rival move brings the camera to its zone, shows the change and names who did it. Minor moves are grouped.
- A normal turn takes 4-10 seconds at normal speed. Click or Space advances, holding fast-forwards, and Skip All goes to the summary. Skipping never changes the result.
- At most one full-screen moment plays per turn. Input during the sequence cannot trigger a second End Turn.
- Reloading mid-sequence resumes at the resolved turn.

#### REQ-049: Title screen

**P1** · size **M** · round 3 · status: **verified**

- The game opens on an animated Arctic title scene with music after the first gesture.
- The menu has Continue (first and focused, only if a save exists), New Game, Daily Operation (once available), Career, Settings and Credits.
- New Game leads through faction, difficulty, modifiers and seed, and can start with defaults in two clicks.
- Quit to title is available in-game and does not lose progress.

#### REQ-050: Animated intro cinematic

**P1** · size **M** · round 3 · status: **verified**

- Starting a new match plays a 15-20 second scene: polar flyover, melting ice, the rivals' portraits and the chosen faction's stakes.
- It is drawn in code, synchronised with music and differs by faction.
- Any key or tap skips it. After the first viewing it is shortened or skipped, with a setting to restore it.

#### REQ-051: Battle vignette

**P1** · size **M** · round 3 · status: **verified** (the result stamp can lie on a damage number: ISS-246)

- Invasions, strikes on major powers and battles involving the player play a 4-6 second scene: forces enter, exchange, result stamp, leader reaction.
- The scene uses the actual unit types, losses and result, including any combat surprise.
- It is skippable. Small clashes stay on the map.

#### REQ-052: Endings worth reaching

**P1** · size **M** · round 4 · status: **verified**

- Every victory and defeat type has its own animated scene, colour mood, music and epilogue text. No end screen has unstyled elements.
- The text matches what happened in the match and names the winner.

#### REQ-053: End-of-match recap and map time-lapse

**P1** · size **L** · round 4 · status: **verified** (the film can tell one vote twice: ISS-244)

- After the ending, a skippable 20-40 second recap shows the map changing hands, the points race, the turning point and 3-5 awards for all powers.
- It works for wins and losses, and leads to Rematch (same seed), New Game and Share.
- The map time-lapse can also be played, paused and scrubbed by turn, with key events marked. Once the career profile exists, the last 5 finished matches can be replayed from it.

#### REQ-054: Shareable result

**P1** · size **M** · round 4 · status: **verified** (except the system share sheet, which needs a real phone)

- One tap produces a 1200x630 image with faction emblem, result, points, final map, seed and difficulty, plus a compact emoji text version.
- Native share is used where supported; otherwise copy text and download image both work.
- Daily shares do not reveal events. The image uses emblems, not leader likenesses, and carries a "satire / fiction" line.

#### REQ-055: Photo and clip mode

**P2** · size **M** · round 5 · status: **verified**

- The interface can be hidden, the camera moved and a PNG saved.
- Where the browser supports recording, the last turn or time-lapse can be saved as a short video. Elsewhere the option is hidden.

## 5. Starting rules for victory and defeat

In force since round 1 for REQ-019, tuned with the simulation and kept in `src/game/rules.ts`. The numbers are those at the end of round 9. No early victory is counted before turn 12. A declared ambition takes a little off its goal and one turn of holding it, never below two turns. The map has 26 zones: Russia starts with 7, Canada 4, USA, Denmark and Norway 3 each, China and EU none, and 6 are unclaimed.

| Outcome | Condition | Change from today |
|---|---|---|
| Hegemony | Control 9 zones for 2 turns in a row | Was 16, out of reach |
| Economic | Highest income of the major powers, at least 160 a turn (China 155), for 3 turns | Was a stockpile of 500 with a cap of 300 |
| Diplomatic | 10 treaties (EU 9) signed during the match, held for 3 turns | Starting allies no longer count |
| Military | Both main rivals' forces below 30% of yours (Russia 34%) for 4 turns | Never triggered in play |
| Scientific | 2 final-tier technologies and legitimacy at least 93. USA: 1 technology, held for 6 turns | Was hidden behind Survival |
| Peace | Cooperation with every major power for 4 turns | Five turns were never tracked |
| Points | Most points of the four major powers after turn 20 | Kept; the true winner is shown |
| **Defeat:** nuclear war | Any first strike or uncontrolled escalation | Could show a victory |
| **Defeat:** regime collapse | Legitimacy at 0 | Never checked in play |
| **Defeat:** total defeat | No zones and no units, for a faction that has held a zone | Never checked in play |
| **Defeat:** climate catastrophe | Global ice at 0 | Never checked in play |
| **Defeat:** outplayed | A rival reaches a victory or leads at turn 20 | Shown as Survivor |

Surviving to turn 20 is no longer a victory by itself. Second place gets its own respectful ending and a rematch button. The diplomatic goal counts treaties signed in the match that are still in force.

## 6. How we will know it worked

There are no analytics, so evidence comes from tests, simulation and observed play.

| Measure | Baseline | Target |
|---|---|---|
| Playtest scores: playability / depth / visuals / fun / cinematic | 3 / 5 / 5 / 4 / 2. After round 1: 6 / 6 / 6.5 / 5 / 4. After round 2: 7.5 / 6 / 7 / 6 / 6.5. After round 3: 8 / 7.5 / 7.5 / 6.5 / 7. After round 4: 8 / 8 / 8 / 7 / 8.5. After round 5: 8 / 8.5 / 8.5 / **7.5** / 9. After round 6: 8 / 8.5 / 8 / 8 / 9. After round 7: 8 / 8.5 / 8 / 8 / 8. After round 8: **7.5** / 8.5 / 8.5 / **7.5** / 8.5. After round 9: **7.5** / 9 / 8.5 / **7.5** / 8.5. After round 10: 8 / 9 / 8.5 / **7.5** / 9. After round 11: 8 / 9 / 9 / **7.5, missed** / 9 | 8 or more each |
| Playtest score: wanting one more turn | Not scored. After round 1: 4. After round 2: 5. After round 3: 6. After round 4: 6.5. After round 5: 7. After round 6: 7.5. After round 7: 7.5. After round 8: 7.5. After round 9: 7.5. After round 10: 7. After round 11: **7.5, missed** | 8 or more |
| Blank screens in 10 runs of the crash script | 2 of 3 runs. After rounds 5 and 8: 0 | 0 |
| End screens that match the true result | Wrong in all 400 passive USA games simulated | 100% (tests) |
| Passive player win rate, normal difficulty | Russia 198 of 400. After round 5: USA 4%, the others 0% | Under 5% for every faction |
| "Claim on turns 1-2, then wait" win rate | USA and Russia 100%, China 73%, EU 0%. After round 5: USA and EU 1%, Russia and China 0% | Under 25% for every faction |
| Win rate per faction, competent scripted player | Not measured. After round 5: USA 47%, Russia 60%, China 44%, EU 36%. After round 6: 51, 60, 42 and 40%. After round 7: 49, 50, 58 and 44%. After round 8: 60, 56, 57 and 43%. After round 9: 54, 56, 56 and 53%. After round 11: 57, 59, 52 and 50% | 35-60% each on normal |
| Victory types seen across 1,000 simulated matches | Only zone control and points can end a match. After round 5: points, science, treaties and military in 800 competent matches on Diplomat. **Hegemony and economy did not come up in 2,400 matches with any kind of player, peace in 1% of one row**. After round 7: all but peace in 800 competent matches, peace in 1% of one passive row. After round 8: peace too, for a player who works on it | All |
| Turn 1 nuclear alarms | USA and EU nearly every game. After round 5: 0 | 0 |
| Initial JavaScript, gzip | 377 KB. After round 5, with styles: 74 KB for the title, **394-399 KB for a first turn**. After round 6: 74 and **434 KB**. After round 7: 74 and **433 KB**. After round 8: 75 and **449 KB**. After round 9: 75 and **433 KB**. After round 10: 76 and **442 KB**. After round 11: 76 and **448 KB**. After the outside review: 76 and about **463 KB** (ISS-401) | 150 KB for the title, 300 KB without 3D |
| Screens between End turn and the first order, competent play | Measured before round 6 on 3,015 turns: 60% need one, 30% need three or more, 7% five or more, eight at most. After round 6: 93% need two or fewer, three at most. After round 8: two or fewer on 89% of turns in whole matches, three at most. After round 9: 93%, three at most. After round 10, scenes counted: 87%, three at most. After round 11: 89% of 1,440 turns, three at most | At most two on 85% of turns, never more than three. A quiet turn opens no window |
| Turns from turn 8 without a change in the player's zone count | After round 5: USA 68%, Russia 67%, China 73%, EU 78%. After round 6: 60, 60, **67 and 74%**. After round 7: 54, 62, 59 and 62%. After round 8: 55, 61, 58 and 64%. After round 9: 61, **66**, 56 and 60%. After round 11: 62, **66**, 59 and 64% | 65% or less for each |
| Competent matches not decided on points | After round 5: USA 7%, Russia 18%, China 33%, EU 9%. After round 6: 23, 31, 31 and 42%. In the browser 0 of 5. After round 7: 46, 41, 47 and 45%. After round 8: 35, 35, 51 and 43%. After round 9: 37, 41, 54 and 45%. After round 11: 37, 38, 51 and 36% | 35-60% for each (15% until round 6) |
| Turns at the cap of economy or influence, competent play | 37-74%. After round 5: 17% at most. After round 8, 100 matches a row: 5, 7, 13 and 12%. After round 9, the same way: **28**, 5, 13 and 10%. After round 11, 200 a row: 12, 4, 10 and 8% | Under 20% for each |
| Briefings at 1366x768 that show the four powers without scrolling | After round 6: 0 of 16. After round 7: all | All |
| Wins of a player who only presses the button of the line from turn 7 | After round 8: **84 of 96 on Diplomat, 71 of 96 on Commander** (ISS-308). After round 9: 26% on Diplomat (USA 34, Russia 22, **China 8**, EU 40), 7% on Commander. Repeated by hand: 41 and 26%. Random legal orders: 0 to 1%. After round 11: 33% on Diplomat (42, 32, **14**, 44), 10% on Commander. Those rows take the three goals in turn; with the goal on top of the choice it is 35, 40, **12** and **89%** | More than random orders. 15-45% on Diplomat for one order a turn, no more than 70% for whoever repeats it by hand (until round 8: no more than about two thirds) |
| Words a new player reads on a phone, before the first order / until turn 4 | After round 9: **359 / 998** as the USA, 356 / 1124 as China. After round 10: 148 / 323 as the USA, 150 / 360 as China, 152 / 347 as Russia, 149 / 308 as the EU. After round 11: 145 / 309, 145 / 309, 149 / 313 and 148 / 298 | 150 / 500 after round 10, 150 / 400 after round 11 |
| Most words in view in one window of the first three turns | After round 9: **155**. After round 10: 30 before the player has chosen an answer, up to 56 after it. After round 11: 36, in the first crisis once an answer is chosen, 29 before | 30 |
| New player finishes 3 turns without help | Not measured, still true after round 11: no person outside the project has been watched | Yes, in observed play |

## 7. Delivery plan

Rounds 6 to 9 were added after the audit of round 5, rounds 10 and 11 at the wish of the owner. Their aim is the two scores that fell short: fun, and wanting one more turn.

Each round ends with a passing build, passing tests, a browser playtest on desktop and phone width, updated docs and a push. After round 1, every round must change something a player can see.

| Round | Name | Player value | Requirements |
|---|---|---|---|
| 1 | Solid ground, honest rules | Nothing crashes, choices cost something, goals can be won or lost, rivals play fair, progress is saved, and the map is alive. | REQ-001 (P0), REQ-002 (P0), REQ-003 (P0), REQ-004 (P0), REQ-005 (P0), REQ-006 (P0), REQ-007 (P0), REQ-008 (P0), REQ-009 (P0), REQ-011 (P0), REQ-016 (P0), REQ-018 (P0), REQ-019 (P0), REQ-020 (P0), REQ-022 (P0), REQ-023 (P0), REQ-031 (P0), REQ-033 (P0) |
| 2 | Show the turn | End Turn becomes the best part: rival moves, battles and news play out on the map, in a HUD that fits laptop and phone. | REQ-010 (P0), REQ-014 (P0), REQ-021 (P1), REQ-032 (P0), REQ-034 (P1), REQ-036 (P1), REQ-037 (P1), REQ-040 (P1), REQ-042 (P1), REQ-048 (P0) |
| 3 | Rivals with faces | A title, an intro and a guided start; opponents with agendas, grudges and visible intent; battle scenes; difficulty; grand projects to race for. | REQ-012 (P1), REQ-013 (P1), REQ-024 (P1), REQ-025 (P1), REQ-035 (P1), REQ-039 (P1), REQ-041 (P1), REQ-049 (P1), REQ-050 (P1), REQ-051 (P1), REQ-056 (P0) |
| 4 | Endings and come back tomorrow | Endings, recap, time-lapse and sharing; career, modifiers and the daily operation; a peaceful way to take ground from the leader; battle scenes with weight. | REQ-043 (P1), REQ-044 (P1), REQ-045 (P1), REQ-046 (P2), REQ-052 (P1), REQ-053 (P1), REQ-054 (P1), REQ-057 (P0) |
| 5 | Depth and reach | What is shown counts, the four powers play differently, the match has three acts, a vote can be fought off, and the rough edges go. | REQ-010 (P0), REQ-015 (P1), REQ-026 (P1), REQ-027 (P1), REQ-030 (P2, in part), REQ-038 (P2), REQ-047 (P2), REQ-053 (P1), REQ-055 (P2), REQ-056 (P0), REQ-057 (P0) |
| 6 | Tomorrow's news, faster turns | The match opens on the news of today with a cast that is in office. The turn hands back control at once, money can defend a zone, ice opens routes, and the jokes remember. | REQ-058 (P0), REQ-059 (P0), REQ-008 (P0), REQ-041 (P1), REQ-042 (P1), REQ-019 (P0), REQ-057 (P0), REQ-028 (P1) |
| 7 | A finish line | Act II asks what you want to win by, and a countdown says who is about to. Treaties end, pay and can be broken; rivals propose deals and impose sanctions. One of two technologies. Undo. A board and a briefing that fit. Balance on all three levels. | REQ-060 (P0), REQ-019 (P0), REQ-057 (P0), REQ-029 (P2), REQ-026 (P1), REQ-030 (P2), REQ-017 (P2), REQ-041 (P1), REQ-042 (P1), REQ-012 (P1), REQ-027 (P1) |
| 8 | Something at stake every turn | One line to win by, with its next order marked on the map. A bookmaker whose odds move every turn. Rivals that make demands and mean them. Four short scenarios, map styles and daily headlines. Phones that show everything. | REQ-061 (P0), REQ-062 (P1), REQ-022 (P0), REQ-046 (P2), REQ-045 (P1), REQ-014 (P0), REQ-013 (P1), REQ-059 (P0) |
| 9 | Polish and proof | The line carries one order a turn, and rivals work against a declared goal, so that winning takes decisions and not one button. The balance is set again for it. Then only repairs: offers that open where they should, phones, the flattest lines, a smaller first turn, the measurements that were never made, and a final audit. | REQ-061 (P0), REQ-022 (P0), REQ-012 (P1), REQ-027 (P1), REQ-006 (P0), REQ-014 (P0), REQ-059 (P0), REQ-004 (P0), REQ-009 (P0), REQ-015 (P1), REQ-036 (P1) |
| 10 | Show me | What the owner asked for after playing on a phone: whole pictures, a map that flies to the zone, a walkthrough on the real screen, cut scenes for the big moments, a prompt that lets Claude play, and half as much to read. The choice of a goal can no longer be missed. | REQ-063 (P0), REQ-064 (P0), REQ-065 (P0), REQ-066 (P0), REQ-067 (P0), REQ-068 (P0), REQ-061 (P0), REQ-014 (P0) |
| 11 | Something to spend it on | The six again, after the playtest: a walkthrough that covers nothing, a map that can be read on a phone, a prompt that tells the truth. Then landmarks, so that late money moves points and zones; evenings that differ; countermoves that do not repeat; and a last audit. | REQ-063 to REQ-068 (P0), REQ-069 (P1), REQ-056 (P0), REQ-061 (P0), REQ-031 (P0) |

Rounds 1 to 11 are built. Rounds 1 to 8 are merged into `main` and live, rounds 9 to 11 are not. Rounds 10 and 11 were added after the owner played on a real phone, and what they asked for comes before the order in [AUDIT.md](AUDIT.md).

The first plan had eight rounds. It was cut to five by building in parallel against fixed interfaces ([CONTRACTS.md](CONTRACTS.md)), so the first round joins the old rounds 1 and 2 and brings the new map forward. At the start of round 5, the last, three were put off until after v3 because they could not be finished safely: undo (REQ-017), ice that gates movement (REQ-028) and treaties as contracts (REQ-029).

**Order inside rounds matters**
- **Round 1:** the contract files come first, then six streams build at once: shell, rules engine, player commands, military and rivals, map, and feedback. They meet in the integration step. The first simulation run is recorded as the new baseline.
- **Round 2:** the turn director first; sound, news, summary and previews then plug into it. Design tokens before the HUD and phone layout.
- **Round 3:** rival agendas before intent icons and reactions. Title and new-game flow before the intro. REQ-056 was added after the round 2 playtest: middle turns were still flat and money had nowhere to go.
- **Round 4:** modifiers before the daily operation; recap before the share image. REQ-057 was added after the round 3 playtest, because the map still stood still from turn 8.
- **Round 5:** balance last, after every rule has settled. No large new system: whatever is not finished is taken out of the interface.

**If time runs short:** all P0 work is done by the end of round 2, which is a complete, honest and good-looking game. Round 3 is next in value, then 4. In round 5, do balance, accessibility and factions first.

## 8. Risks

| Risk | Response |
|---|---|
| Parallel streams do not fit together | Type-checked interfaces fixed before work starts; each file has one owner; one integrator |
| The App split breaks working features | Tests and simulation in the same round; every action checked after integration |
| Spectacle becomes tiring | One full-screen moment per turn, effects scaled to stakes, speed and skip remembered |
| New rules make the game too hard or dull | Tunable values in one file; simulation each round; difficulty levels |
| Animated map is slow on phones | Separate layers, a frame budget and reduced effects on weak devices |
| Saves break as state changes | Version number, migrations where cheap, a clear message otherwise |
| Portraying real leaders causes offence outside the game | Emblems and satire line on shares; owner decision logged in ISSUES.md |
