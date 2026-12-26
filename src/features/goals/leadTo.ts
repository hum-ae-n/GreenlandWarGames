// An order that dice decide, or an offer with more than one answer, is given in its own panel, where all of it is shown.
// This opens the right page of that panel, so that the player does not look for what the line has just named.
import type { GameCommand } from '../../game/session';
import { TRADE_DEAL_TEMPLATES } from '../../game/economics';
import type { GameState } from '../../types/game';
import './leadTo.css';

/** Where to press, one after the other: the kind of button, and what is written on it. The last one is only shown. */
type Way = [selector: string, text: string][];

const wayTo = (game: GameState, command: GameCommand): Way => {
  if (command.type === 'policy' && command.target && (command.actionId === 'propose_treaty' || command.actionId === 'arctic_council_motion'))
    return [['.act-tab', 'Diplomacy'], ['.act-panel .zone-picker-btn', game.factions[command.target].shortName],
      ['.act-order', command.actionId === 'propose_treaty' ? 'Propose treaty' : 'Arctic Council']];
  if (command.type === 'propose_deal')
    return [['.eco-tab', 'Deals'], ['.eco-panel .zone-picker-btn', game.factions[command.partner].shortName], ['.eco-offer', TRADE_DEAL_TEMPLATES[command.dealType].name]];
  return [];
};

const PATIENCE_MS = 2500;
/** An offer may have to wait for its file as well. */
const OFFER_PATIENCE_MS = 5000;
const SHOWN_MS = 2000;
/** Sheets slide in and cards unfold for this long. Until then the place is corrected on every frame. */
const SETTLE_MS = 800;
const MARGIN = 14;

/** The last call wins: two presses in a row must not pull the panel in two directions. */
let latest = 0;

const marked = new WeakMap<HTMLElement, number>();

/** A second press on the same line starts the time again, or the first one would take its mark away. */
const mark = (element: HTMLElement, as: 'card' | 'button'): void => {
  window.clearTimeout(marked.get(element));
  element.dataset.here = as;
  marked.set(element, window.setTimeout(() => { delete element.dataset.here; }, SHOWN_MS));
};

const scrollerOf = (element: HTMLElement): HTMLElement | null => {
  for (let up = element.parentElement; up; up = up.parentElement)
    if (/auto|scroll/.test(getComputedStyle(up).overflowY) && up.scrollHeight > up.clientHeight + 1) return up;
  return null;
};

/** The card from its top. When it is higher than the panel, the answer counts for more than the top. Moves nothing but the panel. */
const bringIntoView = (card: HTMLElement, answer: HTMLElement | null): void => {
  const scroller = scrollerOf(card);
  if (!scroller) return;
  const frame = scroller.getBoundingClientRect();
  const top = card.getBoundingClientRect().top - frame.top - MARGIN;
  const under = answer ? answer.getBoundingClientRect().bottom - frame.top - scroller.clientHeight + MARGIN : -Infinity;
  const by = Math.max(top, under);
  if (Math.abs(by) > 1) scroller.scrollTop += by;
};

const HANDS_ON = ['pointerdown', 'wheel', 'touchstart', 'keydown'] as const;

/** Keeps it in view while the panel is still moving, and lets go as soon as the player takes over. */
const holdInView = (find: () => HTMLElement | null, answerIn: (card: HTMLElement) => HTMLElement | null): void => {
  const until = performance.now() + SETTLE_MS;
  let free = false;
  const release = (): void => {
    free = true;
    HANDS_ON.forEach(kind => window.removeEventListener(kind, release, true));
  };
  HANDS_ON.forEach(kind => window.addEventListener(kind, release, true));
  const hold = (): void => {
    const card = find();
    if (free || !card || performance.now() > until) return release();
    bringIntoView(card, answerIn(card));
    requestAnimationFrame(hold);
  };
  hold();
};

/**
 * Unfolds one offer and brings it into view, by its id: two offers may well have the same words on them. The answer that the
 * line has named is marked and never pressed. Other cards fold, so that the next "Sign it" is the one that was meant.
 */
export const leadToOffer = (offerId: string, optionId?: string): void => {
  const call = ++latest;
  const until = performance.now() + OFFER_PATIENCE_MS;
  const find = (): HTMLElement | null => document.querySelector(`[data-offer="${CSS.escape(offerId)}"]`);
  const answerIn = (card: HTMLElement): HTMLElement | null => (optionId ? card.querySelector(`[data-option="${CSS.escape(optionId)}"]`) : null);
  const walk = (): void => {
    if (call !== latest || performance.now() > until) return;
    const offer = find();
    const head = offer?.querySelector<HTMLButtonElement>(':scope > .fold__head');
    if (!offer || head?.getAttribute('aria-expanded') === 'false') {
      head?.click();
      return void requestAnimationFrame(walk);
    }
    document.querySelectorAll<HTMLElement>('.offers .fold.is-open > .fold__head').forEach(other => { if (other !== head) other.click(); });
    holdInView(find, answerIn);
    const answer = answerIn(offer);
    mark(offer, 'card');
    if (answer) mark(answer, 'button');
    // The card and not the button: a key that is still held down would press it.
    (offer.querySelector<HTMLElement>('article') ?? offer).focus({ preventScroll: true });
  };
  requestAnimationFrame(walk);
};

/** Waits for each button, because panels are fetched when they are first opened. Gives up quietly: the panel is open in any case. */
export const leadTo = (game: GameState, command: GameCommand): void => {
  if (command.type === 'take_opportunity') return leadToOffer(command.opportunityId, command.optionId);
  const way = wayTo(game, command);
  const call = ++latest;
  const until = performance.now() + PATIENCE_MS;
  const walk = (at: number): void => {
    if (call !== latest || at >= way.length || performance.now() > until) return;
    const [selector, text] = way[at];
    const button = [...document.querySelectorAll<HTMLButtonElement>(selector)].find(b => b.textContent?.includes(text));
    if (!button) return void requestAnimationFrame(() => walk(at));
    if (at < way.length - 1) {
      if (button.getAttribute('aria-pressed') !== 'true') button.click();
      requestAnimationFrame(() => walk(at + 1));
      return;
    }
    button.scrollIntoView({ block: 'center' });
    button.focus({ preventScroll: true });
    mark(button, 'button');
  };
  if (way.length > 0) requestAnimationFrame(() => walk(0));
};
