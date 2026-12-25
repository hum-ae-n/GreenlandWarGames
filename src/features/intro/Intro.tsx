import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { endIntroMusic, introMusic } from '../../app/music';
import { LEADER_NAMES, PixelPortrait } from '../../components/PixelArt';
import { FACTIONS } from '../../data/factions';
import type { ScenarioId } from '../../data/scenarios';
import type { FactionId } from '../../types/game';
import { Icon } from '../../ui/Icon';
import { FACTION_VISUALS, factionColor } from '../../ui/factionVisuals';
import { clamp } from '../map/util';
import { getSettings } from '../settings/settingsStore';
import { runStage } from '../title/stage';
import { introCue } from './cue';
import { makeFilm } from './film';
import { markIntroSeen } from './introLength';
import { lengthOf, shotsFor } from './timeline';
import type { Shot } from './timeline';
import { RIVAL_LINES, wordsFor } from './words';
import './Intro.css';

export interface IntroProps {
  faction: FactionId;
  /** 'full' 15-20 s, 'short' at most 5 s. */
  length: 'full' | 'short';
  /** Always short, with words of its own: the long film tells of a first day that this match does not have. */
  scenario?: ScenarioId;
  /** Called once, at the end or when skipped. */
  onDone(): void;
}

/** Larger grains than the title: it is painted fresh every frame, and it should look like film. */
const grain = (w: number, h: number): number => clamp(Math.round(Math.min(w / 230, h / 135)), 2, 12);
const FADE = 0.45;
const ONLY_MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph'];

const Face: React.FC<{ id: FactionId; size: number }> = ({ id, size }) => {
  const { leader } = FACTION_VISUALS[id];
  return leader ? <span className="intro-face"><PixelPortrait leader={leader} size={size} /></span> : null;
};

const Words: React.FC<{ shot: Shot; faction: FactionId; scenario?: ScenarioId }> = ({ shot, faction, scenario }) => {
  const words = wordsFor(faction, scenario);
  if (shot.kind === 'flight') {
    return (
      <div className="intro-low">
        <p className="intro-place">{words.place}</p>
        <p className="intro-line intro-late">{words.flight}</p>
      </div>
    );
  }
  if (shot.kind === 'rival' && shot.rival) {
    const { leader } = FACTION_VISUALS[shot.rival];
    return (
      <div className="intro-rival" style={{ '--power': factionColor(shot.rival) } as React.CSSProperties}>
        <Face id={shot.rival} size={176} />
        <div>
          <p className="intro-power">{FACTIONS[shot.rival].shortName}</p>
          <p className="intro-leader">{leader && LEADER_NAMES[leader]}</p>
          <p className="intro-line">{RIVAL_LINES[shot.rival]}</p>
        </div>
      </div>
    );
  }
  if (shot.kind === 'stakes') {
    return (
      <div className="intro-stakes" style={{ '--power': factionColor(faction) } as React.CSSProperties}>
        <Face id={faction} size={112} />
        <div>
          <p className="intro-power">{FACTIONS[faction].name}</p>
          <p className="intro-line">{words.stakes[0]}</p>
          <p className="intro-line intro-late">{words.stakes[1]}</p>
        </div>
      </div>
    );
  }
  return <div className="intro-low intro-hand"><p className="intro-place">The Arctic is open.</p></div>;
};

/** The scene before a match. Drawn in code, cut to its own music, and over the moment the player wants it to be. */
export const Intro: React.FC<IntroProps> = ({ faction, length: wanted, scenario, onDone }) => {
  const length = scenario ? 'short' : wanted;
  const canvas = useRef<HTMLCanvasElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const over = useRef(false);
  const done = useRef(onDone);
  const shots = useMemo(() => shotsFor(faction, length), [faction, length]);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  const finish = useCallback((): void => {
    if (over.current) return;
    over.current = true;
    if (length === 'full') markIntroSeen();
    done.current();
  }, [length]);

  useEffect(() => {
    const total = lengthOf(shots);
    // Read once: a change of settings in the middle would tear the scene.
    const still = getSettings().reducedMotion;
    const from = performance.now();
    const clock = (): number => (performance.now() - from) / 1000;
    introMusic(faction, introCue(faction, length), total);

    const stage = canvas.current
      ? runStage(canvas.current, { make: makeFilm(faction, shots, still), grain, clock })
      : () => undefined;

    // Cuts and the end run on timers, so the scene also ends in a hidden tab, where nothing is drawn.
    const timers = shots.slice(1).map((shot, i) => window.setTimeout(() => setCurrent(i + 1), shot.from * 1000));
    timers.push(window.setTimeout(finish, total * 1000));

    let frame = requestAnimationFrame(function fade() {
      frame = requestAnimationFrame(fade);
      const t = clock();
      const shot = shots.find(s => t < s.to) ?? shots[shots.length - 1];
      const ends = shot.kind === 'map';
      // Moving pictures are cut; still ones fade into each other. Both open from and close to dark.
      const dark = Math.max(
        still || shot.from === 0 ? 1 - (t - shot.from) / FADE : 0,
        still || ends ? 1 - (shot.to - t) / FADE : 0,
      );
      if (veil.current) veil.current.style.opacity = String(clamp(dark, 0, 1));
      if (bar.current) bar.current.style.transform = `scaleX(${clamp(t / total, 0, 1)})`;
    });

    return () => {
      stage();
      timers.forEach(timer => window.clearTimeout(timer));
      cancelAnimationFrame(frame);
      endIntroMusic(clock() >= total - 0.1 ? 1.4 : 0.5);
    };
  }, [faction, length, shots, finish]);

  useEffect(() => {
    skip.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent): void => {
      // The key that started the match may still be held down.
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (ONLY_MODIFIERS.includes(event.key) || /^F\d+$/.test(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      finish();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [finish]);

  const shot = shots[current];

  return (
    <section
      className={`intro intro--${shot.kind}`}
      aria-label="Opening scene. Press any key to skip."
      // The second half of a double click on Start is not a wish to skip.
      onClick={event => event.detail < 2 && finish()}
    >
      <div className="intro-picture" aria-hidden="true"><canvas ref={canvas} /></div>
      <div className="intro-bars" aria-hidden="true" />
      <div className="intro-words" aria-live="polite">
        <Words key={current} shot={shot} faction={faction} scenario={scenario} />
      </div>
      <div className="intro-veil" ref={veil} aria-hidden="true" />
      <div className="intro-foot">
        <span className="intro-time" aria-hidden="true"><i ref={bar} /></span>
        <button ref={skip} type="button" className="intro-skip">Skip<Icon name="skip" size={18} /></button>
      </div>
    </section>
  );
};
