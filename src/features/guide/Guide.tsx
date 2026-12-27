import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ADVISORS } from '../../app/advisorTips';
import { reopenCrisis } from '../../app/store';
import { PixelPortrait } from '../../components/PixelArt';
import type { GameSession } from '../../game/session';
import type { GameState } from '../../types/game';
import { boxOf, chosenZone, findTarget, inReach, lookAround, mapAtRest, scrollTo, shownPart, zoneBox } from './find';
import { arrowOf, covers, dimPath, overlap, placeInTurn } from './place';
import type { Box } from './place';
import { guideStore, isGuideOn, isLeaving, leaveGuide, looked, noteShown, progressFor, subscribeGuide, tipLeft, tipRead } from './progress';
import { SKIPPED, STEP_COUNT, nextCard } from './steps';
import type { GuideCard, GuideScene, GuideView } from './steps';
import './guide.css';

export interface GuideProps {
  session: GameSession;
  /** What has the stage. 'none' while something plays or asks that the walkthrough has nothing to say about. */
  scene: GuideScene;
  /** The panel that is open beside or over the map. A tip leaves when it changes. */
  section: string;
  /** Chooses the zone and brings it into view. */
  onShowZone(zoneId: string): void;
  /** Brings the zone into view without choosing it. */
  onFindZone(zoneId: string): void;
}

const LOOK_MS = 140;
/** The first press on a fresh briefing only ends its entrance, so the card comes after that. */
const ENTRANCE_MS = 1300;
const FILM_MS = 7000;
/** A zone smaller than a finger is brought closer before the player is asked to tap it. */
const FINGER = 44;
/** The ring stands this far outside of what it marks. */
const RING = 5;

/** The camera flies to a zone in under half a second. Until it has arrived the card stays away, so that it lands once. */
const FLIGHT_MIN_MS = 550;
const FLIGHT_MAX_MS = 2000;
/** The shapes of the card, the roomiest first: as it is, lower, and one slim row. */
const SHAPES = ['', 'is-low', 'is-slim'] as const;

/** Controls that a card should leave free besides the one it points at. */
const KEEP_FREE = '.topbar, .living-map__zoom, [data-guide="goals"], .briefing__changes';
/** What the player may need at any moment, or has just caused: orders and their results, and what a briefing is for. */
const NEVER_COVER = [
  '.stage__zone, .tabbar, .cmdbar, .endturn, .playback__bar, .flow',
  '.act-tabs, .act-block, .zone-note, .zone-report-slot',
  '.briefing__head, .briefing__score, .briefing__hook, .briefing__next, .flow, .slip',
].join(', ');
/** Panels are there to be read. A card stays out of them even when what it points at is inside. */
const PANELS = '.shell__left, .shell__dock, .shell__sheet';

interface Light {
  box: Box;
  main: boolean;
}

interface Spot {
  card: Box;
  lights: Light[];
  /** Left out of the dimming without a ring: the hexagon that stays in sight. */
  holes: Box[];
  shape: (typeof SHAPES)[number];
  view: { width: number; height: number };
  arrow: ReturnType<typeof arrowOf>;
}

const grown = ({ left, top, width, height }: Box, by: number): Box => ({ left: left - by, top: top - by, width: width + 2 * by, height: height + 2 * by });

/** The part of the box that is on the screen, with room for the ring. */
const onScreen = (box: Box, view: { width: number; height: number }): Box => {
  const left = Math.max(2, box.left);
  const top = Math.max(2, box.top);
  return { left, top, width: Math.min(view.width - 2, box.left + box.width) - left, height: Math.min(view.height - 2, box.top + box.height) - top };
};

/** A tip that was up this long has been read. */
const READ_MS = 2500;

const targetOf = (card: GuideCard, game: GameState): { element: HTMLElement | null; box: Box } | null => {
  for (const name of card.targets) {
    if (name === 'zone') {
      const box = card.zoneId ? zoneBox(game, card.zoneId) : null;
      if (box) return { element: null, box };
      continue;
    }
    const element = findTarget(name);
    if (!element) continue;
    const box = shownPart(element);
    if (box.height > 8) return { element, box };
  }
  return null;
};

