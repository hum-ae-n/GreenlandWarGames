import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';
import { reopenCrisis } from '../../app/store';
import type { GameSession } from '../../game/session';
import { Icon } from '../../ui/Icon';
import { covers, placeCard } from './place';
import type { Box } from './place';
import { guideStore, leaveGuide, looked, noteShown, progressFor, subscribeGuide, tipRead } from './progress';
import { STEP_COUNT, nextCard } from './steps';
import type { GuideCard, GuideTarget } from './steps';
import './guide.css';

export interface GuideProps {
  session: GameSession;
  selectedZone: string | null;
  /** False while something else has the stage: a film, a dialog or a panel. */
  visible: boolean;
  onShowZone(zoneId: string): void;
  /** The player has left the guide. It has already put itself away. */
  onLeave(): void;
}

const LOOK_MS = 180;
/** Long enough for the map to travel and the bar of the zone to open. */
const FOCUS_MS = 450;

const isShown = (element: Element): element is HTMLElement => {
  const { width, height } = element.getBoundingClientRect();
  return width > 0 && height > 0;
};

const marked = (name: string): HTMLElement | null =>
  [...document.querySelectorAll(`[data-guide="${name}"]`)].find(isShown) as HTMLElement | undefined ?? null;

const claimOrder = (): HTMLElement | null => {
  const orders = [...document.querySelectorAll<HTMLButtonElement>('.zone-bar .zone-order')];
  return marked('claim') ?? orders.find(b => !b.disabled && isShown(b) && /^\s*Claim\b/.test(b.textContent ?? '')) ?? null;
};

const FALLBACKS: Partial<Record<GuideTarget, string>> = { 'end-turn': '.endturn__btn', map: '.stage__map' };

const find = (name: GuideTarget): HTMLElement | null => {
  if (name === 'claim') return claimOrder();
  const fallback = FALLBACKS[name];
  return marked(name) ?? (fallback ? document.querySelector<HTMLElement>(fallback) : null);
};

const boxOf = (element: Element): Box => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
};

/** Controls a card should leave free besides the one it points at. */
const KEEP_FREE = '.topbar, .shell__dock, .shell__left, .endturn__btn, .living-map__zoom, [data-guide="goals"]';

/** The orders of a zone the player has opened, whether or not the guide asked for that zone. */
const NEVER_COVER = '.stage__zone, .tabbar, .cmdbar';

/**
 * On a phone an open zone takes half the screen. The head of the match stays readable then as well, and the card
 * gets shorter and wider where it would not fit otherwise.
 */
const PHONE = '(max-width: 767px), (max-height: 500px)';
const HEAD = '.topbar, [data-guide="goals"], .endturn__btn';

interface Spot {
  card: Box;
  ring: Box | null;
  /** The short form of the card, for when the full one finds no free place. */
  tight: boolean;
  /** The control exists but something lies over it, so the player is busy elsewhere. */
  busy: boolean;
}

/** Keeps the card beside its target while the page moves around it. */
const useSpot = (card: GuideCard | null, cardRef: React.RefObject<HTMLElement>): Spot | null => {
  const [spot, setSpot] = useState<Spot | null>(null);
  useLayoutEffect(() => {
    if (!card) {
      setSpot(null);
      return;
    }
    const look = (): void => {
      const own = cardRef.current;
      if (!own) return;
      const [name, element] = card.targets.map(t => [t, find(t)] as const).find(([, e]) => e) ?? [null, null];
      const whole = element && boxOf(element);
      const isMap = name === 'map';
      // The zone in question is in the middle of the map, so the middle has to stay free.
      const target = whole && isMap
        ? { left: whole.left + whole.width * 0.25, top: whole.top + whole.height * 0.36, width: whole.width * 0.5, height: whole.height * 0.28 }
        : whole;
      const view = { width: window.innerWidth, height: window.innerHeight };
      const at = target && document.elementFromPoint(
        Math.min(view.width - 1, Math.max(0, target.left + target.width / 2)), Math.min(view.height - 1, Math.max(0, target.top + target.height / 2)));
      const reachable = !element || !at || element.contains(at) || own.contains(at);
      const busy = !!document.querySelector('.dlg') || !reachable;
      const around = (selector: string): Box[] =>
        [...document.querySelectorAll(selector)].filter(e => e !== element && !element?.contains(e) && isShown(e)).map(boxOf);
      const crowded = window.matchMedia(PHONE).matches && !!document.querySelector('.stage__zone .zone-bar');
      const free = around(KEEP_FREE);
      const never = around(crowded ? `${NEVER_COVER}, ${HEAD}` : NEVER_COVER);
      const tryCard = (tight: boolean): Box => {
        own.classList.toggle('is-tight', tight);
        return placeCard({ width: own.offsetWidth, height: own.offsetHeight }, view, target, free, never);
      };
      let box = tryCard(false);
      const tight = crowded && covers(box, [...never, target]);
      if (tight) box = tryCard(true);
      // Measuring changed the class, so it is put back to what React believes it has.
      else own.classList.remove('is-tight');
      const next: Spot = { card: box, ring: isMap ? null : whole, tight, busy };
      setSpot(last => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
    };
    look();
    const timer = window.setInterval(look, LOOK_MS);
    window.addEventListener('resize', look);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', look);
    };
  }, [card, cardRef]);
  return spot;
};

