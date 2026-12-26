# Arctic Dominion v3: final audit

The state of the game after round 11, the last. Checked again on 26 December 2026, after the playtest of round 11. Nothing in the game changed in this step. Requirements are in [PRD.md](PRD.md), issues in [ISSUES.md](ISSUES.md), results per round in [CHANGELOG.md](CHANGELOG.md). Earlier versions of this audit are in the history of this file.

## In short

- **69 requirements: 57 verified, 9 done but not confirmed, 3 partial, none not started.** Partial are REQ-006 (size of the first turn), REQ-061 (the line wins too often for one power) and REQ-069 (landmarks do not always take the money). Of the 34 with the highest priority 29 are verified, 3 done but not confirmed and 2 partial.
- **Fun and "one more turn" missed their target.** Both got 7.5 in the last playtest, and 8 was asked for. The other four are at 8 or 9.
- **Two faults matter most now.** The same crisis comes back word for word in 35 to 48% of matches (ISS-389), and the EU wins 89% of matches with the first goal it is offered and one button (ISS-390).
- **All six wishes of the owner are built.** One cannot be confirmed here: whether the owner's phone draws whole pictures (ISS-345). Settings, Pictures now has the switch that finds out.
- **Money has a use again, for whoever holds ground.** A competent player is at a cap on 4 to 12% of turns, not up to 28. A player with two zones still sits on a full treasury (ISS-338).
- **No known crash, lost save or wrong winner.** 31 issues are open: 1 P0 that waits for real hardware, 6 P1 (three wait for a decision, a device or the owner, three are work: ISS-344, 389, 390) and 24 P2. 11 more are done and not confirmed.
- **Players have rounds 1 to 8.** Rounds 9 to 11 are on this branch only, and no pull request is open.
- **No playtest with people has been held**, and nobody has checked the sound by ear. All play was scripted, in headless Chromium.

## What was checked for this audit

| Check | Result |
|---|---|
| `npm run build` (strict TypeScript) and `npm run lint` | Pass |
| `npm test` | 1828 of 1828 pass |
| `npm run sim`, Diplomat, 200 matches a row for passive and competent players and for the line | The same numbers as in the integration. Every row inside its band but two, each by one point. No errors |
| New: how often a crisis comes back, 1,600 matches | At least once in 35 to 48% of matches |
| New: the line alone, split by the goal that was chosen, 1,200 matches | EU 89% with its first goal, 24 and 21% with the others |
| A whole match with the EU at 412x915 (`round11-match`) | No page error, at most two windows on 95% of turns. Fourth place, 200 influence and 286 to 300 economy unspent from turn 8 on |
| Walkthrough by touch, keys, skip, replay, undo and top bar (`round11-guide`) | Nothing wrong |
| Words a new player reads (`round10-words`, USA) | 149 before the first order, 314 until turn 4, 36 at most in a window |
| Crash script | 10 of 10 |

From the integration and the playtest of round 11, not repeated here:

| Check | Result |
|---|---|
| Playtest: two whole matches by script and one with the EU at 390x844, all panels, all 26 zone cards | No page or console error |
| `npm run sim` for Observer and Commander, 100 matches a row | See Balance |
| Whole matches with landmarks at 412x915, 1440x900, 844x390 and 360x640 (`round11-match`) | No page error, at most three windows after a turn |
| Three whole matches by a player that knows only the prompt (`round10-door`) | Each reaches an ending, no press goes elsewhere |
| Every zone at four sizes, every panel at four, pictures wiped by force | Pass |
| Eighteen saves from rounds 1 to 10 | All load and play to the end |
| The four scenarios, from the title to the stars, at 1440x900 and 360x640 | Pass |
| States seldom met: broken treaty, Plan B, own goal under a countdown, a clock pushed back, landmarks won and lost | Loaded and looked at, as intended |

Not repeated: the scripts of rounds 1 to 9 except the crash script, the saves and the scenarios.

## Requirement by requirement

**Verified** means seen working in a browser, or held by a test or simulation. **Done, unconfirmed** means built, with a criterion nobody has confirmed. **Partial** means in the game, with a criterion missing or missed.

