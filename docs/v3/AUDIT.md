# Arctic Dominion v3: final audit

The state of the game after round 9, the last, at commit `70630ec`. Written on 26 December 2026. Requirements are in [PRD.md](PRD.md), issues in [ISSUES.md](ISSUES.md), results per round in [CHANGELOG.md](CHANGELOG.md). Earlier versions of this audit are in the history of this file.

> **Since this audit:** round 10 has built the six wishes of the owner (REQ-063 to REQ-068), and round 11, the last, is planned. The tables below describe the game after round 9 and are brought up to date at the end of round 11. What has changed so far:
> - The choice of a goal can no longer be missed (ISS-333, ISS-334), the first point of "Next up".
> - Reading before the first order went from 359 words to 148 as the USA, and until turn 4 from 998 to 323.
> - Pictures on a real phone are known to be broken (ISS-345). The repair is built and nobody has confirmed it.
> - Scores of the playtest of round 10: playability 8, depth 9, visuals 8.5, fun 7.5, one more turn 7, cinematic 9. What holds back the two that fall short is a middle game in which money buys nothing (ISS-376).

## In short

- **62 requirements: 51 verified, 8 done but not confirmed, 3 partial, none not started.** Of the 28 with the highest priority 23 are verified, 2 done but not confirmed and 3 partial.
- **Three scores of six reach the target of 8:** depth 9, visuals 8.5, cinematic feel 8.5. Playability, fun and wanting one more turn stay at 7.5. The playtester expects 8 for the first two once ISS-333 and ISS-334 are repaired.
- **The round's best idea can be missed.** Rivals now work against a declared goal, but on an upright phone a player may never be told to declare one, and without a goal none of it happens.
- **No known crash, lost save or wrong winner.** 25 issues are open: 2 P0 (one waits for real hardware, one is what is left of the line to win by), 5 P1, 18 P2.
- **Players have rounds 1 to 8, not round 9.** Pull requests 22 and 23 were merged into `main` on 25 December, and the play link serves exactly that build. Earlier documents said v3 was not merged; that was out of date. Round 9 is on this branch only, and no pull request is open.
- **No playtest with people has been held**, and nobody has checked the sound by ear. All play was scripted, in headless Chromium.

## What was checked for this audit

| Check | Result |
|---|---|
| `npm run build` (strict TypeScript) and `npm run lint` | Pass |
| `npm test` | 1473 of 1473 pass, in under ten minutes |
| Two whole matches: China at 390x844 with the line alone, USA at 1440x900 with a declared goal | Both reach an ending, no page or console errors, reload in the middle works |
| `npm run sim`, Diplomat, 100 matches a row for passive, claiming and competent players and for the line | Wins as reported. New: the USA at a cap on 28% of turns |
| The same simulation with the rules of round 8, competent player | The USA at a cap on 5% of turns, so round 9 brought it (ISS-338) |
| The bugs of the last playtest | ISS-333, 334, 335 and 342 seen again in the browser; 336, 337 and 338 confirmed in the code or the simulation; 339, 340, 341 and 343 taken from the playtest |
| The play link | Its main script is identical to a build of commit `13a9161`, the last one merged |

Not repeated: Observer and Commander in the simulation, the crash script, old saves, scenarios, and the other browser scripts. Those rest on the integration and the playtest of round 9.

## Requirement by requirement

**Verified** means seen working in a browser, or held by a test or simulation. **Done, unconfirmed** means built, with a criterion nobody has confirmed. **Partial** means in the game, with a criterion missing or missed.

Evidence: **T** automated tests (all run for this audit), **P** a playtest. **A** means run or read by an audit, and **E** seen in a round and not looked at again. Where a row names no round, A, P and E go back to round 5 or before.

