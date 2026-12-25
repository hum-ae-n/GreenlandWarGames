# Arctic Dominion v3: design research

What strong strategy, 4X, grand-strategy, roguelite, browser and mobile games do to be fun, replayable, readable and cinematic, and what is worth transferring here. Genre patterns only: other games are cited as evidence, never as something to copy.

**How to read this.** "Source" means a page was read or a search extract was reviewed (see section 7). "Judgement" means general design knowledge with no source checked. Code observations were read from the repo at commit `66be027`; none were confirmed by playing the game.

**Cost scale (scope, not time).**

| Cost | Meaning |
|---|---|
| S | One module or component; no change to the shape of game state |
| M | Several files, or a small addition to game state |
| L | A new subsystem, or a change to how turns are resolved |

## 1. Main conclusions

1. **Fix what the player cannot see before adding more.** Rival moves are computed and then thrown away. A visible, staged turn resolution is the largest single gain in fun, readability and cinema.
2. **Make each turn a budget.** Actions have no per-turn limit and two are free and repeatable, so there is little trade-off to agonise over.
3. **Let the game end properly.** Most advertised victories cannot end a match, so mid-game goals have no pull.
4. **Put all randomness behind one seed, and record history.** Those two foundations unlock save/resume, daily challenge, replay, recap and share cards.
5. **Spend spectacle where it carries meaning.** The best study found says more amplified feedback can reduce motivation, while feedback tied to success increases it.

## 2. What the code does today

These change the priority order. Each should be logged in ISSUES.md.

| # | Observation | Where | Consequence |
|---|---|---|---|
| G1 | `state.notifications` is written by AI claims, builds, combat, zone actions and tech completion, but no component reads it | `ai.ts`, `turns.ts`, `App.tsx` | Most results, including rivals taking territory, are never announced |
| G2 | `extract` and `toll` cost nothing and have no per-turn limit | `App.tsx` `handleZoneAction`; `ArcticMap.tsx` marks them "Free action" | Unlimited money by repeat clicking |
| G3 | `checkVictory` and `checkDefeat` are only reached from the game-over screen. During play only 60% zone control, turn 20 and choosing nuclear escalation end a match | `victory.ts`, `turns.ts` `checkVictoryConditions` | Economic, diplomatic, peace, scientific and military wins, and most defeats, never trigger |
| G4 | After turn 20 `checkVictory` falls through to `survival` for the player, whoever has most points | `victory.ts` | The end screen can show a victory next to a rival winner |
| G5 | A crisis displays `turnsToRespond`, but nothing counts it down | `drama.ts`, `CrisisModal.tsx` | Urgency is only cosmetic |
| G6 | `reactToPlayerAction` is never called | `ai.ts` | Rivals do not respond to what the player just did |
| G7 | `state.history` is never appended to | `state.ts`, `turns.ts` | No replay, recap or trend graph is possible yet |
| G8 | About 40 direct `Math.random()` calls across game logic | `src/game/*`, `App.tsx`, `CrisisModal.tsx` | No seeds or reproducible runs |
| G9 | No match save. Only the "tutorial seen" flag is stored | `App.tsx` | Closing the tab loses the game |
| G10 | The main grid is fixed at `250px 1fr 280px`, with no media query in `App.css` | `App.css` | Unusable on a phone |
| G11 | No `prefers-reduced-motion` handling and no keyboard shortcuts | `src/` | Must be in place before more motion is added |
| G12 | Main bundle is about 1.37 MB before compression; the 3D map is imported eagerly | `App.tsx`, `dist/assets` | Slow first load, especially on mobile |

Existing assets to build on: AI profiles with rivals and risk tolerance, 11 crisis types, leader portraits and context lines, a 3D map with a camera rig, mood-driven music, and a 20-turn match length that already suits short sessions.

## 3. Findings by topic