Evidence: **T** automated tests (all run for this audit), **P** a playtest, **S** the simulation of round 11 (Diplomat run again for this audit). **A** means run or read by an audit, and **E** seen in a round and not looked at again. Where a row names no round, A, P and E go back to round 5 or before.

| ID | Priority | Requirement | Status | Evidence and gaps |
|---|---|---|---|---|
| REQ-001 | P0 | One game state, one store | Verified | T, A: no second copy of the state left; matches with all four powers without errors |
| REQ-002 | P0 | App.tsx in pieces | Done, unconfirmed | A: `App.tsx` 126 lines, longest file in `src/app` 557. Nobody has gone through every old action one by one |
| REQ-003 | P0 | Seeded randomness | Verified | T, A: no `Math.random` in the rules; the simulation repeats exactly |
| REQ-004 | P0 | Event stream and history | Verified | T: 20 turns stay under 200 KB. Round 9: T `tests/proof`, twelve matches rebuilt from the log alone |
| REQ-005 | P0 | Tests and simulation | Verified | A: all tests run, 4,800 matches simulated in round 11. Seven fixed bugs are not named in a test |
| REQ-006 | P0 | Fast load, smooth play | **Partial** | Title 76 KB of 150. A first turn is 448 KB, against 300 (ISS-196); round 11 kept to its own limit of 450. Frame rates never measured on real hardware (ISS-082) |
| REQ-007 | P0 | No blank screens | Verified | A: 10 of 10, again in round 11. P: the recovery screen caught a damaged save |
| REQ-008 | P0 | One modal at a time | Verified | T `tests/app/screens`: 1,440 turns with scenes on, at most two screens on 89%, never more than three |
| REQ-009 | P0 | Every action answers back | Verified | P: `round9-proof`, 60 presses, 65 ms at worst, against 200 (headless Chromium, no graphics card). Its phone pass broke off after 8 of 12 kinds of order (ISS-343) |
| REQ-010 | P0 | A HUD that shows the game | Verified | Round 7: `round5-hud` at six sizes and `round7-fit`: the left column fits on busy turns |
| REQ-011 | P0 | Save and resume | Verified | T; round 11: `round9-saves`, and a reload after a quiet turn no longer opens the whole briefing (`round11-match`) |
| REQ-012 | P1 | Difficulty levels | Verified | S: 50 to 59% wins on Diplomat, 55 to 82% on Observer, 23 to 39% on Commander. P: New Game screen; T |
| REQ-013 | P1 | Learn by doing | Verified | Replaced by the walkthrough, REQ-065. T `tests/goals/guide` |
| REQ-014 | P0 | Plays well on a phone | Done, unconfirmed | Round 11: whole matches at 360x640, 412x915 and 844x390 by script, layout of every panel at four upright sizes. No real phone, no real touch (ISS-152) |
| REQ-015 | P1 | Keyboard, screen reader, colour | Done, unconfirmed | A: `round5-keys` plays a turn. Round 9: contrast measured, 189 transitions and entrances, all within 150-300 ms, and 3962 lines of text of which one is below 4.5:1, the word "Arctic" in a thumbnail of the settings. No real screen reader |
| REQ-016 | P0 | Comfort and audio settings | Verified | A: `features`; T |
| REQ-017 | P2 | Undo a safe action | Verified | Round 7: T `tests/undo`; the save after taking back is the save from before in every whole match |
| REQ-018 | P0 | Action points | Verified | T, P |
| REQ-019 | P0 | Goals that end the game | Verified | T: every victory and defeat. S: 36 to 51% of competent matches on Diplomat do not end on points |
| REQ-020 | P0 | Military operations that work | Verified | A: `ground` takes a zone from order to report; T |
| REQ-021 | P1 | See the odds first | Verified | T: shown odds against results; P |
| REQ-022 | P0 | Rivals play the same game | Verified | T. S: 3.4 to 3.9 countermoves a match and 0.2 to 0.43 attacks that come (ISS-330). Rivals build 5 landmarks a match between them |
| REQ-023 | P0 | A nuclear ladder that means something | Verified | A: no DEFCON 2 on turns 1-2 in 2,400 matches; `round5-play` steps back from one |
| REQ-024 | P1 | Rival intent and intelligence | Verified | A: shown moves come true 87-93% of the time in competent play, target 70% |
| REQ-025 | P1 | Crises with real clocks | Verified | A: `opening`, `features`; T. The same crisis comes back in 35 to 48% of matches (ISS-389), and 73% of answers cannot fail (ISS-398) |
| REQ-026 | P1 | Technology and reputation count | Verified | T, P: all effects count and are shown. Round 7: two pairs exclude each other, `tests/tech` |
| REQ-027 | P1 | Factions that play differently | Verified | P: all four orders seen. S: wins 57, 59, 52 and 50%, all in the target on Diplomat |
| REQ-028 | P1 | Ice that shapes the map | Verified | Round 6: T `tests/ice`, `tests/map/ice`; frozen zones and open routes seen in whole matches |
| REQ-029 | P2 | Treaties, deals, sanctions as contracts | Verified | Round 7: T `tests/contracts`; treaties signed, renewed and listed in whole matches |
| REQ-030 | P2 | Event chains with memory | Verified | A: Greenland played to its end. Round 7: eight stories, T `tests/acts/stories` |
| REQ-031 | P0 | A living map | Verified | P, E. Round 11: on small hexagons at most one sign for each zone, no letters under 9 px (ISS-378) |
| REQ-032 | P0 | Map changes you can watch | Verified | A: `turn`; E |
| REQ-033 | P0 | One map done well | Verified | A: no 3D package, no request leaves the game |
| REQ-034 | P1 | One visual language | Verified | E, P |
| REQ-035 | P1 | Leaders with expressions | Done, unconfirmed | E: faces and mouths. Nobody has heard the voices |
| REQ-036 | P1 | Juice in proportion | Verified | T, E. Round 9: the length of transitions is measured by `round9-proof` |
| REQ-037 | P1 | Sound for every moment | Done, unconfirmed | T: the right sound fires. Nobody has listened. Chromium only |
| REQ-038 | P2 | Adaptive music | Done, unconfirmed | T: layers follow act and tension. Nobody has listened |
| REQ-039 | P1 | Rivals with a face and a memory | Verified | A: acts per agenda in the simulation; T. "The quiet arsenal" shows only a little (ISS-199) |
| REQ-040 | P1 | The Arctic on air | Verified | A: `turn`; T, P |
| REQ-041 | P1 | Three goals and a race | Verified | P round 11: the last night says what is at stake, but only names the neighbours in the table (ISS-392). Round 7: `round7-fit` finds no cut goal; the goal of the match can be reached and leads to the choice |
| REQ-042 | P1 | Turn summary and teaser | Verified | P round 6: the slip is the best change of the round. Round 7: the briefing shows all four powers without scrolling |
| REQ-043 | P1 | Career and achievements | Verified | A: `endings`; T. 38 achievements, counted in the code |
| REQ-044 | P1 | Match modifiers | Verified | A: `endings`; T. 20 modifiers, counted in the code |
| REQ-045 | P1 | Daily operation | Verified | A: the same match in two browser profiles; T. Round 8: a headline for each day |
| REQ-046 | P2 | Unlocks and ladder | Done, unconfirmed | Round 8: four scenarios played from the title to the stars, three looks for the map, T `tests/scenarios`, `tests/map/looks`. No music tracks (ISS-220) |
| REQ-047 | P2 | Three acts, contested ending | Verified | A: `round5-play` breaks a pact; cards of all three acts in the matches |
| REQ-048 | P0 | Staged turn resolution | Verified | T: 7.9 seconds in the middle, 9.1 at most; A: `turn` |
| REQ-049 | P1 | Title screen | Verified | A: `opening` |
| REQ-050 | P1 | Intro cinematic | Verified | A: `opening`; E |
| REQ-051 | P1 | Battle vignette | Verified | A: `ground`; P. Round 6: the stamp keeps clear of the numbers (ISS-246) |
| REQ-052 | P1 | Endings worth reaching | Verified | A: `endings`; T: all 18. A normal match shows few of them |
| REQ-053 | P1 | Recap and time-lapse | Verified | A: `endings`. Round 6: a vote is told once (ISS-244). The film does not show landmarks (ISS-387) |
| REQ-054 | P1 | Shareable result | Verified | A: picture and text. The system share sheet needs a real phone |
| REQ-055 | P2 | Photo and clip mode | Verified | A: saves a PNG and an MP4 |
| REQ-056 | P0 | Grand projects and contests | Verified | P, T: projects and contests work and are raced for. S: a competent player is at a cap on 12, 4, 10 and 8% of turns, target under 20 (ISS-338) |
| REQ-057 | P0 | Ground that changes hands without war | Verified | S: the zone count stands still on 62, 66, 59 and 64% of turns, target 65% (Russia a point over, ISS-330) |
| REQ-058 | P0 | The Arctic as it is today | Verified | T `tests/world`, `tests/leaders/cast`, `tests/crises`; P round 6. Nobody outside the project has read it for tone |
| REQ-059 | P0 | Comedy that remembers | Verified | T `tests/gags`; P round 10: the humour survived the cut to half the words. P round 11: mostly good, three flat ones left (ISS-400). A joke told twice in one match is the weak spot (ISS-389) |
| REQ-060 | P0 | A finish line | Verified | P round 9: countdown, sessions and ambitions in whole matches. Round 11: the clock that was pushed back says by whom, seen in the browser (ISS-339) |
| REQ-061 | P0 | One line to win by | **Partial** | `round10-goal` at three sizes, T `tests/spine`. The goal that can be won first is on top (ISS-369), a lost one is called lost (ISS-335). S: the line alone wins 42, 32, 14 and 44%, but with the goal on top of the choice 35, 40, 12 and **89%**; the band is 15 to 45 (ISS-390, ISS-329). An order that is only opened comes back every other evening (ISS-344) |
| REQ-062 | P1 | The odds on you | Done, unconfirmed | `round8-desk`, T `tests/odds`. The favourite of turn 16 is right in 53% of open matches, 60 cannot be had honestly (ISS-312) |
| REQ-063 | P0 | Whole pictures on every phone | Done, unconfirmed | P round 11: Safe, Fast and Automatic work in the middle of a match. T `tests/pictures`, `round10-pictures check`: every canvas is whole again after it was wiped by force. The holes were only ever seen on the owner's phone (ISS-345) |
| REQ-064 | P0 | Let Claude play | Verified | T `tests/coplay` ties each name in the prompt to its control. `round10-door` knows nothing else and plays whole matches with three powers. The real extension has not been tried (ISS-362) |
| REQ-065 | P0 | Show me | Verified | A, P round 11: `round11-guide` at six sizes, by touch, mouse and keys: the card covers neither the chosen zone nor what is needed next |
| REQ-066 | P0 | Cut scenes | Verified | `round10-scenes`: ten kinds, 3 to 8 seconds, never two together. Nobody has listened to them |
| REQ-067 | P0 | Show, do not tell | Verified | A, P round 11: `round10-words` at 412x915: 145 to 149 new words before the first order, 298 to 315 until turn 4. The end screen is still a wall of text (ISS-399) |
| REQ-068 | P0 | Tap a hex, fly there | Verified | `round10-place`: every zone at four sizes, by touch and by key |
| REQ-069 | P1 | Landmarks | **Partial** | T `tests/landmarks`, `round11-match`, S; P: card, scene, picture and points work, Russia built four and the USA three. Missed: "it can always be done again". One stands in a zone, so whoever holds few cannot spend (ISS-338). The film of the match leaves them out (ISS-387) |

