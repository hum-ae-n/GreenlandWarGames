import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Result } from '../../src/app/moments';
import { CommandBar, TabBar } from '../../src/app/CommandBar';
import { EndTurnPrompt } from '../../src/app/prompts';
import { CrisisModal, ResultPage } from '../../src/components/CrisisModal';
import { LeaderDialog } from '../../src/components/LeaderDialog';
import { Tutorial } from '../../src/components/Tutorial';
import { FACTIONS, PLAYABLE_FACTIONS } from '../../src/data/factions';
import { ClaudePlays, promptFor } from '../../src/features/coplay';
import { LABELS, startLabel } from '../../src/features/coplay/labels';
import type { LabelId, Place } from '../../src/features/coplay/labels';
import { Intro } from '../../src/features/intro/Intro';
import { TitleScreen } from '../../src/features/title';
import { Credits } from '../../src/features/title/Credits';
import { Daily } from '../../src/features/title/Daily';
import { NewGame } from '../../src/features/title/NewGame';
import { Scenarios } from '../../src/features/title/Scenarios';
import { ZoneActionBar } from '../../src/features/zone/ZoneActionBar';
import { DIFFICULTIES } from '../../src/game/difficulty';
import { CRISES } from '../../src/game/drama';
import { AMBITIONS, RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import { checkCampaign, runCampaign } from '../../src/game/support';
import { VICTORY_GOALS } from '../../src/game/victory';
import type { CrisisEventState } from '../../src/types/game';
import { controlsIn, namesIn, wordsIn } from './names';

vi.setConfig({ testTimeout: 60_000 });

// The game never renders on a server, so its stores do not say what they would show there. Here they show what they hold.
vi.mock('react', async original => {
  const react = await original<typeof import('react')>();
  const useSyncExternalStore = <T,>(_: unknown, snapshot: () => T): T => snapshot();
  return { ...react, default: { ...react, useSyncExternalStore }, useSyncExternalStore };
});

// Painted on a canvas, which only a browser has.
vi.mock('../../src/features/map/emblems', async original => ({
  ...await original<typeof import('../../src/features/map/emblems')>(), emblemUrl: () => '',
}));

// A laptop: no media query for phones matches.
beforeAll(() => {
  vi.stubGlobal('window', {
    matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
    location: { origin: 'https://example.com', pathname: '/' },
    addEventListener: () => undefined, removeEventListener: () => undefined,
  });
  // Some components ask whether motion is wanted while they render. Here it is not.
  vi.stubGlobal('document', { hidden: false, documentElement: { classList: { contains: () => true } } });
});

const nothing = (): undefined => undefined;
const ok = () => ({ ok: true, events: [] }) as never;
const session = createSession('usa', 7);

/** Every zone, for every power. Apart from each other, because ids start afresh in each. */
const zoneCards = (): string[] => PLAYABLE_FACTIONS.flatMap(me => {
  const match = createSession(me, 7);
  // Somebody campaigns against the player, so that there is something to answer.
  for (const by of PLAYABLE_FACTIONS.filter(f => f !== me)) {
    const zone = Object.values(match.game.zones).find(z => z.controller === me && checkCampaign(match.game, by, z.id).ok);
    if (zone) runCampaign(match.game, by, zone.id);
  }
  // Late enough for landmarks, with the money for one.
  const later = structuredClone(match);
  later.game.turn = RULES.landmarks.fromTurn;
  later.game.factions[me].resources.economicOutput = 500;
  return Object.keys(match.game.zones).flatMap(zoneId => [
    renderToStaticMarkup(<ZoneActionBar session={match} dispatch={ok} onClose={nothing} zoneId={zoneId} onPlanOperation={nothing} />),
    // The list behind "More orders".
    renderToStaticMarkup(<ZoneActionBar session={later} dispatch={ok} onClose={nothing} zoneId={zoneId} onPlanOperation={nothing} full />),
  ]);
});

const crisisWindow = (): string => {
  const { game } = createSession('usa', 7);
  game.turn = 6;
  const info = CRISES.find(c => !c.when || c.when(game))!;
  return renderToStaticMarkup(<CrisisModal crisis={info.make(game) as unknown as CrisisEventState} dispatch={ok} onClose={nothing} />);
};

const SCREENS: Record<Exclude<Place, 'zone card'>, () => string> = {
  title: () => renderToStaticMarkup(
    <TitleScreen saved={{ faction: 'russia', turn: 8, date: 'Winter 2030' }} firstVisit offerGuide onContinue={async () => null} onStart={nothing} onOpenPanel={nothing} />,
  ),
  'new game': () => renderToStaticMarkup(<NewGame firstVisit offerGuide onStart={nothing} onBack={nothing} />),
  match: () => renderToStaticMarkup(<><CommandBar session={session} /><TabBar session={session} offers={2} open={null} onOpen={nothing} /></>),
  question: () => renderToStaticMarkup(<EndTurnPrompt session={session} />),
  crisis: crisisWindow,
  window: () => renderToStaticMarkup(<LeaderDialog leaderId="putin" tone="greeting" message="Hello." onDismiss={nothing} />),
  scene: () => renderToStaticMarkup(<Intro faction="usa" length="full" onDone={nothing} />),
};

const seen = new Map<Place, string[]>();
const namesOf = (place: Place): string[] => {
  if (!seen.has(place)) seen.set(place, (place === 'zone card' ? zoneCards() : [SCREENS[place]()]).flatMap(namesIn));
  return seen.get(place)!;
};

describe('the names in the prompt', () => {
  it.each(Object.entries(LABELS).map(([id, { name, where }]) => ({ id: id as LabelId, name, where })))(
    '"$name" is the name of a control: $where', ({ name, where }) => {
      expect(namesOf(where), `${where} has no control with this name`).toContain(name);
    });

  it('start each power, at each level', () => {
    const names = namesOf('new game');
    PLAYABLE_FACTIONS.forEach(f => expect(names).toContain(startLabel(f)));
    DIFFICULTIES.forEach(d => expect(names).toContain(d.name));
  });

  it('are all from the table: nothing else stands in quotation marks', () => {
    const known = new Set<string>([...Object.values(LABELS).map(l => l.name), ...DIFFICULTIES.map(d => d.name), ...PLAYABLE_FACTIONS.map(startLabel)]);
    for (const faction of PLAYABLE_FACTIONS) {
      const quoted = [...promptFor({ faction, difficulty: 'diplomat', url: 'https://example.com/' }).matchAll(/"([^"]+)"/g)].map(m => m[1]);
      expect(quoted.filter(name => !known.has(name))).toEqual([]);
      Object.values(LABELS).forEach(({ name }) => { if (name !== LABELS.world.name) expect(quoted).toContain(name); });
    }
  });

  it('keep the fixed names of the title and the match', () => {
    const title = namesOf('title');
    ['New Game', 'Continue', 'Daily operation', 'Scenarios', 'Career', 'Saved games', 'How to play', 'Let your LLM play', 'Settings', 'Credits']
      .forEach(name => expect(title).toContain(name));
    ['End turn', 'Undo', 'World', 'Actions', 'Military', 'Log', 'More'].forEach(name => expect(namesOf('match')).toContain(name));
    ['End turn', 'Keep playing'].forEach(name => expect(namesOf('question')).toContain(name));
  });

  it('Continue also leaves the page of a result', () => {
    const result: Result = { subject: 'Submarine', title: 'Ask nicely', tone: 'good', achievements: [], stamp: 'Done', details: ['It left.'], big: false };
    expect(namesIn(renderToStaticMarkup(<ResultPage result={result} onShowBattle={nothing} onClose={nothing} />))).toContain('Continue');
  });
});

describe('the prompt', () => {
  const each = PLAYABLE_FACTIONS.flatMap(faction => DIFFICULTIES.map(({ id }) => ({ faction, difficulty: id })));

  it.each(each)('is short and complete for $faction on $difficulty', ({ faction, difficulty }) => {
    const text = promptFor({ faction, difficulty, url: 'https://example.com/play' });
    expect(text.split(/\s+/).length).toBeLessThanOrEqual(379);
    expect(text).toContain('https://example.com/play');
    expect(text).toContain(`Start as ${FACTIONS[faction].shortName}`);
    expect(text).toContain(`${RULES.actionPoints} actions`);
    expect(text).toContain(`turn ${RULES.maxTurns}`);
    expect(text).toContain(`${RULES.zoneActionCosts.claim.ip} influence`);
    expect(text).toContain(`From turn ${AMBITIONS.fromTurn}`);
    expect(VICTORY_GOALS.some(goal => text.includes(goal.name))).toBe(true);
    expect(text).not.toMatch(/undefined|NaN|\[object/);
  });

  it('is what the page shows, with a choice of power and level', () => {
    const html = renderToStaticMarkup(<ClaudePlays onBack={nothing} />);
    const names = namesIn(html);
    ['Back', 'USA', 'Russia', 'China', 'EU', 'Observer', 'Diplomat', 'Commander', 'Copy prompt', 'The prompt'].forEach(name => expect(names).toContain(name));
    const steps = /<ol class="coplay__steps">(.*?)<\/ol>/.exec(html)![1];
    expect(wordsIn(steps)).toBeLessThanOrEqual(25);
    expect(html).toContain('https://example.com/');
    expect(html).not.toMatch(/<a |src=/);
  });
});

describe('the pages before a match', () => {
  const pages: [string, () => string][] = [
    ['title', SCREENS.title], ['new game', SCREENS['new game']],
    ['daily', () => renderToStaticMarkup(<Daily onStart={nothing} onBack={nothing} />)],
    ['scenarios', () => renderToStaticMarkup(<Scenarios onStart={nothing} onBack={nothing} />)],
    ['credits', () => renderToStaticMarkup(<Credits onBack={nothing} />)],
    ['LLM', () => renderToStaticMarkup(<ClaudePlays onBack={nothing} />)],
    ['how to play', () => renderToStaticMarkup(<Tutorial onComplete={nothing} onPractice={nothing} />)],
  ];

  it.each(pages)('%s: every control has a name, and no two share one', (_, render) => {
    const names = controlsIn(render()).map(c => c.name);
    expect(names.filter(name => !name)).toEqual([]);
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });

  it('How to play shows the walkthrough only where there is one', () => {
    const names = (props: { onReplayGuide?: () => void; onPractice?: () => void }): string[] =>
      namesIn(renderToStaticMarkup(<Tutorial onComplete={nothing} {...props} />));
    const starts = (list: string[]): boolean => list.some(name => name.startsWith('Show me'));
    expect(starts(names({}))).toBe(false);
    expect(starts(names({ onPractice: nothing }))).toBe(true);
    expect(starts(names({ onReplayGuide: nothing }))).toBe(true);
    ['Let your LLM play', 'Continue'].forEach(name => expect(names({})).toContain(name));
  });
});

describe('what the prompt advises (ISS-368)', () => {
  it.each(PLAYABLE_FACTIONS)('calls the discounted goal of %s its signature goal, not its nearest', faction => {
    const text = promptFor({ faction, difficulty: 'diplomat', url: 'https://example.com/' });
    expect(text).toContain('Our signature goal is ');
    expect(text).not.toMatch(/nearest/i);
    expect(text).toContain(`From turn ${AMBITIONS.fromTurn} the game offers a choice: take the one with the earliest turn.`);
    expect(text).toContain(`From turn ${RULES.landmarks.fromTurn}, put surplus money into "${LABELS.landmark.name}" in one of our zones`);
  });
});
