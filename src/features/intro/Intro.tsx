import { useState } from 'react';
import type { CSSProperties } from 'react';
import { endIntroMusic, introMusic } from '../../app/music';
import { LEADER_NAMES, PixelPortrait } from '../../components/PixelArt';
import type { LeaderId } from '../../components/PixelArt';
import { FACTIONS } from '../../data/factions';
import type { ScenarioId } from '../../data/scenarios';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { clamp } from '../map/util';
import { Player } from '../scenes/Player';
import { introCue } from './cue';
import { makeFilm } from './film';
import { markIntroSeen } from './introLength';
import { lengthOf, shotsFor } from './timeline';
import type { Shot } from './timeline';
import { greetingOf, wordsFor } from './words';
import type { Greeting, Words } from './words';
import './Intro.css';

export interface IntroProps {
  faction: FactionId;
  /** 'full' 7.5 s, 'short' 3.75 s. */
  length: 'full' | 'short';
  /** Always short, with words of its own: the long film tells of a first day that this match does not have. */
  scenario?: ScenarioId;
  /** Called once, at the end or when skipped. */
  onDone(): void;
}

/** Larger grains than the title: it is painted fresh every frame, and it should look like film. */
const grain = (w: number, h: number): number => clamp(Math.round(Math.min(w / 230, h / 135)), 2, 12);

const Face: React.FC<{ leader: LeaderId; speaking?: boolean }> = ({ leader, speaking }) => (
  <span className="intro-face"><PixelPortrait leader={leader} size={176} mood="pleased" speaking={speaking} /></span>
);

interface Told {
  words: Words;
  greeting: Greeting;
}

const Part: React.FC<{ shot: Shot; faction: FactionId; short: boolean } & Told> = ({ shot, faction, short, words, greeting }) => {
  if (shot.kind === 'flight') {
    return (
      <div className="cutscene__low intro-low">
        <h2 className="cutscene__head">{words.place}</h2>
        <p className="cutscene__line">{words.flight}</p>
      </div>
    );
  }
  if (shot.kind === 'stakes') {
    return (
      <div className="cutscene__low intro-low">
        <p className="cutscene__tag">{FACTIONS[faction].shortName}</p>
        <h2 className="cutscene__head">{words.stakes[0]}</h2>
        {!short && <p className="cutscene__line">{words.stakes[1]}</p>}
      </div>
    );
  }
  return (
    <div className="intro-rival" style={{ '--power': factionColor(greeting.host) } as CSSProperties}>
      <Face leader={greeting.leader} speaking />
      <div>
        <p className="intro-leader">{LEADER_NAMES[greeting.leader]}</p>
        <h2 className="intro-says">{greeting.line}</h2>
      </div>
    </div>
  );
};

/** The scene before a match. It ends on the face of a rival, whose greeting used to need a window. */
export const Intro: React.FC<IntroProps> = ({ faction, length: wanted, scenario, onDone }) => {
  const length = scenario ? 'short' : wanted;
  const [told] = useState<Told>(() => ({ words: wordsFor(faction, scenario), greeting: greetingOf(faction, scenario, Math.floor(Math.random() * 60)) }));
  const [shots] = useState(() => shotsFor(faction, length, told.greeting.host));
  const total = lengthOf(shots);
  const finish = (): void => {
    if (length === 'full') markIntroSeen();
    onDone();
  };
  return (
    <Player
      className="intro"
      style={{ '--power': factionColor(faction) } as CSSProperties}
      label={`${told.words.stakes.join(' ')} ${LEADER_NAMES[told.greeting.leader]}: ${told.greeting.line}`}
      length={total}
      still={total - 0.8}
      cuts={shots.slice(1).map(shot => shot.from)}
      grain={grain}
      make={({ still }) => makeFilm(faction, shots, still)}
      sound={seconds => {
        introMusic(faction, introCue(faction, length), seconds);
        return ran => endIntroMusic(ran ? 1.4 : 0.4);
      }}
      onDone={finish}
    >
      {part => <Part shot={shots[part]} faction={faction} short={length === 'short'} {...told} />}
    </Player>
  );
};