## Scores

Given by the playtest of each round, out of 10. One scripted tester, so read the direction rather than the decimals.

| | Baseline | R1 | R2 | R3 | R4 | R5 | R6 | R7 | R8 | R9 | R10 | R11 | Change | Target 8 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Playability | 3 | 6 | 7.5 | 8 | 8 | 8 | 8 | 8 | 7.5 | 7.5 | 8 | **8** | +5 | Met |
| Depth | 5 | 6 | 6 | 7.5 | 8 | 8.5 | 8.5 | 8.5 | 8.5 | 9 | 9 | **9** | +4 | Met |
| Visuals | 5 | 6.5 | 7 | 7.5 | 8 | 8.5 | 8 | 8 | 8.5 | 8.5 | 8.5 | **9** | +4 | Met |
| Fun | 4 | 5 | 6 | 6.5 | 7 | 7.5 | 8 | 8 | 7.5 | 7.5 | 7.5 | **7.5** | +3.5 | Missed |
| Cinematic | 2 | 4 | 6.5 | 7 | 8.5 | 9 | 9 | 8 | 8.5 | 8.5 | 9 | **9** | +7 | Met |
| One more turn | not scored | 4 | 5 | 6 | 6.5 | 7 | 7.5 | 7.5 | 7.5 | 7.5 | 7 | **7.5** | +3.5 since R1 | Missed |