| ID | Priority | Requirement | Status | Evidence and gaps |
|---|---|---|---|---|
| REQ-001 | P0 | One game state, one store | Verified | T, A: no second copy of the state left; matches with all four powers without errors |
| REQ-002 | P0 | App.tsx in pieces | Done, unconfirmed | A: `App.tsx` 120 lines, longest file in `src/app` 454. Nobody has gone through every old action one by one |
| REQ-003 | P0 | Seeded randomness | Verified | T, A: no `Math.random` in the rules; the simulation repeats exactly |
| REQ-004 | P0 | Event stream and history | Verified | T: 20 turns stay under 200 KB. Round 9: T `tests/proof`, twelve matches rebuilt from the log alone |
| REQ-005 | P0 | Tests and simulation | Verified | A: all tests run, 1600 matches simulated. Seven fixed bugs are not named in a test |
| REQ-006 | P0 | Fast load, smooth play | **Partial** | Title 75 KB of 150. Round 9: a first turn is 433 KB, against 300 (ISS-196). Frame rates never measured on real hardware (ISS-082) |
| REQ-007 | P0 | No blank screens | Verified | A: 10 of 10. P: the recovery screen caught a damaged save |
| REQ-008 | P0 | One modal at a time | Verified | P round 6: at most two screens on 89-100% of turns, never more than three (ISS-247) |
| REQ-009 | P0 | Every action answers back | Verified | P: `round9-proof`, 60 presses, 65 ms at worst, against 200 (headless Chromium, no graphics card). Its phone pass broke off after 8 of 12 kinds of order (ISS-343) |
| REQ-010 | P0 | A HUD that shows the game | Verified | Round 7: `round5-hud` at six sizes and `round7-fit`: the left column fits on busy turns |
| REQ-011 | P0 | Save and resume | Verified | A: `edges`, `features`; T |
| REQ-012 | P1 | Difficulty levels | Verified | P: New Game screen; T. A: 48-58% wins on Diplomat. Integration of round 9: 57-78% on Observer, 26-45% on Commander |
| REQ-013 | P1 | Learn by doing | Verified | A: `opening`. Round 8: T `tests/goals/guide`; no card stays longer than two turns |
| REQ-014 | P0 | Plays well on a phone | Done, unconfirmed | A: a whole match at 390x844, by script. P: the phone repairs of round 9 hold. No real phone, no real touch (ISS-152). The choice of a goal is easily missed there (ISS-333) |
| REQ-015 | P1 | Keyboard, screen reader, colour | Done, unconfirmed | A: `round5-keys` plays a turn. Round 9: contrast measured, 189 transitions and entrances, all within 150-300 ms, and 3962 lines of text of which one is below 4.5:1, the word "Arctic" in a thumbnail of the settings. No real screen reader |
| REQ-016 | P0 | Comfort and audio settings | Verified | A: `features`; T |
| REQ-017 | P2 | Undo a safe action | Verified | Round 7: T `tests/undo`; the save after taking back is the save from before in every whole match |
| REQ-018 | P0 | Action points | Verified | T, P |
| REQ-019 | P0 | Goals that end the game | Verified | T: every victory and defeat. Round 9: 37-54% of competent matches do not end on points |
| REQ-020 | P0 | Military operations that work | Verified | A: `ground` takes a zone from order to report; T |
| REQ-021 | P1 | See the odds first | Verified | T: shown odds against results; P |
| REQ-022 | P0 | Rivals play the same game | Verified | T. Round 9: 3.3 to 3.8 countermoves and 1.4 to 2.1 ultimatums a match, 0.2 to 0.55 attacks that come (ISS-330) |
| REQ-023 | P0 | A nuclear ladder that means something | Verified | A: no DEFCON 2 on turns 1-2 in 2,400 matches; `round5-play` steps back from one |
| REQ-024 | P1 | Rival intent and intelligence | Verified | A: shown moves come true 87-93% of the time in competent play, target 70% |
| REQ-025 | P1 | Crises with real clocks | Verified | A: `opening`, `features`; T |
| REQ-026 | P1 | Technology and reputation count | Verified | T, P: all effects count and are shown. Round 7: two pairs exclude each other, `tests/tech` |
| REQ-027 | P1 | Factions that play differently | Verified | P: all four orders seen. A: wins 58, 48, 54 and 49%, all in the target on Diplomat |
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
| REQ-056 | P0 | Grand projects and contests | **Partial** | P, T: projects and contests work and are raced for. A: a competent USA is at a cap on 28% of turns, target under 20, up from 5% in round 8. Russia 5, China 13, EU 10% (ISS-338) |
| REQ-057 | P0 | Ground that changes hands without war | Verified | A: the zone count stands still on 62, 68, 57 and 58% of turns, target 65% (Russia missed, ISS-330) |
| REQ-058 | P0 | The Arctic as it is today | Verified | T `tests/world`, `tests/leaders/cast`, `tests/crises`; P round 6. Nobody outside the project has read it for tone |
| REQ-059 | P0 | Comedy that remembers | Verified | T `tests/gags`; P round 9: countermoves gave the best new lines. The remarks of the line repeat too often (ISS-342) |
| REQ-060 | P0 | A finish line | Verified | P round 9: countdown, sessions and ambitions in whole matches; A: 38 to 47% of matches by Russia, the EU and the USA do not end on points, China 51%. Gaps: ISS-333, ISS-335, ISS-339, ISS-340 |
| REQ-061 | P0 | One line to win by | **Partial** | P, A: clear and good after the declaration, and one button no longer wins. The choice itself can stay unseen on an upright phone (ISS-333), the line gives an unrelated order before it (ISS-334), and a goal that is lost is not called lost (ISS-335). China wins 8% by the line alone (ISS-329) |
| REQ-062 | P1 | The odds on you | Done, unconfirmed | `round8-desk`, T `tests/odds`. The favourite of turn 16 is right in 53% of open matches, 60 cannot be had honestly (ISS-312) |

