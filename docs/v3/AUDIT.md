# Arctic Dominion v3: audit after round 5

The state of the game at commit `08fee9a`, after round 5. Requirements are in [PRD.md](PRD.md), issues in [ISSUES.md](ISSUES.md), results per round in [CHANGELOG.md](CHANGELOG.md).

> **Update, 24 December 2026.** Rounds 6 to 9 have been added. The code has not changed since this audit, so its findings stand. Two requirements are new and partial: REQ-058 (the Arctic as it is today) and REQ-059 (comedy that remembers), which makes 59: 39 verified, 9 done but not confirmed, 9 partial and 2 not started. The next audit follows the integration of round 6. "After v3" and "the last round" below were written when round 5 was the end.

> **Update, 25 December 2026, round 6 is integrated.** The table of requirements, the balance table and the list of open bugs below are brought up to date. The checks listed further down are those of round 5.

> **Update, 25 December 2026, round 6 is audited.** The playtest and this audit confirm nearly all of round 6. Build and lint pass, 1031 of 1031 tests pass, 160 matches were simulated again with results like those reported, and one more whole match with China was played at 1440x900. Fun reaches the target for the first time (8). Wanting one more turn does not yet (7.5), and visuals lost half a point to a board and a briefing that do not fit. Round 7 answers that first. With the new REQ-060 there are 60 requirements: 41 verified, 9 done but not confirmed, 8 partial, 2 not started.

> **Update, 25 December 2026, round 7 is under way.** Its unfinished files were joined and tried before going on: see "Round 7, taking stock" in the [CHANGELOG.md](CHANGELOG.md). REQ-017 and REQ-060 go from not started to partial, so of 60 requirements 41 are verified, 9 done but not confirmed and 10 partial. The committed game is still that of round 6.

> **Update, 25 December 2026, round 7 is integrated.** The table of requirements, the balance table and the list of open bugs below are brought up to date. Of 60 requirements 49 are verified, 9 done but not confirmed and 2 partial (REQ-006, the size of the first turn, and REQ-046, unlocks). The scores wait for the playtest.

> **Update, 25 December 2026, round 7 is audited.** The playtest and one more whole match confirm the finish line, the contracts, undo and the briefing. Build and lint pass, 1270 of 1270 tests pass. No bug that stops a match was found, but the guide does not let go of a player who ignores it, and three dialogs and sheets do not fit small phones. REQ-013 is partial again. Two requirements are new, REQ-061 (one line to win by) and REQ-062 (the odds on you), which makes 62: 48 verified, 9 done but not confirmed, 3 partial, 2 not started. Wanting one more turn stays at 7.5, so round 8 answers that first.

> **Update, 25 December 2026, round 8 is integrated.** The table of requirements, the balance table and the list of open bugs below are brought up to date. Of 62 requirements 50 are verified, 11 done but not confirmed and 1 partial (REQ-006, the size of the first turn). The scores wait for the playtest. The finding that matters most: a player who only presses the button of the new line wins nearly every match (ISS-308).

> **Update, 25 December 2026, round 8 is audited.** The playtest and one more whole match confirm the scenarios, the odds, the ultimatums, the late board and the phones. Build and lint pass, 1383 of 1383 tests pass, and 800 matches simulated again agree with the report. REQ-061 is partial again: the line can open the wrong offer and does not notice when the goal is met. Of 62 requirements 49 are verified, 11 done but not confirmed and 2 partial. Fun and playability lost half a point, because a button wins the match. Round 9, the last, answers that first.

> **Update, 26 December 2026, round 9 is integrated.** This was the last round. The final account is right below; the table of requirements, the balance and the list of open bugs further down are brought up to date. Of 62 requirements 53 are verified, 8 done but not confirmed and 1 partial (REQ-006).

## Final account, after round 9