Fun has stood still since round 8 and "one more turn" has gone back to where round 9 had it. What the playtest names: crises that repeat (ISS-389), answers that cannot fail (ISS-398), and evenings on which points move by 0 to 4 for a player who does little (ISS-391). The one change it would make first: no crisis twice in a match, and a follow-up that remembers the first answer. What it liked best: claiming a zone with the flight and the flag, landmarks as a joke that costs money, and "1 turn: The USA wins when you do".

## Balance

Competent player on Diplomat, 200 matches a row, in the order USA, Russia, China, EU. Round 10 changed no rule of an ordinary match.

| | R5 | R6 | R7 | R8 | R9 | R11 | Target |
|---|---|---|---|---|---|---|---|
| Wins, % | 47, 60, 44, 36 | 51, 60, 42, 40 | 49, 50, 58, 44 | 60, 56, 57, 43 | 54, 56, 56, 53 | 57, 59, 52, 50 | 35-60, met |
| Not decided on points, % | 7, 18, 33, 9 | 23, 31, 31, 42 | 46, 41, 47, 45 | 35, 35, 51, 43 | 37, 41, 54, 45 | 37, 38, 51, 36 | 35-60, met |
| Zone count unchanged from turn 8, % | 68, 67, 73, 78 | 60, 60, 67, 74 | 54, 62, 59, 62 | 55, 61, 58, 64 | 61, 66, 56, 60 | 62, **66**, 59, 64 | 65 at most, missed by a point |
| Turns at a cap, % | 17 at most | - | - | 5, 7, 13, 12 | **28**, 6, 12, 10 | 12, 4, 10, 8 | under 20, met |
| Turns from 8 on that move 5 points or more, % | - | - | - | - | 79, 75, 81, 81 | 82, 75, 84, 80 | - |
| Landmarks built by the player / by rivals | - | - | - | - | - | 2.2 / 5.3, 1.2 / 5.3, 1.1 / 5.6, 1.7 / 4.9 | - |