/** Keeps the light on its target, and the card beside it, while the page moves around them. */
const useSpot = (card: GuideCard | null, game: GameState, cardRef: React.RefObject<HTMLElement>): Spot | null => {
  const [spot, setSpot] = useState<Spot | null>(null);
  /** The zone that was open at the last look, since when, and where the camera stood. */
  const flight = useRef<{ chosen: string | null; since: number; view?: string }>({ chosen: chosenZone(), since: 0 });
  useLayoutEffect(() => {
    if (!card) {
      setSpot(null);
      return;
    }
    const look = (): void => {
      const own = cardRef.current;
      if (!own) return;
      const view = { width: window.innerWidth, height: window.innerHeight };
      const chosen = chosenZone();
      const camera = document.querySelector<HTMLElement>('.living-map')?.dataset.view;
      const now = performance.now();
      const seen = flight.current;
      const moved = camera !== seen.view;
      flight.current = { chosen, view: camera, since: chosen === seen.chosen ? seen.since : now };
      const flying = now - flight.current.since;
      if (flight.current.since > 0 && (flying < FLIGHT_MIN_MS || (flying < FLIGHT_MAX_MS && (moved || !mapAtRest())))) {
        setSpot(null);
        return;
      }
      const inside = own.closest('.dlg__body');
      const found = targetOf(card, game);
      const target = found && inReach(found.box, found.element, own) ? found.box : null;
      const around = (selector: string): Box[] => [...document.querySelectorAll(selector)]
        // The bar around a button is no reason to stay away from the button. The card of a zone is: it is there to be read.
        // Inside a window nothing that lies under it counts.
        .filter((e): e is HTMLElement => e instanceof HTMLElement
          && (!inside || inside.contains(e)) && !found?.element?.contains(e) && !own.contains(e) && (e.matches('.stage__zone') || !found?.element || !e.contains(found.element)))
        .map(shownPart).filter(({ width, height }) => width > 0 && height > 0);
      const extra = target ? (card.also ?? []).flatMap(name => findTarget(name) ?? [])
        .map(e => ({ e, box: shownPart(e) })).filter(({ e, box }) => box.height > 8 && inReach(box, e, own)).map(({ box }) => box) : [];
      // The zone in hand, and the one just claimed: the camera has flown there for the player to see it.
      const holes = inside ? [] : [...new Set([chosen, card.holds])].flatMap(id => (id ? zoneBox(game, id) ?? [] : []));
      const had = SHAPES.filter(shape => shape && own.classList.contains(shape));
      own.classList.remove('is-low', 'is-slim');
      const sizes = SHAPES.map(shape => {
        if (shape) own.classList.add(shape);
        const size = { width: own.offsetWidth, height: own.offsetHeight };
        if (shape) own.classList.remove(shape);
        return size;
      });
      own.classList.add(...had);
      const panels = inside ? [] : [...document.querySelectorAll<HTMLElement>(PANELS)].map(boxOf).filter(({ width, height }) => width > 0 && height > 0);
      const never = [...around(NEVER_COVER), ...panels, ...holes];
      const { box, shape } = placeInTurn(sizes, view, target && grown(target, RING), [...around(KEEP_FREE), ...extra], never);
      // A step has to be said. A tip that finds no free place waits for a better moment.
      if (card.id.startsWith('tip:') && covers(box, null, never)) {
        setSpot(null);
        return;
      }
      const next: Spot = {
        card: box, view, holes, shape: SHAPES[shape],
        lights: [...(target ? [{ box: onScreen(grown(target, RING), view), main: true }] : []), ...extra.map(e => ({ box: onScreen(grown(e, 4), view), main: false }))],
        arrow: target && arrowOf(box, target),
      };
      setSpot(last => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
    };
    look();
    const timer = window.setInterval(look, LOOK_MS);
    window.addEventListener('resize', look);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', look);
    };
  }, [card, game, cardRef]);
  return spot;
};

