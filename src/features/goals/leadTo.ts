// An order that dice decide is given in its own panel, where the odds are. This opens the right page of it, so that the player
// does not look for the partner the line has just named.
import type { GameCommand } from '../../game/session';
import { TRADE_DEAL_TEMPLATES } from '../../game/economics';
import type { GameState } from '../../types/game';

/** Where to press, one after the other: the kind of button, and what is written on it. The last one is only shown. */
type Way = [selector: string, text: string][];

const wayTo = (game: GameState, command: GameCommand): Way => {
  if (command.type === 'policy' && command.actionId === 'propose_treaty' && command.target)
    return [['.act-tab', 'Diplomacy'], ['.act-panel .zone-picker-btn', game.factions[command.target].shortName], ['.act-order', 'Propose treaty']];
  if (command.type === 'propose_deal')
    return [['.eco-tab', 'Deals'], ['.eco-panel .zone-picker-btn', game.factions[command.partner].shortName], ['.eco-offer', TRADE_DEAL_TEMPLATES[command.dealType].name]];
  return [];
};

const PATIENCE_MS = 2500;
const SHOWN_MS = 2000;

/** Waits for each button, because panels are fetched when they are first opened. Gives up quietly: the panel is open in any case. */
export const leadTo = (game: GameState, command: GameCommand): void => {
  const way = wayTo(game, command);
  const until = performance.now() + PATIENCE_MS;
  const walk = (at: number): void => {
    if (at >= way.length || performance.now() > until) return;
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
    button.classList.add('gt-here');
    window.setTimeout(() => button.classList.remove('gt-here'), SHOWN_MS);
  };
  if (way.length > 0) requestAnimationFrame(() => walk(0));
};