### Core loop pacing
- The "one more turn" pull is usually explained as a constant supply of decisions whose consequences arrive soon. A useful target (judgement): at every End Turn, something resolves **now**, something lands in **1-3 turns**, and something is building over **5-10 turns**.
- Limited actions per turn create real trade-offs. The designer of an orders-based 4X argues that when every unit simply gets its move, the best choice is often obvious; a shared budget makes spending here mean not spending there [1].
- Snowballing is described by a lead designer as "pretty endemic" to turn-based strategy. Approaches cited by designers include AI that gangs up on a leader, a tipping point where others turn on the leader, and endgames driven by time pressure rather than size [2].
- A mobile 4X studio describes the aim as a much faster game that keeps tactical depth, with an interface simplified to large buttons [3].

### Turn resolution and juice
- In a pre-registered study with 1,699 participants, curiosity was the strongest predictor of enjoyment and the only predictor of playtime. Success-dependent feedback raised all measured motives; amplification reduced them [4]. It tested an action RPG, so applying it to strategy is an inference.
- Practical rule: scale the effect to the stakes. A routine claim gets a small pulse; a lost chokepoint gets a camera move.

### Onboarding
- A tactics team known for clarity found short animations explained abilities far better than text, which confused testers [5].
- Accessibility guidance lists interactive tutorials, simple language and starting without layers of menus as basics [6]. The present tutorial is text pages.

### Meaningful decisions
- The same tactics team would "sacrifice cool ideas for the sake of clarity every time", and cut mechanics that could not be shown clearly [5]. Showing intent and likely outcomes turns surprise into planning.

### Emergent narrative
- Storylets are content units with prerequisites and effects on world state. They are described as simple, robust and recombinable, and support long-lived games [7]. The crisis system is most of the way there: it lacks prerequisites, memory and follow-ups.

### Rival personality
- One 4X series gives each leader a fixed public agenda plus a hidden one that varies. Reviewers found this memorable; critics said agendas did not drive behaviour well [8]. Lesson: a stated agenda must change what the AI does.
- A veteran designer warns that players often read coordinated AI as unfair ganging up, even when humans would do the same [9]. Coalitions need a visible cause.

### Progression, difficulty and daily play
- A leading deck-building roguelite uses an opt-in difficulty ladder unlocked by winning, with no loss of rank for failing, and a daily run where everyone gets the same seed and three modifiers [10].
- Offering a wide choice of difficulty is a basic accessibility guideline [6].
- Criticism of streaks centres on guilt, urgency timers and notifications; "freezes" are the usual softener [11]. Here: no streak loss, no countdown pressure, no notifications.

### Sharing
- The best-known daily word game spread through a spoiler-free result grid. One shared puzzle a day gave everyone a common talking point [12]. A result must be legible in a feed, start a conversation, and not spoil the seed.

### Cinematic presentation
- Players value end-of-match map replays enough to mod one back into a major 4X that lacked it; one commenter credited replay with encouraging them to finish games [13]. This is forum evidence, not a study.
- Judgement: cinema in strategy comes from **staging** more than rendering. Hold control briefly, frame the place, show the change, show a face reacting, return control. Every sequence must be skippable.

### Accessibility and mobile
- Basics include not relying on colour alone, readable default text, high contrast, separate volume controls, large well-spaced controls, remembered settings and adjustable speed [6].
- WCAG 2.2 AA asks for pointer targets of at least 24 by 24 CSS pixels, with exceptions; the enhanced level is 44 by 44 [14]. Use 44 for primary touch controls.
- Judgement: on phones, use a full-screen map, a bottom sheet for zone actions, and a thumb-reachable End Turn.

## 4. Prioritised ideas

**P0** makes the existing game work and unlocks the rest. **P1** delivers the v3 step change. **P2** adds depth and polish. Ideas are ordered within each tier. "Needs" lists other ideas by number.

### P0: foundations and the core loop