**Met**
- All 28 requirements of the highest priority are built, and nothing half-built can be reached. One is partial: the weight of the first turn and frame rates (REQ-006).
- No known crash, lost save or wrong winner. 1473 tests, lint and build pass. The crash script survives 10 of 10. Fourteen saves from rounds 1 to 8 play to their end.
- One button no longer wins: following only the line wins 26% on Diplomat (65% after round 8, measured the same way) and 7% on Commander.
- A competent player wins 53 to 56% on Diplomat with every power, 57 to 78% on Observer and 26 to 45% on Commander. Every win rate is inside its band.
- Measured at last: the answer to an order, transitions, contrast, and the whole log against the map (ISS-326).
- At most three screens after a turn, two or fewer on 93%.

**Missed**
- Three scores stood at 7.5 of 10 after round 8 instead of 8: playability, fun, and wanting one more turn. Round 9 answers what the playtest gave as the reason, but it has not been scored.
- A first turn of 433 KB against the 300 of the plan (ISS-196).
- China by the line alone 8%, and four numbers just outside their band (ISS-329, ISS-330).
- The favourite of turn 16 is right in 53% of open matches, not 60 (ISS-312).

**Checked by nobody**
- The sound: music, voices and effects are only tested by code (ISS-152).
- Real phones and real touch, Safari and Firefox, a real screen reader, the share sheet of the system.
- Frame rates on real hardware (ISS-082). All timings here come from a machine without a graphics card.
- Real people: whether a newcomer gets through three turns alone, whether it is funny to somebody who did not write it, and whether the tone is fair to all four powers.
- The contrast of names painted on the map.

**For the owner to decide**
- When to merge this branch into `main`. Until then the play link serves the version from before v3.
- Whether real leaders may appear in shared pictures (ISS-120). Today they do not.
- Whether the credits and the README go on naming an AI model (ISS-215).

**First after v3:** watch five people play, with sound, on their own phones. Everything else on the list can wait for what that shows.

## In short (after round 5)

- **57 requirements: 39 verified, 9 done but not confirmed, 7 partial, 2 not started.** Of the 24 with the highest priority, 18 are verified, 4 done but not confirmed and 2 partial.
- **The goal of 8 out of 10 or more is met for four scores of six.** Fun (7.5) and wanting one more turn (7) fall short.
- **No known crash, lost save or wrong winner.** 30 issues are open, 11 of them of priority P1 and one P0, which waits for real hardware.
- **Players do not have it yet.** The play link still serves the version from before v3. This branch has not been merged into `main`.
- **No person outside the project has played it.** All play was scripted, in headless Chromium. Nobody has heard the sound.

## What was checked for this audit

| Check | Result |
|---|---|
| `npm run build` (strict TypeScript) | Passes |
| `npm test` | 799 of 799 pass |
| `npm run lint` | Failed on the playtester's new script, fixed (ISS-249), passes |
| Crash script, 10 runs of 3 turns | 10 of 10 survive |
| Five whole matches: USA and Russia at 1440x900, China at 390x844, EU at 844x390, Russia at 360x640 | All reach an ending, no page or console errors, no request to another site |
| `qa/` scripts `opening`, `turn`, `features`, `edges`, `ground`, `overlap`, `endings`, `round5-play`, `round5-keys`, `round5-hud` | All pass |
| `npm run sim`, all 12 rows on Diplomat, 200 matches each | Win rates and endings are those in CHANGELOG. No errors |
| Sizes, gzip with styles | Title 74 KB, first turn of a match 394 KB, everything 552 KB |
| The eight bugs of the last playtest | Seven confirmed in its pictures or in the code. The mark over a zone name is a matter of degree |

Not repeated: the levels Observer and Commander in the simulation, and turns at normal film speed.

## Requirement by requirement

**Verified** means seen working in a browser, or held by a test or simulation. **Done, unconfirmed** means built, with a criterion nobody has confirmed. **Partial** means in the game, with a criterion missing or missed.

Evidence: **A** run or read for this audit, **T** automated tests (all run for this audit), **P** the round 5 playtest, **E** seen in an earlier round and not looked at again.

