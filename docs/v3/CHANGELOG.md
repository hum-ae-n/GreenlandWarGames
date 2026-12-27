# Changelog

What players and developers would notice. Requirements are in [PRD.md](PRD.md), individual fixes in [ISSUES.md](ISSUES.md).

## v3 (rounds 1 to 8 merged into `main` on 25 December 2026, rounds 9 to 11 not yet)

### Planning
- Added the design research, product requirements, issues log, baseline playtest scripts and screenshots.
- Re-planned delivery from eight rounds to five, and fixed the shared code interfaces in [CONTRACTS.md](CONTRACTS.md).
- No game code changed in this step.

### Round 1: solid ground, honest rules, a living map

**The map**
- A new animated 2D polar map: pixel-art coastlines, named zones, owner borders, unit sprites, moving sea ice, winter aurora and summer light. Pan, zoom, pinch, or use the keyboard.
- End Turn now plays the rivals' moves on the map: the camera goes there, flags are planted, battles are fought, and a caption says who did what. Skip with a click, Space or the button.
- Your own battles get the same treatment before the battle report opens. Claims, builds, moves and income show on the map as you order them.
- The 3D view loads only when opened, matches the 2D layout and hides the same units.

**Rules**
- You have 3 action points a turn. Zone orders, policies, deals, sanctions, units and operations all use them; an invasion takes 2. Every order shows its cost, and why it is not allowed when it is not.
- Invasion works, from the zone bar or the Military panel, with the odds shown first. Garrisons, Fortify, terrain and digging in count.
- Rivals follow the same rules, costs and limits as you, and no longer open every match the same way.
- Every goal on the Objectives panel can end the match, for you or for a rival, and a rival close to winning is announced a turn ahead. Defeat is checked first, and second place is called second place.
- Nuclear readiness rises one step at a time, falls again, and always names its cause. No more alarm on turn 1.
- Extracting and tolls are once per zone per turn. Joint ventures, ports and oil fields pay back. Refused deals can no longer be retried for free.
- Crisis choices do what they say, including fighting and losing units. Storms close zones.
- Matches run on a seed, so a rematch can start from the same position.

**Playing it**
- The page no longer goes blank when a turn ends. If something does break, an error screen offers to resume.
- One dialog at a time, in order of importance. A crisis cannot be closed without an answer.
- Autosave after every order, a Continue button and 3 save slots.
- Settings for reduced motion, screen shake, flashes, animation speed, music, effects and mute.
- Short messages for everything that happens, a full log with filters, and a sound for each kind of event.
- End Turn is always in the same place. The layout works on laptops, tablets and phones.

**Removed**
- The World map tab, which needed outside map tiles.
- The AI Guide button; How to play covers what was still true in it.
- The test bell, the floating help button and the leader showcase.
- The blockade zone button. Blockade is now a military operation that drains the target's income for 2 turns.
- The "Survivor" victory. Lasting 20 turns is no longer a win by itself.

**For developers**
- Rules live in `src/game` and change only through `runCommand`; see [CONTRACTS.md](CONTRACTS.md).
- New development packages: `vitest` and `vite-node`. Removed: `leaflet`, `react-leaflet`, `@types/leaflet`, `eslint-plugin-react-refresh`. No new runtime package.
- `npm test`, `npm run sim` and `npm run lint` work. Browser checks are in `qa/`: `repro-crash.cjs`, `playtest.cjs` and `features.cjs`.
- First load, gzip: 130 KB for the title screen, 187 KB once a match is open. Three.js is a separate 243 KB, loaded when 3D is opened. Before: 377 KB in one file.
- React StrictMode is back on.

**Balance baseline** (`npm run sim`, 200 seeded matches per row). "Passive" only ends turns, "claimer" also claims on the first two, "competent" plays to win. Rounds after this one are measured against it.

| Faction | Player | Wins | Endings | Winners | Avg turns | Battles | Captures | Unclaimed T10 | Rival openings | DEFCON 2 on T1-2 | DEFCON 2 ever |
|---|---|---|---|---|---|---|---|---|---|---|---|
| usa | passive | 4% | points 50%, collapse 37%, nuclear 6%, diplomatic 5%, economic 3% | russia 89%, nobody 6%, usa 4%, eu 3% | 18.2 | 6.4 | 2.7 | 0.0 | 200 | 0 | 38% |
| russia | passive | 20% | points 40%, collapse 35%, diplomatic 24%, nuclear 2% | usa 69%, russia 20%, eu 7%, china 3%, nobody 2% | 17.5 | 5.6 | 2.6 | 0.0 | 200 | 0 | 18% |
| china | passive | 0% | points 63%, diplomatic 36%, collapse 1%, economic 1% | usa 47%, russia 42%, eu 11% | 19.1 | 9.1 | 3.5 | 0.0 | 200 | 0 | 0% |
| eu | passive | 0% | points 95%, diplomatic 5%, economic 1% | russia 93%, usa 7% | 19.9 | 9.6 | 3.6 | 0.0 | 199 | 0 | 0% |
| usa | claimer | 7% | collapse 46%, points 26%, nuclear 25%, diplomatic 4% | russia 68%, nobody 25%, usa 7%, eu 2% | 16.2 | 4.7 | 2.3 | 0.0 | 196 | 0 | 78% |
| russia | claimer | 40% | points 42%, collapse 32%, diplomatic 25%, nuclear 2% | usa 53%, russia 40%, eu 6%, nobody 2% | 17.6 | 4.7 | 2.5 | 0.0 | 199 | 0 | 27% |
| china | claimer | 0% | points 56%, diplomatic 28%, collapse 16% | russia 52%, usa 43%, eu 6% | 18.2 | 8.2 | 2.9 | 0.0 | 200 | 0 | 0% |
| eu | claimer | 1% | points 95%, diplomatic 3%, collapse 2%, nuclear 1% | russia 92%, usa 6%, eu 1%, nobody 1% | 19.8 | 9.2 | 3.2 | 0.0 | 198 | 0 | 8% |
| usa | competent | 96% | points 69%, hegemonic 28%, diplomatic 2%, military 1% | usa 96%, russia 3%, eu 2% | 19.1 | 16.4 | 10.7 | 0.0 | 196 | 0 | 100% |
| russia | competent | 100% | hegemonic 56%, economic 32%, military 12%, diplomatic 1% | russia 100%, usa 1% | 11.4 | 8.2 | 6.0 | 0.0 | 199 | 0 | 62% |
| china | competent | 74% | points 33%, diplomatic 27%, economic 24%, hegemonic 12%, scientific 6% | china 74%, usa 22%, eu 5% | 18.7 | 21.2 | 13.0 | 0.0 | 200 | 0 | 81% |
| eu | competent | 96% | points 84%, hegemonic 14%, scientific 2%, diplomatic 1% | eu 96%, russia 4%, usa 1% | 19.8 | 22.5 | 13.7 | 0.0 | 198 | 0 | 100% |

No crashes, unfinished matches or illegal numbers. Known gaps against the targets in the PRD: competent play wins too easily (target 35-60%), and a passive or claiming Russia still wins too often (targets under 5% and 25%). Both are left for the balance pass in round 5.

### Round 1 audit

What a full playtest and a code check found once round 1 was put together. Nothing in the game changed in this step.

- **Holds up:** the build, 150 tests and lint pass. No blank screens, no overlapping dialogs, no turn 1 alarm, and saves survive a reload at every point tried. 85 issues are now verified.
- **Reopened:** the open zone bar still hides the bottom of the map at 1440x900 (ISS-060), toasts pile up after End Turn (ISS-087), and the build effect looks like a missing image (ISS-100).
- **New, most serious first:** the phone map shrinks to a strip during playback (ISS-155), each turn opens with a pile of messages instead of one clear account (ISS-156), invasions come without warning (ISS-160), and middle turns offer little to decide (ISS-165). 19 issues were added in all, ISS-155 to ISS-173.
- **Numbers that mislead:** crisis choices without a roll say "It worked" (ISS-157), tension restarts at 50 on each level (ISS-158), goals show progress nobody has made (ISS-161), and two lists rank the same powers differently (ISS-137).
- **Playtest scores out of 10:** playability 6 (desktop 7, phone 5), depth 6, visuals 6.5, fun 5, cinematic feel 4, wanting one more turn 4.
- **Not checked:** Safari, Firefox, real phones, screen readers and the sound itself (ISS-152).
- **Round 2, "Show the turn":** the turn plays as a directed sequence, ends in one briefing with news and a warning of what comes next, and the map shows what is in danger and what is open to claim. Interfaces are in [CONTRACTS.md](CONTRACTS.md), section 4.

### Round 2: show the turn

**Ending a turn**
- End Turn plays as a film. The map takes the whole stage and the camera follows each rival's move, battle and claim. Click, tap or Space goes to the next move, holding Space plays fast, and Escape or "Skip all" ends it.
- One briefing follows, instead of a pile of messages: what changed for you, where you rank, what every rival did, the lead story, and one true warning about the next turn. Only decisions, such as a crisis, come after it.
- Leave at any point, even during the film. "Where you left off" shows the last briefing again when you return.
- With reduced motion the film is a series of still scenes. At instant speed and in the 3D view it is left out and the briefing still comes.

**New things to decide**
- 22 kinds of time-limited offer, each with two or three answers. They stand at the top of Actions and in the left column, with the turns left.
- A rival announces an attack a turn ahead. Fortify, send units, strike first or calm things down.
- Three stances for operations: cautious saves units, all-out buys better odds with them.
- The map marks zones you can claim, rivals in reach, attacks to expect and zones closed by weather. The USA and the EU can each claim two zones on turn 1.
- 35 world events instead of 9.

**Honest numbers**
- Forces you cannot see are given as a range, in odds too, until you scout them. News, log and film no longer give away hidden moves or who ran an untraced campaign.
- Tension runs from 0 to 100 across all five levels, so worse is always higher.
- Goals start at zero on turn 1 and say what is holding them back. "It worked" appears only when a roll was won.

**Look and sound**
- Three invented news outlets, a front page for every turn (from the briefing or the log) and a ticker on large screens.
- Counting numbers, bursts and shake in proportion: heavy shake is kept for your own battles and nuclear steps.
- New sounds for spending points, news, the briefing stamp, threats and seasons. A new battle report stage, an icon set in place of emoji, and 44 px touch targets on phones.
- Zone orders stand beside the map on wide screens, so they no longer hide it.
- How to play covers warnings, offers, stances and the briefing. The README is up to date.

**Fixed while putting the round together**
- A unit built late in a match could get the same id as a starting unit, so orders and drawing could mix the two up.
- An untraced influence campaign was shown in the culprit's colour during the film.

**For developers**
- 296 tests. New browser checks: `qa/turn.cjs` (the End Turn sequence) and `qa/edges.cjs` (saves, reloads, no film). `SPEED=normal` makes `qa/playtest.cjs` play every film in full.
- `tests/setup.ts` pauses between tests. Without it `npm test` could fail on a busy machine although every test passed.
- Development tools updated inside their major versions. `npm audit` went from 21 reports to 3, all in `vitest` and its parts, which only a new major version fixes. No new package.
- First load, gzip: 148 KB for the title screen. Three.js is still loaded only when 3D is opened.
- A turn takes about 9 seconds from End Turn to the briefing at normal speed if nothing is skipped (two whole matches, 10 at most).

**Balance** (`npm run sim`, 200 seeded matches per row). The competent player also takes offers. "Unwarned invasions" must be 0.

| Faction | Player | Wins | Endings | Winners | Avg turns | Battles | Captures | Unclaimed T10 | Rival openings | DEFCON 2 on T1-2 | DEFCON 2 ever | Attack warnings | Called off | Unwarned invasions | Offers | Taken | World events |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| usa | passive | 5% | points 56%, collapse 34%, diplomatic 7%, nuclear 3%, economic 1% | russia 89%, usa 5%, eu 4%, nobody 3% | 18.4 | 7.4 | 3.3 | 0.0 | 199 | 0 | 26% | 1.2 | 0.4 | 0 | 8.5 | 0.0 | 17.5 |
| russia | passive | 17% | points 47%, collapse 35%, diplomatic 18%, nuclear 1% | usa 76%, russia 17%, eu 5%, china 2%, nobody 1% | 17.7 | 5.6 | 2.8 | 0.0 | 200 | 0 | 22% | 1.7 | 0.3 | 0 | 8.1 | 0.0 | 16.8 |
| china | passive | 0% | points 73%, diplomatic 25%, economic 2%, collapse 1% | russia 48%, usa 46%, eu 7% | 19.5 | 9.6 | 4.0 | 0.0 | 200 | 0 | 0% | 0.0 | 0.0 | 0 | 8.4 | 0.0 | 18.4 |
| eu | passive | 0% | points 98%, diplomatic 2%, economic 1% | russia 89%, usa 11%, china 1% | 20.0 | 10.0 | 3.6 | 0.0 | 200 | 0 | 0% | 0.0 | 0.0 | 0 | 8.7 | 0.0 | 18.6 |
| usa | claimer | 4% | collapse 47%, points 27%, nuclear 23%, diplomatic 4%, economic 1% | russia 71%, nobody 23%, usa 4%, eu 3% | 16.2 | 5.8 | 2.7 | 0.0 | 193 | 0 | 81% | 2.1 | 0.6 | 0 | 7.4 | 0.0 | 15.4 |
| russia | claimer | 26% | collapse 40%, points 27%, diplomatic 25%, nuclear 9% | usa 60%, russia 26%, nobody 9%, eu 6%, china 1% | 16.7 | 5.0 | 2.7 | 0.0 | 198 | 0 | 39% | 2.4 | 0.5 | 0 | 7.7 | 0.0 | 15.7 |
| china | claimer | 0% | points 56%, diplomatic 29%, collapse 14% | russia 55%, usa 39%, eu 6% | 18.5 | 9.2 | 3.2 | 0.0 | 200 | 0 | 1% | 0.8 | 0.2 | 0 | 8.6 | 0.0 | 17.1 |
| eu | claimer | 0% | points 92%, diplomatic 5%, collapse 3%, nuclear 1%, economic 1% | russia 89%, usa 11%, nobody 1% | 19.8 | 8.8 | 3.2 | 0.0 | 200 | 0 | 18% | 1.1 | 0.4 | 0 | 9.3 | 0.0 | 18.3 |
| usa | competent | 92% | points 84%, hegemonic 13%, diplomatic 2%, scientific 1%, military 1% | usa 92%, russia 7%, eu 1% | 19.7 | 17.9 | 11.6 | 0.0 | 193 | 0 | 100% | 5.2 | 1.4 | 0 | 12.2 | 7.5 | 18.5 |
| russia | competent | 98% | hegemonic 37%, economic 31%, military 26%, points 4%, diplomatic 3% | russia 98%, usa 2%, eu 1% | 13.4 | 11.1 | 8.0 | 0.0 | 198 | 0 | 91% | 4.6 | 1.1 | 0 | 8.0 | 4.8 | 13.0 |
| china | competent | 74% | points 59%, diplomatic 24%, scientific 13%, economic 4%, hegemonic 1% | china 74%, usa 21%, eu 4%, russia 2% | 19.3 | 22.5 | 13.7 | 0.0 | 200 | 0 | 86% | 4.5 | 1.0 | 0 | 12.1 | 7.6 | 17.9 |
| eu | competent | 92% | points 92%, hegemonic 7%, scientific 2%, diplomatic 1% | eu 92%, russia 8%, usa 1% | 19.9 | 23.5 | 14.7 | 0.0 | 200 | 0 | 100% | 5.5 | 1.6 | 0 | 12.7 | 8.0 | 18.7 |

No crashes, unfinished matches or illegal numbers. Against round 1, no passive or claiming player wins more than 1 point more often, and no competent player wins more often. China was run again with 800 matches: 76% in round 1, 75% now. Competent play is still too strong and a passive Russia still wins too often; both stay with round 5. A competent Russia now reaches DEFCON 2 in 91% of matches, up from 62% (ISS-154).

**Not checked:** Safari, Firefox, real phones, screen readers, and how the sound comes across (ISS-152). Every browser run used headless Chromium.

### Round 2 audit

What a full playtest, a second look at the built game and 320 simulated matches found once round 2 was put together. Nothing in the game changed in this step.

- **Holds up:** build, lint and 296 tests pass. The film, the single briefing, warnings a turn ahead, stances, honest ranges, the new HUD and the phone layout all work. No page errors in the audit runs. 120 issues are now verified.
- **Reopened, in part or in full:** toasts cover the bottom of the open sheet on phones (ISS-087), the odds and Launch are hard to reach there (ISS-094), the teaser repeats (ISS-101), offers make broken headlines (ISS-105), and middle turns are still flat (ISS-165).
- **New, most serious first:** money and influence have nowhere to go (ISS-188), the game can recommend a goal that cannot be reached (ISS-179), the map gives away the player's own battle (ISS-182), rival lines lose their subject (ISS-180), and the USA can invade five home waters on turn 1 at 99% (ISS-191). 17 issues were added in all, ISS-179 to ISS-195.
- **Playtest scores out of 10:** playability 7.5, depth 6, visuals 7, fun 6, cinematic feel 6.5, wanting one more turn 5.
- **Not checked:** Safari, Firefox, real phones, screen readers and the sound itself (ISS-152). Frame rates on real hardware (ISS-082).

Measured on 40 seeded matches per row. Use it to see whether round 3 helps.