| # | Idea | What it means here | Why it works | Cost | Needs |
|---|---|---|---|---|---|
| 1 | Staged turn resolution | `advanceTurn` returns an ordered list of typed events. A director plays them one by one: rival moves, events, income, alerts. Tap to advance, hold to fast-forward, or skip all | Makes cause and effect visible; fixes G1 | L | - |
| 2 | Action points per turn | About 3 actions a turn, shown as pips, with extra earned through play. `extract` and `toll` become once per zone per turn | Creates opportunity cost; fixes G2 | M | - |
| 3 | Working victories and defeats | Check every turn from one shared function. Track peace streaks. Correct the end-of-match winner | Gives goals real pull; fixes G3 and G4 | M | - |
| 4 | Single seeded random source | One small generator whose state lives in game state, replacing direct calls in logic. Cosmetic randomness stays separate | Fair reloads, dailies and testable balance; fixes G8 | M | - |
| 5 | Autosave and resume | Versioned save after each turn including economy and tech state. "Continue" is the first button on the title screen. Handle corrupt or old saves safely | Lets a match span several short sessions; fixes G9 | M | 4 |
| 6 | Match history log | Per-turn snapshot of zone owners, points and resources, plus notable events | Feeds ideas 14, 15, 16 and 28; fixes G7 | S | 1 |
| 7 | Motion, flash and speed settings | Respect the system reduced-motion setting; add toggles for shake, flashes and animation speed. Persist them | Has to exist before more spectacle; fixes G11 | S | - |
| 8 | Clear outcome previews | Before confirming, show cost, tension change, odds and who will object. After, show floating changes on the affected counters | Decisions become informed; feedback binds to the action | M | - |

### P1: the v3 step change

| # | Idea | What it means here | Why it works | Cost | Needs |
|---|---|---|---|---|---|
| 9 | Telegraphed rival intent | Each major rival shows a likely next move on the map (icon and target zone). Better intelligence reveals more or sharper intent | Turns waiting into counter-play; gives `intel` a purpose | M | 1 |
| 10 | Near-term goal tray | Always show three goals: one for this turn, one for 2-4 turns, one for the match, with progress and a small reward | Keeps overlapping hooks alive | M | 3 |
| 11 | Turn-end teaser | One line after resolution: research due, a rival one zone from a goal, a crisis expiring | Curiosity about what comes next | S | 1, 9 |
| 12 | Camera direction | Shared `focusZone` command for all map modes: pan and zoom, hold, return. Used for claims, battles and crises | Makes a board change feel like a scene | M | 1, 7 |
| 13 | News broadcast and ticker | Templated headlines from real events, with outlets that spin the same event differently. Lower-third banner for major stories | Cheap, funny world-building that also reports state | M | 1 |
| 14 | End-of-match recap | Sequence: map time-lapse, points graph, turning point, awards, epilogue | Gives losses a story and prompts a rematch | M | 3, 6 |
| 15 | Map time-lapse replay | Replay zone ownership over the match with a scrubber and rising music | The most shareable moment for low data cost | M | 6 |
| 16 | Share card and result text | Canvas-drawn image plus a compact emoji grid of the match. Use native share where supported; otherwise copy or download | Lets players compare without spoilers | M | 4, 6 |
| 17 | Daily operation | Seed from the UTC date, fixed faction and two or three modifiers. First result is the official one; later tries are practice. Local best scores only | A shared challenge with no backend | M | 4, 16, 18 |
| 18 | Match modifiers | 12-15 rule changes, such as early thaw, fragile markets or no covert actions | Large variety per line of code | M | 4 |
| 19 | Rival agendas and memory | Public agenda, a discoverable hidden one, and a short list of remembered favours and slights that changes behaviour and dialogue. Wire up `reactToPlayerAction` | Rivals become characters; fixes G6 | L | 1 |
| 20 | Storylet events with follow-ups | Give crises prerequisites, tags, cooldowns and delayed consequences. Aim for 8-10 chains of 2-3 beats | Stories that seem to remember the player | L | 4 |
| 21 | Real crisis clocks | Count down each turn; allow "defer" at a rising price; ignoring has its own result | Honest urgency; fixes G5 | S | 1 |
| 22 | Playable first three turns | Replace text pages with a guided opening: claim, react to a rival, resolve a small crisis. Skippable, with contextual tips later | Learning by doing | M | 1, 2 |
| 23 | Mobile layout | Full-screen map, bottom sheet, tab bar, sticky End Turn, 44px targets, safe-area padding | Opens the shared-link audience; fixes G10 | L | - |
| 24 | Battle vignette | A 4-6 second procedural scene: units enter, exchange, result stamp, leader reaction. Odds shown beforehand | Puts spectacle where stakes are highest | M | 7, 8 |
| 25 | Difficulty levels and ladder | Three plain levels at first, then opt-in ranks, each adding one named rule. No rank loss | Long tail for experts, gentle start for others | M | 3, 18 |