| ID | Priority | Requirement | Status | Evidence and gaps |
|---|---|---|---|---|
| REQ-001 | P0 | One game state, one store | Verified | T, A: no second copy of the state left; matches with all four powers without errors |
| REQ-002 | P0 | App.tsx in pieces | Done, unconfirmed | A: `App.tsx` 120 lines, longest file in `src/app` 454. Nobody has gone through every old action one by one |
| REQ-003 | P0 | Seeded randomness | Verified | T, A: no `Math.random` in the rules; the simulation repeats exactly |
| REQ-004 | P0 | Event stream and history | Verified | T: 20 turns stay under 200 KB. Round 9: T `tests/proof`, twelve matches rebuilt from the log alone |
| REQ-005 | P0 | Tests and simulation | Verified | A: both run. Seven fixed bugs are not named in a test |
| REQ-006 | P0 | Fast load, smooth play | **Partial** | Title 75 KB of 150. Round 9: a first turn is 433 KB, against 300 (ISS-196). Frame rates never measured on real hardware (ISS-082) |
| REQ-007 | P0 | No blank screens | Verified | A: 10 of 10. P: the recovery screen caught a damaged save |
| REQ-008 | P0 | One modal at a time | Verified | P round 6: at most two screens on 89-100% of turns, never more than three (ISS-247) |
| REQ-009 | P0 | Every action answers back | Verified | P: works. Round 9, `round9-proof`: median 47 ms and 58 at worst at 1440x900, 27 and 40 at 390x844, against 200 (headless Chromium, no graphics card). |
| REQ-010 | P0 | A HUD that shows the game | Verified | Round 7: `round5-hud` at six sizes and `round7-fit`: the left column fits on busy turns |
| REQ-011 | P0 | Save and resume | Verified | A: `edges`, `features`; T |
| REQ-012 | P1 | Difficulty levels | Verified | P: New Game screen; T. Round 9: competent players win 57-78% on Observer, 53-56% on Diplomat, 26-45% on Commander |
| REQ-013 | P1 | Learn by doing | Verified | A: `opening`. Round 8: T `tests/goals/guide`; no card stays longer than two turns |
| REQ-014 | P0 | Plays well on a phone | Done, unconfirmed | A: whole matches at three phone sizes, by script. `round8-fit` measures every sheet and dialog, `round9-phone` the map under its buttons. No real phone, no real touch (ISS-152) |
| REQ-015 | P1 | Keyboard, screen reader, colour | Done, unconfirmed | A: `round5-keys` plays a turn. Round 9: contrast measured, 189 transitions and entrances, all within 150-300 ms, and 3962 lines of text of which one is below 4.5:1, the word "Arctic" in a thumbnail of the settings. No real screen reader |
| REQ-016 | P0 | Comfort and audio settings | Verified | A: `features`; T |
| REQ-017 | P2 | Undo a safe action | Verified | Round 7: T `tests/undo`; the save after taking back is the save from before in every whole match |
| REQ-018 | P0 | Action points | Verified | T, P |
| REQ-019 | P0 | Goals that end the game | Verified | T: every victory and defeat. Round 9: 37-54% of competent matches do not end on points |
| REQ-020 | P0 | Military operations that work | Verified | A: `ground` takes a zone from order to report; T |
| REQ-021 | P1 | See the odds first | Verified | T: shown odds against results; P |
| REQ-022 | P0 | Rivals play the same game | Verified | T. Round 9: 3.3 to 3.8 countermoves and 1.4 to 2.1 ultimatums a match, 0.2 to 0.55 attacks that come (ISS-330) |
| REQ-023 | P0 | A nuclear ladder that means something | Verified | A: no DEFCON 2 on turns 1-2 in 2,400 matches; `round5-play` steps back from one |
| REQ-024 | P1 | Rival intent and intelligence | Verified | A: shown moves come true 83-89% of the time in competent play, target 70% |
| REQ-025 | P1 | Crises with real clocks | Verified | A: `opening`, `features`; T |
| REQ-026 | P1 | Technology and reputation count | Verified | T, P: all effects count and are shown. Round 7: two pairs exclude each other, `tests/tech` |
| REQ-027 | P1 | Factions that play differently | Verified | P: all four orders seen. Round 9: wins 54, 56, 56 and 53%, all in the target on Diplomat |
| REQ-028 | P1 | Ice that shapes the map | Verified | Round 6: T `tests/ice`, `tests/map/ice`; frozen zones and open routes seen in whole matches |
| REQ-029 | P2 | Treaties, deals, sanctions as contracts | Verified | Round 7: T `tests/contracts`; treaties signed, renewed and listed in whole matches |
| REQ-030 | P2 | Event chains with memory | Verified | A: Greenland played to its end. Round 7: eight stories, T `tests/acts/stories` |
| REQ-031 | P0 | A living map | Verified | P, E. Round 6: marks keep clear of the names (ISS-245) |
| REQ-032 | P0 | Map changes you can watch | Verified | A: `turn`; E |
| REQ-033 | P0 | One map done well | Verified | A: no 3D package, no request leaves the game |
| REQ-034 | P1 | One visual language | Verified | E, P |
| REQ-035 | P1 | Leaders with expressions | Done, unconfirmed | E: faces and mouths. Nobody has heard the voices |
| REQ-036 | P1 | Juice in proportion | Verified | T, E. Round 9: the length of transitions is measured by `round9-proof` |
| REQ-037 | P1 | Sound for every moment | Done, unconfirmed | T: the right sound fires. Nobody has listened. Chromium only |
| REQ-038 | P2 | Adaptive music | Done, unconfirmed | T: layers follow act and tension. Nobody has listened |
| REQ-039 | P1 | Rivals with a face and a memory | Verified | A: acts per agenda in the simulation; T. "The quiet arsenal" shows only a little (ISS-199) |
| REQ-040 | P1 | The Arctic on air | Verified | A: `turn`; T, P |
| REQ-041 | P1 | Three goals and a race | Verified | Round 7: `round7-fit` finds no cut goal; the goal of the match can be reached and leads to the choice |
| REQ-042 | P1 | Turn summary and teaser | Verified | P round 6: the slip is the best change of the round. Round 7: the briefing shows all four powers without scrolling |
| REQ-043 | P1 | Career and achievements | Verified | A: `endings`, 33 achievements; T |
| REQ-044 | P1 | Match modifiers | Verified | A: 17 modifiers, `endings`; T |
| REQ-045 | P1 | Daily operation | Verified | A: the same match in two browser profiles; T. Round 8: a headline for each day |
| REQ-046 | P2 | Unlocks and ladder | Done, unconfirmed | Round 8: four scenarios played from the title to the stars, three looks for the map, T `tests/scenarios`, `tests/map/looks`. No music tracks (ISS-220) |
| REQ-047 | P2 | Three acts, contested ending | Verified | A: `round5-play` breaks a pact; cards of all three acts in the matches |
| REQ-048 | P0 | Staged turn resolution | Verified | T: 7.9 seconds in the middle, 9.1 at most; A: `turn` |
| REQ-049 | P1 | Title screen | Verified | A: `opening` |
| REQ-050 | P1 | Intro cinematic | Verified | A: `opening`; E |
| REQ-051 | P1 | Battle vignette | Verified | A: `ground`; P. Round 6: the stamp keeps clear of the numbers (ISS-246) |
| REQ-052 | P1 | Endings worth reaching | Verified | A: `endings`; T: all 18. A normal match shows few of them |
| REQ-053 | P1 | Recap and time-lapse | Verified | A: `endings`. Round 6: a vote is told once (ISS-244) |
| REQ-054 | P1 | Shareable result | Verified | A: picture and text. The system share sheet needs a real phone |
| REQ-055 | P2 | Photo and clip mode | Verified | A: saves a PNG and an MP4 |
| REQ-056 | P0 | Grand projects and contests | Verified | A: at a cap on 7-17% of turns, target under 20%. The playtest still sat at the economy cap for four turns |
| REQ-057 | P0 | Ground that changes hands without war | Verified | Round 9: the zone count stands still on 61, 66, 56 and 60% of turns, target 65% |
| REQ-058 | P0 | The Arctic as it is today | Verified | T `tests/world`, `tests/leaders/cast`, `tests/crises`; P round 6. Nobody outside the project has read it for tone |
| REQ-059 | P0 | Comedy that remembers | Verified | T `tests/gags`; P and A round 6: 13 to 16 jokes a match, none told twice. Round 7 rewrote the flattest |
| REQ-060 | P0 | A finish line | Verified | Round 7: whole matches with all four powers; no early win without a countdown. Round 8: peace can be won by whoever works on it (ISS-292, ISS-311) |
| REQ-061 | P0 | One line to win by | Verified | Round 9: `round9-desk` and `round8-spine` at five sizes, T `tests/spine`, `tests/countermoves`. Alone it wins 26% on Diplomat (China 8%, ISS-329) |
| REQ-062 | P1 | The odds on you | Done, unconfirmed | `round8-desk`, T `tests/odds`. The favourite of turn 16 is right in 53% of open matches, 60 cannot be had honestly (ISS-312) |