## Scores

Given by the playtest of each round, out of 10. One scripted tester, so read the direction rather than the decimals.

| | Baseline | R1 | R2 | R3 | R4 | R5 | R6 | R7 | R8 | R9 | Change | Target 8 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Playability | 3 | 6 | 7.5 | 8 | 8 | 8 | 8 | 8 | 7.5 | **7.5** | +4.5 | Missed |
| Depth | 5 | 6 | 6 | 7.5 | 8 | 8.5 | 8.5 | 8.5 | 8.5 | **9** | +4 | Met |
| Visuals | 5 | 6.5 | 7 | 7.5 | 8 | 8.5 | 8 | 8 | 8.5 | **8.5** | +3.5 | Met |
| Fun | 4 | 5 | 6 | 6.5 | 7 | 7.5 | 8 | 8 | 7.5 | **7.5** | +3.5 | Missed |
| Cinematic | 2 | 4 | 6.5 | 7 | 8.5 | 9 | 9 | 8 | 8.5 | **8.5** | +6.5 | Met |
| One more turn | not scored | 4 | 5 | 6 | 6.5 | 7 | 7.5 | 7.5 | 7.5 | **7.5** | +3.5 since R1 | Missed |

Fun was 8 for a player who declares a goal and about 7 for one who does not.

## Balance

Competent player on Diplomat, 200 matches a row, in the order USA, Russia, China, EU. The last column was simulated for this audit with 100 a row.

| | R5 | R6 | R7 | R8 | R9 | Target | Audit |
|---|---|---|---|---|---|---|---|
| Wins, % | 47, 60, 44, 36 | 51, 60, 42, 40 | 49, 50, 58, 44 | 60, 56, 57, 43 | 54, 56, 56, 53 | 35-60, met | 58, 48, 54, 49 |
| Not decided on points, % | 7, 18, 33, 9 | 23, 31, 31, 42 | 46, 41, 47, 45 | 35, 35, 51, 43 | 37, 41, 54, 45 | 35-60, met | 38, 39, 51, 47 |
| Zone count unchanged from turn 8, % | 68, 67, 73, 78 | 60, 60, 67, 74 | 54, 62, 59, 62 | 55, 61, 58, 64 | 61, **66**, 56, 60 | 65 at most | 62, **68**, 57, 58 |
| Turns at a cap, % | 17 at most | - | - | 5, 7, 13, 12 (100 a row) | - | under 20 | **28**, 5, 13, 10 |

