# Arctic Dominion v3: issues log

Requirements are in [PRD.md](PRD.md). This is the working list: update it in the same commit as the change.

**How to use it**
- IDs are permanent. Add new issues at the end; never renumber or delete a row.
- `open` > `in-progress` > `done` (code merged on this branch, build passes) > `verified` (a tester saw it work in a browser, or a test proves it). `wontfix` needs a reason in Notes.
- **Round** is the planned round. If work slips, change it and say why.
- An issue planned earlier than its requirement is a first fix; the requirement is finished in its own round.
- Paths are relative to `src/`, line numbers are from commit `66be027`. `qa/` means `docs/v3/qa/`.

**At seeding:** 137 issues: 69 bugs, 47 features, 16 tech, 5 polish. By priority: 59 P0, 61 P1, 17 P2. All open.

**Round 1 audit:** the build passes. The main claims behind this round's issues were checked by reading the code, not every row; the blank screen (ISS-001), the overlapping popups (ISS-005) and the turn 1 nuclear alarm (ISS-047) were seen again in a browser. 9 issues added (ISS-138 to ISS-146) and rounds re-planned from eight to five. Now 146 issues: 97 in progress, 49 open.

**Round 1 integration:** every stream is wired into the running game. ISS-082 slips to round 2 for a check on real hardware, ISS-078 came early, and 8 issues were added (ISS-147 to ISS-154). Now 154 issues: 97 done, 1 in progress, 56 open.

**Round 1 audit after integration:** build and 150 tests pass. A full playtest confirmed most of round 1 in the browser. Three issues marked done were not good enough and are reopened (ISS-060, ISS-087, ISS-100), and 19 issues were added (ISS-155 to ISS-173). The 10 rows still at "done" have not been seen working by anyone. Now 173 issues: 85 verified, 10 done, 38 in progress for round 2, 40 open.

**Round 2 integration:** every stream is wired in and whole matches were played in headless Chromium at five sizes. ISS-082 moves on because it needs real hardware, ISS-152 stays open, and 5 issues were added (ISS-174 to ISS-178), two of them fixed.

**Round 2 audit after integration:** build, lint and 296 tests pass, and a full playtest and a second look at the running game confirmed most of round 2. Five issues marked done are reopened, in part or in full (ISS-087, ISS-094, ISS-101, ISS-105, ISS-165), and 17 were added (ISS-179 to ISS-195). Now 195 issues: 120 verified, 9 done but not seen working by anyone, 36 in progress for round 3, 30 open.

**Round 3 integration:** every stream is wired in, whole matches were played in headless Chromium at five sizes, and one match per power was played at normal speed and looked at. Issues marked verified were seen working or are held by a test; seven of this round's stay at done because nobody has confirmed them yet. 5 issues were added (ISS-196 to ISS-200). ISS-082 and ISS-152 still need real hardware and people. Now 200 issues: 148 verified, 16 done, 1 in progress, 35 open.