| Faction | Player | Turns at a resource cap | Teaser same as last turn | "Quiet turn" among rival rows | Film, median | Film, shortest tenth |
|---|---|---|---|---|---|---|
| usa | passive | 87% | 20% | 50% | 8.7 s | 7.7 s |
| usa | competent | 66% | 25% | 32% | 9.0 s | 8.4 s |
| russia | passive | 94% | 21% | 48% | 8.5 s | 7.6 s |
| russia | competent | 74% | 17% | 37% | 8.8 s | 7.8 s |
| china | passive | 78% | 20% | 70% | 7.5 s | 4.8 s |
| china | competent | 52% | 11% | 54% | 8.8 s | 7.7 s |
| eu | passive | 65% | 15% | 74% | 7.8 s | 5.9 s |
| eu | competent | 37% | 20% | 49% | 8.9 s | 7.9 s |

**Round 3, "Rivals with faces":** opponents with an agenda, a memory and a visible next move; grand projects and contested objectives for the middle of the match; goals that are always within reach; leaders who react; a title, an intro and a guided start; battle scenes. Interfaces are in [CONTRACTS.md](CONTRACTS.md), section 5.

### Round 3: rivals with faces

**Before the match**
- An animated title scene with Continue, New Game, saved games, settings, help and credits. Continue comes first when there is a match to go back to.
- New Game shows the four powers with a challenge rating, three difficulty levels (Observer, Diplomat, Commander) with everything they change written out, a seed, and a tick box for the guide. Two clicks start a match. The level is shown on the end screen and kept for a rematch.
- An intro drawn in code, about 18 seconds the first time and at most 5 after that, with its own ending for each power. Any key or tap skips it, and a setting turns it off.
- A guided start on the real map in place of pages of text: claim a zone, end the turn, see what a rival did, answer a mild crisis, choose a goal. It can be skipped, and replayed from How to play.

**Rivals**
- Every rival has a public agenda and a secret one drawn for each match. Two intelligence reports reveal the secret one. Both change what it does.
- Rivals remember favours and slights, answer within a turn, and say why. Leaders speak about something that just happened, with a face and a voice to match.
- The map shows each rival's likely next move. Choose a power in the World list for its file: what it wants, remembers and does next, and what you can do about it.
- Homelands have reserves that help defend them, so no power can be overrun on turn 1.

**Something to play for**
- Seven grand projects, paid in stages from turn 3. The first power to finish one owns it, the others get half their money back, and whoever takes the zone takes the project. Finishing your own has a scene.
- Contested zones: a marked place, a date, a prize, and rivals who want it too.
- Three goals are always open, for this turn, the next few and the match. Objectives has a race view with each power's closest way to win.
- A crisis counts down, can be put off for a rising price, and has an outcome of its own when time runs out.

**The turn**
- Quiet turns play in 3 to 4 seconds, and rivals' small moves share one scene.
- Your battles play as a short scene with the units that took part, and the map no longer gives the result away first.
- Headlines and briefing lines keep their subject, and the best way to win is always one that can still be reached.

**Fixed while putting the round together**
- Messages about last turn's orders stayed on screen in the new turn, and could cover the guide.
- On a small phone the longest news outlet name pushed "Front page" off the screen.
- Rising numbers ran through the news ticker and, on phones, behind the goal strip. They now have a solid tag and stay on top.
- On a phone held sideways the goal strip lay under the zone orders.
- The End turn question is gone before the film's first picture.

**For developers**
- `src/App.tsx` holds only the title. The match (`src/app/Game.tsx`) and the intro load after it. `FactionSelect` is gone. A test keeps the rules out of the first load.
- 474 tests, up from 296. New browser check: `qa/opening.cjs` for title, new game, intro and guide. The older checks start through the title. `qa/features.cjs` no longer fails when a battle is lost by chance.
- Saves from rounds 1 and 2 load and were played to the end. No new package.
- Pictures of the round are in `qa/round-3/`.
- Sizes, gzip: 72 KB of code and 3 KB of styles for the title (limit 150, was 148). The whole game without 3D is 352 KB of code and 43 KB of styles, **over the limit of 300** (ISS-196). A match opens with about 295 KB of code. Three.js is still separate, 242 KB.
- From End Turn to the briefing took 5 to 7 seconds on average at normal speed and 9 at most, over one whole match per power.

**Balance** (`npm run sim`, 200 seeded matches per row, Diplomat). Diplomat is the level to compare with earlier rounds.

| Faction | Player | Wins | Endings | Winners | Avg turns | Battles | Captures | Unclaimed T10 | Rival openings | DEFCON 2 on T1-2 | DEFCON 2 ever | Attack warnings | Called off | Unwarned invasions | Offers | Taken | World events |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| usa | passive | 1% | points 78%, nuclear 10%, collapse 6%, diplomatic 3%, peace 3%, economic 2% | russia 85%, nobody 10%, china 3%, eu 2%, usa 1% | 19.0 | 6.7 | 0.9 | 0.0 | 200 | 0 | 19% | 0.0 | 0.0 | 0 | 8.8 | 0.0 | 20.9 |
| russia | passive | 19% | points 53%, collapse 24%, diplomatic 14%, nuclear 10% | usa 57%, russia 19%, china 10%, nobody 10%, eu 5% | 17.9 | 4.8 | 1.5 | 0.0 | 200 | 0 | 21% | 0.3 | 0.1 | 0 | 8.2 | 0.0 | 19.7 |
| china | passive | 0% | points 63%, diplomatic 30%, hegemonic 4%, economic 2%, collapse 2% | russia 57%, usa 39%, eu 5% | 18.8 | 9.1 | 2.1 | 0.0 | 200 | 0 | 1% | 0.0 | 0.0 | 0 | 8.1 | 0.0 | 20.7 |
| eu | passive | 0% | points 94%, diplomatic 3%, peace 2%, military 2%, economic 1%, hegemonic 1% | russia 84%, usa 11%, china 6% | 19.9 | 10.0 | 2.4 | 0.0 | 200 | 0 | 0% | 0.0 | 0.0 | 0 | 8.6 | 0.0 | 21.6 |
| usa | claimer | 5% | points 51%, nuclear 27%, collapse 18%, diplomatic 5% | russia 65%, nobody 27%, usa 5%, eu 4% | 16.4 | 4.9 | 0.9 | 0.0 | 200 | 0 | 67% | 1.0 | 0.3 | 0 | 7.4 | 0.0 | 18.3 |
| russia | claimer | 38% | points 42%, collapse 34%, nuclear 17%, diplomatic 8% | usa 42%, russia 38%, nobody 17%, eu 3%, china 1% | 16.5 | 3.6 | 1.1 | 0.0 | 200 | 0 | 40% | 1.1 | 0.3 | 0 | 7.5 | 0.0 | 18.6 |
| china | claimer | 0% | points 70%, diplomatic 17%, collapse 13%, nuclear 1% | russia 69%, usa 25%, eu 6%, nobody 1% | 18.6 | 9.7 | 1.6 | 0.0 | 200 | 0 | 2% | 0.9 | 0.3 | 0 | 8.7 | 0.0 | 20.2 |
| eu | claimer | 2% | points 93%, nuclear 3%, diplomatic 2%, collapse 2%, economic 2%, peace 1% | russia 88%, usa 7%, nobody 3%, eu 2%, china 1% | 19.6 | 9.0 | 1.8 | 0.0 | 200 | 0 | 21% | 0.9 | 0.2 | 0 | 9.1 | 0.0 | 21.0 |
| usa | competent | 81% | points 74%, scientific 14%, diplomatic 10%, military 3% | usa 81%, russia 12%, eu 8% | 19.7 | 11.3 | 4.8 | 0.0 | 200 | 3 | 100% | 2.4 | 0.9 | 0 | 12.3 | 7.5 | 21.5 |
| russia | competent | 97% | economic 44%, points 23%, hegemonic 19%, scientific 10%, diplomatic 3%, military 1% | russia 97%, usa 3%, eu 1% | 17.1 | 8.2 | 3.6 | 0.0 | 200 | 0 | 88% | 1.9 | 0.6 | 0 | 10.4 | 6.5 | 20.0 |
| china | competent | 46% | points 53%, scientific 27%, diplomatic 20%, military 1% | china 46%, russia 33%, usa 16%, eu 5% | 19.5 | 12.2 | 3.8 | 0.0 | 200 | 0 | 50% | 1.7 | 0.5 | 0 | 12.5 | 8.3 | 21.2 |
| eu | competent | 51% | points 81%, scientific 17%, diplomatic 2%, economic 1%, peace 1% | eu 51%, russia 46%, usa 3%, china 1% | 19.9 | 14.2 | 5.5 | 0.0 | 200 | 0 | 85% | 2.6 | 0.8 | 0 | 12.6 | 8.2 | 21.5 |

"Lead" is the player's points less those of the best rival.

| Faction | Player | Lead | Shown intents that came true | Rival turns with nothing visible | Reactions | Turns at a cap | Projects finished | Contested zones won |
|---|---|---|---|---|---|---|---|---|
| usa | passive | -294 | 98% | 2% | 0.4 | 82% | china 1.9, russia 1.4, eu 0.3 | russia 1.5, usa 1.3, eu 0.6, nobody 0.3, china 0.2 |
| russia | passive | -20 | 98% | 1% | 0.8 | 86% | china 1.6, usa 1.1, eu 0.5 | usa 1.1, eu 0.8, russia 0.8, china 0.4, nobody 0.4 |
| china | passive | -518 | 98% | 17% | 0.7 | 73% | russia 1.1, usa 1.1, eu 0.3 | russia 1.5, eu 1.2, usa 0.7, nobody 0.3 |
| eu | passive | -452 | 98% | 12% | 0.0 | 63% | china 2.0, russia 1.4, usa 0.9 | china 1.4, russia 1.3, usa 1.1, nobody 0.2, eu 0.0 |
| usa | claimer | -120 | 94% | 0% | 2.3 | 73% | russia 1.2, china 0.9, eu 0.1 | eu 1.0, russia 0.8, usa 0.5, china 0.5, nobody 0.3 |
| russia | claimer | 194 | 94% | 0% | 3.0 | 86% | china 0.9, usa 0.7, eu 0.3 | eu 0.9, usa 0.8, china 0.7, russia 0.4, nobody 0.3 |
| china | claimer | -232 | 94% | 2% | 3.3 | 89% | russia 1.3, usa 0.8, eu 0.3 | eu 1.6, russia 1.0, usa 0.5, china 0.3, nobody 0.3 |
| eu | claimer | -240 | 93% | 2% | 3.0 | 72% | russia 1.2, china 1.1, usa 0.8 | china 1.4, russia 1.0, usa 1.0, eu 0.3, nobody 0.2 |
| usa | competent | 192 | 92% | 0% | 10.8 | 17% | usa 1.8, russia 1.3, china 0.9, eu 0.3 | usa 1.8, russia 0.9, eu 0.8, china 0.4, nobody 0.2 |
| russia | competent | 516 | 91% | 0% | 9.7 | 42% | russia 2.2, china 0.9, usa 0.6, eu 0.1 | russia 1.3, usa 0.7, eu 0.7, china 0.4, nobody 0.2 |
| china | competent | -51 | 92% | 1% | 10.0 | 6% | china 2.1, russia 1.2, usa 0.8, eu 0.2 | china 1.2, eu 1.1, russia 1.0, usa 0.5, nobody 0.2 |
| eu | competent | -36 | 90% | 1% | 11.3 | 3% | eu 1.3, russia 1.2, china 1.0, usa 0.7 | eu 1.3, russia 0.9, china 0.9, usa 0.7, nobody 0.2 |

The three levels side by side: Observer / Diplomat / Commander.

| Faction | Player | Wins O | Wins D | Wins C | DEFCON 2 O | DEFCON 2 D | DEFCON 2 C | At a cap O | At a cap D | At a cap C |
|---|---|---|---|---|---|---|---|---|---|---|
| usa | passive | 0% | 1% | 23% | 17% | 19% | 14% | 89% | 82% | 81% |
| russia | passive | 52% | 19% | 2% | 24% | 21% | 40% | 89% | 86% | 79% |
| china | passive | 0% | 0% | 0% | 0% | 1% | 0% | 85% | 73% | 68% |
| eu | passive | 0% | 0% | 0% | 0% | 0% | 0% | 79% | 63% | 61% |
| usa | claimer | 13% | 5% | 14% | 62% | 67% | 64% | 81% | 73% | 73% |
| russia | claimer | 51% | 38% | 4% | 51% | 40% | 55% | 86% | 86% | 78% |
| china | claimer | 2% | 0% | 0% | 4% | 2% | 1% | 94% | 89% | 87% |
| eu | claimer | 7% | 2% | 2% | 18% | 21% | 14% | 88% | 72% | 64% |
| usa | competent | 89% | 81% | 72% | 100% | 100% | 100% | 22% | 17% | 17% |
| russia | competent | 98% | 97% | 69% | 76% | 88% | 92% | 42% | 42% | 41% |
| china | competent | 69% | 46% | 25% | 35% | 50% | 32% | 11% | 6% | 5% |
| eu | competent | 76% | 51% | 43% | 85% | 85% | 88% | 9% | 3% | 2% |

Against the targets for this round:

| Target | Result |
|---|---|
| No unwarned invasions | Met: 0 in all 7,200 matches |
| Shown intent comes true at least 70% of the time | Met: 89-99% |
| Fewer than 25% of rival turns with nothing to show | Met: 22% at most |
| No passive win rate up by more than 2 points | Met on Diplomat: USA 5 to 1, Russia 17 to 19, China and EU 0 |
| Competent play at a cap on fewer than 20% of turns | **Missed for Russia**: 41-42% on every level. The USA is at 22% on Observer. All others are under 20% |
| DEFCON 2 not more common | **Missed by a little**: up 1 to 3 points in four rows (passive China, claiming Russia, China and EU), down in six others. Passive EU stays at 0% and the competent USA at 100%. A competent USA also reached it on turns 1-2 in 3 of 200 matches, where it was 0 |

Competent China (46%) and EU (51%) now win inside the target of 35-60%. The USA (81%) and Russia (97%) are still far above it (round 5). A Russia that only claims early wins 38%, up from 26% (target under 25%). The levels do not only make things harder: a passive Russia wins 52% on Observer, and a passive USA wins 23% on Commander against 1% on Diplomat (ISS-198). No crashes, unfinished matches or illegal numbers.

**Not checked:** Safari, Firefox, real phones and screen readers. Nobody has listened to the music, voices and effects (ISS-152). Frame rates were not measured again (ISS-082). Every browser run used headless Chromium, played by scripts, so whether the round is more fun still needs people.

### Round 3 audit

What a full playtest, a second look at the code and 320 simulated matches found once round 3 was put together. Only checks, documents and empty first versions of the round 4 interfaces changed in this step.

- **Holds up:** build and 474 tests pass. Title, New Game, intro, guide, projects, contested zones, rival files, the shorter film and a secret kept until the battle ends all work in the browser. No page errors. The teaser never repeated that of the turn before in 320 matches (it was 11-25%).
- **Lint did not pass** on the new playtest scripts. Fixed (ISS-214).
- **Reopened, in part or in full:** the middle of the match still stands still (ISS-165), the intelligence report contradicts the shown move (ISS-108), the battle scene is thin (ISS-111), numbers cover the goals on phones (ISS-178), a toast covers the guide (ISS-087), the treaty warning is out of sight (ISS-094), the race looks empty early (ISS-110), and leaders still use stock lines after crises and battles (ISS-195).
- **New, most serious first:** attacking a treaty partner gives no visible warning (ISS-201), a power that is behind has no peaceful way to gain ground (ISS-210), and after a collapse the table contradicts the winner (ISS-208). 15 issues were added in all, ISS-201 to ISS-215.
- **Playtest scores out of 10:** playability 8, depth 7.5, visuals 7.5, fun 6.5, cinematic feel 7, wanting one more turn 6.
- **Not checked:** Safari, Firefox, real phones, screen readers and the sound itself (ISS-152). Frame rates on real hardware (ISS-082).

Measured on 40 seeded matches per row. Use it to see whether round 4 helps.

| Faction | Player | Zones T8 | Zones T20 | Points behind the leader, T20 | Readiness T20 | Turns from T8 with no change in zone count |
|---|---|---|---|---|---|---|
| usa | passive | 3.0 | 2.9 | 290 | 99% | 100% |
| usa | competent | 7.7 | 8.3 | 7 | 97% | 84% |
| russia | passive | 7.0 | 6.8 | 34 | 80% | 98% |
| russia | competent | 10.8 | 11.2 | 0 | 96% | 81% |
| china | passive | 0.0 | 0.0 | 477 | 57% | 100% |
| china | competent | 4.0 | 4.6 | 62 | 63% | 83% |
| eu | passive | 0.0 | 0.0 | 429 | 43% | 100% |
| eu | competent | 4.2 | 4.5 | 103 | 59% | 86% |

**Round 4, "Endings and come back tomorrow":** an ending for every outcome, a recap, a time-lapse and a picture to share; a career, modifiers, a ladder and a daily operation; campaigns that win ground from the leader without war; battle scenes with weight. Interfaces are in [CONTRACTS.md](CONTRACTS.md), section 6.

### Round 4: endings, and come back tomorrow

**The end of a match**
- Every ending has its own scene, music and words: 18 in all, for each goal won by you or by a rival, and for the four ways to fall. The text is about the match you played.
- Under the result: the final table with the winner always on top, what your career gained, a replay you can stop and drag through turn by turn, and a picture and text to share. Where the browser can record, the replay saves as a video.
- "Watch the match" plays a film of 20 to 40 seconds: the map changing hands, the race, the turning point and the awards.