Wins of other players on Diplomat after round 9:

| | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Only follows the line from turn 7 (the audit saw the same) | 34% | 22% | **8%** | 40% | 15-45%, met together (26%), missed for China |
| Repeats the order of the goal by hand | 24% | 45% | 44% | 50% | 70% at most, met |
| Passive | 1% | 0% | 0% | 0% | Under 5%, met |
| Claims on two turns, then waits | 0% | 0% | 0% | 0% | Under 25%, met |

At baseline a USA or Russia that claimed on two turns and then waited won every match. After round 8 the line alone won 65%.

## Known bugs still open

No bug that stops a match is known. All rows, with places and pictures, are in [ISSUES.md](ISSUES.md).

- **The choice of a goal:** unseen on an upright phone (ISS-333, also in the version that is live), an unrelated order under it (ISS-334), a lost goal not called lost (ISS-335).
- **Balance:** the USA swims in money (ISS-338), a walkout is cheaper to ignore than to answer (ISS-337), the same countermove comes back (ISS-336), China and Commander by the line alone (ISS-329), numbers just outside their band (ISS-330, ISS-331).
- **Dull stretches:** a campaign nearly every evening from turn 8 on (ISS-344), and remarks that repeat (ISS-342).
- **Small:** the countdown that says "this turn" twice (ISS-339), the goal that hides under a countdown (ISS-340), a raised price on a used-up motion (ISS-341), remains on phones and laptops (ISS-332).
- **Technical:** a first turn of 433 KB against the 300 of the plan (ISS-196), a proof script that can break off (ISS-343), `vitest` warnings (ISS-174).

## Not verified

- **Sound:** music, voices and effects have only been tested by code (ISS-152).
- **Devices:** Safari, Firefox, real phones and touch, a real screen reader, the system share sheet.
- **Speed:** frame rates on real hardware (ISS-082). The last measurement, in round 1, saw 12-16 frames per second while the camera moved on a slowed processor. The target there is 30.
- **People:** whether a new player gets through three turns without help, whether it is funny to somebody who did not write it, and whether the tone is fair to all four powers.
- **The contrast of names painted on the map.**

## Next up

Ranked by what a player gains for the work.

1. **Make the choice of a goal impossible to miss**, on every screen, until it is made, with "Choose" as the only button of the line (ISS-333, ISS-334). Say it when the goal is lost (ISS-335). Small, and the playtest expects a score of 8 for fun and playability from it. Do it before round 9 goes live.
2. **Merge round 9 into `main`**, best together with the first point.
3. **Watch five people play**, with sound, on their own phones and in Safari and Firefox (ISS-152, ISS-082). Best done before anything larger is built.
4. **Let prices bite again:** the USA at its cap (ISS-338), and a walkout that costs more to ignore (ISS-337). Simulate again afterwards.
5. **More than campaigns after turn 8** (ISS-344), a third countermove for each goal (ISS-336), and new remarks (ISS-342).
6. China and Commander by the line alone (ISS-329), and the numbers outside their band (ISS-330).
7. The small repairs: ISS-332, ISS-339, ISS-340, ISS-341, ISS-343.
8. A smaller first turn (ISS-196), music tracks as unlocks (ISS-124), the next major version of `vitest` (ISS-174).

**For the owner to decide**
- When round 9 goes live.
- Whether real leaders may appear in shared pictures (ISS-120). Today they do not.
- Whether the credits and the README go on naming an AI model (ISS-215).
