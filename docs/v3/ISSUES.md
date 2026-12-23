# Arctic Dominion v3: issues log

Requirements are in [PRD.md](PRD.md). This is the working list: update it in the same commit as the change.

**How to use it**
- IDs are permanent. Add new issues at the end; never renumber or delete a row.
- `open` > `in-progress` > `done` (code merged on this branch, build passes) > `verified` (a tester saw it work in a browser, or a test proves it). `wontfix` needs a reason in Notes.
- **Round** is the planned round. If work slips, change it and say why.
- An issue planned earlier than its requirement is a first fix; the requirement is finished in its own round.
- Paths are relative to `src/`, line numbers are from commit `66be027`. `qa/` means `docs/v3/qa/`.

**At seeding:** 137 issues: 69 bugs, 47 features, 16 tech, 5 polish. By priority: 59 P0, 61 P1, 17 P2. All open.

| ID | Type | Title | REQ | Priority | Status | Round | Notes |
|---|---|---|---|---|---|---|---|
| ISS-001 | bug | Blank screen: `playNote` schedules a negative time and the exception unmounts the app | REQ-007 | P0 | open | 1 | `ChiptuneEngine.ts:720` (`startTime + duration - releaseTime`). Repro: `qa/repro-crash.cjs`, 2 of 3 runs blank. Playtest |
| ISS-002 | bug | No top-level error boundary; only the map has one | REQ-007 | P0 | open | 1 | `App.tsx:22`. Playtest |
| ISS-003 | bug | `AudioContext.resume()` is never called, so sound can stay silent | REQ-007, REQ-037 | P1 | open | 1 | UI audit |
| ISS-004 | bug | Reputation, Objectives, Economy and Tech panels render in page flow | REQ-008 | P0 | open | 1 | `.modal-overlay`, `.modal-content`, `.panel-modal` have no CSS. `App.tsx:1435-1489`. Playtest, UI audit |
| ISS-005 | bug | Popups stack: crisis, discovery, environment and leader appear together | REQ-008 | P0 | open | 1 | Needs a single queue. Playtest |
| ISS-006 | bug | 3D flag and ice labels draw over dialogs | REQ-008, REQ-033 | P1 | open | 1 | z-index runs from 0 to 10000 with no scale. Playtest |
| ISS-007 | bug | Zone bar close button cannot be clicked; map mode toggle covers it | REQ-010 | P0 | open | 1 | Click any hex, then the X. Quick fix now, final layout in round 3. Playtest |
| ISS-008 | bug | World map shows "API KEY REQUIRED" tiles and smeared polygons | REQ-033 | P0 | open | 1 | Seen in the sandbox only; moot once the mode is removed. Playtest, UI audit |
| ISS-009 | bug | Tutorial opens on every page load, even for returning players | REQ-013 | P0 | open | 1 | `showTutorial` starts `true`, `App.tsx:186`. Gameplay and UI audits |
| ISS-010 | bug | Music button shows the wrong state and needs two clicks to stop | REQ-016 | P1 | open | 1 | `AudioControls` starts with `isPlaying=false`. UI audit |
| ISS-011 | bug | Leader popup timer restarts on every render, so popups rarely fire | REQ-035, REQ-002 | P1 | open | 1 | `excludeLeaders` is a new array each time, `LeaderPopup.tsx:423`; `onDismiss` is unstable too |
| ISS-012 | bug | Cancelling a deal or lifting a sanction can lose its tension change | REQ-001 | P1 | open | 1 | Panel mutates old state, then handler replaces it. `App.tsx:981-1026`, `EconomicsPanel.tsx` |
| ISS-013 | bug | Lomonosov oil event assigns a shared constant object, leaking into later games | REQ-001 | P1 | open | 1 | `turns.ts:33, 198`. Also overwrites survey gains |
| ISS-014 | bug | Seen achievements are not cleared on restart | REQ-001 | P2 | open | 1 | UI audit |
| ISS-015 | bug | `notifications` is written about 25 times and never rendered | REQ-009, REQ-004 | P0 | open | 2 | Claims, surveys, tolls, rival builds and battles, research are all silent. Confirmed: no component reads it |
| ISS-016 | bug | Gather Intelligence charges 10 influence and reveals nothing | REQ-009 | P0 | open | 2 | Result only goes to `notifications`. `App.tsx` case `intel` |
| ISS-017 | bug | Extract Resources and Control Shipping are free and unlimited: infinite money | REQ-018 | P0 | open | 2 | `App.tsx:469-482`. All audits |
| ISS-018 | bug | Joint Venture costs 40 and returns 15 once: always a loss | REQ-018, REQ-029 | P1 | open | 2 | `App.tsx` case `invest`, comment says "Future returns". Found while checking code for this PRD |
| ISS-019 | bug | Six of seven advertised victories never end a match | REQ-019 | P0 | open | 2 | Only 60% of zones or turn over 20 is checked. `turns.ts:584-612` |
| ISS-020 | bug | Finishing second shows a "Survivor" or "Grand Alliance" victory | REQ-019 | P0 | open | 2 | `victory.ts:271, 313-337`. In simulation 400 of 400 lost passive USA games showed a victory |
| ISS-021 | bug | First strike can show a victory screen because victory is checked before defeat | REQ-019 | P0 | open | 2 | `getGameEndState`, `victory.ts` |
| ISS-022 | bug | Regime collapse, climate catastrophe and total defeat are never checked in play | REQ-019 | P0 | open | 2 | `checkDefeat` only runs on the end screen. Legitimacy can go below 0 |
| ISS-023 | bug | Grand Alliance shows 100% from turn 1 and Climate Savior about 81% | REQ-019 | P0 | open | 2 | Starting allies count as achievements. Playtest |
| ISS-024 | bug | Hegemonic victory cannot be reached: needs 16 of 26 zones, only 6 are unclaimed | REQ-019, REQ-020 | P0 | open | 2 | Best ceiling is 13 (Russia) without invasion |
| ISS-025 | bug | Invasion is missing from the operations list although the tutorial tells players to invade | REQ-020 | P0 | open | 2 | `MilitaryPanel.tsx:102` |
| ISS-026 | bug | Zone "Military Operation" button does nothing visible | REQ-020 | P0 | open | 2 | Only writes an unseen notification. `App.tsx:557` |
| ISS-027 | bug | Attacking is hidden: selecting an enemy zone shows "No units in this zone" | REQ-020, REQ-010 | P0 | open | 2 | Playtest |
| ISS-028 | bug | Building units is hidden until an own zone is selected | REQ-020, REQ-010 | P1 | open | 3 | Playtest |
| ISS-029 | bug | Only USA, Russia and China can be targeted in actions and operations | REQ-020 | P0 | open | 2 | `ActionPanel.tsx:76`, `MilitaryPanel.tsx:98` |
| ISS-030 | bug | A faction can be attacked in a zone where it has nothing, giving a free win | REQ-020 | P0 | open | 2 | `App.tsx:595` |
| ISS-031 | bug | No range or fatigue: the same units strike anywhere, many times a turn | REQ-020 | P0 | open | 2 | Rival units also jump any distance |
| ISS-032 | bug | Building a unit checks economic cost only, so influence can go negative | REQ-020 | P0 | open | 2 | `App.tsx:741` |
| ISS-033 | bug | Legitimacy cost of combat is shown but not charged | REQ-020 | P1 | open | 2 | Charged only on the non-combat path. `App.tsx:604` |
| ISS-034 | bug | Combat result ignores the player's side: losing a zone reads "OPERATION SUCCESS" | REQ-020 | P0 | open | 2 | Also grants First Blood and picks the wrong leader. `MilitaryPanel.tsx:335`, `App.tsx:775` |
| ISS-035 | bug | Casualties do not say which side lost each unit | REQ-020 | P1 | open | 2 | Playtest |
| ISS-036 | bug | Only the last of several rival attacks in a turn is shown | REQ-022 | P0 | open | 2 | `ai.ts:778` overwrites `combatResult` |
| ISS-037 | bug | Units never heal and "deployed" units never become ready | REQ-020 | P1 | open | 2 | Gameplay audit |
| ISS-038 | bug | Capturing a zone does not update `controlledZones` | REQ-020 | P0 | open | 2 | `App.tsx:667`. Derive the list from zones; must land with invasion |
| ISS-039 | bug | Blockade runs ordinary combat and has no economic effect | REQ-020 | P1 | open | 2 | Gameplay audit |
| ISS-040 | bug | Events change tension without updating its level | REQ-004 | P1 | open | 2 | `turns.ts:188`; use `updateTension` |
| ISS-041 | bug | "Superstorm blocks operations" and similar zone blocks are never applied | REQ-020, REQ-028 | P1 | open | 2 | `turns.ts`, environmental section |
| ISS-042 | bug | Adjacency map and Russia's targets use zone IDs that do not exist | REQ-022 | P0 | open | 2 | `chukchi`, `barents_ru`, `bering_int`; omits `chukchi_ru`, `giuk_gap`, `fram_strait`. `ai.ts:39, 825`. Confirmed |
| ISS-043 | bug | Rivals play by cheaper rules than the player | REQ-022 | P0 | open | 2 | Claims cost 15 against 25, raise no tension; invasions cost no legitimacy |
| ISS-044 | bug | Only the first two of up to five planned rival steps run | REQ-022 | P1 | open | 2 | `ai.ts:586`. China's unit build dropped on 57% of turns |
| ISS-045 | bug | Rival planning has no randomness, so openings barely vary | REQ-022 | P1 | open | 2 | Needs seeded randomness first |
| ISS-046 | bug | Zones such as North Pole and GIUK Gap stay unclaimed all match | REQ-022 | P1 | open | 2 | Simulation |
| ISS-047 | bug | DEFCON 2 on the first End Turn for USA and EU | REQ-023 | P0 | open | 2 | Audit: 100% of games. Own check from one start each: USA 44 of 50, EU 50 of 50, Russia 7 of 50. Starting tension already near the threshold |
| ISS-048 | bug | Nuclear readiness does not fall with tension and is not re-checked above 250 | REQ-023 | P0 | open | 2 | `drama.ts:1072`: each level only covers a 50-point band |
| ISS-049 | bug | Economic output cap leaks: capped at 300, then economics adds more | REQ-026, REQ-005 | P1 | open | 2 | `turns.ts:322-328` |
| ISS-050 | bug | Deals cost a flat 25 influence although templates list 25 to 60; sanctions are flat too | REQ-029 | P1 | open | 2 | `App.tsx:931, 956, 974`. No affordability check in the handler |
| ISS-051 | bug | Deal proposals can be retried free until accepted, and duplicates stack | REQ-029 | P1 | open | 2 | `EconomicsPanel.tsx:54` |
| ISS-052 | bug | Crisis choices ignore `unitLoss` and `triggerCombat` | REQ-025 | P1 | open | 5 | `turns.ts:436` |
| ISS-053 | bug | "Demand Proof" has a 70% roll but failing equals succeeding | REQ-025 | P1 | open | 5 | `drama.ts:327` |
| ISS-054 | bug | `turnsToRespond` never counts down | REQ-025 | P1 | open | 5 | `drama.ts`, `CrisisModal.tsx` |
| ISS-055 | bug | Nuclear Brinksman is impossible; Peacemaker, Zone Conqueror and First Blood use wrong conditions | REQ-043 | P1 | open | 7 | `turns.ts:354-388`. Zone Conqueror should start from real counts: Russia 7, USA 3, China 0, EU 0 |
| ISS-056 | bug | Economic technologies are a trap: Offshore Drilling returns 1 per turn for 35 + 15 | REQ-026 | P1 | open | 8 | Bonuses apply to a base of 10 |
| ISS-057 | bug | Tutorial text is wrong: 2030-2050, summits and other missing features | REQ-013 | P1 | open | 1 | Correct the text now; replaced in round 6 |
| ISS-058 | bug | Phone layout: map has width 0 at 390 px, End Turn is clipped | REQ-014 | P0 | open | 3 | Fixed `250px 1fr 280px` grid, `App.css:135` |
| ISS-059 | bug | Key panels sit below the fold at 768 px high | REQ-010 | P0 | open | 3 | Reputation, Objectives, Economy, Tech start at y=781. UI audit |
| ISS-060 | bug | Zone bar is about 195 px tall but the map only moves 140 px, and the canvas is cropped | REQ-010, REQ-031 | P0 | open | 3 | `App.css:361`; `mapSize` effect depends only on `[screen]` |
| ISS-061 | bug | Zone button labels are dim on saturated colours | REQ-034 | P1 | open | 3 | Likely clash of global `.action-label` and `.action-cost` |
| ISS-062 | bug | EU, Norway and NATO names are nearly invisible on dark panels | REQ-034 | P1 | open | 3 | UI audit |
| ISS-063 | bug | 2D map is blurry on high-density screens | REQ-031 | P0 | open | 3 | Canvas not scaled for device pixel ratio |
| ISS-064 | bug | Advisor covers the legend and floating buttons cover the event log | REQ-010 | P1 | open | 3 | UI audit, playtest |
| ISS-065 | bug | End screens: 15 class names have no CSS, and confetti re-randomises on re-render | REQ-052 | P1 | open | 6 | `GameOver.tsx` |
| ISS-066 | bug | Combat surprise is stored but never displayed | REQ-051 | P2 | open | 5 | `CombatSurpriseDisplay` is never rendered |
| ISS-067 | bug | Random events repeat: ice retreat every winter, shipping incidents, intercepts | REQ-030 | P2 | open | 8 | Add cooldowns. Playtest |
| ISS-068 | bug | Developer controls visible to players: "Test Click" bell and AI Guide button | REQ-010 | P1 | open | 1 | Remove the bell; move the guide out of the game screen |
| ISS-069 | bug | Music scheduling will likely stutter in background tabs; menu, victory and defeat use the peaceful song | REQ-037, REQ-038 | P2 | open | 4 | `setInterval` with 0.1 s lookahead. Themes land in round 8 |
| ISS-070 | tech | Test runner, `npm test`, and first tests on current turn rules | REQ-005 | P0 | open | 1 | Do first: safety net for the split. Dev dependency only; choose a version compatible with Vite 6 |
| ISS-071 | tech | Headless simulation script (`npm run sim`) | REQ-005 | P0 | open | 1 | Record current numbers as the baseline before changing rules |
| ISS-072 | tech | Seeded generator; replace `Math.random` and `Date.now` in rules | REQ-003 | P0 | open | 1 | 57 lines in `src/` use `Math.random`; about 40 calls are in rules |
| ISS-073 | tech | Single store for game, economy and technology state | REQ-001 | P0 | open | 1 | Replace JSON cloning in every handler |
| ISS-074 | tech | Move zone actions, combat and reputation rules out of `App.tsx` | REQ-002 | P0 | open | 1 | 1,494 lines today |
| ISS-075 | tech | `ModalHost`, `GameLayout`, `MapStage` and shared faction visuals | REQ-002, REQ-008 | P0 | open | 1 | Colours, flags and leader maps are copied in several files |
| ISS-076 | tech | Lazy-load the 3D view and split vendor code | REQ-006, REQ-033 | P0 | open | 1 | Main file 1,369 KB (377 KB gzip) |
| ISS-077 | tech | Remove the World map and the leaflet packages | REQ-033 | P0 | open | 1 | Mention in CHANGELOG as a removed feature |
| ISS-078 | tech | Decide the 3D view: fix positions cheaply or remove | REQ-033 | P2 | open | 8 | Zones are placed by list order, not hex position. `ArcticMap3D.tsx:604-633` |
| ISS-079 | tech | Typed event stream returned by turn resolution | REQ-004 | P0 | open | 2 | Same code area as seeds and action points: build in sequence, not in parallel |
| ISS-080 | tech | Per-turn compact history record | REQ-004, REQ-053 | P0 | open | 2 | `state.history` is never filled today |
| ISS-081 | tech | Regression tests for every round 2 rules fix | REQ-005 | P0 | open | 2 | Name the ISS ID in each test |
| ISS-082 | tech | Performance check on the animated map, with static and moving layers split | REQ-006 | P0 | open | 3 |  |
| ISS-083 | tech | Remove dead code found by the audits | REQ-002 | P2 | open | 8 | `LeaderReactions`, `LeaderGrid`, `ZoneDetailLegacy`, unused state fields. Only after each has been wired up or dropped |
| ISS-084 | tech | Final balance pass against section 6 targets | REQ-005, REQ-027, REQ-012 | P1 | open | 8 | Baseline: "claimer" wins 400/400 as USA and Russia, 290/400 as China, 0/400 as EU |
| ISS-085 | tech | Keep QA screenshots small | REQ-005 | P2 | open | 3 | `qa/baseline` is 16 MB in git. New rounds: compressed images, key screens only |
| ISS-086 | feature | Settings panel with motion, shake, flash, speed and separate volumes | REQ-016 | P0 | open | 1 | Must exist before new effects |
| ISS-087 | feature | Toasts and persistent turn log with filters | REQ-009 | P0 | open | 2 |  |
| ISS-088 | feature | Disabled actions explain why; replace raw keys such as `economicOutput` | REQ-009 | P1 | open | 2 |  |
| ISS-089 | feature | Action points with pips and once-per-zone limits | REQ-018 | P0 | open | 2 | Rivals use the same budget |
| ISS-090 | feature | `evaluateEnd` with streak tracks and tunable targets | REQ-019 | P0 | open | 2 | See PRD section 5 |
| ISS-091 | feature | Autosave, 3 slots, versioning and damaged-save handling | REQ-011 | P0 | open | 2 | A plain Continue button appears on the current start screen until round 6 |
| ISS-092 | feature | Invasion and target-first operation planner | REQ-020 | P0 | open | 2 |  |
| ISS-093 | feature | New HUD with pinned End Turn and one action system | REQ-010 | P0 | open | 3 |  |
| ISS-094 | feature | Phone and tablet layout: bottom sheet, tab bar, touch map | REQ-014 | P0 | open | 3 | Build with the HUD, not after it |
| ISS-095 | feature | 2D map rebuild: pan, zoom, layers, coastlines, names, borders, units | REQ-031 | P0 | open | 3 |  |
| ISS-096 | feature | Ambient map life: ice, water, aurora, season light, fog | REQ-031 | P0 | open | 3 |  |
| ISS-097 | polish | Design tokens, icon set and font decision | REQ-034 | P1 | open | 3 | Do before the HUD in the same round |
| ISS-098 | feature | Turn director that plays events in order, with skip and speed | REQ-048 | P0 | open | 4 |  |
| ISS-099 | feature | Shared camera command: focus, hold, return | REQ-032, REQ-048 | P0 | open | 4 |  |
| ISS-100 | feature | Unit travel, capture sweep and combat effects on the map | REQ-032 | P0 | open | 4 |  |
| ISS-101 | feature | Turn summary with changes and teaser line | REQ-042 | P1 | open | 4 |  |
| ISS-102 | feature | Action previews and combat odds with stances | REQ-021 | P1 | open | 4 |  |
| ISS-103 | polish | Floating numbers, count-ups, particles, scaled shake, transitions | REQ-036 | P1 | open | 4 |  |
| ISS-104 | feature | Synthesised sound set and separate buses | REQ-037 | P1 | open | 4 | Only five effects exist |
| ISS-105 | feature | News banner, ticker and front page from real events | REQ-040 | P1 | open | 4 | Fictional outlets only |
| ISS-106 | feature | Difficulty levels and faction challenge ratings | REQ-012 | P1 | open | 5 |  |
| ISS-107 | feature | Rival agendas, grudges and reactions | REQ-039 | P1 | open | 5 | `reactToPlayerAction` (`ai.ts:870`) has no callers |
| ISS-108 | feature | Rival intent icons and deeper intelligence | REQ-024 | P1 | open | 5 |  |
| ISS-109 | feature | Crisis countdown, deferral and timeout outcomes | REQ-025 | P1 | open | 5 |  |
| ISS-110 | feature | Goal tray and victory race view | REQ-041 | P1 | open | 5 |  |
| ISS-111 | feature | Battle vignette | REQ-051 | P1 | open | 5 |  |
| ISS-112 | polish | Portrait expressions, voice blips, click to complete text | REQ-035 | P1 | open | 5 |  |
| ISS-113 | feature | Title screen and new-game flow | REQ-049 | P1 | open | 6 |  |
| ISS-114 | feature | Intro cinematic | REQ-050 | P1 | open | 6 |  |
| ISS-115 | feature | Guided first three turns and one-time tips | REQ-013 | P1 | open | 6 |  |
| ISS-116 | feature | Animated ending scenes per outcome | REQ-052 | P1 | open | 6 |  |
| ISS-117 | feature | End-of-match recap | REQ-053 | P1 | open | 6 |  |
| ISS-118 | feature | Map time-lapse with scrubber | REQ-053 | P1 | open | 6 |  |
| ISS-119 | feature | Share image and emoji result | REQ-054 | P1 | open | 6 |  |
| ISS-120 | feature | Owner decision: real leaders in shared or mock-news content | REQ-054, REQ-040 | P1 | open | - | Default in this PRD: emblems only on shares, fictional outlets, satire line. Not blocking |
| ISS-121 | feature | Career profile, 25+ achievements, export and import | REQ-043 | P1 | open | 7 |  |
| ISS-122 | feature | 12+ match modifiers | REQ-044 | P1 | open | 7 | Before the daily |
| ISS-123 | feature | Daily operation | REQ-045 | P1 | open | 7 |  |
| ISS-124 | feature | Unlocks | REQ-046 | P2 | open | 7 |  |
| ISS-125 | feature | Wire up or remove dead technologies and reputation effects | REQ-026 | P1 | open | 8 | Only 4 of 15 effect types are applied; `applyReputationEffects` has no callers |
| ISS-126 | feature | Unique action, weakness and opening for each faction | REQ-027 | P1 | open | 8 | `specialMechanic` is only text today |
| ISS-127 | feature | Ice and season gate movement, claims and routes | REQ-028 | P1 | open | 8 | Simulated ice ends near 42 in every game |
| ISS-128 | feature | Treaties, rival deals and rival sanctions | REQ-029 | P2 | open | 8 | Propose Treaty always succeeds and creates nothing |
| ISS-129 | feature | Coalition against the leader | REQ-047 | P2 | open | 8 |  |
| ISS-130 | feature | Event chains, including the Greenland arc | REQ-030 | P2 | open | 8 |  |
| ISS-131 | feature | Three acts and chapter titles | REQ-047 | P2 | open | 8 |  |
| ISS-132 | feature | Challenge ladder | REQ-046 | P2 | open | 7 |  |
| ISS-133 | feature | Keyboard play, focus handling, zone list, live region, patterns | REQ-015 | P1 | open | 8 | Use real buttons in every new component from round 1; clickable `div`s today |
| ISS-134 | feature | Undo last safe action | REQ-017 | P2 | open | 8 |  |
| ISS-135 | polish | Layered adaptive music and own themes | REQ-038 | P2 | open | 8 |  |
| ISS-136 | feature | Photo and clip mode | REQ-055 | P2 | open | 8 |  |
| ISS-137 | polish | Hidden minor powers outscore great powers on the leaderboard | REQ-010, REQ-019 | P2 | open | 3 | Canada about 295 and Norway 250 on average, not shown. `Dashboard.tsx:116` |