**Come back tomorrow**
- A career page on the title and in a match: statistics, 33 achievements with progress, the last five matches to watch again, export, import and reset.
- Seventeen modifiers. Pick up to three in New Game; more open as you play. The rules of the match stay in view in the top bar, or in the World section on phones.
- A daily operation: the same power, level, map and rules for everybody on that date, without a server. Only the first result counts, and missing a day costs nothing.
- A ladder of eight ranks, each with one more rule, opens after a win on Commander. Failing never loses a rank.

**Ground without war**
- Campaign for the support of a zone that a stronger power holds. It takes several turns, everyone can see it, and at full support the zone votes to join you. The holder can answer. Rivals do it too, to each other and to you.
- No zone is ever lost this way with less than two turns of warning, on the map, in the zone's own panel and in the briefing.

**Battles and orders**
- The battle scene is drawn afresh: land, sea and air have their place, wrecks stay, and the units are the ones that fought.
- Attacking a treaty partner shows a warning above Launch, and asks once more with the list of what you lose.
- Leaders answer the battle, crisis or ending at hand. The old lines for any occasion are gone.
- Offers, contests and projects fold to one row each. Messages move out of the way of the guide.
- The race shows real points from turn 1, the tray warns when your government is about to fall, and a goal that goes out of reach says why.

**Fixed while putting the round together**
- Rivals paid list prices for units and operations even when a modifier changed the price for the player.
- A daily operation switched the guide off for good.
- A zone won by vote was announced like a conquest, by leaders and on the map.
- The briefing said a rival "is winning over" a zone at its first campaign, with support still under half.
- A reload on the end screen would have counted the match twice.

**For developers**
- 641 tests, up from 474. No new package. `GameOver` is gone; `src/app/MatchEnd.tsx` takes its place.
- New browser checks: `qa/endings.cjs` (ending, film, share, video, career, daily, modifiers, ladder), `qa/ground.cjs` (campaigns, votes, treaty partner, a capture, older saves), `qa/overlap.cjs` (messages against guide and goals) and `qa/weight.cjs` (sizes). Pictures are in `qa/round-4/`.
- Saves from rounds 1, 2 and 3 load: three of them were played for three more turns and three to the end.
- Words for battles and endings, the crisis dialogs, the guide and How to play are separate files now.
- Sizes, gzip: 74 KB for the title with styles (limit 150). The first turn of a match fetches 393 KB with styles, **up from 358** measured the same way: rules for campaigns and modifiers, and a battle scene twice the size. Everything without 3D is 457 KB of code and 54 KB of styles, **far over the limit of 300** (ISS-196).
- From End Turn to the briefing took 7 seconds on average at normal speed and 9 at most, over one whole EU match.

**Balance** (`npm run sim`, 200 seeded matches per row, Diplomat)

| Faction | Player | Wins | Endings | Winners | Avg turns | Battles | Captures | Unclaimed T10 | Rival openings | DEFCON 2 on T1-2 | DEFCON 2 ever | Attack warnings | Called off | Unwarned invasions | Offers | Taken | World events |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| usa | passive | 2% | points 86%, nuclear 12%, collapse 2%, diplomatic 1% | russia 72%, china 13%, nobody 12%, eu 3%, usa 2% | 19.0 | 6.6 | 5.2 | 0.0 | 199 | 0 | 17% | 0.0 | 0.0 | 0 | 8.9 | 0.0 | 20.9 |
| russia | passive | 1% | points 67%, collapse 22%, nuclear 11% | usa 63%, china 24%, nobody 11%, eu 2%, russia 1% | 18.2 | 4.6 | 6.1 | 0.8 | 198 | 0 | 30% | 0.1 | 0.1 | 0 | 8.5 | 0.0 | 19.7 |
| china | passive | 0% | points 97%, collapse 2%, military 1% | russia 76%, usa 18%, eu 7% | 19.9 | 9.9 | 6.1 | 0.0 | 198 | 0 | 0% | 0.0 | 0.0 | 0 | 8.4 | 0.0 | 21.0 |
| eu | passive | 0% | points 100% | russia 49%, china 30%, usa 22% | 20.0 | 10.4 | 8.7 | 0.0 | 199 | 0 | 1% | 0.0 | 0.0 | 0 | 8.7 | 0.0 | 21.7 |
| usa | claimer | 0% | points 69%, nuclear 27%, collapse 4%, military 1% | russia 65%, nobody 27%, china 7%, eu 1% | 17.4 | 5.9 | 7.0 | 0.0 | 192 | 1 | 75% | 1.1 | 1.0 | 0 | 7.9 | 0.0 | 18.7 |
| russia | claimer | 5% | points 55%, nuclear 28%, collapse 18% | usa 57%, nobody 28%, china 8%, russia 5%, eu 3% | 16.7 | 3.8 | 7.2 | 0.5 | 189 | 0 | 56% | 0.7 | 0.7 | 0 | 7.7 | 0.0 | 18.7 |
| china | claimer | 0% | points 81%, collapse 17%, nuclear 2%, diplomatic 1%, military 1% | russia 71%, usa 24%, eu 4%, nobody 2% | 18.9 | 10.0 | 6.2 | 0.0 | 194 | 0 | 16% | 1.0 | 0.9 | 0 | 8.8 | 0.0 | 20.7 |
| eu | claimer | 1% | points 94%, nuclear 5%, collapse 2%, diplomatic 1% | russia 49%, usa 24%, china 22%, nobody 5%, eu 1% | 19.7 | 9.9 | 9.0 | 0.0 | 200 | 0 | 25% | 0.6 | 0.6 | 0 | 9.3 | 0.0 | 21.6 |
| usa | competent | 78% | points 99%, military 1%, scientific 1% | usa 78%, russia 20%, china 3% | 19.9 | 11.8 | 12.6 | 0.0 | 192 | 5 | 100% | 2.4 | 2.2 | 0 | 12.5 | 7.8 | 21.6 |
| russia | competent | 94% | points 90%, scientific 8%, economic 1%, hegemonic 1%, military 1% | russia 94%, usa 6% | 19.9 | 9.1 | 10.6 | 0.1 | 189 | 0 | 95% | 2.0 | 1.8 | 0 | 12.6 | 7.9 | 21.4 |
| china | competent | 52% | points 96%, scientific 3%, military 1%, diplomatic 1% | china 52%, russia 35%, usa 13%, eu 1% | 19.9 | 13.0 | 10.3 | 0.0 | 194 | 0 | 69% | 2.0 | 1.9 | 0 | 12.8 | 8.3 | 21.6 |
| eu | competent | 44% | points 100%, scientific 1% | eu 44%, russia 36%, usa 14%, china 7% | 20.0 | 11.5 | 11.7 | 0.0 | 200 | 0 | 86% | 1.8 | 1.6 | 0 | 12.8 | 8.2 | 21.6 |

"Lead" is the player's points less those of the best rival.

| Faction | Player | Lead | Shown intents that came true | Rival turns with nothing visible | Reactions | Turns at a cap | Projects finished | Contested zones won |
|---|---|---|---|---|---|---|---|---|
| usa | passive | -168 | 98% | 1% | 0.4 | 83% | china 1.5, russia 1.5, eu 0.3 | usa 1.4, russia 1.2, eu 0.8, nobody 0.2, china 0.2 |
| russia | passive | -166 | 99% | 1% | 0.9 | 88% | china 1.0, usa 0.7, eu 0.5 | usa 1.1, eu 1.1, china 0.6, russia 0.5, nobody 0.3 |
| china | passive | -422 | 98% | 9% | 0.7 | 75% | usa 0.9, russia 0.9, eu 0.3 | russia 1.7, eu 1.5, usa 0.6, nobody 0.2, china 0.0 |
| eu | passive | -328 | 98% | 6% | 0.0 | 64% | china 1.7, russia 1.0, usa 0.6 | china 1.6, usa 1.2, russia 0.9, nobody 0.3, eu 0.0 |
| usa | claimer | -170 | 96% | 0% | 2.4 | 81% | china 1.1, russia 1.0, eu 0.1 | eu 1.0, russia 0.9, china 0.7, usa 0.6, nobody 0.2 |
| russia | claimer | -96 | 98% | 0% | 3.6 | 89% | usa 0.7, china 0.6, eu 0.3 | eu 1.0, usa 1.0, china 0.5, russia 0.4, nobody 0.2 |
| china | claimer | -196 | 95% | 1% | 3.7 | 89% | russia 0.9, usa 0.7, eu 0.3 | eu 1.6, russia 0.8, usa 0.6, china 0.5, nobody 0.3 |
| eu | claimer | -172 | 95% | 1% | 3.3 | 70% | china 1.5, russia 0.7, usa 0.6 | china 1.4, usa 1.1, russia 0.7, eu 0.4, nobody 0.3 |
| usa | competent | 106 | 90% | 0% | 15.4 | 22% | usa 1.4, china 1.0, russia 0.5, eu 0.2 | usa 1.5, eu 1.2, russia 0.8, china 0.4, nobody 0.2 |
| russia | competent | 230 | 94% | 0% | 12.6 | 41% | russia 2.0, usa 0.8, china 0.8, eu 0.2 | russia 1.5, usa 1.0, eu 1.0, china 0.4, nobody 0.2 |
| china | competent | 2 | 92% | 0% | 16.6 | 31% | china 1.3, russia 0.8, usa 0.7, eu 0.2 | china 1.2, eu 1.2, russia 0.8, usa 0.6, nobody 0.2 |
| eu | competent | -12 | 92% | 0% | 14.1 | 12% | china 1.1, eu 0.9, russia 0.7, usa 0.5 | eu 1.3, usa 1.0, china 0.9, russia 0.7, nobody 0.3 |

Campaigns for local support, per match.

| Faction | Player | Campaigns started | By the player | Votes won | Won by the player | Lost by the player | Lost with under two turns of warning | Turns from T8 with no change in zone count |
|---|---|---|---|---|---|---|---|---|
| usa | passive | 7.5 | 0.0 | china 2.4, eu 1.5, russia 0.3 | 0.0 | 0.2 | 0 | 98% |
| russia | passive | 9.3 | 0.0 | china 2.1, usa 1.5, eu 1.2 | 0.0 | 3.6 | 0 | 91% |
| china | passive | 8.2 | 0.0 | usa 1.8, eu 1.4, russia 0.7 | 0.0 | 0.0 | 0 | 100% |
| eu | passive | 9.2 | 0.0 | china 2.7, usa 2.1, russia 1.7 | 0.0 | 0.0 | 0 | 100% |
| usa | claimer | 9.8 | 0.0 | china 2.9, eu 1.4, russia 1.3 | 0.0 | 2.7 | 0 | 85% |
| russia | claimer | 11.0 | 0.0 | china 2.9, usa 1.8, eu 1.4 | 0.0 | 5.7 | 0 | 80% |
| china | claimer | 8.8 | 0.0 | usa 1.7, eu 1.4, russia 1.1 | 0.0 | 0.8 | 0 | 91% |
| eu | claimer | 10.6 | 0.0 | china 3.1, russia 2.1, usa 1.9 | 0.0 | 1.5 | 0 | 89% |
| usa | competent | 13.7 | 1.6 | china 2.9, russia 2.6, usa 1.0, eu 0.9 | 1.0 | 4.6 | 0 | 60% |
| russia | competent | 13.0 | 0.6 | china 2.8, usa 1.8, eu 1.4, russia 0.5 | 0.5 | 5.8 | 0 | 67% |
| china | competent | 13.4 | 3.2 | china 1.8, usa 1.6, russia 1.6, eu 1.2 | 1.8 | 1.5 | 0 | 67% |
| eu | competent | 13.6 | 2.6 | china 2.9, russia 2.0, usa 1.8, eu 1.2 | 1.2 | 1.7 | 0 | 71% |

Against the targets for this round:

| Target | Result |
|---|---|
| No zone lost by vote with less than two turns of warning | Met: 0 in 2,400 matches |
| Competent EU and China win at least one zone by vote per match | Met: EU 1.2, China 1.8 |
| Zone count unchanged on at most 65% of turns from T8 | **Missed for three of four**: USA 60%, Russia 67%, China 67%, EU 71%. Round 3 had 81-86% |
| No passive win rate up by more than 2 points | Met: USA 1 to 2, Russia 19 to 1, China and EU 0 |

What else moved:
- **Better:** competent China (52%) and EU (44%) stay inside the target of 35-60%. A Russia that only claims early wins 5%, down from 38% (target under 25%).
- **Harder:** Russia is now a poor choice for a beginner. A passive or claiming Russia loses 4 to 6 zones a match to votes.
- **Worse:** 90-100% of competent matches end on points, against 23-81% before, so most of the new endings are rarely reached (ISS-217). Competent China sits at a cap on 31% of turns, was 6%. DEFCON 2 is more common in nine of twelve rows, a competent USA reaches it on turns 1-2 in 5 of 200 matches (was 3), and more matches of a claiming Russia end in nuclear war (ISS-218).
- Competent USA (78%) and Russia (94%) still win too often (round 5).

**Not checked:** Safari, Firefox, real phones and screen readers. Nobody has listened to the new music and effects. The system share sheet. Frame rates (ISS-082). The levels Observer and Commander were not simulated again. Every browser run used headless Chromium, played by scripts, so whether the round is more fun still needs people.

### Round 4 audit

What a full playtest and a second look at the code found once round 4 was put together. Only checks, documents and neutral first versions of the round 5 interfaces changed in this step.

- **Holds up:** build, lint and 641 tests pass, and no page errors. Endings, film, share picture, career, daily operation, modifiers, campaigns and the bigger battle scenes all work in the browser. The treaty warning is in sight now, and the guide is no longer covered.
- **Reopened:** the table of great powers is pushed out of the left column from about turn 12 (ISS-204), the film cuts off the western zones (ISS-117), and a tag in the top bar covers the word "Economy" (ISS-178).
- **New, most serious first:** a holder cannot win against a campaign, because an order brings 35 and an answer takes only 15 (ISS-221). Nothing on the main screen warns that a zone is about to vote (ISS-223). DEFCON 2 can last eight turns with no result (ISS-228). A joint venture is always the right way to spend a spare action point (ISS-232). 13 issues were added in all, ISS-221 to ISS-233.
- **Older and worse than thought:** of 26 technologies, 4 do nothing and 21 more promise at least one effect that does not exist, such as "+15% in combat" (ISS-125).
- **Playtest scores out of 10:** playability 8, depth 8, visuals 8, fun 7, cinematic feel 8.5, wanting one more turn 6.5.
- **Decision:** the 3D view goes (ISS-162). It was optional, has no names, land or film, and costs three packages. It stays in the git history.
- **Not checked:** Safari, Firefox, real phones, screen readers and the sound itself (ISS-152). Frame rates on real hardware (ISS-082). This audit read the playtest's pictures and the code; it did not play another match.

**Round 5, "Depth and reach", the last:** votes that can be fought off, technologies and reputation that count, one order and one weakness for each power, three acts with a pact against the leader, a Greenland story in chapters, a main screen that keeps the score in view, keyboard shortcuts, photo mode, and balance. Undo, ice that gates movement and treaties as contracts are left for after v3. Interfaces are in [CONTRACTS.md](CONTRACTS.md), section 7.

### Round 5: depth and reach

**Tell the owner: the 3D view is gone.** It was optional, had no zone names, land or turn film, and cost three packages and 242 KB. The flat map does everything it did. It can be taken back from git: `git show 74d09f7:src/components/ArcticMap3D.tsx` and `src/app/map3d/` at the same commit.

**A vote can be fought off**
- An answer takes 25 support off a campaign, up from 15, and keeps it from growing for a turn. A holder who answers every turn keeps the zone. One who does not loses it, after at least two full turns of warning.
- The main screen names the zone that is about to vote, says how many answers end it, and has the button to answer.
- Answers get dearer in the same turn and with the size of your realm. Homelands never vote to leave.
- A power that is far behind wins more support with each order.

**Three acts and a pact**
- Turns 1, 7 and 15 open with a title card. A guided first match skips the first one, because it has the long intro. In Act II the first project stage you pay each turn takes no action point. In Act III new contests are worth double. Your rivals get the same.
- Whoever is far ahead can face a pact of the others, with 10 more support for each of their campaign orders. A leading player has three ways out, among the offers. When a rival leads, you are asked to join.
- Five short stories and one about the future of Greenland, in chapters that remember what you chose. Each match has Greenland and two others.
- Rivals now ask you before a treaty is signed. You can sign, refuse, or ask for something first.

**Four powers that play differently**
- Each has an order of its own: Carrier group (USA), Ice convoy (Russia), Silk loan (China), Green standard (EU). Rivals use theirs too.
- Each has a weakness the rules enforce, and New Game says both in a sentence.
- All 26 technologies now do what they say, and the panel shows what each is worth to you today. Promises that nothing kept are gone.
- Your reputation changes prices, tension and the odds of a treaty. Readiness changes how units fight. The screens say by how much.

**Rules that changed**
- A great power pays 16 economy a turn for each zone beyond its third.
- Each running joint venture makes the next one 15 economy dearer. The fourth no longer pays.
- A nuclear standoff lasts three turns at most. You can always step back for a price, hold with the chance on the screen, or wait for the other side to blink. After a standoff the hotline keeps readiness below DEFCON 2 for six turns.

**The screen**
- The table of great powers is always in full view at 1440x900 and 1366x768, and one tap away on phones. Warnings share one place, most urgent first.
- Messages have their own place beside End turn and cover nothing.
- With no action points left the panel says so once instead of on every order.
- Keyboard shortcuts for sections, zones, photo mode and End turn. Press ? for the list. Each finished turn is also told in one sentence to screen readers. Zones carry their owner's sign besides the colour.
- Photo mode: move the map, switch names and marks off, save a picture.
- Music in layers that follow the act and the tension.
- The film of a match shows the whole map all the time. The result stamp covers nothing. Long lists of losses are shortened, not cut.