## Scores

Given by the playtest of each round, out of 10. One scripted tester, so read the direction rather than the decimals.

| | Baseline | R1 | R2 | R3 | R4 | R5 | R6 | R7 | R8 | Change | Target 8 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Playability | 3 | 6 | 7.5 | 8 | 8 | 8 | 8 | 8 | **7.5** | +4.5 | Missed |
| Depth | 5 | 6 | 6 | 7.5 | 8 | 8.5 | 8.5 | 8.5 | **8.5** | +3.5 | Met |
| Visuals | 5 | 6.5 | 7 | 7.5 | 8 | 8.5 | 8 | 8 | **8.5** | +3.5 | Met |
| Fun | 4 | 5 | 6 | 6.5 | 7 | 7.5 | 8 | 8 | **7.5** | +3.5 | Missed |
| Cinematic | 2 | 4 | 6.5 | 7 | 8.5 | 9 | 9 | 8 | **8.5** | +6.5 | Met |
| One more turn | not scored | 4 | 5 | 6 | 6.5 | 7 | 7.5 | 7.5 | **7.5** | +3.5 since R1 | Missed |

Balance on Diplomat, 200 matches a row, run again for this audit:

| | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Competent player wins | 47% | 60% | 44% | 36% | 35-60%, met |
| Passive player wins | 4% | 0% | 0% | 0% | Under 5%, met |
| Claims on two turns, then waits | 1% | 0% | 0% | 1% | Under 25%, met |
| Not decided on points | 7% | 18% | 33% | 9% | 15%, **missed for two** |
| Zone count unchanged from turn 8 | 68% | 67% | 73% | 78% | 65%, **missed for all** |