### P2: depth, character and polish

| # | Idea | What it means here | Why it works | Cost | Needs |
|---|---|---|---|---|---|
| 26 | Coalition against the leader | When one power nears victory, others announce a pact with a stated cause and a diplomatic way to break it | Keeps the last third tense without hidden cheating | M | 3, 9, 19 |
| 27 | Three-act match | Turns 1-6 race, 7-14 rivalry, 15-20 reckoning. Title card, new rule and music shift at each act | Prevents a flat middle and a foregone ending | M | 1 |
| 28 | Procedural chapter titles | Name notable turns from the log, such as "The Winter of Lomonosov"; list them in the recap | Turns numbers into a story to retell | S | 6, 14 |
| 29 | Melting map | Ice extent visibly redraws the map; routes open and seasons change the light | The theme becomes a mechanic players can see | M | - |
| 30 | Persistent career profile | Local totals, achievements, factions won with, endings seen, best scores. Achievements currently last one match | A reason to try another path | M | 3, 5 |
| 31 | Sideways unlocks | Unlock leaders' variants, modifiers, map styles and scenarios, never raw power | Long-term goals without grind or imbalance | M | 30 |
| 32 | Asymmetric factions | One unique action, one weakness and one opening problem for each playable power | Multiplies replay value more than new stats | L | 2 |
| 33 | Fork technologies | Choose one of two exclusive upgrades at key tiers | Builds a recognisable strategy each match | M | - |
| 34 | Cold-open intro | 15-20 second skippable flyover, titles and leader line-up tailored to the faction | Sets tone and first impression | M | 7, 12 |
| 35 | Layered adaptive audio | Add or remove music layers with tension; short stingers for claims, crises and wins; separate music and effects volume | Raises drama with no assets | M | 7 |
| 36 | Undo last action | Undo until End Turn for actions that revealed nothing and rolled no dice | Encourages experiments; forgives mis-taps | S | 4 |
| 37 | Keyboard and screen-reader support | Shortcuts, focus trapping in modals, a live region for turn results, and a zone list as a map alternative | Faster for experts; opens the game to more people | M | 1 |
| 38 | Colour-safe factions | Pattern, icon or initial in addition to colour, plus a high-contrast option | Map control is the core information | S | - |
| 39 | Photo and clip mode | Hide the interface, choose an angle and save an image. Video export only where the browser supports it | Player-made promotion | M | 12 |
| 40 | Load the 3D map on demand | Split it from the main bundle and show a themed loader | Faster first play; helps fix G12 | S | - |

## 5. Suggested build order

1. **Trust:** 2, 3, 4, 5, 7, 40.
2. **Show the turn:** 1, 6, 8, 21, 12, 13, 11.
3. **Give rivals a face:** 9, 19, 24, 10.
4. **Finish strong:** 14, 15, 16, 28.
5. **Bring people back:** 18, 17, 25, 30.
6. **Reach more players:** 22, 23, 37, 38.
7. **Depth:** 20, 26, 27, 29, 32, 33, 31, 34, 35, 36, 39.

If only five land, choose **1, 2, 3, 5 and 14**: turns become visible, choices matter, goals work, progress is safe and matches end with a story.

Ideas 1, 2 and 4 touch the same turn-resolution code, so do them in sequence, not in parallel.

## 6. Guardrails