**Left out**
- Two exclusive upgrades per technology branch (part of REQ-026). They would have changed the science victory, and with it the balance.
- Fewer stories than REQ-030 asks for: six, not eight.

**For developers**
- New files: `game/acts.ts`, `game/stories.ts`, `game/signatures.ts`, `features/acts`, `features/shortcuts`, `features/map/PhotoMode.tsx`, `audio/intensity.ts`. As built: [CONTRACTS.md](CONTRACTS.md), section 7.
- Removed: `three`, `@react-three/fiber`, `@react-three/drei`, `@types/three`, `ArcticMap3D`, `app/map3d`, `title/notes.ts`, `specialMechanic` and the unused reputation functions.
- 799 tests, up from 641.
- New browser checks: `qa/round5-play.cjs` (acts, pact, votes, standoff, Greenland, photo), `qa/round5-hud.cjs` (what covers what at six sizes) and `qa/round5-keys.cjs` (a turn by keyboard). The older scripts know the new cards.
- Saves from rounds 1 to 4 load and go on.
- Sizes, gzip: 74 KB for the title with styles (limit 150). The first turn of a match fetches 399 KB (limit 410, was 393). Everything together is 552 KB, and was about 750 with the 3D view. The old limit of 300 KB for a match is still missed (ISS-196).

**Balance** (`npm run sim`, 200 seeded matches per row, Diplomat). The competent bot has also learned to answer campaigns and to use its own order, so part of the change from round 4 comes from the bot.

| Faction | Player | Wins | Endings | Winners | Avg turns | Battles | Captures | Unclaimed T10 | Rival openings | DEFCON 2 on T1-2 | DEFCON 2 ever | Attack warnings | Called off | Unwarned invasions | Offers | Taken | World events |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| usa | passive | 4% | points 98%, collapse 2%, nuclear 1% | russia 43%, china 30%, eu 23%, usa 4%, nobody 1% | 19.9 | 5.9 | 14.4 | 0.0 | 194 | 0 | 12% | 0.0 | 0.0 | 0 | 26.0 | 0.0 | 27.5 |
| russia | passive | 0% | points 83%, collapse 11%, diplomatic 6% | usa 42%, china 33%, eu 26% | 19.3 | 4.3 | 13.7 | 0.6 | 177 | 0 | 15% | 0.0 | 0.0 | 0 | 17.8 | 0.0 | 26.9 |
| china | passive | 0% | points 87%, diplomatic 10%, military 4%, collapse 1% | russia 37%, usa 36%, eu 28% | 19.6 | 9.3 | 13.5 | 0.1 | 195 | 0 | 0% | 0.0 | 0.0 | 0 | 17.3 | 0.0 | 27.1 |
| eu | passive | 0% | points 96%, diplomatic 3%, military 1%, peace 1% | russia 39%, china 31%, usa 30% | 19.9 | 9.1 | 15.5 | 0.0 | 191 | 0 | 0% | 0.0 | 0.0 | 0 | 25.1 | 0.0 | 28.2 |
| usa | claimer | 1% | points 97%, collapse 2%, military 1%, nuclear 1% | china 39%, russia 37%, eu 24%, nobody 1%, usa 1% | 19.8 | 5.7 | 16.4 | 0.0 | 179 | 0 | 30% | 0.4 | 0.4 | 0 | 25.6 | 0.0 | 27.5 |
| russia | claimer | 0% | points 80%, collapse 14%, diplomatic 5%, nuclear 2% | usa 45%, china 31%, eu 23%, nobody 2% | 18.9 | 4.3 | 15.7 | 0.4 | 152 | 0 | 38% | 0.4 | 0.4 | 0 | 17.0 | 0.0 | 26.4 |
| china | claimer | 0% | points 82%, collapse 16%, diplomatic 3%, military 1% | russia 38%, usa 33%, eu 30% | 19.2 | 9.5 | 13.1 | 0.0 | 184 | 0 | 6% | 0.6 | 0.6 | 0 | 17.3 | 0.0 | 26.5 |
| eu | claimer | 1% | points 98%, diplomatic 2%, military 1% | china 36%, usa 34%, russia 31%, eu 1% | 19.9 | 8.6 | 15.6 | 0.0 | 198 | 0 | 8% | 0.4 | 0.4 | 0 | 25.2 | 0.0 | 27.6 |
| usa | competent | 47% | points 93%, military 4%, scientific 2%, diplomatic 1% | usa 47%, russia 28%, china 16%, eu 10% | 19.6 | 10.4 | 18.8 | 0.0 | 179 | 0 | 100% | 1.2 | 1.1 | 0 | 29.1 | 8.2 | 27.2 |
| russia | competent | 60% | points 82%, scientific 16%, diplomatic 3% | russia 60%, usa 22%, eu 13%, china 6% | 20.0 | 8.1 | 17.0 | 0.3 | 152 | 0 | 83% | 0.7 | 0.7 | 0 | 21.5 | 8.2 | 27.7 |
| china | competent | 44% | points 68%, scientific 27%, diplomatic 5%, military 1% | china 44%, usa 21%, russia 19%, eu 17% | 19.9 | 10.2 | 13.5 | 0.0 | 186 | 0 | 55% | 1.5 | 1.4 | 0 | 21.1 | 8.1 | 27.5 |
| eu | competent | 36% | points 92%, scientific 7%, diplomatic 2% | eu 36%, russia 24%, china 21%, usa 20% | 20.0 | 9.2 | 15.3 | 0.0 | 197 | 0 | 43% | 0.8 | 0.7 | 0 | 28.4 | 8.3 | 27.7 |

"Lead" is the player's points less those of the best rival.

| Faction | Player | Lead | Shown intents that came true | Rival turns with nothing visible | Reactions | Turns at a cap | Projects finished | Contested zones won |
|---|---|---|---|---|---|---|---|---|
| usa | passive | -112 | 98% | 2% | 0.5 | 84% | china 0.4, russia 0.4, eu 0.1 | usa 1.6, eu 1.1, russia 0.9, china 0.3, nobody 0.2 |
| russia | passive | -227 | 99% | 1% | 1.0 | 81% | china 0.6, usa 0.2, eu 0.2 | eu 1.5, usa 1.0, china 0.6, russia 0.5, nobody 0.3 |
| china | passive | -381 | 98% | 4% | 0.7 | 79% | russia 0.2, usa 0.1, eu 0.1 | eu 1.8, russia 1.3, usa 0.7, nobody 0.2 |
| eu | passive | -366 | 98% | 6% | 0.0 | 69% | china 0.8, russia 0.3, usa 0.2 | china 1.4, usa 1.3, russia 1.0, nobody 0.3, eu 0.1 |
| usa | claimer | -222 | 97% | 1% | 2.5 | 71% | china 0.5, russia 0.3, eu 0.1 | eu 1.5, russia 1.1, usa 0.7, china 0.6, nobody 0.2 |
| russia | claimer | -234 | 99% | 1% | 3.9 | 78% | china 0.4, eu 0.2, usa 0.1 | eu 1.4, usa 1.1, china 0.6, russia 0.4, nobody 0.2 |
| china | claimer | -220 | 95% | 1% | 3.7 | 88% | russia 0.3, eu 0.1, usa 0.1 | eu 1.8, russia 0.7, usa 0.7, china 0.5, nobody 0.3 |
| eu | claimer | -254 | 96% | 1% | 3.4 | 59% | china 0.8, russia 0.4, usa 0.2 | china 1.4, usa 1.2, russia 0.7, eu 0.5, nobody 0.2 |
| usa | competent | -5 | 86% | 0% | 15.4 | 7% | china 0.5, usa 0.3, russia 0.3, eu 0.1 | usa 1.4, eu 1.2, russia 0.7, china 0.5, nobody 0.2 |
| russia | competent | 21 | 86% | 0% | 13.8 | 17% | russia 0.8, china 0.4, usa 0.1, eu 0.1 | russia 1.3, eu 1.1, usa 1.1, china 0.4, nobody 0.3 |
| china | competent | -61 | 83% | 0% | 17.5 | 8% | china 0.6, russia 0.3, usa 0.2, eu 0.1 | eu 1.4, china 1.2, usa 0.7, russia 0.6, nobody 0.2 |
| eu | competent | -54 | 89% | 0% | 14.5 | 8% | eu 0.9, china 0.8, russia 0.3, usa 0.3 | eu 1.6, usa 0.9, china 0.7, russia 0.5, nobody 0.3 |

Campaigns for local support, per match.

| Faction | Player | Campaigns started | By the player | Votes won | Won by the player | Lost by the player | Lost with under two turns of warning | Turns from T8 with no change in zone count |
|---|---|---|---|---|---|---|---|---|
| usa | passive | 18.2 | 0.0 | china 5.9, eu 4.7, russia 2.9 | 0.0 | 0.2 | 0 | 99% |
| russia | passive | 17.8 | 0.0 | china 4.5, eu 4.4, usa 3.3 | 0.0 | 4.5 | 0 | 98% |
| china | passive | 16.0 | 0.0 | eu 5.0, usa 3.9, russia 2.6 | 0.0 | 0.0 | 0 | 100% |
| eu | passive | 17.6 | 0.0 | china 5.7, usa 4.1, russia 3.7 | 0.0 | 0.0 | 0 | 100% |
| usa | claimer | 21.1 | 0.0 | china 6.4, eu 5.0, russia 4.1 | 0.0 | 4.7 | 0 | 92% |
| russia | claimer | 19.5 | 0.0 | china 6.0, eu 4.6, usa 3.8 | 0.0 | 8.1 | 0 | 91% |
| china | claimer | 16.9 | 0.0 | eu 4.8, usa 3.5, russia 2.9 | 0.0 | 1.8 | 0 | 92% |
| eu | claimer | 19.3 | 0.0 | china 5.9, usa 4.0, russia 3.9 | 0.0 | 2.6 | 0 | 92% |
| usa | competent | 23.7 | 2.6 | china 5.9, eu 4.2, russia 3.5, usa 0.8 | 0.8 | 6.2 | 0 | 68% |
| russia | competent | 23.0 | 2.0 | china 5.4, eu 4.1, usa 3.0, russia 0.8 | 0.8 | 8.4 | 0 | 67% |
| china | competent | 22.0 | 4.4 | eu 3.9, usa 3.0, russia 2.2, china 1.9 | 1.9 | 1.7 | 0 | 73% |
| eu | competent | 21.4 | 3.1 | china 4.8, usa 3.5, russia 3.4, eu 1.4 | 1.4 | 1.6 | 0 | 78% |

Standoffs, own orders and ventures, per match.

| Faction | Player | Not decided on points | Standoffs | Longest, in turns | Turns at DEFCON 2 or worse | Own orders given | Joint ventures of the player | Answers of the player |
|---|---|---|---|---|---|---|---|---|
| usa | passive | 2% | 0.1 | 3 | 1% | china 3.0, russia 2.9, eu 1.0 | 0.0 | 0.0 |
| russia | passive | 17% | 0.2 | 3 | 2% | china 2.4, eu 1.1, usa 1.1 | 0.0 | 0.0 |
| china | passive | 14% | 0.0 | 0 | 0% | russia 2.5, eu 1.0, usa 0.6 | 0.0 | 0.0 |
| eu | passive | 5% | 0.0 | 0 | 0% | china 2.6, russia 2.1, usa 0.4 | 0.0 | 0.0 |
| usa | claimer | 3% | 0.3 | 3 | 3% | china 3.0, russia 2.6, eu 0.7 | 0.0 | 0.0 |
| russia | claimer | 20% | 0.4 | 3 | 5% | china 2.7, usa 0.9, eu 0.8 | 0.0 | 0.0 |
| china | claimer | 19% | 0.1 | 3 | 0% | russia 2.0, eu 1.0, usa 0.6 | 0.0 | 0.0 |
| eu | claimer | 3% | 0.1 | 3 | 1% | china 2.5, russia 2.0, usa 0.6 | 0.0 | 0.0 |
| usa | competent | 7% | 1.9 | 1 | 10% | usa 3.2, china 2.9, russia 2.3, eu 0.7 | 2.9 | 4.9 |
| russia | competent | 18% | 1.1 | 1 | 6% | russia 3.3, china 2.9, usa 0.9, eu 0.8 | 2.8 | 20.4 |
| china | competent | 33% | 0.6 | 1 | 3% | china 4.8, russia 2.1, eu 0.9, usa 0.8 | 2.4 | 8.5 |
| eu | competent | 9% | 0.4 | 1 | 2% | china 2.7, russia 2.0, eu 1.8, usa 0.6 | 3.5 | 4.7 |

**Observer**, 200 matches per row.

| Faction | Player | Wins | Not on points | Endings | Turns at a cap | Turns from T8 with no change in zone count | DEFCON 2 ever |
|---|---|---|---|---|---|---|---|
| usa | passive | 7% | 1% | points 99%, nuclear 1%, diplomatic 1% | 90% | 98% | 11% |
| russia | passive | 1% | 4% | points 97%, collapse 3%, diplomatic 1%, nuclear 1% | 87% | 95% | 14% |
| china | passive | 0% | 3% | points 97%, military 2%, diplomatic 1% | 90% | 100% | 0% |
| eu | passive | 0% | 2% | points 98%, military 2%, diplomatic 1% | 80% | 100% | 1% |
| usa | claimer | 1% | 2% | points 98%, nuclear 2%, collapse 1% | 81% | 90% | 32% |
| russia | claimer | 2% | 8% | points 93%, nuclear 4%, collapse 3%, peace 1%, hegemonic 1% | 84% | 84% | 39% |
| china | claimer | 0% | 7% | points 94%, collapse 4%, military 3%, diplomatic 1% | 94% | 91% | 5% |
| eu | claimer | 0% | 1% | points 99%, military 1% | 75% | 90% | 8% |
| usa | competent | 60% | 12% | points 88%, military 7%, scientific 6% | 11% | 64% | 99% |
| russia | competent | 84% | 25% | points 75%, scientific 21%, military 5% | 14% | 64% | 92% |
| china | competent | 57% | 28% | points 73%, scientific 26%, military 1%, diplomatic 1% | 17% | 76% | 42% |
| eu | competent | 39% | 5% | points 96%, scientific 4%, peace 1% | 8% | 81% | 50% |

**Commander**, 200 matches per row.

| Faction | Player | Wins | Not on points | Endings | Turns at a cap | Turns from T8 with no change in zone count | DEFCON 2 ever |
|---|---|---|---|---|---|---|---|
| usa | passive | 3% | 16% | points 85%, collapse 14%, nuclear 1%, diplomatic 1% | 83% | 99% | 11% |
| russia | passive | 0% | 64% | diplomatic 42%, points 37%, collapse 22%, nuclear 1% | 78% | 99% | 14% |
| china | passive | 0% | 62% | diplomatic 54%, points 39%, collapse 8% | 78% | 100% | 0% |
| eu | passive | 0% | 29% | points 71%, diplomatic 28%, military 1% | 68% | 100% | 0% |
| usa | claimer | 0% | 14% | points 86%, collapse 14%, nuclear 1% | 61% | 95% | 30% |
| russia | claimer | 0% | 64% | diplomatic 40%, points 37%, collapse 21%, nuclear 3% | 75% | 96% | 27% |
| china | claimer | 2% | 48% | points 52%, collapse 28%, diplomatic 20% | 87% | 96% | 1% |
| eu | claimer | 0% | 34% | points 66%, diplomatic 31%, collapse 2%, military 1%, peace 1% | 61% | 93% | 3% |
| usa | competent | 45% | 9% | points 92%, military 5%, scientific 4% | 5% | 72% | 99% |
| russia | competent | 50% | 36% | points 64%, diplomatic 21%, scientific 14%, economic 1%, peace 1% | 15% | 66% | 87% |
| china | competent | 38% | 43% | points 57%, scientific 22%, diplomatic 21% | 7% | 76% | 49% |
| eu | competent | 24% | 39% | points 61%, diplomatic 26%, scientific 11%, military 3%, peace 1% | 9% | 80% | 40% |

Against the targets, on Diplomat unless it says otherwise. A rate from 200 matches can be off by about 3.5 points.

| Target | Result |
|---|---|
| A competent player wins 35-60% with each power | Met: USA 47%, Russia 60%, China 44%, EU 36%. Russia and the EU sit at the edges. **Missed on the other levels for Russia on Observer (84%) and the EU on Commander (24%)** |
| Passive under 5%, claimer under 25% | Met on Diplomat (4% and 1% at most) and Commander (3% and 2%). **Missed for a passive USA on Observer: 7%** |
| At a cap on under 20% of turns | Met on every level: 17% at most |
| 15% of competent matches not decided on points | Met for Russia (18%) and China (33%). **Missed for the USA (7%) and the EU (9%)**. Two changes would have met it and were not kept. Eight treaties instead of nine lift the EU to 21% but cut its wins to 29%. Military Supremacy at 42% instead of 40% lifts the USA to 21%, but in the matches looked at every one of the extra endings was Russia beating the player, some on turn 6 |
| Zone count unchanged on at most 65% of turns from T8 | **Missed**: USA 68%, Russia 67%, China 73%, EU 78%. Cheaper, stronger or quicker campaigns moved it by a few points at most. More votes are lost and won than in round 4, but now that answers work a held zone stays held, and China and the EU hold about three zones each |
| No zone lost by vote with less than two turns of warning | Met: 0 in 7,200 matches |
| No invasion without a warning | Met: 0 in 7,200 matches |