After round 6, 200 matches a row:

| | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Competent player wins | 51% | 60% | 42% | 40% | 35-60%, met |
| Passive player wins | 1% | 0% | 0% | 0% | Under 5%, met |
| Claims on two turns, then waits | 0% | 0% | 0% | 1% | Under 25%, met |
| Not decided on points | 23% | 31% | 31% | 42% | 15%, met |
| Zone count unchanged from turn 8 | 60% | 60% | 67% | 74% | 65%, **missed for two** |

After round 7, 200 matches a row:

| | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Competent player wins | 49% | 50% | 58% | 44% | 35-60%, met |
| Passive player wins | 0% | 0% | 0% | 0% | Under 5%, met |
| Claims on two turns, then waits | 0% | 0% | 0% | 0% | Under 25%, met |
| Not decided on points | 46% | 41% | 47% | 45% | 35-60%, met |
| Zone count unchanged from turn 8 | 54% | 62% | 59% | 62% | 65%, met |

After round 8, 200 matches a row:

| | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Competent player wins | 60% | 56% | 57% | 43% | 35-60%, met |
| Only follows the line from turn 7 (24 matches a row) | 71% | 92% | 88% | 100% | about two thirds at most, **missed** |
| Passive player wins | 1% | 0% | 0% | 0% | Under 5%, met |
| Claims on two turns, then waits | 0% | 0% | 0% | 0% | Under 25%, met |
| Not decided on points | 35% | 35% | 51% | 43% | 35-60%, met |
| Zone count unchanged from turn 8 | 55% | 61% | 58% | 64% | 65%, met |