| ID | Type | Title | REQ | Priority | Status | Round | Notes |
|---|---|---|---|---|---|---|---|
| ISS-001 | bug | Blank screen: `playNote` schedules a negative time and the exception unmounts the app | REQ-007 | P0 | verified | 1 | `ChiptuneEngine.ts:720` (`startTime + duration - releaseTime`). Repro: `qa/repro-crash.cjs`, 2 of 3 runs blank. Playtest. Round 1 audit: seen again in 1 of 3 runs |
| ISS-002 | bug | No top-level error boundary; only the map has one | REQ-007 | P0 | done | 1 | `App.tsx:22`. Playtest. Not triggered in the playtest |
| ISS-003 | bug | `AudioContext.resume()` is never called, so sound can stay silent | REQ-007, REQ-037 | P1 | done | 1 | UI audit. Nobody has listened yet, see ISS-152 |
| ISS-004 | bug | Reputation, Objectives, Economy and Tech panels render in page flow | REQ-008 | P0 | verified | 1 | `.modal-overlay`, `.modal-content`, `.panel-modal` have no CSS. `App.tsx:1435-1489`. Playtest, UI audit |
| ISS-005 | bug | Popups stack: crisis, discovery, environment and leader appear together | REQ-008 | P0 | verified | 1 | Needs a single queue. Playtest |
| ISS-006 | bug | 3D flag and ice labels draw over dialogs | REQ-008, REQ-033 | P1 | verified | 1 | z-index runs from 0 to 10000 with no scale. Playtest |
| ISS-007 | bug | Zone bar close button cannot be clicked; map mode toggle covers it | REQ-010 | P0 | verified | 1 | Click any hex, then the X. Fixed with the new shell; final layout in round 2. Playtest |
| ISS-008 | bug | World map shows "API KEY REQUIRED" tiles and smeared polygons | REQ-033 | P0 | verified | 1 | Seen in the sandbox only; moot once the mode is removed. Playtest, UI audit |
| ISS-009 | bug | Tutorial opens on every page load, even for returning players | REQ-013 | P0 | verified | 1 | `showTutorial` starts `true`, `App.tsx:186`. Gameplay and UI audits |
| ISS-010 | bug | Music button shows the wrong state and needs two clicks to stop | REQ-016 | P1 | verified | 1 | `AudioControls` starts with `isPlaying=false`. UI audit |
| ISS-011 | bug | Leader popup timer restarts on every render, so popups rarely fire | REQ-035, REQ-002 | P1 | verified | 1 | `excludeLeaders` is a new array each time, `LeaderPopup.tsx:423`; `onDismiss` is unstable too |
| ISS-012 | bug | Cancelling a deal or lifting a sanction can lose its tension change | REQ-001 | P1 | verified | 1 | Panel mutates old state, then handler replaces it. `App.tsx:981-1026`, `EconomicsPanel.tsx` |
| ISS-013 | bug | Lomonosov oil event assigns a shared constant object, leaking into later games | REQ-001 | P1 | verified | 1 | `turns.ts:33, 198`. Also overwrites survey gains |
| ISS-014 | bug | Seen achievements are not cleared on restart | REQ-001 | P2 | done | 1 | UI audit. Code only |
| ISS-015 | bug | `notifications` is written about 25 times and never rendered | REQ-009, REQ-004 | P0 | verified | 1 | Claims, surveys, tolls, rival builds and battles, research are all silent. Confirmed: no component reads it |
| ISS-016 | bug | Gather Intelligence charges 10 influence and reveals nothing | REQ-009 | P0 | verified | 1 | Result only goes to `notifications`. `App.tsx` case `intel` |
| ISS-017 | bug | Extract Resources and Control Shipping are free and unlimited: infinite money | REQ-018 | P0 | verified | 1 | `App.tsx:469-482`. All audits. Confirmed in code |
| ISS-018 | bug | Joint Venture costs 40 and returns 15 once: always a loss | REQ-018, REQ-029 | P1 | verified | 1 | `App.tsx` case `invest`, comment says "Future returns". Found while checking code for this PRD |
| ISS-019 | bug | Six of seven advertised victories never end a match | REQ-019 | P0 | verified | 1 | Only 60% of zones or turn over 20 is checked. `turns.ts:584-612`. All seven are tested; a points ending and scripted win and loss screens were seen |
| ISS-020 | bug | Finishing second shows a "Survivor" or "Grand Alliance" victory | REQ-019 | P0 | verified | 1 | `victory.ts:271, 313-337`. In simulation 400 of 400 lost passive USA games showed a victory |
| ISS-021 | bug | First strike can show a victory screen because victory is checked before defeat | REQ-019 | P0 | verified | 1 | `getGameEndState`, `victory.ts` |
| ISS-022 | bug | Regime collapse, climate catastrophe and total defeat are never checked in play | REQ-019 | P0 | verified | 1 | `checkDefeat` only runs on the end screen. Legitimacy can go below 0 |
| ISS-023 | bug | Grand Alliance shows 100% from turn 1 and Climate Savior about 81% | REQ-019 | P0 | verified | 1 | Starting allies count as achievements. Playtest |
| ISS-024 | bug | Hegemonic victory cannot be reached: needs 16 of 26 zones, only 6 are unclaimed | REQ-019, REQ-020 | P0 | verified | 1 | Best ceiling is 13 (Russia) without invasion |
| ISS-025 | bug | Invasion is missing from the operations list although the tutorial tells players to invade | REQ-020 | P0 | verified | 1 | `MilitaryPanel.tsx:102` |
| ISS-026 | bug | Zone "Military Operation" button does nothing visible | REQ-020 | P0 | verified | 1 | Only writes an unseen notification. `App.tsx:557` |
| ISS-027 | bug | Attacking is hidden: selecting an enemy zone shows "No units in this zone" | REQ-020, REQ-010 | P0 | verified | 1 | Playtest |
| ISS-028 | bug | Building units is hidden until an own zone is selected | REQ-020, REQ-010 | P1 | verified | 1 | Playtest. Moved up with the operation planner |
| ISS-029 | bug | Only USA, Russia and China can be targeted in actions and operations | REQ-020 | P0 | verified | 1 | `ActionPanel.tsx:76`, `MilitaryPanel.tsx:98` |
| ISS-030 | bug | A faction can be attacked in a zone where it has nothing, giving a free win | REQ-020 | P0 | verified | 1 | `App.tsx:595` |
| ISS-031 | bug | No range or fatigue: the same units strike anywhere, many times a turn | REQ-020 | P0 | verified | 1 | Rival units also jump any distance |
| ISS-032 | bug | Building a unit checks economic cost only, so influence can go negative | REQ-020 | P0 | verified | 1 | `App.tsx:741` |
| ISS-033 | bug | Legitimacy cost of combat is shown but not charged | REQ-020 | P1 | verified | 1 | Charged only on the non-combat path. `App.tsx:604` |
| ISS-034 | bug | Combat result ignores the player's side: losing a zone reads "OPERATION SUCCESS" | REQ-020 | P0 | verified | 1 | Also grants First Blood and picks the wrong leader. `MilitaryPanel.tsx:335`, `App.tsx:775` |
| ISS-035 | bug | Casualties do not say which side lost each unit | REQ-020 | P1 | verified | 1 | Playtest |
| ISS-036 | bug | Only the last of several rival attacks in a turn is shown | REQ-022 | P0 | verified | 1 | `ai.ts:778` overwrites `combatResult` |
| ISS-037 | bug | Units never heal and "deployed" units never become ready | REQ-020 | P1 | verified | 1 | Gameplay audit |
| ISS-038 | bug | Capturing a zone does not update `controlledZones` | REQ-020 | P0 | verified | 1 | `App.tsx:667`. Derive the list from zones; must land with invasion |
| ISS-039 | bug | Blockade runs ordinary combat and has no economic effect | REQ-020 | P1 | verified | 1 | Gameplay audit |
| ISS-040 | bug | Events change tension without updating its level | REQ-004 | P1 | verified | 1 | `turns.ts:188`; use `updateTension` |
| ISS-041 | bug | "Superstorm blocks operations" and similar zone blocks are never applied | REQ-020, REQ-028 | P1 | verified | 1 | `turns.ts`, environmental section. The closures work; the map does not show them, see ISS-169 |
| ISS-042 | bug | Adjacency map and Russia's targets use zone IDs that do not exist | REQ-022 | P0 | verified | 1 | `chukchi`, `barents_ru`, `bering_int`; omits `chukchi_ru`, `giuk_gap`, `fram_strait`. `ai.ts:39, 825`. Confirmed |
| ISS-043 | bug | Rivals play by cheaper rules than the player | REQ-022 | P0 | verified | 1 | Claims cost 15 against 25, raise no tension; invasions cost no legitimacy |
| ISS-044 | bug | Only the first two of up to five planned rival steps run | REQ-022 | P1 | verified | 1 | `ai.ts:586`. China's unit build dropped on 57% of turns |
| ISS-045 | bug | Rival planning has no randomness, so openings barely vary | REQ-022 | P1 | verified | 1 | Needs seeded randomness first |
| ISS-046 | bug | Zones such as North Pole and GIUK Gap stay unclaimed all match | REQ-022 | P1 | verified | 1 | Simulation |
| ISS-047 | bug | DEFCON 2 on the first End Turn for USA and EU | REQ-023 | P0 | verified | 1 | Audit: 100% of games. Own check from one start each: USA 44 of 50, EU 50 of 50, Russia 7 of 50. Starting tension already near the threshold |
| ISS-048 | bug | Nuclear readiness does not fall with tension and is not re-checked above 250 | REQ-023 | P0 | verified | 1 | `drama.ts:1072`: each level only covers a 50-point band. Works; the number in its cause text misleads, see ISS-158 |
| ISS-049 | bug | Economic output cap leaks: capped at 300, then economics adds more | REQ-026, REQ-005 | P1 | verified | 1 | `turns.ts:322-328` |
| ISS-050 | bug | Deals cost a flat 25 influence although templates list 25 to 60; sanctions are flat too | REQ-029 | P1 | verified | 1 | `App.tsx:931, 956, 974`. No affordability check in the handler |
| ISS-051 | bug | Deal proposals can be retried free until accepted, and duplicates stack | REQ-029 | P1 | verified | 1 | `EconomicsPanel.tsx:54` |
| ISS-052 | bug | Crisis choices ignore `unitLoss` and `triggerCombat` | REQ-025 | P1 | verified | 1 | `turns.ts:436` |
| ISS-053 | bug | "Demand Proof" has a 70% roll but failing equals succeeding | REQ-025 | P1 | verified | 1 | `drama.ts:327` |
| ISS-054 | bug | `turnsToRespond` never counts down | REQ-025 | P1 | verified | 3 | `drama.ts`, `CrisisModal.tsx`. Round 3: Counts down in the browser and in tests |
| ISS-055 | bug | Nuclear Brinksman is impossible; Peacemaker, Zone Conqueror and First Blood use wrong conditions | REQ-043 | P1 | verified | 1 | `turns.ts:354-388`. Zone Conqueror should start from real counts: Russia 7, USA 3, China 0, EU 0 |
| ISS-056 | bug | Economic technologies are a trap: Offshore Drilling returns 1 per turn for 35 + 15 | REQ-026 | P1 | open | 5 | Bonuses apply to a base of 10 |
| ISS-057 | bug | Tutorial text is wrong: 2030-2050, summits and other missing features | REQ-013 | P1 | verified | 1 | Correct the text now; replaced in round 3 |
| ISS-058 | bug | Phone layout: map has width 0 at 390 px, End Turn is clipped | REQ-014 | P0 | verified | 1 | Fixed `250px 1fr 280px` grid, `App.css:135`. Round 1 makes it usable; the finished phone layout is ISS-094 |
| ISS-059 | bug | Key panels sit below the fold at 768 px high | REQ-010 | P0 | verified | 1 | Reputation, Objectives, Economy, Tech start at y=781. UI audit. First pass with the new shell |
| ISS-060 | bug | Zone bar is about 195 px tall but the map only moves 140 px, and the canvas is cropped | REQ-010, REQ-031 | P0 | verified | 2 | `App.css:361`; `mapSize` effect depends only on `[screen]`. Reopened: at 1440x900 an open zone bar still hides Bering and East Siberian at the bottom of the map. Round 2: Wide screens put the orders beside the map; phones keep the zone in view above the sheet. Round 2 audit: confirmed |
| ISS-061 | bug | Zone button labels are dim on saturated colours | REQ-034 | P1 | verified | 1 | Likely clash of global `.action-label` and `.action-cost` |
| ISS-062 | bug | EU, Norway and NATO names are nearly invisible on dark panels | REQ-034 | P1 | verified | 1 | UI audit |
| ISS-063 | bug | 2D map is blurry on high-density screens | REQ-031 | P0 | verified | 1 | Canvas not scaled for device pixel ratio |
| ISS-064 | bug | Advisor covers the legend and floating buttons cover the event log | REQ-010 | P1 | verified | 1 | UI audit, playtest |
| ISS-065 | bug | End screens: 15 class names have no CSS, and confetti re-randomises on re-render | REQ-052 | P1 | open | 4 | `GameOver.tsx` |
| ISS-066 | bug | Combat surprise is stored but never displayed | REQ-051 | P2 | verified | 1 | `CombatSurpriseDisplay` is never rendered |
| ISS-067 | bug | Random events repeat: ice retreat every winter, shipping incidents, intercepts | REQ-030 | P2 | verified | 1 | Add cooldowns. Playtest. The cooldown works; there are too few events, see ISS-170 |
| ISS-068 | bug | Developer controls visible to players: "Test Click" bell and AI Guide button | REQ-010 | P1 | verified | 1 | Remove the bell; move the guide out of the game screen |
| ISS-069 | bug | Music scheduling will likely stutter in background tabs; menu, victory and defeat use the peaceful song | REQ-037, REQ-038 | P2 | done | 1 | `setInterval` with 0.1 s lookahead. Round 1 fixes the stutter; themes are ISS-135. The missed-note rule is tested; a background tab has not been tried |
| ISS-070 | tech | Test runner, `npm test`, and first tests on current turn rules | REQ-005 | P0 | verified | 1 | Do first: safety net for the split. Dev dependency only; choose a version compatible with Vite 6. `npm test` run by the audit: 150 pass |
| ISS-071 | tech | Headless simulation script (`npm run sim`) | REQ-005 | P0 | verified | 1 | Record current numbers as the baseline before changing rules. `npm run sim` is in use; its table is in the changelog |
| ISS-072 | tech | Seeded generator; replace `Math.random` and `Date.now` in rules | REQ-003 | P0 | verified | 1 | 57 lines in `src/` use `Math.random`; about 40 calls are in rules |
| ISS-073 | tech | Single store for game, economy and technology state | REQ-001 | P0 | verified | 1 | Replace JSON cloning in every handler. `app/store.ts` and `runCommand`, read by the audit |
| ISS-074 | tech | Move zone actions, combat and reputation rules out of `App.tsx` | REQ-002 | P0 | verified | 1 | 1,494 lines today. `App.tsx` is 83 lines, read by the audit |
| ISS-075 | tech | `ModalHost`, `GameLayout`, `MapStage` and shared faction visuals | REQ-002, REQ-008 | P0 | verified | 1 | Colours, flags and leader maps are copied in several files. Read by the audit and seen in the playtest |
| ISS-076 | tech | Lazy-load the 3D view and split vendor code | REQ-006, REQ-033 | P0 | verified | 1 | Main file 1,369 KB (377 KB gzip) |
| ISS-077 | tech | Remove the World map and the leaflet packages | REQ-033 | P0 | verified | 1 | Mention in CHANGELOG as a removed feature |
| ISS-078 | tech | Decide the 3D view: fix positions cheaply or remove | REQ-033 | P2 | done | 1 | Fixed in round 1: zones now sit where the flat map has them, units have models, and rival units obey the same sight rule. Loaded only when opened. Positions are right; other faults are in ISS-162 |
| ISS-079 | tech | Typed event stream returned by turn resolution | REQ-004 | P0 | verified | 1 | Same code area as seeds and action points: build in sequence, not in parallel |
| ISS-080 | tech | Per-turn compact history record | REQ-004, REQ-053 | P0 | verified | 1 | `state.history` is never filled today |
| ISS-081 | tech | Regression tests for every round 2 rules fix | REQ-005 | P0 | verified | 1 | Name the ISS ID in each test. Most tests carry the ISS ID; all pass |
| ISS-082 | tech | Performance check on the animated map, with static and moving layers split | REQ-006 | P0 | in-progress | 4 | Layers are split and effects run at 54-60 fps at 1440x900 without a graphics card. Camera glides drop to 12-16 fps under 4x CPU throttling: needs a check on real hardware before closing. Still not measured on real hardware; count frames in the browser on a throttled profile. Moved again: needs real hardware. Round 3: not measured again, moves on until there is real hardware. |
| ISS-083 | tech | Remove dead code found by the audits | REQ-002 | P2 | open | 5 | `LeaderReactions`, `LeaderGrid`, `ZoneDetailLegacy`, unused state fields. Only after each has been wired up or dropped |
| ISS-084 | tech | Final balance pass against section 6 targets | REQ-005, REQ-027, REQ-012 | P1 | open | 5 | Baseline: "claimer" wins 400/400 as USA and Russia, 290/400 as China, 0/400 as EU. Round 1 baseline is in CHANGELOG: competent play wins too often, passive Russia wins too often |
| ISS-085 | tech | Keep QA screenshots small | REQ-005 | P2 | done | 2 | `qa/baseline` is 16 MB in git. New rounds: compressed images, key screens only. Round 1 audit: only the images the issues need are committed. Round 2: Round 2 adds 8 compressed images |
| ISS-086 | feature | Settings panel with motion, shake, flash, speed and separate volumes | REQ-016 | P0 | verified | 1 | Must exist before new effects |
| ISS-087 | feature | Toasts and persistent turn log with filters | REQ-009 | P0 | verified | 3 | Reopened: the log is good, but toasts pile up after End Turn, see ISS-156. Round 2: One briefing replaces the toasts after End Turn. Round 2 audit: Reopened: on a phone the toast still covers the last 80 px of the open sheet, stance cards and Launch included. Measured at 390x844. Round 3: Toasts end 80 px above the sheet at 390x844 and 19 px at 360x640, and clear when a new turn starts |
| ISS-088 | feature | Disabled actions explain why; replace raw keys such as `economicOutput` | REQ-009 | P1 | verified | 1 |  |
| ISS-089 | feature | Action points with pips and once-per-zone limits | REQ-018 | P0 | verified | 1 | Rivals use the same budget |
| ISS-090 | feature | `evaluateEnd` with streak tracks and tunable targets | REQ-019 | P0 | verified | 1 | See PRD section 5 |
| ISS-091 | feature | Autosave, 3 slots, versioning and damaged-save handling | REQ-011 | P0 | verified | 1 | A plain Continue button appears on the current start screen until round 3 |
| ISS-092 | feature | Invasion and target-first operation planner | REQ-020 | P0 | verified | 1 |  |
| ISS-093 | feature | New HUD with pinned End Turn and one action system | REQ-010 | P0 | verified | 2 | Round 2 audit: confirmed |
| ISS-094 | feature | Phone and tablet layout: bottom sheet, tab bar, touch map | REQ-014 | P0 | verified | 3 | Build with the HUD, not after it. Round 2: Run at 390x844, 360x640 and 844x390; no control under 44 px on the main screen. Round 2 audit: Reopened in part: layout and touch targets hold, but on a phone the odds and Launch are below the fold of the planner, under a toast. `qa/round-2/sheet-390-zone-orders.jpg`. Round 3: Odds, stances and Launch are on screen at 390x844 and 360x640 |
| ISS-095 | feature | 2D map rebuild: pan, zoom, layers, coastlines, names, borders, units | REQ-031 | P0 | verified | 1 | Good on desktop. The short phone map is ISS-155. Round 2 audit: Seen in the round 2 playtest and audit |
| ISS-096 | feature | Ambient map life: ice, water, aurora, season light, fog | REQ-031 | P0 | verified | 1 |  |
| ISS-097 | polish | Design tokens, icon set and font decision | REQ-034 | P1 | verified | 2 | Do before the HUD in the same round. Round 2 audit: confirmed |
| ISS-098 | feature | Turn director that plays events in order, with skip and speed | REQ-048 | P0 | verified | 2 | Round 2 audit: confirmed |
| ISS-099 | feature | Shared camera command: focus, hold, return | REQ-032, REQ-048 | P0 | verified | 1 |  |
| ISS-100 | feature | Unit travel, capture sweep and combat effects on the map | REQ-032 | P0 | verified | 2 | Reopened: build shows a brown crate with a yellow X that reads as a missing image, see ISS-171. Round 2 audit: confirmed |
| ISS-101 | feature | Turn summary with changes and teaser line | REQ-042 | P1 | done | 3 | Round 2 audit: Reopened in part: one briefing is right, but its teaser repeats 11-25% of the time and can name a goal nobody can reach (ISS-179), and rival lines can lose their subject (ISS-180) |
| ISS-102 | feature | Action previews and combat odds with stances | REQ-021 | P1 | verified | 2 | Round 2 audit: confirmed |
| ISS-103 | polish | Floating numbers, count-ups, particles, scaled shake, transitions | REQ-036 | P1 | verified | 2 | Round 2 audit: confirmed |
| ISS-104 | feature | Synthesised sound set and separate buses | REQ-037 | P1 | done | 2 | Only five effects exist. 20 distinct sounds and separate buses exist since round 1. Left: news, stamp, threat, point spent, count tick. Round 2 audit: the sounds fire at the right moments, nobody has listened to them |
| ISS-105 | feature | News banner, ticker and front page from real events | REQ-040 | P1 | verified | 3 | Fictional outlets only. Round 2 audit: Reopened in part: outlets, ticker and front page work, but results of offers become broken headlines (ISS-181). Round 3: Headlines name what an offer is about |
| ISS-106 | feature | Difficulty levels and faction challenge ratings | REQ-012 | P1 | verified | 3 |  |
| ISS-107 | feature | Rival agendas, grudges and reactions | REQ-039 | P1 | verified | 3 | `reactToPlayerAction` (`ai.ts:870`) has no callers. Round 3: Action counts per agenda come from `npm run sim`. "The quiet arsenal" hardly changes them, see ISS-199 |
| ISS-108 | feature | Rival intent icons and deeper intelligence | REQ-024 | P1 | verified | 3 | Round 3: Shown moves come true 89-99% of the time |
| ISS-109 | feature | Crisis countdown, deferral and timeout outcomes | REQ-025 | P1 | verified | 3 |  |
| ISS-110 | feature | Goal tray and victory race view | REQ-041 | P1 | verified | 3 |  |
| ISS-111 | feature | Battle vignette | REQ-051 | P1 | verified | 3 |  |
| ISS-112 | polish | Portrait expressions, voice blips, click to complete text | REQ-035 | P1 | done | 3 | Round 3: Expressions and mouth seen; nobody has listened to the voices (ISS-152) |
| ISS-113 | feature | Title screen and new-game flow | REQ-049 | P1 | verified | 3 | Round 3: Modifiers and the daily operation join the menu in round 4 |
| ISS-114 | feature | Intro cinematic | REQ-050 | P1 | verified | 3 | Round 3: 18 s the first time |
| ISS-115 | feature | Guided first three turns and one-time tips | REQ-013 | P1 | verified | 3 | Round 3: `qa/opening.cjs` plays it at five sizes |
| ISS-116 | feature | Animated ending scenes per outcome | REQ-052 | P1 | open | 4 |  |
| ISS-117 | feature | End-of-match recap | REQ-053 | P1 | open | 4 |  |
| ISS-118 | feature | Map time-lapse with scrubber | REQ-053 | P1 | open | 4 |  |
| ISS-119 | feature | Share image and emoji result | REQ-054 | P1 | open | 4 |  |
| ISS-120 | feature | Owner decision: real leaders in shared or mock-news content | REQ-054, REQ-040 | P1 | open | - | Default in this PRD: emblems only on shares, fictional outlets, satire line. Not blocking |
| ISS-121 | feature | Career profile, 25+ achievements, export and import | REQ-043 | P1 | open | 4 |  |
| ISS-122 | feature | 12+ match modifiers | REQ-044 | P1 | open | 4 | Before the daily |
| ISS-123 | feature | Daily operation | REQ-045 | P1 | open | 4 |  |
| ISS-124 | feature | Unlocks | REQ-046 | P2 | open | 4 |  |
| ISS-125 | feature | Wire up or remove dead technologies and reputation effects | REQ-026 | P1 | open | 5 | Only 4 of 15 effect types are applied; `applyReputationEffects` has no callers |
| ISS-126 | feature | Unique action, weakness and opening for each faction | REQ-027 | P1 | open | 5 | `specialMechanic` is only text today |
| ISS-127 | feature | Ice and season gate movement, claims and routes | REQ-028 | P1 | open | 5 | Simulated ice ends near 42 in every game |
| ISS-128 | feature | Treaties, rival deals and rival sanctions | REQ-029 | P2 | open | 5 | Propose Treaty always succeeds and creates nothing |
| ISS-129 | feature | Coalition against the leader | REQ-047 | P2 | open | 5 |  |
| ISS-130 | feature | Event chains, including the Greenland arc | REQ-030 | P2 | open | 5 |  |
| ISS-131 | feature | Three acts and chapter titles | REQ-047 | P2 | open | 5 |  |
| ISS-132 | feature | Challenge ladder | REQ-046 | P2 | open | 4 |  |
| ISS-133 | feature | Keyboard play, focus handling, zone list, live region, patterns | REQ-015 | P1 | open | 5 | Use real buttons in every new component from round 1; clickable `div`s today |
| ISS-134 | feature | Undo last safe action | REQ-017 | P2 | open | 5 |  |
| ISS-135 | polish | Layered adaptive music and own themes | REQ-038 | P2 | open | 5 |  |
| ISS-136 | feature | Photo and clip mode | REQ-055 | P2 | open | 5 |  |
| ISS-137 | polish | Hidden minor powers outscore great powers on the leaderboard | REQ-010, REQ-019 | P1 | verified | 2 | Canada about 295 and Norway 250 on average, not shown. `Dashboard.tsx:116`. Raised to P1. Round 1 audit: the same screen says "4th of 4" in one place and 8th in another. `app/hud.ts` ranks nine powers, `game/victory.ts` ranks four. Round 2: All ranks come from `game/victory.ts`. Round 2 audit: confirmed |
| ISS-138 | tech | `npm run lint` fails: ESLint 9 has no `eslint.config.js` | REQ-005 | P2 | verified | 1 | Confirmed by running it. Lint passes again after the audit fixed two unused variables in the QA scripts |
| ISS-139 | bug | Drawn land does not line up with the zones, and hexes have a fixed 45 px size | REQ-031 | P1 | verified | 1 | Murmansk sits in open water south-east while Russia is drawn to the east; the board fills about half the map. `ArcticMap.tsx`, `polar.ts:53` |
| ISS-140 | bug | Page icon is missing (`/vite.svg` does not exist) and there is no description or share metadata | REQ-034, REQ-054 | P2 | done | 1 | The redirect rule returns the page itself for the icon. `index.html:5` |
| ISS-141 | tech | Fixed interfaces so streams can build in parallel | REQ-002 | P0 | done | 1 | [CONTRACTS.md](CONTRACTS.md), type-checked. Update it whenever an interface changes |
| ISS-142 | bug | Rivals act by swapping `state.playerFaction`, so anything recorded meanwhile is credited to the player | REQ-022, REQ-004 | P0 | verified | 1 | `ai.ts:596`, `turns.ts:570`. Pass the acting faction instead |
| ISS-143 | feature | First turn playback: camera, effect and caption for rival moves after End Turn | REQ-048 | P0 | verified | 1 | First version on the new map. The full director stays ISS-098. Good on desktop. The short phone map is ISS-155. Round 2 audit: Replaced by the turn film (ISS-098) |
| ISS-144 | bug | Garrison numbers ("10 units") and Fortify have no effect on battles | REQ-020 | P0 | verified | 1 | `resolveCombat` never reads `militaryPresence`. Undefended zones fall to any attack |
| ISS-145 | tech | QA scripts need updating for the new interface; the crash script stalls when popups overlap | REQ-005 | P1 | verified | 1 | Clicks were blocked in 2 of 3 audit runs, at least once by the nuclear popup. `qa/repro-crash.cjs`, `qa/playtest.cjs`. Round 2 audit: Used again in this audit |
| ISS-146 | bug | README and page text say 2030-2050; a match runs from summer 2030 to winter 2039 | REQ-013 | P2 | verified | 2 | Also refresh the feature list and screenshots text once round 2 lands. Round 2 audit: No wrong dates left in README, page or code |
| ISS-147 | bug | Choosing a hidden rival zone as a target shows its true garrison, units and odds | REQ-021 | P1 | verified | 2 | The map hides them in fog; the Military panel does not. Decide between hiding them and showing an estimate. Round 2: Shown as a range, odds included. Round 2 audit: confirmed |
| ISS-148 | bug | Map zoom and Legend buttons are 32-36 px on phones, below the 44 px target | REQ-014 | P1 | verified | 2 | `features/map/LivingMap.css`. Round 2 audit: confirmed |
| ISS-149 | polish | Turn and battle playback only run on the 2D map | REQ-048 | P2 | verified | 2 | With 3D open the game goes straight to its dialogs. Fold into the turn director or accept. Round 2: Accepted: 3D has no film, the briefing comes all the same. Round 2 audit: confirmed |
| ISS-150 | polish | Achievements still use emoji as icons | REQ-034 | P2 | verified | 2 | `ACHIEVEMENTS` in `game/drama.ts`. Crisis and battle titles were cleaned in round 1. Round 2 audit: confirmed |
| ISS-151 | bug | A treaty a rival proposes is settled by the dice; the player is never asked | REQ-029 | P1 | open | 5 | `performPolicy`, `game/actions.ts` |
| ISS-152 | tech | The new interface has only been run in headless Chromium | REQ-014, REQ-015 | P1 | open | 5 | Needs Safari, Firefox, a real phone with touch gestures, a screen reader and someone listening to the sound. Moved: needs devices nobody in this round has. WebKit and Firefox engines can be tried headless first. Only Chromium is installed here, so no other engine could be tried. Moved to round 5 |
| ISS-153 | tech | `npm audit` reports known problems in development tools, vite included | REQ-005 | P2 | verified | 2 | Was so before round 1. Update inside the current major versions and re-run every check. Round 2: Only `vitest` reports are left; they need a new major version, see ISS-174. Round 2 audit: `npm audit` run again: 3 reports, all ISS-174 |
| ISS-154 | bug | DEFCON 2 is reached at some point in most matches played actively | REQ-023 | P2 | open | 5 | Never on turns 1-2. Simulation, see CHANGELOG. Up in round 2: a competent Russia 62% to 91% Round 3: down in most rows, up 1-3 points in four. A competent USA reached it on turns 1-2 in 3 of 200 matches. |
| ISS-155 | bug | During playback a phone shows the map as a 280 px strip over a black area, with the caption on top of it | REQ-014, REQ-048 | P0 | verified | 2 | `app/MapStage.css`: `.is-presenting .stage__zone` uses `visibility: hidden`, so the hidden zone bar keeps its height. `qa/round-1/390-playback.jpg`. Round 2 audit: confirmed |
| ISS-156 | bug | Every turn opens with a pile of toasts that hides the map and names none of what matters | REQ-009, REQ-042 | P0 | verified | 2 | 4 to 5 qualify per turn, 3 show at once. Replace with one briefing. `ToastStack.tsx`. `qa/round-1/1440-turn-start-toasts.jpg`. Round 2 audit: confirmed |
| ISS-157 | bug | Crisis choices with no roll, or that only cost something, are stamped "It worked" | REQ-025 | P1 | verified | 2 | `CrisisModal.tsx`, `applyCrisisChoice` in `turns.ts`. "It worked" must mean a roll was won. Round 2 audit: confirmed |
| ISS-158 | bug | The tension number starts again at 50 on each level, so getting worse can read as calming down | REQ-009, REQ-023 | P1 | verified | 2 | `tensionCause` in `turns.ts`, `updateTension` in `state.ts`. `tensionHeat` in `drama.ts` is already continuous. Round 2: `tensionPercent` in `game/drama.ts`. Round 2 audit: confirmed |
| ISS-159 | bug | On turn 1 nothing on the map shows which zones can be claimed, and USA and EU have only one | REQ-013, REQ-010 | P1 | verified | 2 | Audit run: USA and EU 1, China 2, Russia 3. Round 2: Two each for the USA and the EU. Round 2 audit: confirmed |
| ISS-160 | bug | A zone can be invaded with no warning the turn before | REQ-024, REQ-022 | P1 | verified | 2 | `warIdeas` in `ai.ts` plans and attacks in one turn. A passive USA or Russia is attacked about 2.4 times a match and loses about 1.1 zones (60 seeds). Round 2: 0 unwarned invasions in 2400 simulated matches. Round 2 audit: 2400 simulated matches, none |
| ISS-161 | bug | Goal percentages mislead on turn 1: military 14% while a rival has nearly twice your strength, peace 23% | REQ-019, REQ-041 | P1 | verified | 2 | `goalProgress` in `victory.ts`. Round 2 audit: confirmed |
| ISS-162 | bug | 3D view has no zone names or land, stray rocks, and a misplaced North Pole tag | REQ-033 | P2 | open | 5 | Decide in the round 5 review: fix or remove. |
| ISS-163 | bug | "Plan operation" covers the patrol card in the zone bar, and the dialog close button hangs outside its frame | REQ-010 | P1 | verified | 2 | `ZoneActionBar.css` `.zone-order-plan`, `Dialog.css` `.dlg__close`. `qa/round-1/1440-10-foreign-zone.jpg`. Round 2 audit: confirmed |
| ISS-164 | bug | Reloading during playback skips to the new turn with no account of what happened | REQ-048 | P2 | verified | 2 | The rules state is right. Show the briefing for the last turn when a match is resumed. Round 2 audit: confirmed |
| ISS-165 | feature | Middle turns have nothing new to decide: points go unspent from about turn 9 and Extract is a chore | REQ-018 | P1 | done | 3 | Time-limited opportunities on the map. The playtest scored "one more turn" 4 of 10. Round 2 audit: Reopened: offers help, but middle turns stay flat. Economy or influence is at its cap on 37-74% of turns in competent play and 65-94% in passive play. See ISS-188 and ISS-189. Round 3: Projects, contested zones and goals. The cap target is met for all but Russia, see ISS-197. Needs a playtest |
| ISS-166 | polish | A "?" badge on every hidden zone clutters the map, while the resource icons are too small to read | REQ-031 | P2 | verified | 2 | `features/map/labels.ts`. Round 2 audit: confirmed |
| ISS-167 | polish | Battle report is a mostly empty stage with tiny units | REQ-051 | P1 | verified | 2 | A better report now; the full battle scene stays ISS-111. `qa/round-1/battle.jpg`. Round 2 audit: confirmed |
| ISS-168 | bug | Captions for world news play over a view that has nothing to do with them | REQ-048 | P1 | verified | 2 | Events without a zone keep the last camera view. `playback.ts`, `director.ts`. Round 2 audit: confirmed |
| ISS-169 | bug | Zones closed by weather are not marked on the map | REQ-028, REQ-031 | P1 | verified | 2 | `isBlocked` in `rules.ts` has the data; `marks.ts` does not draw it. Round 2 audit: confirmed |
| ISS-170 | feature | Only 9 world events, so the same ones return every 6 turns | REQ-030 | P2 | verified | 2 | `RANDOM_EVENTS` in `turns.ts`. Event chains stay ISS-130. Round 2 audit: confirmed |
| ISS-171 | polish | The build effect looks like a missing image | REQ-032 | P2 | verified | 2 | `buildFx` in `effects.ts` uses the `crate` sprite. Round 2 audit: confirmed |
| ISS-172 | bug | `npm run lint` fails on unused variables in the new QA scripts | REQ-005 | P2 | verified | 1 | Fixed by the audit; lint passes |
| ISS-173 | bug | Several dialogs can follow one another after a single turn | REQ-048, REQ-008 | P1 | verified | 2 | `app/moments.ts` queues battle, discovery, environment, achievement and leader separately. The requirement allows one full-screen moment per turn. Round 2 audit: confirmed |
| ISS-174 | tech | `npm audit` still reports 3 problems in `vitest` and its parts | REQ-005 | P2 | open | 5 | Fixed only by the next major version. Affects running the tests, not the game |
| ISS-175 | bug | A unit built late in a match could share its id with a starting unit | REQ-020 | P1 | verified | 2 | `performBuild`, `offerEffects.ts`. Test in `tests/military/operations.test.ts`. Round 2 audit: Proved by a test |
| ISS-176 | bug | The film showed an untraced campaign in the colour of the faction behind it | REQ-024 | P1 | verified | 2 | `features/map/playback.ts`. Round 2 audit: Checked in the code |
| ISS-177 | polish | After a crisis a message repeats the result the dialog has just shown | REQ-009 | P2 | verified | 3 | `eventToast` for `crisis_resolved` |
| ISS-178 | polish | Floating numbers pass over the news ticker, and long offer titles are cut in the left column | REQ-036, REQ-010 | P2 | verified | 3 | Seen at 1440x900 and 1366x768. Round 3: The numbers have a solid tag and stay above the goal strip on phones |
| ISS-179 | bug | The "best way to win" and the briefing teaser can point at a goal that cannot be reached, and repeat | REQ-041, REQ-042 | P1 | done | 3 | `leadingGoal` in `victory.ts` ignores whether a goal is still possible; `briefing/hook.ts` uses it. A passive EU was sent after the Grand Alliance 21 times in 40 matches. The teaser repeats the turn before in 11-25% of turns. Round 3: Unreachable goals are ruled out by a test; how often the teaser repeats was not measured again |
| ISS-180 | bug | Rival lines in the briefing lose their subject | REQ-042 | P1 | done | 3 | `lineFor` in `briefing/rivals.ts` strips the leading name: "And Greenland sign the Arctic Cooperation Treaty". A failed attack is told from the defender's side: "Norway holds..." under Russia. 64-164 lines per 40 matches. `qa/round-2/pt-1440-t3-briefing.jpg` |
| ISS-181 | bug | The result of an offer becomes a broken headline | REQ-040 | P1 | verified | 3 | "How to get RICH from the news: A half-built ship in Chukchi Sea (RU): strip it for spare parts". `factsOf` in `news/newsworthy.ts` passes the raw title as the topic |
| ISS-182 | bug | The map gives away the result of the player's own attack before the battle report opens | REQ-048, REQ-051 | P1 | done | 3 | `planBeats` in `map/playback.ts` plays the capture in the order film. The report then has nothing left to reveal |
| ISS-183 | bug | An offer stays open after its reason has gone | REQ-018 | P1 | verified | 3 | `isDead` in `opportunities.ts` waits until every option is impossible. "A clerk from USA wants to talk" stays with two of three answers locked. `qa/round-2/pt-1440-w-closed.jpg` |
| ISS-184 | bug | The briefing says no units were destroyed and leaves out the damage | REQ-042 | P2 | verified | 3 | `battleCard` in `briefing/cards.ts` |
| ISS-185 | bug | The film shows "Winter 2030" over the caption "Summer ice retreat" | REQ-048 | P2 | verified | 3 | `cardBeat` in `map/playback.ts` names the season that ended next to the one that begins. The caption also returns every other turn |
| ISS-186 | bug | A claim flag hangs over the neighbouring zone while it drops | REQ-032 | P2 | done | 3 | Seen over Svalbard while the caption said Lomonosov Ridge. Claim effect in `map/effects.ts` |
| ISS-187 | polish | The End turn question is still fading over the first pictures of the film, and a damage number is cut off in the battle report | REQ-048, REQ-051 | P2 | verified | 3 | Defender damage runs under the "Your chance" label. `app/prompts.tsx`, `BattleReportModal.css`. Round 3: No frame shows the question and the film together, at 1440x900 and 390x844 |
| ISS-188 | feature | Grand projects: large, staged works to save up for and race the rivals to | REQ-056 | P0 | verified | 3 | Money and influence have nowhere to go after turn 8. Main answer to flat middle turns (ISS-165) |
| ISS-189 | feature | Contested objectives: a marked zone with a countdown, a prize and rivals who want it too | REQ-056 | P1 | verified | 3 | Gives turns 5-16 a place to fight over and a date |
| ISS-190 | feature | Quiet turns take almost as long to watch as busy ones, and rivals read "Quiet turn" in a third to two thirds of rows | REQ-048, REQ-039 | P1 | verified | 3 | Film median 7.5-9 s, shortest tenth 4.8-8.4 s. Aim: 3-4 s when little happens. "Quiet turn" is 32-54% of rows in competent play, 48-74% in passive play. Round 3: Quiet turns play in 3-4 s; at most 22% of rival rows have nothing to show |
| ISS-191 | bug | The USA can invade home waters of Russia or Canada on turn 1 at 99% | REQ-022, REQ-005 | P1 | verified | 3 | Five zones, full force. The other three powers have no such target. Homelands need a defence worth the name and rivals that answer. `military.ts`, `operations.ts` |
| ISS-192 | polish | The outline of zones open to a claim is too faint, most of all on a phone | REQ-013, REQ-031 | P2 | verified | 3 | `drawClaimable` in `map/marks.ts`. Round 3: Seen at 1440x900 and 390x844 |
| ISS-193 | bug | A newcomer on a phone never sees the advisor | REQ-013, REQ-014 | P1 | verified | 3 | It sits folded in the World sheet. The guided start must work without it. Round 3: The guide shows on the map itself |
| ISS-194 | tech | The title screen downloads all the rules of the game | REQ-049 | P1 | verified | 3 | First load is 148 KB gzip against a limit of 150, so an animated title and an intro do not fit. The title imports the store, which imports every command. Split it. Round 3: 72 KB of code and 3 KB of styles. `tests/title/imports.test.ts` keeps it so |
| ISS-195 | bug | What leaders say has nothing to do with what happened | REQ-035, REQ-039 | P1 | verified | 3 | `leaderLines.ts` draws a line at random on 45% of turns after a gap of three. A remark about caribou can follow an invasion |
| ISS-196 | tech | The whole game without 3D is 352 KB of code and 43 KB of styles gzip, over the limit of 300 KB | REQ-006 | P2 | open | 5 | The title is well inside its limit (75 of 150). A match opens with about 295 KB of code: `store` (rules and texts) 114, `Game` 96, title 72. No dead weight found, so either move texts and panels out of the opening set or set a new limit |
| ISS-197 | balance | A competent Russia has economy or influence at its cap on 41-42% of turns (target under 20%) | REQ-056 | P1 | open | 5 | On every level, against 2-22% for the others. Income is about 150 a turn against a cap of 300, and three action points cannot spend it. Most of all on turns 2 and 3, before projects open |
| ISS-198 | balance | Difficulty does not always do what it says | REQ-012 | P1 | open | 5 | A passive Russia wins 52% on Observer. A passive USA wins 23% on Commander, 1% on Diplomat: treaty victories and fallen governments end those matches early. On Commander 61% of competent China's matches end by treaties. A claiming Russia is up from 26% to 38% on Diplomat |
| ISS-199 | polish | The secret agenda "The quiet arsenal" hardly changes what a rival does | REQ-039 | P2 | open | 5 | Military acts per turn: Russia 0.32 against 0.30 on average, USA 0.28 against 0.26, China 0.10 against 0.09, EU 0.07 against 0.08 |
| ISS-200 | polish | On a phone held sideways a crisis shows only the first answer's title before scrolling | REQ-014, REQ-025 | P2 | open | 4 | 844x390. The text above and the two buttons below leave about 40 px for the answers |