What else moved:
- Competent Russia wins 60%, was 94%, and the USA 47%, was 78%.
- A competent player finishes 0.3 to 0.9 grand projects a match, was 0.9 to 2.0: stages cost a large realm more.
- On Commander many matches of a passive or claiming player end when a rival signs its ninth treaty.
- In 8 of 200 matches of a competent USA, Russia wins by Military Supremacy between turns 7 and 15 (ISS-237).
- As rivals the USA and the EU use their own order about once a match or less.

**Left for after v3**
- For the owner to decide: whether real leaders appear in shared pictures (ISS-120), and the AI model named in the credits and the README (ISS-215).
- Needs people or devices: frame rates on real hardware (ISS-082), Safari, Firefox, real phones, screen readers and the sound (ISS-152).
- Features: unlocks for map styles, music and scenarios (ISS-124, ISS-220), ice that gates movement (ISS-127), treaties and deals as contracts (ISS-128), undo (ISS-134), exclusive technology upgrades (ISS-234).
- Technical: `vitest` needs its next major version (ISS-174), size of a match (ISS-196), the "quiet arsenal" agenda (ISS-199).
- Balance: the zone count that stands still (ISS-216), endings of the USA and the EU (ISS-217), early military defeats (ISS-237), Russia on Observer and the EU on Commander (ISS-198).

**Not checked:** nobody has listened to the new music. Safari, Firefox, real phones and a real screen reader. Frame rates. Every browser run used headless Chromium, played by scripts, so whether the round is more fun still needs people.

### Final audit

What a full playtest and a last check of the code found once round 5 was put together. Only documents and one browser check changed in this step. The whole report is in [AUDIT.md](AUDIT.md).

- **Holds up:** build, lint and 799 tests pass, and the browser checks do too. No page errors in five whole matches at four sizes. The balance on Diplomat was simulated again and came out the same.
- **Requirements:** 39 verified, 9 done but not confirmed, 7 partial, 2 not started (undo, and ice that shapes the map).
- **New, most serious first:** goals are cut to a few words on busy turns (ISS-238), the reward for a goal is sliced in half (ISS-239), the vote warning says nothing can be done when only influence is missing (ISS-240), and a holder often cannot pay for an answer while economy lies unused (ISS-241). 12 issues were added in all, ISS-238 to ISS-249.
- **To correct:** round 5 says above that a holder who answers every turn keeps the zone. That is true only if the holder can pay for it.
- **Playtest scores out of 10:** playability 8, depth 8.5, visuals 8.5, fun 7.5, cinematic feel 9, wanting one more turn 7. The target of 8 is missed for fun and for one more turn.
- **Not checked:** Safari, Firefox, real phones, screen readers and the sound itself (ISS-152). Frame rates on real hardware (ISS-082).

### Round 5 audit

The work goes on with rounds 6 to 9, so the end of round 5 was looked at once more, this time to plan from it. Nothing in the game changed in this step.

- **Holds up:** the code is the same as in the final audit. Build and lint pass, 799 of 799 tests pass in 6 minutes, and 20 simulated matches in each of the 12 rows on Diplomat agree with the tables above.
- **The bugs of the last playtest are real.** Each was followed to the line that causes it. The vote warning gives up because it takes "cannot pay" for "too late" (ISS-240), and the goals fold because the column gives up room in steps that are too coarse: the second one folds the last open goal and hides the tension meters together (ISS-238, read from the code, not yet proven by a fix).
- **New measurement:** how many screens a player clicks through between End turn and the first order, on 3,015 turns of competent play. 60% of turns need one, 30% need three or more, 7% five or more, and the longest needed eight. On the 60%, that one screen is a full window that often has little to say (ISS-262).
- **The world has moved.** [GEOPOLITICS.md](GEOPOLITICS.md) is the sourced brief of what is true in December 2026. The game still starts in 2030 with a cast of 2025. It becomes a requirement of its own, REQ-058.
- **Humour** becomes a requirement too, REQ-059. A reading of all texts found leaders, stories and headlines in good shape, and crises, achievements and advice flat (ISS-258).
- **A trap in the brief:** two of the treaties it proposes would have made the USA and China allies in the eyes of the rules. Corrected before anyone built it.
- **Reopened:** the size of the pictures (ISS-085). `docs/v3/qa` is 72 MB. From now on at most 12 new pictures a round, each under 200 KB.
- **Now 262 issues:** 209 verified, 9 done but not fully confirmed, 27 in progress for round 6, 17 open.

**Round 6, "Tomorrow's news, faster turns":** the match opens on today's news with leaders who are in office, a turn gives control back at once, money can defend a zone, ice opens routes, and the jokes remember what you did. Interfaces are in [CONTRACTS.md](CONTRACTS.md), section 8.

### Round 6: tomorrow's news, faster turns

**The match opens on today's news**
- A match runs from summer 2027 to winter 2036. Matches begun before, and careers from before, keep the years they were played in.
- The leaders are those in office. Jens-Frederik Nielsen speaks for Greenland, Andy Burnham and Friedrich Merz replace two who have left, and a Permanent Participant of the Arctic Council replaces the elder who spoke in proverbs. She writes the minutes.
- Starting relations and treaties follow the news: Washington and Copenhagen are allies who no longer finish each other's sentences.
- Ten new world events, each with headlines from all three outlets, and one dry fact for every zone.
- All eleven older crises are rewritten and three are new: a ship under arrest, a base with no date, and a rehearsal under the ice.

**A turn hands back control**
- Nothing opens after a quiet turn. A slip over the map says where you stand, what a rival did and what comes next, and leaves with your first order. The full briefing is one click away, and a setting brings it back for every turn.
- An answer to a crisis is told once: at the top of the next question, on one page together with its reward and the leader's line, or on the slip.
- A crisis choice without risk is one click. One with risk is still two. Keys 1 to 4 choose, Enter confirms. On a phone the first tap opens a choice.

**Ice decides**
- A zone freezes when it has too many months of ice for the season. It then takes icebreakers, the same number for every power: without them there is no claim, no toll, no shipping income, and no surface fleet sails in. Attacks are never forbidden, but fleets fight at 80%.
- As the ice melts the Northern Sea Route, the Northwest Passage and, sometimes, the route over the pole open for good. Shipping there pays half as much again, everybody may campaign there for three turns, and the whole map sees it happen.
- Extraction and new fields melt a little ice. A green standard and a year without drilling give some back.
- Rivals order icebreakers when they are frozen out of something they want.

**Money talks**
- Where influence is missing for a campaign or an answer, economy pays the rest, at 5 for each point. The same rule holds for rivals.
- "Nothing can stop it now" appears only when that is true.

**More ways for a match to end**
- Each power has one early victory that is nearer for it than for the others. The Objectives panel names it and says why, without mercy.

**The board**
- Goals show their full titles on busy turns, a reached goal has its own place, and the numbers of the race add up.
- The guide leaves the top bar alone on phones, a vote is told once in the film of a match, and no stamp or mark covers a number or a name.

**The jokes remember**
- Twelve running jokes. Half of them start from something that happened in your match and name the turn. A café on an arrested ship and a base without a date come back in the epilogue.
- Advisors, crises, achievements and battle surprises have been rewritten to be read twice. The advisor says the fact first and the joke after it.

**Every rule that changed**

| Rule | Before | Now |
|---|---|---|
| Paying for a campaign or an answer | Influence only | Influence first, then 5 economy for each point that is missing |
| Answering the same campaign again | 15 influence each time | 15 more for each earlier answer |
| Who may start a campaign | Only a power that is behind | Also anybody, in the zones of a route that opened in the last three turns, with 10 more support an order |
| Military Supremacy | Rivals below 40% of your forces | Below 30%, for Russia 33%, and counted from turn 8 |
| Economic Leadership | 180 income | The same, for China 130 |
| Grand Alliance | 9 treaties | The same, for the EU 7 |
| Climate Science Leadership | 2 final technologies, legitimacy 80 | Legitimacy 85. For the USA 1 technology, held for 4 turns |
| Arctic Hegemony | From turn 1 | Counted from turn 8 |
| Ice convoy (Russia) | Takes 20 support off each campaign | Takes 15 |
| Frozen zones, sea routes, ice from drilling | Did not exist | See `ICE` in `src/game/ice.ts` |

**Balance on Diplomat**, 200 matches a row, competent player. Before is the table of round 5.

| | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Wins, before | 47% | 60% | 44% | 36% | |
| Wins, now | 51% | 60% | 42% | 40% | 35-60%, met |
| Not decided on points, before | 7% | 18% | 33% | 9% | |
| Not decided on points, now | 23% | 31% | 31% | 42% | 15%, met |
| Zone count unchanged from turn 8, before | 68% | 67% | 73% | 78% | |
| Zone count unchanged from turn 8, now | 60% | 60% | 67% | 74% | 65%, **missed for China and the EU** |
| Passive player wins | 1% | 0% | 0% | 0% | Under 5%, met |
| Claims on two turns, then waits | 0% | 0% | 0% | 1% | Under 25%, met |

- **Read it with care:** the competent player of the simulation has also learnt something. It pays with economy, collects treaties as the EU and builds forces as Russia. Part of the change is the player and not the rules.
- **How they end:** USA science 16%, economy 5%; Russia military 21%, science 6%; China science 16%, economy 9%, treaties 7%; EU treaties 31%, economy 10%. The rest on points.
- **Starting relations** were simulated on their own, 60 matches a row, old against new: wins USA 48% and 57%, Russia 53% and 53%, China 35% and 47%, EU 47% and 47%. No target was lost, so they stay. They are in a commit of their own.
- **The cost:** the player finishes fewer grand projects, 0.1 to 0.5 a match instead of 0.3 to 0.9, because campaigns eat what projects need (ISS-264).

| 100 matches a row, competent player | USA | Russia | China | EU |
|---|---|---|---|---|
| Observer: wins | 67% | 72% | 54% | 31% |
| Observer: not on points | 20% | 47% | 26% | 26% |
| Commander: wins | 46% | 45% | 33% | 30% |
| Commander: not on points | 17% | 27% | 28% | 29% |

The levels lie closer together than before. The EU gains nothing from an easier one (ISS-198).

**How it was checked:** whole matches with every power at four sizes, two of them on a phone, without a page error. At most two screens followed on 89 to 100% of their turns, never more than three. Before, 30% of turns needed three or more. Saves from rounds 1 to 5 were loaded and played to the end, the crash script survived 10 of 10, and all browser scripts pass. New script: `qa/round6-play.cjs`.

**Missed:** the first turn of a match now downloads 434 KB, against a limit of 410 for this round (ISS-263). It is the text and the ice. No person has played the round yet.

### Round 6 audit

What the playtest and a second look at the running game found. Nothing in the game changed in this step.

- **Holds up:** build, lint and all 1031 tests pass. No page errors in the playtest or in one more whole match. Turns hand control back: at most two screens on 89 to 100% of turns, and on 7 of 19 turns of the extra match no window at all. The news of today, the ice, the prices in votes and the running jokes work as claimed.
- **Simulated again**, 40 competent matches a row: 20, 35, 30 and 35% do not end on points, and the zone count stands still on 64% (Russia), 67% (China) and 75% (EU) of turns from turn 8. That fits the reported numbers.
- **Reopened:** goal titles are still cut on busy turns (ISS-238), the reward card pushes the goals under the advisor (ISS-239), "7 more alerts" on turn 2 (ISS-261), and all five whole matches in the browser ended on points (ISS-217).
- **New, most serious first:** nothing on the screen says that somebody is about to win early (ISS-276), a power far behind is told to "overtake EU on points" with 83 points against 459 (ISS-277), the left column (ISS-268) and the briefing (ISS-269) do not fit, the vote warning is a paragraph (ISS-270), the late map is a thicket (ISS-275), and the first two turns of Russia decide too much (ISS-279). 13 issues were added, ISS-268 to ISS-280.
- **Playtest scores out of 10:** playability 8, depth 8.5, visuals 8 (down from 8.5, for the clipping), fun 8 (target met for the first time), one more turn 7.5, cinematic feel 9.
- **Humour:** it survived and grew. Best: "Russia calls it piracy. The judge calls it Wednesday." and "It has been there long enough to receive post." Flattest: "A little quicker to move against you." and "Achievement: Ice Legs. Finish a match." The flattest are rewritten in round 7 (ISS-278).
- **Not checked:** a person playing, the sound, other browsers, real phones. Bots gave all orders, so the scores for fun are read off the screens.
- **Round 7, "A finish line":** a countdown when a win is near, ambitions declared in Act II, treaties that end and pay, rivals that offer deals and impose sanctions, a choice between two technologies, undo, and a board and a briefing that fit. Interfaces are in [CONTRACTS.md](CONTRACTS.md), section 9.

### Round 7, taking stock

Round 7 was stopped in the middle and then taken up again. Before planning the rest, its unfinished files were put together and tried. Nothing in this step is in the game yet.

- **How far it is:** all six parts are nearly there. Build and lint pass, 1225 of 1233 tests pass, 3 are skipped and 5 fail (ISS-282). Ten whole matches in the browser, with all four powers and at four sizes, ran without a page error.
- **Seen working:** the countdown as strip, card and first line of the briefing, and matches that end on the turn it says. Ambitions of all four powers. The Contracts tab. Undo, with an identical save afterwards. A left column and a briefing that fit. A map that can still be read on turn 15.
- **What is left, most serious first:** the EU wins too often and as early as turn 10 (ISS-281), three modifiers promise more than they do (ISS-283), the choice of an ambition is hidden one click behind the race (ISS-284), the first turn is 479 KB (ISS-286).
- **Added for round 8:** rivals hardly ever attack the player, before round 7 and after it (ISS-291).

Simulated on Diplomat, 100 matches a row, competent player, round 6 against the joined files of round 7:

| | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Wins | 48 > 57% | 57 > 41% | 44 > 40% | 36 > **64%** | 35-60% |
| Not decided on points | 25 > 56% | 27 > **32%** | 34 > **22%** | 38 > **67%** | 35-60% |
| Turns from turn 8 without a change in zones | 60 > 53% | 61 > 59% | 66 > 58% | 74 > 65% | 65% or less |
| Grand projects finished | 0.1 > 0.4 | 0.4 > 0.7 | 0.5 > 0.5 | 0.4 > 0.8 | 0.4 or more |

Passive players win 0% and claiming players at most 1%. Observer gives 62, 55, 49 and 65% wins, Commander 49, 24, 18 and 55%. No unwarned invasion, no vote with too little warning and no error in 2,000 matches.

### Round 7: a finish line

**A match can now be won, and seen coming**
- **An ambition.** From turn 7 you choose what you want to win by, from at most three goals that can still be reached. It is one press on the goal in the left column, costs no action, gets that goal a little nearer and pays you three times on the way. It cannot be taken back. Rivals declare too, from the end of turn 7.
- **One countdown.** When somebody is close to an early win, one red panel says who, how, in how many turns, and which of your orders would spoil it, with the price. The same news comes as a card at the end of the film, in the briefing, from the advisor and under End turn ("The EU wins when you do").
- **Emergency session.** A new order that sets the clocks of one power back by a turn. It costs an action and 25 influence, 15 more each time. Rivals call them about you.
- **Nobody wins before turn 13.** The clocks of all early victories start on turn 12.
- The last word of a match fits the way it was won, and a rival one turn from winning cannot keep it to itself.

**Treaties are contracts**
- A treaty runs 8 turns and pays both sides every turn. In its last 2 turns it can be renewed for 5 influence, or made permanent for 15. Treaties that end on the same turn are renewed with one press.
- Either side can give notice. Rivals in a crisis do, and say so a turn ahead.
- A new tab, Economy > Contracts, lists every treaty, deal and sanction with what it pays and when it ends.
- Rivals offer you trade deals and impose sanctions with a stated reason and an end. They pay your prices, with their own actions.

**New choices**
- **Undo** (button or U) takes back the last order of the turn, unless dice were rolled or a secret was seen. Then it says why not.
- **Two pairs of technologies exclude each other:** polar research stations or listening stations, icebreakers built at home or bought from a friend. There are 28 technologies, and 26 can be had in one match.
- **Two new stories** ("The field in Frederikshavn" and "Block twenty-three"), which makes eight, and three modifiers: Signed and disputed, Waiver season, Forty days.

**The map moves later on**
- A great power with too many zones has one restless zone at a time, where anybody can campaign and support grows by itself.
- A great power with one zone or none can campaign in the zones of the leader without being a neighbour. Whoever came second in a vote keeps half of its support there.
- One zone of a power is counted at a time, so that nobody loses three in one evening.
- Rivals send armed icebreakers to hold a channel open.

**The screen**
- The left column fits: no goal title is cut and nothing lies under the advisor at 1440x900 and 1366x768. The reward for a goal lies over that goal. Warnings are one per kind, four at most.
- The briefing shows all four powers, the numbers, the headline and Continue without scrolling. The headline has a column of its own beside its drawing.
- The late map has fixed places inside each zone for its name, units, campaign and works. Ice is marked only where it is closed to you. Grand projects have a sign that fills with each instalment.
- On phones the first order of a zone is in view as soon as you tap it.
- Never more than three screens after a turn: the card of an act or a countdown now counts as one of them.
- The answer to an order leaves the Actions panel with the turn. It used to stay for the rest of the match, with old numbers.