After round 9, 200 matches a row:

| | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Competent player wins | 54% | 56% | 56% | 53% | 35-60%, met |
| Only follows the line from turn 7 (100 matches a row) | 34% | 22% | 8% | 40% | 15-45%, met together (26%), **missed for China** |
| Repeats the order of the goal by hand (100 a row) | 24% | 45% | 44% | 50% | 70% at most, met |
| Passive player wins | 1% | 0% | 0% | 0% | Under 5%, met |
| Claims on two turns, then waits | 0% | 0% | 0% | 0% | Under 25%, met |
| Not decided on points | 37% | 41% | 54% | 45% | 35-60%, met |
| Zone count unchanged from turn 8 | 61% | 66% | 56% | 60% | 65%, **missed for Russia by one** |

In baseline a USA or Russia that claimed on two turns and then waited won every match.

## Known bugs still open

After the integration of round 9. No bug that stops a match is known, and none that hides a button. All rows, with places and pictures, are in [ISSUES.md](ISSUES.md).

- Balance: whoever only follows the line hardly wins as China or on Commander (ISS-329), four numbers sit just outside their band (ISS-330), and a countermove is nearly always worth answering (ISS-331).
- Small remains on phones and laptops (ISS-332).
- The first turn of a match is 433 KB, far from the 300 of the plan (ISS-196).

## Not verified

- **Sound:** music, voices and effects have only been tested by code (ISS-152).
- **Devices:** Safari, Firefox, real phones and touch, a real screen reader, the system share sheet.
- **Speed:** frame rates on real hardware (ISS-082). The last measurement, in round 1, saw 12-16 frames per second while the camera moved on a slowed processor. The target there is 30.
- **People:** whether a new player gets through three turns without help, and whether it is fun.

## Next up

Round 7 built the finish line (REQ-060), treaties as contracts, the choice between two technologies, undo, and a board and a briefing that fit. Round 8 built "Something at stake every turn": one line to win by, odds that move, ultimatums, scenarios and map styles. Round 9 built "It takes two to win": one order a turn, countermoves, dearer repetition, a new balance and the missing measurements. What comes first now is in the final account above.

The list below was written after round 5 and ranks by what a player gains for the work: 1, 2, 3, 5, 7 and 8 were built in round 6, and 6 in part.

1. **Let economy pay for an answer to a vote**, or change it into influence at a shown rate, and correct the text (ISS-241, ISS-240). It gives the unused money a purpose and makes the defence a real choice. Simulate again afterwards.
2. **Give the goals their full height** and the reward card its place (ISS-238, ISS-239), with the double sentence and the race (ISS-242, ISS-243). Small, and it is what pulls a player into the next turn.
3. **Join result, achievement and leader into one window** (ISS-247).
4. **Watch five people play**, with sound, on their own phones and in Safari and Firefox (ISS-152, ISS-082). Best done before anything larger is built.
5. **More ways to end a match**, and a first turn for Military Supremacy (ISS-217, ISS-237).
6. **Move the map late on** (ISS-216), then the outer levels (ISS-198). Changing campaign numbers did not do it, so it needs a rule.
7. **Ice that opens routes and gates movement** (REQ-028). The largest idea left, and the one that is most about the Arctic.
8. The small drawing faults (ISS-236, ISS-244, ISS-245, ISS-246).
9. Treaties as contracts (REQ-029), scenarios and other unlocks (ISS-220), exclusive upgrades (ISS-234), two more stories (ISS-235), undo (REQ-017).
10. A smaller first turn (ISS-196) and the next major version of `vitest` (ISS-174).

**For the owner to decide**
- When to merge this branch, so that the play link gets v3.
- Whether real leaders may appear in shared pictures (ISS-120). Today they do not.
- Whether the credits and the README go on naming an AI model (ISS-215).
- Whether the 3D view should stay away. It can be taken back from commit `74d09f7`.