- **Ethical retention.** No lost streaks, countdown sales, notifications or energy timers. Offer a natural stopping point after each turn: "Saved. Safe to leave."
- **Skippable by default.** Never replay an unskippable sequence. Routine turn resolution should take only a few seconds, and a "fast" setting should remember itself.
- **Spectacle budget.** At most one full-screen moment per turn; everything else goes to banners or the ticker. Queue modals so they never stack.
- **Flashing.** Keep below three flashes per second and always provide a no-flash option. This matches the WCAG criterion from general knowledge; it was not checked for this document.
- **Privacy.** Share output contains only match data. No accounts, analytics or online leaderboard. Without a backend, daily scores cannot be verified, so do not present them as ranked.
- **Sharing support.** Native sharing needs HTTPS and a user tap, and is not available in all major browsers, so always test for support and provide copy or download [15].
- **Dependencies.** None of the 40 ideas needs a new package.
- **Owner decision.** The game portrays real political leaders. Share cards and mock news would carry those likenesses and invented quotes outside the game. Recommended default: faction names and emblems on shared images, clearly fictional outlet names, and a "satire/fiction" line.

### How to tell if it worked

There is no analytics, so use observed playtests and simulation:
- A new player completes three turns without help.
- After End Turn, a player can say what each major rival did.
- Players hesitate between at least two good actions on most turns.
- In automated AI-only matches over many seeds, no faction or victory type dominates.
- The same seed and same inputs give the same final state.

## 7. Sources and confidence

| Ref | Source | Checked |
|---|---|---|
| 1 | [Designer notes on an orders system](https://www.designer-notes.com/old-world-designer-notes-1-orders/) | Page, via summary |
| 2 | [Designers on strategy endgames](https://pcgamesn.com/civilization-vi/strategy-game-endgame-design) | Page, via summary |
| 3 | [Mobile 4X studio interview](https://mobidictum.com/interview-with-midjiwan-developer-of-the-battle-of-polytopia/), [second profile](https://www.pocketgamer.biz/inside-the-battle-of-polytopia-studio-midjiwan/) | Search extract; quotes not tied to a specific interview |
| 4 | [Kao et al., "How does juicy game feedback motivate?", CHI 2024](https://spiral.imperial.ac.uk/entities/publication/253c32f5-d124-4a23-88b5-9aaaf114608d) | Abstract, via summary |
| 5 | [Tactics developers on UI clarity](https://gamedeveloper.com/design/-i-into-the-breach-i-dev-on-ui-design-sacrifice-cool-ideas-for-the-sake-of-clarity-every-time-) | Page, via summary |
| 6 | [Game Accessibility Guidelines, basic tier](https://gameaccessibilityguidelines.com/basic/) | Page, via summary |
| 7 | [Emily Short, "Storylets: You Want Them"](https://emshort.blog/2019/11/29/storylets-you-want-them/) | Page, via summary |
| 8 | [Leader agendas feature](https://www.fandom.com/articles/1281-why-civ-6-leader-agendas-mean-youll-never-play-the), [player criticism](https://forums.civfanatics.com/threads/why-is-the-ai-design-so-crude-in-vi.628853/) | Search extract |
| 9 | [Analysis: Game AI and our cheatin' hearts](https://www.gamedeveloper.com/game-platforms/analysis-game-ai-our-cheatin-hearts) | Search extract |
| 10 | [Daily run modifiers](https://slaythespire.wiki.gg/wiki/Daily_Climb), [difficulty ladder guide](https://www.pocketgamer.com/slay-the-spire/ascension-guide) | First read; second from search extract |
| 11 | [Streak criticism](https://thedecisionlab.com/insights/consumer-insights/streak-creep-the-perils-of-too-much-gamification), [streak design](https://smashingmagazine.com/2026/02/designing-streak-system-ux-psychology/) | Search extract |
| 12 | [Why the daily word game went viral](https://www.smithsonianmag.com/smart-news/heres-why-the-word-game-wordle-went-viral-180979439/) | Page, via summary |
| 13 | [End-game replay mod](https://www.pcgamesn.com/civilization-vi/mod-endgame-replay), [forum thread](https://forums.civfanatics.com/threads/end-game-replay-map.642452) | Search extract |
| 14 | [WCAG 2.2 target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) | Search extract |
| 15 | [MDN: Navigator.share](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share) | Page, via summary |

**Limits.** Evidence is mostly practitioner opinion; only source 4 is an experiment. No source measured these ideas in a browser strategy game. Priorities and costs are judgement based on reading this codebase, and numbers such as three actions per turn are starting points for playtesting.