**Words**
- New: last calls and last words for each goal and power, an account of your ambition and of treaties in the epilogue, a running joke about the emergency session, asides for all 28 technologies, clauses for the treaties, and lines for each advisor on the countdown. The flattest lines of round 6 are rewritten.
- The EU has a named leader. Nine crises name the power you get on with worst, no longer always Russia or the USA.

**Smaller first turn:** 433 KB instead of 479 (limit 450), the title 74. Headlines, leaders' lines and running jokes come with the first End turn, or at once when a match is resumed. Without a network the news is told in plain words and set again when the headlines arrive.

**Rules and numbers that changed**

| Rule | Round 6 | Round 7 |
|---|---|---|
| Arctic Hegemony | 12 zones, 2 turns, from turn 8 | 9 zones, 2 turns, from turn 12. Declared: 7 zones |
| Economic Leadership | 180 (China 130), 3 turns, any time | 160 (China 126), 3 turns, from turn 12. Declared: 5 less, 2 turns |
| Grand Alliance | 9 treaties (EU 7), 3 turns, any time | The same, from turn 12. Declared: one treaty less, 2 turns |
| Military Supremacy | rivals below 30% (Russia 33%), 2 turns, from turn 8 | 30% (Russia 40%), 4 turns, from turn 12. Declared: 37% (Russia 47%), 3 turns |
| Climate Science Leadership | 2 final technologies (USA 1 for 4 turns), legitimacy 85, any time | The same, from turn 12. Declared: legitimacy 80, and one turn less where it takes more than two |
| Arctic Peace | 5 turns, from turn 8 | 4 turns, from turn 12. Declared: 3 turns |
| A campaign order | 20 influence, 5 economy for one influence | 15 influence, 4 economy for one influence |
| Rest of a zone after a vote | 2 turns | 1 turn |
| Observer | 60 economy, 40 influence for you | 40 and 90, and rivals declare no ambition |
| Commander | 90 economy, 60 influence for each rival | 110 and 80, a fourth action every 3 turns, more attacks on you |
| Difficulty stars | Russia 1, USA 2, China 3, EU 4 | Russia 1, China 2, USA 3, EU 4 |

**Balance**, simulated on the finished tree, competent player. Diplomat with 200 matches a row and all three kinds of player, the others with 100.

| Diplomat | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Wins | 49% | 50% | 58% | 44% | 35-60% |
| Not decided on points | 46% | 41% | 47% | 45% | 35-60% |
| Turns from turn 8 without a change in zones | 54% | 62% | 59% | 62% | 65% or less |
| Grand projects finished by the player | 0.5 | 0.7 | 0.5 | 0.9 | 0.4 or more |
| Most common early win | science 22% | military 29% | economy 45% | treaties 29% | |

| Wins | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Observer | 70% | 77% | **54%** | 79% | 55-80% |
| Commander | 45% | 42% | 43% | 39% | 25-45% |

- Six of the seven ways to win came up in the 800 competent matches on Diplomat. Peace did not, see below.
- The earliest early win was on turn 13. The median turn of a rival's early win is 15 or later in every row on Diplomat, 14 in one small row on Commander (China against Russia, 2 matches).
- Passive and claiming players won none of 1,600 matches. No unwarned invasion, no vote with too little warning and no error in 3,200 matches.

**How it was checked:** thirteen whole matches at player speed with all four powers and at four sizes, and sixteen more with a ruler on every screen at 1440x900 and 1366x768, none with a page error. No goal title was cut, nothing lay under the advisor, and every briefing showed all four powers. Three of the thirteen ended early, by Military Supremacy (turn 16), Economic Leadership and Arctic Hegemony (both turn 15), each announced turns before. At most two screens followed on about nine turns of ten. One order was taken back in each match, and the save was the same as before. Saves from rounds 1 to 6 load and play to the end, the crash script survived 10 of 10. New scripts: `qa/round7-play.cjs` and `qa/round7-fit.cjs`, pictures in `qa/round-7`.

**Missed or left**
- Arctic Peace has never ended a competent match on Diplomat, and Hegemony is won by rivals only (ISS-292). Both are offered only when they can still be won.
- The scripted player never takes a trade deal that a rival offers, so its effect on balance is not measured (ISS-293).
- Early endings leave less time for the ice: two sea routes open in about two matches of three (ISS-294).
- Rivals still attack the player rarely: 0.6 to 1.2 announced attacks a match on Diplomat, most of them called off (ISS-291).
- No person has played the round yet.

### Round 7 audit

What the playtest and a second look at the running game found. Nothing in the game changed in this step.

- **Holds up:** build, lint and all 1270 tests pass. No page errors in the playtest or in one more whole match (China, 1440x900): countdown on turn 15, two emergency sessions, a treaty signed and renewed, one order taken back without a trace, at most two screens on 95% of turns. The playtest simulated Diplomat again, 200 matches a row, with the same results as reported.
- **Best of the round:** the countdown. "The USA wins this turn", "One order still helps: the emergency session" and an End turn button that reads "The USA wins when you do" give the last turns a tension they never had.
- **Reopened:** the late map is still crowded on turns 16 to 19 (ISS-275, in part). REQ-013 goes back to partial: a card of the guide stays on the map for the whole match when its step is ignored (ISS-298).
- **New, most serious first:** card text shows below the button that declares an ambition on small phones (ISS-297), the guide never lets go (ISS-298), the button that launches an attack is under End turn at 360x640 (ISS-299), the military sheet covers the board at 844x390 (ISS-300), and between the declaration and the countdown nothing leads the player (ISS-304). 11 issues were added, ISS-297 to ISS-307.
- **Playtest scores out of 10:** playability 8, depth 8.5, visuals 8, fun 8, one more turn 7.5 (target 8), cinematic feel 8 (9 in round 6; the playtest gives no reason, so it is something to watch).
- **Weak play** ran to turn 20 and lost on points three times of three, without much warning. The odds of round 8 answer that (ISS-305).
- **Humour:** still sharp. Best: "Officially it never happened. Unofficially there is a T-shirt." and "I hear China is near-Arctic now. By that rule I am near-tall." Flattest: the towel in the very first advice, "There is always another count, and it begins at zero." and "The invoices are in the post." They are rewritten in round 8 (ISS-307).
- **Not checked:** eighteen rows of round 7 one by one, the levels Observer and Commander in the browser, the daily operation, and as ever a person playing, the sound, other browsers and real phones.
- **Round 8, "Something at stake every turn":** one line to win by with its order marked on the map, a bookmaker whose odds move every turn, ultimatums and rivals that mean them, four short scenarios, map styles, and phones that show everything. Interfaces are in [CONTRACTS.md](CONTRACTS.md), section 10. The smaller first turn moves to round 9.

### Round 8: something at stake every turn

**One line to win by**
- From turn 7 the goal for the match stands first and largest: its name, how far it is, what the next step pays, and under it the one order that brings it closer, with the price and what it adds. One press gives it. Orders that roll dice open their page instead, with the partner already chosen.
- When it cannot be done yet, the line says what is missing and when ("15 influence are needed and you have 9").
- A white arrow and a beam of light mark the zone on the map. No other mark looks like it.
- The other two goals are one line each. On phones the closed strip shows the line and a button with the price.
- Only one thing raises its voice: the countdown first, then an ultimatum or a vote, then the line. Under a countdown the alerts go quiet.

**Rivals make demands, and mean them**
- Every announced attack on you is now an ultimatum with a demand: money, influence, notice on a treaty, the end of a campaign, or your word to leave a zone alone.
- You can pay, refuse, or call the bluff for 15 influence. If it was a bluff, the rival loses legitimacy and you gain influence. If not, it comes, and is harder to stop. Two bars show how likely it is to attack and to win, and move as you fortify.
- It is an offer in the Actions section, not a window. One at a time, with a pause after each.
- All three newsrooms report what became of it, and two running jokes bring it up again later.

**The odds on you**
- After every turn Tobias Ebb of "Ebb & Daughter, Nuuk", who rents out boats and takes no bets, names the odds of all four powers and what moved them. He is invented. His daughter is right more often.
- The Objectives panel shows the odds of the whole match as lines. The ending recalls the longest odds the winner ever had, or the favourite who lost.
- Whoever is losing is told by turn 12, with one way back or the plain statement that there is none.

**Four short scenarios**, open from the start, 7 to 10 turns each, with three orders from above and up to three stars
- January 2026 (USA), The Winter Convoy (Russia), Purely Scientific (China) and Twenty-Seven Jumpers (EU). The first and the last begin with facts from [GEOPOLITICS.md](GEOPOLITICS.md), the other two are set in 2032 and 2031 and are invented.
- The orders stand at the top of the Actions section. The best stars are kept in the career. Rematch starts the same scenario again.

**The map**
- Three looks to open by playing: Sea chart (finish a match), Night pass (win one) and War room (see three endings). They change at once, under Settings. Colours and marks of the powers stay the same.
- In Act III what does not concern you shrinks to dots, the units of one owner stand as one marker, and sea lanes fade. Pointing, tapping or zooming in brings it all back.
- When an attack on you is announced, the map goes dark around the two zones.

**The daily operation** has a headline and a briefing of its own, 72 in turn, 18 for each power. No date's match has changed.

**Phones and the guide**
- The choice of an ambition has a title, and nothing shows under its button. The button that launches an attack names its target and is always in view, also at 360x640. On a phone on its side the board stands beside the sheet, not under it.
- A card of the guide leaves after two turns, with one dry goodbye.

**Words:** over 110 remarks of the bookmaker, press releases of every power for its ultimatums, headlines for them, one remark for each number of stars in each scenario, and the eighteen flattest lines of round 7 rewritten.

**Rules and numbers that changed**

| Rule | Round 7 | Round 8 |
|---|---|---|
| Announced attack on you | A tenth are bluffs, no demand | An ultimatum. 10 to 65% are bluffs, and the card shows the chance |
| Economic Leadership for China | 126 | 139 |
| Military Supremacy for Russia | 40% | 39% |
| Legitimacy for Climate Science Leadership | 85 | 88 |
| Arctic Peace | Offered with two calm friends | Offered to you from one. Once declared, whatever calms a great power counts 1.5 times |
| Campaign in the leader's zones for a power without a zone | From turn 5 | From turn 3, with 10 more support an order |
| Ice | A month of open sea for 5 points of ice | For 4 points |
| Diplomat | Rivals slip 14% of the time | 9% |
| Commander | 110 economy and 80 influence for each rival, a fourth action every 3 turns | 140 and 110, every 2 turns. Each of your zones beyond the third costs three times as much, and your countdown to an early win is one turn longer |
| Difficulty stars | China 2, USA 3 | USA 2, China 3 |

**A finding about round 7:** its "nine of ten attacks called off" was mostly a fault in the report. After a won invasion the plan stayed open and was then counted as called off. In truth most of them came (ISS-291).

**Balance**, simulated on the finished tree, competent player: Diplomat 200 matches a row, Observer 100, Commander 200.

| Diplomat | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Wins | 60% | 56% | 57% | 43% | 35-60% |
| Not decided on points | 35% | 35% | 51% | 43% | 35-60% |
| Turns from turn 8 without a change in zones | 55% | 61% | 58% | 64% | 65% or less |
| Grand projects finished by the player | 0.7 | 0.8 | **0.3** | 1.1 | 0.4 or more |
| Ultimatums a match | 2.5 | 1.8 | 2.1 | 1.7 | |
| Attacks that came | 0.5 | 0.5 | 0.5 | 0.3 | 0.4 or more |

| Wins | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Observer | 67% | **83%** | 59% | 74% | 55-80% |
| Commander | 43% | 38% | 30% | 33% | 25-45% |

- Before the longer countdown the USA won 51% on Commander. Dearer zones alone did not help, and more actions for rivals helped nobody but the player: they spend them on each other.
- Passive and claiming players win 0-1% on all three levels. The earliest early win was on turn 13. No unwarned invasion and no error in 5,200 matches.

**Weight:** the first turn is 449 KB (limit 450), the title 75. To stay under it the ultimatum, the log and the smaller pages of the title now load when they are needed.

**How it was checked:** build, lint and all 1383 tests pass. All four scenarios were played from the title to the stars at 1440x900 and 360x640. Whole matches at player speed with all four powers and at four sizes ran without a page error, with at most two screens after 89% of turns and never more than three (79% in the one match with the EU). One turn on which a countdown, an ultimatum, a pact and four alerts came together was looked at in four sizes, and gave two repairs (ISS-313, ISS-314). Ten saves from rounds 1 to 7 load and play to the end, four of them with an open attack plan. The crash script survived 10 of 10. The scripts `opening`, `turn`, `features`, `edges`, `ground`, `overlap`, `endings`, `round5-*` and `round7-*` pass, and so do the new ones: `round8-spine`, `round8-desk`, `round8-map`, `round8-fit` and `round8-scenarios`. Pictures are in `qa/round-8`.

**Missed or left**
- **A player who does nothing but press the button of the line wins too often:** 84 of 96 matches on Diplomat and 71 of 96 on Commander from turn 7 on, the EU every time. The scripted player that the numbers are balanced with does not follow its goal as closely. The most important thing to look at in round 9 (ISS-308).
- Several numbers sit on the edge of their band (ISS-309).
- A passive China or EU is never threatened, because it has nothing to take (ISS-310).
- Arctic Peace is much easier for China than for the others (ISS-311).
- The favourite of turn 16 wins 60% of all matches only when those already decided are counted. Of those still open it is about half (ISS-312).
- Music tracks as unlocks stay out (ISS-220).
- No person has played the round yet.

### Round 8 audit

What the playtest and a second look at the running game found. Nothing in the game changed in this step.

- **Holds up:** build, lint and all 1383 tests pass. No page errors in the playtest or in one more whole match (Russia, 390x844): at most two screens on 93% of turns, countdown on turn 13, two emergency sessions, a treaty signed and renewed, one order taken back without a trace. 800 matches on Diplomat were simulated again, 100 a row, with results like those reported: 59, 56, 56 and 44% wins, 36 to 46% not decided on points, 1.7 to 2.5 ultimatums a match.
- **Best of the round:** the scenarios, "the best new reason to start again", the bookmaker, who gives every turn a verdict, and a late board that can be read.
- **Reopened in part:** the line to win by (ISS-304), and with it REQ-061. "Open" on "Sign what Greenland has put on your desk" opens some other offer (ISS-316), and the line goes on asking for orders after the goal is met (ISS-317).
- **What costs the fun:** pressing the button is close to enough to win (ISS-308). Three treaties, three talks or three times "Build Ground Forces" and End turn, without a dilemma, and ultimatums hardly show up for whoever plays like that.
- **Measured for round 9**, 96 matches from turn 7 on, the three ambitions in turn: the line as it is wins 62. Limited to two orders a turn it wins 45, to one order 21, and one order followed by any legal ones 23. So the line shrinks to one order, and the same order again in a turn has to cost more.
- **New:** 11 issues, ISS-316 to ISS-326. Besides those above: the arrow under the buttons of the map, a sheet that leaves only coast, a quote cut in the slip, two likelihoods that seem to contradict each other, a paragraph where a list should be, the flattest lines, and four measurements that nobody has made.
- **Playtest scores out of 10:** playability 7.5 (8 in round 7), depth 8.5, visuals 8.5 (8), fun 7.5 (8), one more turn 7.5 (target 8), cinematic feel 8.5 (8).
- **Humour:** still the strength of the game. Best: "The ships have applied for citizenship of the ice." and "Diplomacy with nobody in particular is a press conference." Flattest: "Why not?" under the emergency session and "The hall gets to its feet."
- **Not checked:** scenarios with two and three stars on the screen, frame rates, and as ever a person playing, the sound, other browsers and real phones.
- **Round 9, "It takes two to win":** the last round. One order a turn from the line, rivals that work against a declared goal, a dearer second helping, and the balance set again. Everything else is repair and proof. Interfaces are in [CONTRACTS.md](CONTRACTS.md), section 11.

### Round 9: it takes two to win

**One order a turn**
- The line to win by asks for one order a turn. When it is given, the line ticks itself off, says so in one dry sentence, and names two different uses for the actions that are left.
- When the goal is met, the line says what holds it and what would undo it, and stops asking.
- "Open" on the line, on an alert and on a goal unfolds the offer that it names and marks the answer. It used to open whatever card came first.
- What an alert already asks for is not repeated below it. The line then says "First the vote above".

**A rival answers your goal**
- Once you have declared what you want to win by, a rival works against it, three or four times a match on Diplomat and about twice on Observer. It courts your treaty partner, undercuts your harbour, reads out your defence budget or finds an error on page 212 of your ice study.
- The card under Actions names the set-back with its number and two answers, each with a price of another kind: money, influence, legitimacy, or an action and tension. Silence costs you a part of the goal.
- It is never a window, never comes beside an ultimatum or under a rival's countdown, and never for a goal that is lost already.
- Three newsrooms, the four leaders, your advisor, the bookmaker, a running joke and the epilogue all have something to say about it.

**The same order again costs more**
- The second treaty, unit, round of talks, motion or trade deal of a turn costs half as much more, the third twice the price. The button says why. Rivals pay the same.

**Phones and the first screen**
- Nothing lies under the buttons of the map any more: on an upright phone they stand in a row beside the legend.
- An open sheet leaves a strip of map with the zone that matters and its name, and gives the old view back when it closes.
- The slip never cuts a sentence in the middle of a line.
- Each difficulty level lists its rules as points instead of one paragraph.
- The ultimatum shows one bar in three parts: a bluff, stays at home, comes.

**Words:** 48 headlines, 24 lines for the leaders and 20 for the advisors about countermoves. The flattest lines of round 8 are rewritten. An idle player no longer hears the count of his orders, but the story of the gulls on the bookmaker's slate.