const useView = (scene: GuideScene): GuideView => {
  const [around, setAround] = useState(lookAround);
  useEffect(() => {
    if (scene !== 'map') return;
    const look = (): void => {
      const next = lookAround();
      setAround(last => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
    };
    look();
    const timer = window.setInterval(look, LOOK_MS);
    return () => window.clearInterval(timer);
  }, [scene]);
  return useMemo(() => ({ scene, ...around }), [scene, around]);
};

/** The box of the open dialog. Its focus trap lets the keyboard go only where that box is, so the card moves in with it. */
const useFrame = (scene: GuideScene): Element | null => {
  const [frame, setFrame] = useState<Element | null>(null);
  useEffect(() => {
    if (scene !== 'briefing') {
      setFrame(null);
      return;
    }
    let timer = window.setInterval(() => {
      const body = document.querySelector('.briefing')?.closest('.dlg__body');
      if (!body) return;
      window.clearInterval(timer);
      timer = window.setTimeout(() => setFrame(body), ENTRANCE_MS);
    }, 100);
    return () => window.clearInterval(timer);
  }, [scene]);
  return frame;
};

const Goodbye: React.FC = () => <div className="guide"><p className="guide__bye" role="status">{SKIPPED}</p></div>;

const Walkthrough: React.FC<GuideProps> = ({ session, scene, section, onShowZone, onFindZone }) => {
  const { game } = session;
  const { turn } = game;
  const stored = useSyncExternalStore(subscribeGuide, guideStore);
  const progress = useMemo(() => progressFor(session, stored), [session, stored]);
  const view = useView(scene);
  const frame = useFrame(scene);
  const card = useMemo(() => nextCard(session, progress, stored.tips, view), [session, progress, stored.tips, view]);
  const shown = scene === 'briefing' && !frame ? null : card;
  const cardRef = useRef<HTMLElement>(null);
  const spot = useSpot(shown, game, cardRef);
  const latest = useRef(progress);
  latest.current = progress;
  /** The keyboard asked to be taken along, so the next control takes the focus as soon as it is there. */
  const follow = useRef(false);

  const id = shown?.id;
  /** The same step can point at one thing after another. */
  const face = shown && `${id}:${shown.targets[0] ?? ''}:${shown.zoneId ?? ''}`;
  const ready = !!spot;

  // Only a card that was really on the screen counts towards its last turn.
  useEffect(() => {
    if (ready && id) noteShown(progress, id, turn);
  }, [ready, id, progress, turn]);

  // A tip leaves with the first order, and as soon as the player turns to another panel or window.
  const where = scene === 'map' ? section : scene;
  const tipUp = useRef<{ tip: string; turn: number; since: number; where: string; game: GameState } | null>(null);
  useEffect(() => {
    if (ready && id?.startsWith('tip:') && tipUp.current?.tip !== id.slice(4)) tipUp.current = { tip: id.slice(4), turn, since: performance.now(), where, game };
  }, [ready, id, turn, where, game]);
  useEffect(() => {
    const up = tipUp.current;
    if (!up || (up.where === where && up.game === game)) return;
    tipUp.current = null;
    if (!guideStore().tips.includes(up.tip)) tipLeft(latest.current, up.tip, up.turn, performance.now() - up.since > READ_MS);
  }, [where, game]);

  // The film and the briefing have been seen once they are over. A card that only makes way for a moment, as when a phone puts
  // its sheet away at the start of the film, has not been read.
  const now = useRef(scene);
  now.current = scene;
  useEffect(() => {
    if (!ready || (id !== 'film' && id !== 'briefing') || scene === 'map') return;
    const done = (): void => looked(latest.current, id);
    const timer = id === 'film' ? window.setTimeout(done, FILM_MS) : 0;
    return () => {
      window.clearTimeout(timer);
      if (now.current !== scene) done();
    };
  }, [ready, id, scene]);

  // Whoever presses the goals has found them.
  useEffect(() => {
    if (id !== 'next') return;
    const onClick = (event: MouseEvent): void => {
      if (findTarget('goals')?.contains(event.target as Node)) looked(latest.current, 'next');
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [id]);

  // Each target is brought into view once. After that the list and the map belong to the player.
  const find = useRef(onFindZone);
  find.current = onFindZone;
  useEffect(() => {
    if (!shown || shown.id.startsWith('tip:')) return;
    if (shown.targets[0] === 'zone' && shown.zoneId) {
      const { zoneId } = shown;
      // The map is fetched after the screen is there, and then takes a moment to find its view.
      const timer = window.setInterval(() => {
        if (!document.querySelector<HTMLElement>('.living-map')?.dataset.view) return;
        window.clearInterval(timer);
        const box = zoneBox(game, zoneId);
        if (!box || Math.min(box.width, box.height) < FINGER) find.current(zoneId);
      }, 200);
      return () => window.clearInterval(timer);
    }
    const element = shown.targets.map(findTarget).find(e => e);
    if (element) scrollTo(element);
    // Its place in the list is looked up when the target changes, not with every order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face]);

  // An order takes its button with it. The keyboard then waits at the card and not at the top of the page.
  useEffect(() => {
    if (!ready || scene !== 'map') return;
    const element = shown?.targets.map(findTarget).find(e => e);
    if (follow.current && element) {
      follow.current = false;
      element.focus({ preventScroll: true });
    } else if (document.activeElement === document.body) cardRef.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, scene, face]);

  // The light has done its work with the first press beside the card. It comes back with the next step.
  const [soft, setSoft] = useState<string | null>(null);
  useEffect(() => {
    if (!face) return;
    const onDown = (event: PointerEvent): void => {
      if (!cardRef.current?.contains(event.target as Node)) setSoft(face);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [face]);

  const go = useCallback((): void => {
    if (!shown) return;
    if (shown.id === 'tip:crisis') return reopenCrisis();
    if (shown.zoneId) {
      follow.current = true;
      return onShowZone(shown.zoneId);
    }
    const element = shown.targets.map(findTarget).find(e => e);
    if (!element) return;
    scrollTo(element);
    element.focus();
    // A tab is only worth something for what lies behind it.
    if (shown.targets[0] === 'actions' || shown.targets[0] === 'economy') {
      follow.current = true;
      element.click();
    }
  }, [shown, onShowZone]);

  if (!shown || !id) return null;
  const { text, step, read, zoneId } = shown;
  const tip = id.startsWith('tip:');
  const putAway = (): void => (tip ? tipRead(progress, id.slice(4), turn) : looked(progress, id as Parameters<typeof looked>[1]));
  const film = scene === 'film';
  const lit = spot?.lights.some(l => l.main) ?? false;
  const dim = !!step && !film && lit && soft !== face;
  // On a map without a light there is nothing to tap, so the button does it.
  const show = (zoneId || id === 'tip:crisis') && (tip || !lit || id === 'claim');

  const guide = (
    <div className={`guide${film ? ' is-film' : ''}${tip ? ' is-tip' : ''}`}>
      {spot && dim && (
        <svg key={`dim:${face}`} className="guide__dim" width={spot.view.width} height={spot.view.height} aria-hidden="true">
          <path fillRule="evenodd" d={dimPath(spot.view, [...spot.lights.map(l => l.box), ...spot.holes.filter(hole => spot.lights.every(l => overlap(hole, l.box) === 0))])} />
        </svg>
      )}
      {spot?.lights.map(({ box, main }, i) => (
        <div key={`${main ? 'main' : i}:${id}`} className={`guide__ring${main ? '' : ' is-also'}`} aria-hidden="true" style={{ ...box }} />
      ))}
      <section
        ref={cardRef} tabIndex={-1} className={`guide__card${ready ? ' is-ready' : ''}${spot?.shape ? ` ${spot.shape}` : ''}`}
        style={spot ? { left: spot.card.left, top: spot.card.top } : undefined}
        aria-label={step ? `Walkthrough, step ${step} of ${STEP_COUNT}` : tip ? 'Tip' : 'Walkthrough, the end'}
      >
        {spot?.arrow && <i className={`guide__arrow is-${spot.arrow.side}`} style={{ '--at': `${spot.arrow.at}px` } as CSSProperties} aria-hidden="true" />}
        <PixelPortrait leader={ADVISORS[game.playerFaction].leader} size={40} className="guide__face" />
        <p key={text} className="guide__text" role="status">{text}</p>
        <div className="guide__foot">
          {step ? (
            <span className="guide__dots" aria-hidden="true">
              {Array.from({ length: STEP_COUNT }, (_, i) => <i key={i} className={i < step - 1 ? 'is-past' : i === step - 1 ? 'is-here' : ''} />)}
            </span>
          ) : <span className="guide__dots" />}
          {!tip && id !== 'done' && <button type="button" className="guide__skip" onClick={() => leaveGuide(progress)}>Skip guide</button>}
          {!film && !read && !show && <button type="button" className="guide__reach" onClick={go}>Take me there</button>}
          {show && <button type="button" className={read ? 'guide__skip' : 'guide__go'} onClick={() => { go(); if (read) putAway(); }}>Show me</button>}
          {read && <button type="button" className="guide__go" onClick={putAway}>{id === 'done' ? 'Good' : tip ? 'Got it' : 'Next'}</button>}
        </div>
      </section>
    </div>
  );
  return frame ? createPortal(guide, frame) : guide;
};

/** The walkthrough on the real screen, and later one short tip for each thing that is new. Nothing in a match that has not asked for it. */
export const Guide: React.FC<GuideProps> = props => {
  // Followed here as well, because the layout decides only whether to fetch this.
  useSyncExternalStore(subscribeGuide, guideStore);
  if (isLeaving(props.session)) return props.scene === 'map' ? <Goodbye /> : null;
  return isGuideOn(props.session) && !document.documentElement.dataset.photo ? <Walkthrough {...props} /> : null;
};