Other players and levels after round 11 (Observer and Commander: 100 matches a row):

| Wins, % | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Diplomat, only follows the line from turn 7 | 42 | 32 | **14** | 44 | 15-45, missed by a point for China |
| Diplomat, passive | 1 | 0 | 0 | 0 | Under 5, met |
| Observer, competent | 82 | 77 | 77 | 55 | - |
| Observer, the line | 47 | 45 | 31 | 55 | - |
| Commander, competent | 33 | 39 | 32 | 23 | - |
| Commander, the line | 6 | 10 | 3 | 20 | - |

**By goal.** The row of the line above takes the first, second and third goal on offer in turn. Split up (100 matches each, competent play until turn 7, then only the button of the line):

| Wins, % | USA | Russia | China | EU |
|---|---|---|---|---|
| First goal, the one a new player is shown | 35 | 40 | **12** | **89** |
| Second | 41 | 33 | 20 | 24 |
| Third | 38 | 36 | **3** | 21 |

For the EU the first goal is always Grand Alliance. The average of 44% hid this until now.

- On Observer a competent China is at a cap on 30% of turns, nearly all of them before landmarks open on turn 4.
- Not simulated again: who repeats the order of a goal by hand, and who claims on two turns and then waits. Both were inside their limits after round 9.
- At baseline a USA or Russia that claimed on two turns and then waited won every match.