**Rules and numbers that changed**

| Rule | Round 8 | Round 9 |
|---|---|---|
| Same order again in one turn | Same price | Half as much more each time, for everybody |
| Economic Leadership for China | 139 | 155. Declaring it takes 20 off instead of 5, for every power |
| Grand Alliance | 9 treaties, EU 7 | 10, EU 9 |
| Military Supremacy for Russia | 39% | 34% |
| Climate Science Leadership | Legitimacy 88, USA 4 turns | 93, USA 6 turns |
| Arctic Peace, once declared | Calming counts 1.5 times | Twice, for China 1.4 times |
| Observer | 90 extra influence | 60 |

**Balance**, simulated on the finished rules, competent player, 200 matches a row:

| Diplomat | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Wins | 54% | 56% | 56% | 53% | 35-60% |
| Not decided on points | 37% | 41% | 54% | 45% | 35-60% |
| Turns from turn 8 without a change in zones | 61% | **66%** | 56% | 60% | 65% or less |
| Grand projects finished by the player | 0.4 | **0.3** | 0.5 | 0.9 | 0.4 or more |
| Attacks that came | 0.5 | **0.35** | 0.55 | **0.2** | 0.4 or more |
| Countermoves a match | 3.3 | 3.8 | 3.6 | 3.8 | 3 to 5 |

| Wins | USA | Russia | China | EU | Target |
|---|---|---|---|---|---|
| Observer | 78% | 75% | 67% | 57% | 55-80% |
| Commander | 45% | 40% | 35% | 26% | 25-45% |

From turn 7 on, 100 matches a row, the three ambitions in turn:

| Diplomat | USA | Russia | China | EU | Together | Target |
|---|---|---|---|---|---|---|
| Only the order of the line | 34% | 22% | **8%** | 40% | 26% | 15-45% |
| The line and its ideas | 35% | 25% | 18% | 49% | **32%** | 35 hoped for |
| The order of the goal, as often as it goes | 24% | 45% | 44% | 50% | 41% | 70% at most |
| Any legal order | 1% | 0% | 0% | 1% | 0% | less than the line |

- On Commander the line alone wins 7% and the repeated order 26% (50% at most).
- Passive and claiming players win 0 to 2% on all three levels. The earliest early win was on turn 13. No unwarned invasion and no error in 8,400 matches.

**Weight:** the first turn is 433 KB (449 in round 8, limit 445), the title 75. The line, all offer cards, the late tips and the briefing load when they are needed.

**Measured for the first time**
- Answer to an order, 36 presses at each of two sizes: median 47 ms and 58 at worst at 1440x900, 27 and 40 at 390x844, against 200 (headless Chromium, no graphics card).
- Transitions and contrast on 55 screens: 189 transitions and entrances, all within 150-300 ms, and 3962 lines of text of which one is below 4.5:1, the word "Arctic" in a thumbnail of the settings.
- The log against the map: twelve matches rebuilt from the log alone, turn by turn. Two events were missing and were added: a treaty that ends between two others, and a treaty signed through an offer.

**Fixed while putting the round together**
- The row of signs of a selected zone could touch the name of its neighbour (ISS-327).
- A rival no longer attacks a goal that cannot be won any more, and "Answer the EU about the EU" is gone (ISS-328).
- An alert that grows makes the left column fit itself again, and no scroll bar flashes up beside it when sparks fly.

**How it was checked:** build, lint and all 1473 tests pass. Whole matches at player speed with all four powers at four sizes ran without a page error, with at most two screens after 93% of turns and never more than three. All four scenarios were played at 1440x900 and 360x640. Fourteen saves from rounds 1 to 8 load and play to the end. The crash script survived 10 of 10. The scripts `opening`, `turn`, `features`, `edges`, `ground`, `overlap`, `endings` and those of rounds 5 to 9 pass. `round7-fit` now waits until the sparks of an order are gone, which it had taken for text that does not fit. Pictures are in `qa/round-9`.

**Missed or left**
- China hardly wins by the line alone, and nobody does on Commander (ISS-329). Four numbers sit just outside their band (ISS-330).
- A countermove is nearly always worth answering, so the choice is which price to pay (ISS-331).
- The bookmaker's favourite of turn 16 is right in 53% of the matches still open. 60% cannot be had honestly (ISS-312).
- The first turn is still far from the 300 KB of the plan (ISS-196).
- No person has played the round yet, and it has no playtest scores.

### Final audit, after round 9

What the playtest and a second look at the running game found. Nothing in the game changed in this step.

- **Holds up:** build, lint and all 1473 tests pass. No page errors in seven matches of the playtest and two of the audit. One button no longer wins: all seven matches that followed it were lost.
- **Best of the round:** the card of a countermove, with "a named villain, a stated loss and two prices".
- **What holds it back:** on an upright phone the choice of a goal can stay unseen for the whole match (ISS-333), and before the choice the line offers an unrelated order with a blue button (ISS-334). Without a goal no rival ever works against it. REQ-061 is partial again.
- **Found by simulating again:** a competent USA has economy or influence at its cap on 28% of turns, against 5% with the rules of round 8 (ISS-338). REQ-056 is partial again.
- **New:** 12 issues, ISS-333 to ISS-344.
- **Playtest scores out of 10:** playability 7.5, depth 9 (8.5 in round 8), visuals 8.5, fun 7.5, one more turn 7.5 (target 8), cinematic feel 8.5.
- **Humour:** still the strength of the game. Best: "The EU has sent Norway eleven identical fruit baskets. The card on each says 'You deserve better annexes'." and "Bering Strait (US) writes that the road you promised has arrived as a photograph of a road." Flattest: the remarks under the line, which come up to three times a match (ISS-342).
- **Set right in the documents:** v3 is live. Rounds 1 to 8 were merged on 25 December, and the play link serves them, together with a repair of the ship on the title, which phones drew in pieces.
- **Not checked:** the sound, other browsers, real phones, frame rates, and people playing.

### Round 9 audit

A second look before round 10. Nothing in the game changed since the final audit above, so this step checks the wishes of the owner against the running game.

- **Holds up:** build and lint pass, all 1473 tests pass in a little over ten minutes. Three turns as the USA and as China at 412x915 without a page error. Round 9 is still not in `main`.
- **From a real phone, for the first time:** the owner sees pixel pictures with rectangles missing, all over the game. The repair of `13a9161` reaches only the ship on the title. About 25 other hidden canvases have the old setting, and nothing in the game paints them again when the browser has thrown them away (ISS-345, ISS-346). It has not been reproduced here, so whatever round 10 does about it stays unconfirmed until the owner looks again.
- **Reading, measured for the first time** with `qa/round10-words.cjs` at 412x915: 359 new words before the first order as the USA and 998 until turn 4. The longest window shows 155. The page of a new game holds 806 words and How to play 1609 on 17 pages.
- **The map and the chosen zone:** a laptop never goes to it, and only shrinks the board. A phone goes there and does not come back (ISS-348).
- **The guide costs a new player the zone it recommends:** claimed on turn 1, campaigned for by the EU, lost on turn 4, with no word from the guide (ISS-351).
- **For a helper that reads the page:** the zone buttons have good names but lie on top of each other under other controls, so a click on their place misses (ISS-353).
- **Seen again:** ISS-333 and ISS-334, the choice of a goal, in the code.
- **New:** 16 issues, ISS-345 to ISS-360, and six requirements, REQ-063 to REQ-068. No playtest has been held since the final audit, so the scores are the same.
- **Round 10, "Show me":** six streams, one for each wish. Interfaces, budgets and the fixed names are in [CONTRACTS.md](CONTRACTS.md), section 12. Balance waits for round 11.

### Round 10: show me

Six wishes of the owner after playing on a real phone, all six built. No rule changed, except that a match with the walkthrough is kinder for its first turns.

**Whole pictures on phones**
- Every picture that is drawn once and copied now lives in ordinary memory, and on Android so does everything that is redrawn all the time. One place in the code decides it.
- Every scene is painted again when the tab comes back, when the page returns from the browser's cache and after the browser has thrown a picture away.
- **Not confirmed.** The missing rectangles were never seen outside the owner's phone, so the cause is still a theory. To compare: open the game as usual, then with `?pictures=card` in the address, which is the old way. Holes only there mean that the theory is right. `?pictures=memory` forces the new way on any device.

**Tap a zone, fly there**
- The camera glides to a zone in under half a second on every screen size and puts it in the middle of what is free. Closing the card flies back, unless you have moved the map yourself.
- A small card with a pixel picture of the place, one line, who holds it, what it yields, who threatens it, and the best one or two orders with their price. "More orders" has the rest. The picture knows the season, the holder, the ice and the ship at anchor.
- The board no longer shrinks when a zone is open.

**Show me**
- A walkthrough on the real screen in ten steps: a light on the real control, one short sentence, and you do it. It covers the goal, a claim, what you spend, what kills you, a policy, ending the turn, the rivals' film, the briefing, how you lose, and where the next good order is.
- "Skip guide" at every step. How to play starts it in any running match, or on a practice map from the title. Whoever had finished the older guide is offered this one once.
- Nobody campaigns against you before turn 6 of a guided match, so the zone it told you to claim is still yours.

**Cut scenes**
- Nine kinds, 3 to 5 seconds each, at most once a match: first zone, first battle, tension at the danger level, a new act, a rival's ambition, a sea route, a treaty signed, a treaty broken, and the opening (7.5 seconds instead of 16.9). The eleven endings now take 8 seconds or less.
- Any key, click or tap ends them. Never two in a row, never beside another window. Settings has On, First time only and Off.
- A match opens on the map: the greeting of a rival is now a line in the opening, and the window for it is gone.

**Let Claude play**
- On the title and in How to play: choose a power and a level, copy the prompt, paste it into the Claude browser extension and watch. The prompt is made from the names of the real buttons and the real rules, and a test fails when one of them changes.
- For that, every control has a name that stays the same, each zone button lies on its own hexagon, and nothing needs hovering or dragging. A script that knows nothing but the prompt played three powers from the title to an ending.

**Half the reading**

| New words, 412x915 | USA | China | Russia | EU | Target |
|---|---|---|---|---|---|
| Before the first order | 148 | 150 | **152** | 149 | 150 |
| Until turn 4 begins | 323 | 360 | 347 | 308 | 500 |

- Before this round: 359 and 356 before the first order, 998 and 1124 until turn 4, and 155 words in the longest window. That is now 30 at most before you have chosen an answer, and up to 56 after it.
- The briefing is a scoreboard with one voice and one warning. Crises, offers, projects and policies are a line, icons and numbers. Everything else is behind "More", the jokes on the front line first.
- A new game has 77 words on its page (806 before), How to play twelve tiles instead of 17 pages.

**A goal nobody can miss**
- From turn 7 "Choose" stays in view until you have chosen, also under a countdown, and nothing else is offered in its place.
- A goal that is lost is named once, with a farewell, and what is left is called Plan B. The remarks under the line do not repeat in a match.

**Fixed while putting the round together**
- The reward of a goal ran over the edge of its card, a price beside "Last turn" was cut on low screens, and Xi was signed "Jinping".
- With scenes off, or on speed instant, nobody told the rule of a new act. The briefing does now.
- The longer greetings of the four scenarios stand behind "More" on their card.
- On a short phone the page of the ending has three quarters of the screen, not three fifths.

**Rules:** a simulation of 400 competent matches on Diplomat gives the same table as round 9, digit for digit.

**Weight:** title 76 KB, first turn 442 KB (433 in round 9, limit 445). The walkthrough adds about 9 on a first visit.

**Frame times** on an emulated phone, processor four times slower, before and after: the median stays at 16.7 ms everywhere. At 412x915 the 95th percentile of the End turn film went from 50 to 67 ms and that of opening a zone from 49-55 to 72-90, closing one from 141-161 to 81-89. Means are within 8%. There is no graphics card here, so what a real phone does is not known (ISS-363).

**How it was checked:** build, lint and all 1686 tests pass. Whole matches at player speed with all four powers, upright phones from 360 to 430 px, a phone on its side and two laptop sizes ran without a page error, with at most two screens after 87% of turns, scenes counted, and never more than three. Thirteen saves from rounds 1 to 9 and the four of `round9-saves` load and play to the end. The crash script survived 10 of 10. The scripts `opening`, `turn`, `features`, `edges`, `ground`, `overlap`, `endings` and those of rounds 5 to 9 pass, after they had learned the new controls; `round8-desk` was dropped, because the odds no longer stand on every briefing and `tests/odds` holds the rest. `round7-fit` was run in parts, not over all its matches. Pictures are in `qa/round-10`.

**Missed or left**
- Whether the owner's phone draws whole pictures (ISS-345), and whether a real browser agent gets through a match (ISS-362).
- Russia needs 152 words before the first order, not 150. After an answer has been chosen a crisis shows more than 30 (ISS-364).
- A guided player can lose the first zone to an invasion from the end of turn 5 on (ISS-361).
- Nobody has listened to the new sounds, and no person has played the round.

### Round 10 audit

What the playtest and a second look at the code and the numbers found. Nothing in the game changed in this step.

- **Holds up:** build and lint pass, all 1686 tests pass. No page error in two whole matches of the playtest and the seven scripts of round 10. All six wishes of the owner are in the game and work, as far as anybody here can tell.
- **Still open for the owner:** whether the phone draws whole pictures now (ISS-345), and a match played by the real browser extension (ISS-362).
- **Reading:** 147 new words before the first order as the USA and 149 as China at 390x844, and 309 and 295 until turn 4. The longest window has 42.
- **What spoils the first minutes:** the card of the walkthrough covers the zone that the camera has just flown to, and at three more steps what the player should look at (ISS-366, ISS-367). REQ-065 is partial again.
- **What spoils the middle:** money and influence fill up on turn 3 and buy nothing that shows. Points stand still for six turns running, and many turns are "Do it, End turn" (ISS-376). Simulated: a competent USA has a full treasury or full influence on 28% of turns on Diplomat, and whoever only follows the line on 41 to 52%. On Observer, which a first visitor gets, that is 38 to 71%.
- **The wrong card on top:** the choice of a goal starts on the one that can be reached last, and one tap declares it (ISS-369).
- **New:** 19 issues, ISS-366 to ISS-384, and one requirement, REQ-069. One was found by reading: influence in the purse counts for points, so spending it costs points (ISS-384). It stays open, because it would move every number of the balance.
- **Playtest scores out of 10:** playability 8 (7.5 in round 9), depth 9, visuals 8.5, fun 7.5, one more turn 7 (7.5), cinematic feel 9 (8.5).
- **Humour:** it survived the cut to half the words. Best: "Claimed. The fish have been informed.", "Visitors. They have not brought cake." and "Four thousand mugs still say so. They hold tea as well as any other mug." Flattest: "It costs fuel and three days, and everybody watches the ship go out." (ISS-382).
- **Not checked:** a real phone, the sound, frame times, other browsers, and people playing.
- **Round 11, the last:** five streams. Landmarks to spend late money on, evenings that differ, a map that can be read on a phone, the stage for all of it, and a walkthrough and a prompt without faults. Interfaces are in [CONTRACTS.md](CONTRACTS.md), section 13.

### Round 11: something to spend it on

The last round. Late money buys points, evenings differ, and the faults that the playtest found in the owner's six wishes are gone.

**Landmarks**
- From turn 4 every power can build large, useless and dear buildings in its own zones: an opera house for 41 people, a Strategic Sauna, a Museum of Future Victories. Eight kinds, each with its picture and its joke.
- One action, one a turn, one in a zone. The first costs 90 economy, each further one 60 more, 270 at most. Each is worth 14 points to whoever holds the zone, so they are worth stealing. The points stand in the table at once.
- Rivals build them by the same rules and prefer zones that have one.
- They stand on the map with the flag of the holder. The card of a zone, the Actions section, the briefing, the news, the leaders, the awards and the epilogue know them, and the first one is opened in a cut scene with scissors and a crowd of three.
- A full treasury says FULL in the top bar, and a tap leads to what would empty it.

**Evenings that differ**
- The line no longer asks for the same kind of order three evenings running while anything else helps. When money or influence would be wasted tonight, it says how much and what to buy.
- Goals are offered in the order in which they can be won, not with the hardest on top. Tight ones say "Room for one mistake" or "Works if nobody sneezes".
- Six new countermoves make three for each goal, and none returns before the other two were used. A zone that walked out keeps its door shut for four turns.
- On the last two turns one line says what the night can bring: "-98 tonight. USA 84 ahead." The reasons are behind it.
- The countdown says who bought the turn, and on which turn the win comes now.

**The six wishes, polished**
- **Walkthrough:** its card covers neither the zone you are told to claim nor the buttons you need next. The first policy is a peaceful one. In a guided match nobody attacks before turn 6.
- **Phones:** the map shows colour, emblem, name and at most one sign for each zone. Numbers come back when you tap a zone or zoom in.
- **Pictures:** Settings, Pictures: Automatic, Safe, Fast. If anything is missing on your phone, try Safe.
- **Let Claude play:** the prompt no longer calls the slowest goal the nearest, knows landmarks, and names the Start buttons as they read: "Start as USA".
- **Crises:** you can see which answer is chosen.
- **Quiet turns:** the note over the map is one line, and a reload no longer turns it into the whole briefing.
- **On its side**, a phone shows all four Start buttons at once.
- 21 flat lines were rewritten.

