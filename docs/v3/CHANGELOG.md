# Changelog

What players and developers would notice. Requirements are in [PRD.md](PRD.md), individual fixes in [ISSUES.md](ISSUES.md).

## v3 (in progress)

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