const useClaimOpen = (selectedZone: string | null, active: boolean): boolean => {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!active) return;
    const look = (): void => setOpen(claimOrder() !== null);
    look();
    const timer = window.setInterval(look, LOOK_MS);
    return () => window.clearInterval(timer);
  }, [selectedZone, active]);
  return open;
};

const GuideView: React.FC<GuideProps> = ({ session, selectedZone, visible, onShowZone, onLeave }) => {
  const stored = useSyncExternalStore(subscribeGuide, guideStore);
  const progress = useMemo(() => progressFor(session, stored), [session, stored]);
  const claimOpen = useClaimOpen(selectedZone, visible);
  const card = useMemo(() => nextCard(session, progress, stored.tips, claimOpen), [session, progress, stored.tips, claimOpen]);
  const cardRef = useRef<HTMLElement>(null);
  const shown = visible ? card : null;
  const spot = useSpot(shown, cardRef);
  const { turn } = session.game;

  // Only a card that was really on the screen counts towards its last turn.
  const onScreen = !!shown && !!spot && !spot.busy;
  useEffect(() => {
    if (onScreen && shown) noteShown(progress, shown.id, turn);
  }, [onScreen, shown, progress, turn]);

  useEffect(() => {
    if (shown?.id === 'move' && selectedZone && selectedZone === shown.zoneId) looked(progress, 'move');
  }, [shown, selectedZone, progress]);

  useEffect(() => {
    if (shown?.id !== 'goal') return;
    const onClick = (event: MouseEvent): void => {
      if ((event.target as Element | null)?.closest?.('[data-guide="goals"] .gt-goal')) looked(progress, 'goal');
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [shown, progress]);

  const go = useCallback((): void => {
    if (!shown) return;
    if (shown.id === 'crisis') {
      reopenCrisis();
      return;
    }
    if (shown.zoneId) onShowZone(shown.zoneId);
    if (shown.id === 'move') looked(progress, 'move');
    const focus = (): void => {
      const element = shown.id === 'claim' ? claimOrder() : shown.targets.map(find).find(e => e) ?? null;
      if (!element) return;
      // A tab is only worth pointing at for what lies behind it.
      if (element === marked('actions')) {
        if (element.getAttribute('aria-expanded') !== 'true') element.click();
        element.focus();
        return;
      }
      const control = element.matches('button, a') ? element : element.querySelector<HTMLElement>('button:not(:disabled)');
      element.scrollIntoView({ block: 'nearest' });
      control?.focus();
    };
    if (shown.zoneId) window.setTimeout(focus, FOCUS_MS);
    else focus();
  }, [shown, onShowZone, progress]);

  const putAway = (): void => {
    if (!shown) return;
    if (shown.id.startsWith('tip:')) tipRead(progress, shown.id.slice(4), turn);
    else looked(progress, shown.id as Parameters<typeof looked>[1]);
  };

  const leave = (): void => {
    leaveGuide(progress);
    onLeave();
  };

  if (!shown) return null;
  const { id, title, text, step, read, targets, zoneId, farewell } = shown;
  const ready = spot && !spot.busy;
  const style = spot ? { left: spot.card.left, top: spot.card.top } as CSSProperties : undefined;
  // Nothing to point at must never leave the player stuck.
  const stuck = id === 'goal' && !!spot && !spot.ring;
  return (
    <div className="guide">
      {ready && spot.ring && (
        <div
          key={`ring:${id}`} className="guide__ring" aria-hidden="true"
          style={{ left: spot.ring.left - 5, top: spot.ring.top - 5, width: spot.ring.width + 10, height: spot.ring.height + 10 }}
        />
      )}
      <section
        ref={cardRef} className={`guide__card${ready ? ' is-ready' : ''}${step ? '' : ' is-tip'}${spot?.tight ? ' is-tight' : ''}`} style={style}
        aria-label={step ? `Guide, step ${step} of ${STEP_COUNT}` : 'Tip'}
      >
        <div className="guide__top">
          {step ? (
            <span className="guide__steps" aria-hidden="true">
              {Array.from({ length: STEP_COUNT }, (_, i) => <i key={i} className={i < step - 1 ? 'is-past' : i === step - 1 ? 'is-here' : ''} />)}
            </span>
          ) : <span className="guide__kicker"><Icon name="help" size={16} />{id === 'done' ? 'Well done' : 'New'}</span>}
        </div>
        <div key={id + title} className="guide__copy" role="status">
          <h3>{title}</h3>
          <p>{text}</p>
          {farewell && <p className="guide__farewell">{farewell}</p>}
        </div>
        <div className="guide__foot">
          {step && id !== 'crisis' && <button type="button" className="guide__skip" onClick={leave}>Skip the guide</button>}
          {(zoneId || targets.length > 0) && !stuck && (
            <button type="button" className={read ? 'guide__skip' : 'guide__go'} onClick={() => { go(); if (read) putAway(); }}>
              {zoneId ? 'Take me there' : 'Show me'}
            </button>
          )}
          {(read || stuck) && <button type="button" className="guide__go" onClick={putAway}>{id === 'done' ? 'Good' : 'Got it'}</button>}
        </div>
      </section>
    </div>
  );
};

/** The guided start. Shows nothing in a match that was not started with it. */
export const Guide: React.FC<GuideProps> = props =>
  props.session.game.guided && !props.session.game.outcome ? <GuideView {...props} /> : null;