**Fixed while putting the round together**
- After an answer to a crisis was chosen, the other answers had lost their labels. They keep them.
- The line about the last night counted other points than the table beside it.
- With a pact, a briefing and two questions after one turn, four windows would have followed each other. The pact gives way to the briefing now, which tells of it anyway.
- The cards for contested zones and finished projects load when they are due, so the first turn stays under its limit.

**Balance on Diplomat**, 200 matches a row on the finished rules, in the order USA, Russia, China, EU:

| | Before | After | Target |
|---|---|---|---|
| Wins, competent player | 54, 56, 56, 53% | 57, 59, 52, 50% | 35-60% |
| Wins, the line alone | 34, 20, 9, 41% | 42, 32, **14**, 44% | 15-45% |
| Wins, passive | 1, 0, 0, 0% | 1, 0, 0, 0% | under 5% |
| Turns at a cap, competent | **28**, 6, 12, 10% | 12, 4, 10, 8% | under 20% |
| Turns at a cap, the line alone | **41, 46, 52, 49%** | 14, 18, 18, 17% | under 30% |
| Not decided on points, competent | 37, 42, 54, 45% | 37, 38, 51, 36% | 35-60% |
| Zone count unchanged from turn 8 | 61, **66**, 56, 60% | 62, **66**, 59, 64% | 65% at most |
| Landmarks built by the player, competent | - | 2.2, 1.2, 1.1, 1.7 | |
| Matches whose last turn changes the player's place | 60, 61, 49, 51% | 55, 60, 55, 41% | |

Other levels, 100 a row, competent player: Observer 82, 77, 77 and 55% wins, Commander 33, 39, 32 and 23%. The line alone on Commander: 6, 10, 3 and 20%.

**Reading** at 412x915, new words before the first order / until turn 4 begins: USA 145 / 309, Russia 149 / 313, China 145 / 309, EU 148 / 298.

**Weight:** title 76 KB, first turn 448 KB (442 in round 10, limit 450).

**Frame times** at 412x915 on a processor four times slower, both builds measured at the same moment: the 95th percentile of the End turn film went from 67 to 50 ms and that of a moving map from 83 to 67. Medians stay at 16.7 ms. There is no graphics card here, so what a real phone does is not known (ISS-363).

**How it was checked:** build, lint and all 1828 tests pass. Whole matches in the browser with landmarks, scenes and all three picture modes: USA 412x915, Russia 1440x900, EU 844x390, China 360x640 (`round11-match`), and three played by the prompt alone (`round10-door`): no page error, never more than three windows after a turn, at most two on 84 to 95% of turns, and on 89% of 1,440 turns in the test. The walkthrough at six sizes (`round11-guide`), every zone at four sizes (`round10-place`), all pictures wiped by force and drawn again, every panel at four upright sizes (`round10-pictures`), four matches at normal speed for the scenes. Fourteen saves from rounds 1 to 10 and the four of `round9-saves` load and play to the end, and the crash script survived 10 of 10. The states that a playtest seldom meets were loaded and looked at: a treaty broken, a goal lost and Plan B, the own goal under a rival's countdown, a countdown pushed back, a landmark won and one lost with its zone. Pictures are in `qa/round-11`.

**Missed or left**
- Whether the owner's phone draws whole pictures (ISS-345), and whether a real browser agent gets through a match (ISS-362).
- China by the line alone wins 14%, a point under its band (ISS-329). Russia stands still on 66% of late turns, and China on Observer is at a cap on 30% of turns, nearly all before turn 4 (ISS-330).
- The film of a match does not show landmarks (ISS-387).
- Nobody has listened to the new sounds, and no person has played the round.

### Final audit, after round 11

Nothing in the game changed in this step.

- **Holds up:** build and lint pass, all 1828 tests pass, and there was no page error in the playtest or in one more whole match (EU, 412x915). The walkthrough, the crash script, the words of the first turns and the balance on Diplomat were run again and came out as reported.
- **Playtest scores out of 10:** playability 8, depth 9, visuals 9 (8.5 in round 10), fun 7.5, one more turn 7.5 (7), cinematic feel 9. Fun and one more turn miss their target of 8.
- **Found by counting:** the same crisis comes back word for word in 35 to 48% of matches (ISS-389). With the first goal on offer and the button of the line alone the EU wins 89% on Diplomat (ISS-390); the usual average over three goals had hidden it.
- **Taken back:** two requirements are partial again, REQ-061 for that win rate and REQ-069 because a small realm still cannot spend its money. ISS-338 and ISS-344 are reopened in part, and 12 issues are new (ISS-389 to ISS-400).
- **Humour:** it holds. Best: "He was counting birds. In February, in the dark, with four passports.", "Declared open, then shut. The heat was escaping." and "The first chapter is about socks. So are the second and the third." Three flat ones are ISS-400.
- **Not checked:** the owner's phone, the sound, the real browser extension, frame times on real hardware, other browsers, and people playing.

### After round 11: old faces and new friends

- **World leaders:** the row of portraits from the first version is back, above the powers on the new-game screen. All eighteen are there. A tap gives the name, the office and one line that nobody approved.
- **An ally:** each power can start with one other great power as an ally. It is the ordinary Arctic Cooperation Treaty, already signed: 8 turns, tension 5 lower, 10 points and +1 influence and +2 economy a turn for both. It counts towards a Grand Alliance and can be renewed or given notice like any other. "No ally" is the default and changes nothing. A rematch keeps the ally; scenarios, the daily operation and the ladder do not offer one.
- In the match the ally stands in the top bar, or under World on a phone. The code is `game/ally.ts`, and the optional field is `GameState.ally`.
- **Let your LLM play** is the new name of "Let Claude play", and the page and the prompt are worded for any LLM that can use a browser.
- On short phones the picture of a power is lower, so that Start stays in reach.

### After round 11: the three things a reviewer asked for

An outside review gave 7 of 10 and named three changes. All three are in.

**Why, and what next**
- **Why the points moved** stands under the score after every turn, on the page and on the note over the map: at most two reasons with their points ("-81 Fram Strait voted for USA", "+14 Your new landmark"), and the rival that made much more of the same turn. Every number is the difference between two evenings. The first four turns also say that a point of influence counts half.
- **The warning says what to do:** "Open the zone and answer: 1 AP, 25 influence."
- **A rival close to an early win** is explained at once: "Russia could win early: 8 of 9 zones. 9 zones held for 2 turns win from turn 12." Before that turn it no longer pushes aside what is urgent.
- **Standing still** is said after five turns with less than 15 points and no new zone, with the order that would change it (ISS-391).
- **The last night is honest:** it names the leader, and says when first place is out of reach and what is left to play for (ISS-392).

**Less in the way**
- **End turn asks** only when a claim, a vote, the last payment of a project or a full treasury would be missed, says which, and asks about the same thing at most every six turns. "Never ask again" is one tap.
- **Fewer windows:** how a gamble fell, finished research, achievements, contests, sea routes and campaigns that begin are told by the note over the map. A warning no longer adds a page in front of a crisis.
- **Tips** leave with the first order or as soon as another panel opens, never stand over a panel, End turn or the note, and wait when there is no free place. The guide keeps quiet while World, Military or Log is open on a phone.

**Crises**
- 35 new ones, 51 titles instead of 16. Nearly half of their answers can fail.
- **None comes twice in a match** (ISS-389). Five remember an earlier answer: the bird expert writes a book, the general wants a third suitcase.
- A new match starts on a seed whose first crises were not in the last three matches. A seed typed in, a daily operation and a rematch are exactly the same match as ever for everybody who plays them. Because the crises are new, an old seed brings other ones than before.

| Windows between End turn and the next order | Before | After |
|---|---|---|
| Browser, USA 412x915, the same script and seed | 2.40 a turn, 4 at most | 1.35, 3 at most |
| Browser, EU 1440x900, the same script and seed | 1.95 a turn, 4 at most | 0.95, 2 at most |
| Of these, "End turn anyway?" | 20 and 20 of 20 turns | 7 and 4 |
| 32 simulated matches, without the question | 1.50 | 1.08 |
| Turns with no window at all, simulated | 8% | 27% |

| Crises | Before | After |
|---|---|---|
| Matches that repeat a title, 720 simulated | 42% | 0% |
| Crises shared with the match before | 43% | under 1% when the game picks the seed |

**Balance on Diplomat**, 200 matches a row, USA, Russia, China, EU: the competent player wins 55, 56, 50 and 46% (57, 59, 52 and 50% before; target 35-60%). Passive stays at 1% or less.

**How it was checked:** build, lint and all 1882 tests pass. Whole matches of 20 turns in the browser, USA 412x915 and EU 1440x900, and with the guide on USA 360x640 and 1440x900: no page error, no tip or guide card over a panel, End turn or the note. 94 matches saved before this change load and play to the end.

**Missed or left:** the words of the new crises add about 14 KB, so the first turn is over its limit of 450 KB (ISS-401). The answers to the older crises are as safe as before.

For developers: `game/crisisKit.ts` (what a crisis is made of), `game/moreCrises.ts`, `game/unspent.ts`, `briefing/why.ts`, `goals/reach.ts`, `app/freshSeed.ts`. Optional new fields: `TurnSummary.parts` and `CrisisMarks.answers`. Saves without them load.

### After round 11: the drone shot

- **Open a zone and the camera circles it.** After the zoom it drops through a thin cloud to a low angle, sweeps half a circle around the hexagon in about two seconds and comes to rest with the map leaning back a little. The hexagon stays in the middle. Closing the zone brings the flat map back.
- Names, units and landmarks stay upright. A tap hits the hexagon that is seen under the finger, at any angle.
- **It never makes anybody wait:** any tap, key, wheel or drag ends it, and another zone can be chosen in the middle of it.
- **Settings > Motion > Drone shot** switches it off. It is also off with reduced motion (here or on the device), with instant animations and with Pictures on Safe. A device that cannot keep up stops trying after two.
- For developers: the sums are in `map/orbit.ts`, the pictures in `map/shotView.ts`, the rest in `map/engine.ts` under "the drone shot". `data-shot` on `.living-map` tells the phase. The sheet is painted once behind the cloud; a frame of the sweep only moves pictures.

### After round 11: the race for orbit

"Add a space element to it, i.e. Starlink vs Russian vs China vs EU equivalent." Every great power now has satellites of its own, and a sky to quarrel over (REQ-070).

- **One new door:** Space, beside Technology on a desk and under More on a phone. A full treasury leads there too. Inside: the globe with the Pole in the middle, every footprint and the satellites on their way across, one line for each tier, and the rest behind More.
- **Launch** from turn 3: one action, then a turn of rest. Test batch 60, Polar shell 110, Arctic network 170, Megaconstellation 240 economy, for 8, 10, 14 and 18 points. After that three spare batches from 260, for 8 points each.
- **Coverage begins at the Pole and grows by one zone with each tier.** Under your satellites you see every force ("Forces unknown" is gone there). From the second tier +10% battle power, and covert orders are found out half as often. From the third +15% from extraction and tolls. On the fourth a jam lasts one turn instead of three.
- **Jam** a rival over a zone and its neighbours: 20 influence and 20 economy, three turns, and tension. A launch of the victim ends it.
- **Free coverage** for Norway, Greenland or Canada: 20 influence and 30 economy, 5 points while they stay, 1 legitimacy a turn while they have a signal, +15 on the odds of a treaty. A rival with a higher tier can take them over, and so can anybody while the signal is jammed.
- **Each power is good at one thing:** American launches cost 15% less, Russian jammers half, China needs no turn of rest, and European free coverage costs half.
- **Rivals** do all of it by the same rules, and blind a zone before they attack it. In 200 matches a row they launch about five times a match between the three of them.
- **Three crises** for whoever has something up there: a satellite that is now four hundred, a rocket that came back early, and a billionaire with an opinion.
- **A cut scene** for the first launch. How to play has a page on it, and the prompt of "Let your LLM play" names it.

**Balance on Diplomat**, 200 matches a row, USA, Russia, China, EU:

| | Before | After |
|---|---|---|
| Competent player wins (target 35-60%) | 55, 56, 50, 46% | 55, 53, 48, 47% |
| Passive wins | 1, 0, 0, 0% | 1, 0, 0, 0% |
| Turns at a cap, competent | 14, 4, 9, 8% | 11, 3, 10, 6% |
| The same player who never launches | - | 63, 53, 50, 45% |
| The same player who launches before anything else | - | 64, 50, 46, 46% |

So satellites are neither a must nor a mistake: the differences are within what 200 matches can tell. The USA without them stands just over the band.

**Weight:** the first turn is 469.9 KB (470.5 before, measured the same way; the limit is 450, ISS-401). The panel, the globe and the scene load when they are opened. The rules cannot, because rivals use them at every End turn: they and the words of the crises add about 5 KB. To make room, the map effects of battles, votes and projects are fetched after the first order.

**How it was checked:** build, lint and all 1922 tests pass. Whole matches in the browser with the EU at 412x915 and Russia at 1440x900, launching, jamming and offering, and four saves from round 9 to their end: no page error. The panel also at 360, 430, 844x390, 1024 and 1280, by keyboard, with reduced motion and with Pictures on Safe. Two thresholds of older tests sat exactly on the edge and were set lower (walls against an ultimatum, turns on which the forecast is compared); the reason stands beside each.

**Left:** building icebreakers beyond the number that helps is still allowed. The rest of the season's money has a better use now, but nothing says so on that button.

### After round 11: the second outside review

An outside review gave 7.5 of 10 and named three changes and a few bugs. All are in.

**Money has to bite**
- **No further benefit:** icebreakers are refused, by name, once a power has all that open the last frozen zone and pay the full 20% (10 at the start), those on order included, and when they would be launched after the last turn. So is a naval patrol with readiness at 100. Rivals follow the same rule.
- **A loss is said where it happens:** End turn reads "Loses 72 economy", with the best thing to buy behind it. The note and the report say what the turn lost and what to buy. The FULL chip names it too, beside the ways to Landmarks and Space.

**One sequence after End turn**
- Film, cut scene, report and question share one bar at the lower edge: dots for the steps, **Continue** always in the right corner, **Skip** beside it. Continue (Enter, Space) goes on one step, Skip (Escape) goes to the map, or to a question, which is never skipped. The right arrow or a tap on the picture is still the next beat of the film, holding is still fast.
- **At most one page waits for the player, and it is the last.** With a question the account of the turn stands in two lines at its head. A cut scene or the card of a pact takes the place of the report, and the note over the map has the rest. A report opens for shots, a zone, a project, a standoff. Warnings are on the note, which then stays until it is put away.
- With "Whole briefing" in Settings, and in the first three turns of the walkthrough, the report still opens every turn.

| 20 turns, same script and seed, 412x915 and 1440x900 alike | Screens a turn, the film included | Most | Presses a turn | Most |
|---|---|---|---|---|
| USA | 1.45 to 1.30 | 3 to 2 | 1.60 to 1.35 | 4 to 3 |
| China | 1.70 to 1.50 | 4 to 2 | 2.00 to 1.75 | 5 to 3 |
| Russia | 1.95 to 1.60 | 4 to 3 | 2.25 to 1.85 | 6 to 4 |
| 24 simulated matches of competent play | 2.09 to 1.69 | 4 to 3 | | |

Presses are those of somebody who presses Continue the moment it is there. A quiet turn takes one, or none for whoever watches the film. "End turn anyway?" comes before the turn and is not counted: 4 to 6 times a match, as before.

**One thing at a time**
- **From turn 4** the first alert and the first goal stand open and the others are a number ("2 more goals"). The nuclear alert, the ice and the smaller powers share one line, and the news is a button in the corner of the map. **From turn 6** only the grand projects that somebody has begun or is about to win keep their row.
- **On a phone** there is one line over the map: a countdown, the choice of a goal, the order or the danger, whichever comes first, and a number for the rest. The last two evenings are in that line too.
- **An open zone keeps its neighbours in sight:** the camera leaves room for the whole ring beside the card. On a phone the zoom buttons step aside while a zone is open.
- Names and units on the phone map are larger. The board itself is as wide as the screen already, so its hexagons are not.

**Fixed**
- **The points and their reasons always add up.** What is left over has a row of its own ("Small change"). The parts of the points were noted after the rewards of the evening and the points before them, which made up differences that nobody could explain.
- **The walkthrough was broken on phones,** not only its script: after the policy the list of orders stayed open and the guide kept quiet for good. It now points at End turn over the open list. Its card about the film never showed there either.
- The walkthrough no longer meets "End turn anyway?".
- **The last word** of a leader: 20 new lines, most of them with the margin or the zones of this very match. The next match gets another one, also after a rematch.

**Balance on Diplomat**, 200 matches a row, USA, Russia, China, EU: the competent player wins 56, 56, 49 and 50% (55, 53, 48 and 47% before). Passive stays at 1% or less.

**Weight:** the first turn is 462 KB (470 before; the limit is 450, ISS-401). The frame of the film, the windows of the leaders and the list of grand projects are fetched with the first order.

**How it was checked:** build, lint and all 1941 tests pass. Whole matches in the browser with the USA, China and Russia at both sizes, the EU at 412x915 and Russia at 1440x900 with landmarks, scenes and all three picture modes, the walkthrough at six sizes, by keyboard, skipped at each step and asked for later, and the four saves of round 9: no page error.

**Left:** the End turn question still comes before the turn as a window. The map of an upright phone is limited by its width. Nobody has tried any of it on a real phone.

For developers: `app/FlowBar.tsx`, `skipToEnd` in `app/store.ts`, `briefing/Digest.tsx`, `noBenefit` in `game/actions.ts`, `fleetNeeded` in `game/ice.ts`, `spillOf` in `app/hud.ts`. Optional new data: `wasted` on the income event.