## Known bugs still open

No bug that stops a match is known. All rows, with places and pictures, are in [ISSUES.md](ISSUES.md).

- **On the owner's phone:** rectangles missing from pictures (ISS-345). A repair is built, its cause is still a theory.
- **Most worth mending:** a crisis that comes back word for word (ISS-389), the EU by one button (ISS-390), an order that is asked for again because it was opened and not finished (ISS-344), and a full treasury with nowhere to go for whoever holds few zones (ISS-338).
- **From the last playtest, small:** no word when a match stands still (ISS-391), a last night that compares only with neighbours (ISS-392), numbers without words (ISS-393), a goal row that does not fly there (ISS-394), tiny landmarks and a cut message on phones (ISS-395, 396), three strips over a phone map (ISS-397), a long end screen (ISS-399).
- **Balance:** China and Commander by the line alone (ISS-329), three numbers next to their band and China on Observer (ISS-330), a countermove that is nearly always worth answering (ISS-331), influence in the purse that counts for points, so that spending it costs points (ISS-384).
- **Small:** the film of the match without landmarks (ISS-387), a briefing with a crisis that scrolls on a short phone (ISS-388), a secret agenda that shows little (ISS-199).
- **Technical:** a first turn of 448 KB against the 300 of the plan (ISS-196), the longest frames on a phone (ISS-363), a proof script that can break off (ISS-343), `vitest` warnings (ISS-174).

## Not verified

- **Sound:** music, voices and effects have only been tested by code (ISS-152).
- **Devices:** Safari, Firefox, real phones and touch, a real screen reader, the system share sheet.
- **Speed:** frame rates on real hardware (ISS-082). The last measurement, in round 1, saw 12-16 frames per second while the camera moved on a slowed processor. The target there is 30.
- **People:** whether a new player gets through three turns without help, whether it is funny to somebody who did not write it, and whether the tone is fair to all four powers.
- **The contrast of names painted on the map.**

## Next up

Ranked by what a player gains for the work.

1. **Look at the phone.** Title, map and a battle, and Settings, Pictures: Automatic, Safe, Fast. Which of the three has holes tells the cause (ISS-345).
2. **Merge rounds 9 to 11 into `main`.** Players have the version before a goal could no longer be missed.
3. **Watch five people play**, with sound, on their own phones and in Safari and Firefox (ISS-152, ISS-082). Best done before anything larger is built.
4. **Try the prompt with the real browser extension** (ISS-362).
5. **No crisis twice in a match**, and a second call that remembers the first answer (ISS-389). The cheapest step towards an 8 for fun, and what the playtest asks for first. More answers that can fail belong to it (ISS-398).
6. **The EU by one button** (ISS-390). Give Grand Alliance more resistance, and let the simulation print one row for each goal, so that an average cannot hide it again.
7. **Evenings that stand still:** say so and name the way out (ISS-391), do not ask again for what was only opened (ISS-344), and give a small realm something to spend on (ISS-338).
8. **An hour of small things on phones:** ISS-392 to ISS-397, and a shorter end screen (ISS-399).
9. **Decide what influence is for** (ISS-384). Points for a full purse reward sitting still. Every number of the balance would have to be set again.
10. China and Commander by the line alone (ISS-329), and the numbers next to their band (ISS-330).
11. Landmarks in the film of the match (ISS-387), a smaller first turn (ISS-196), music tracks as unlocks (ISS-124), the next major version of `vitest` (ISS-174).

**For the owner to decide**
- When rounds 9 to 11 go live.
- Whether real leaders may appear in shared pictures (ISS-120). Today they do not.
- Whether the credits and the README go on naming an AI model (ISS-215).
