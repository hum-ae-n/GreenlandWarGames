// Where the things on the screen are that the walkthrough talks about. Each has a mark (data-guide) and a second way to be found.
import { HEX, HEX_H, hexToWorld } from '../map/geometry';
import type { GameState } from '../../types/game';
import type { Box } from './place';
import type { GuideTarget, GuideView } from './steps';

const isShown = (element: Element): element is HTMLElement => {
  const { width, height } = element.getBoundingClientRect();
  return width > 0 && height > 0 && getComputedStyle(element).visibility !== 'hidden';
};

const firstShown = (selector: string, fits: (element: HTMLElement) => boolean = () => true): HTMLElement | null =>
  [...document.querySelectorAll(selector)].filter(isShown).find(fits) ?? null;

const enabled = (element: HTMLElement): boolean => !element.matches(':disabled, [aria-disabled="true"]');
const says = (word: RegExp) => (element: HTMLElement): boolean => enabled(element) && word.test(element.textContent ?? '');

const OTHER_WAY: Record<Exclude<GuideTarget, 'zone'>, () => HTMLElement | null> = {
  standing: () => firstShown('.glance__goal'),
  resources: () => firstShown('.topbar__stats'),
  tension: () => firstShown('.glance__nuclear, .topbar__nuclear'),
  points: () => firstShown('.endturn .pips'),
  claim: () => firstShown('.stage__zone button', says(/^\s*Claim\b/)),
  actions: () => firstShown('.tabbar__tabs button, .shell__tabs button', says(/^\s*Actions\b/)),
  // Only the order the panel has marked: whatever else stands first in a list may well be a carrier group.
  policy: () => null,
  economy: () => firstShown('.act-tabs button[aria-pressed="false"]', says(/^\s*Economy\b/)),
  'end-turn': () => firstShown('.endturn__btn'),
  film: () => firstShown('.playback__skip'),
  briefing: () => firstShown('.briefing__score, .briefing__changes, .slip'),
  continue: () => firstShown('.briefing__continue'),
  goals: () => firstShown('.gt'),
  offers: () => firstShown('.offers'),
  projects: () => firstShown('.gp'),
  contest: () => null,
  crisis: () => null,
};

export const findTarget = (name: GuideTarget): HTMLElement | null => {
  if (name === 'zone') return null;
  // The mark may cover the whole briefing. What changed is the part worth the light.
  if (name === 'briefing') return OTHER_WAY.briefing() ?? firstShown('[data-guide="briefing"]');
  const needsUse = name === 'claim' || name === 'policy';
  return firstShown(`[data-guide="${name}"]`, element => !needsUse || enabled(element)) ?? OTHER_WAY[name]();
};

export const boxOf = (element: Element): Box => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
};

/** The hexagon of a zone on the screen, from the view that the map writes on itself. Null while it is out of sight. */
export const zoneBox = (game: GameState, zoneId: string): Box | null => {
  const map = document.querySelector<HTMLElement>('.living-map');
  const zone = game.zones[zoneId];
  const [cx, cy, zoom] = (map?.dataset.view ?? '').split(',').map(Number);
  if (!map || !zone || !(zoom > 0)) return null;
  const on = map.getBoundingClientRect();
  // At an angle, after the drone shot, the map writes on the button of each zone where that has gone.
  const { style } = map.querySelector<HTMLElement>(`[data-zone="${zoneId}"]`)?.parentElement ?? {};
  const [px, py] = ['--x', '--y'].map(name => parseFloat(style?.getPropertyValue(name) ?? ''));
  const at = Number.isNaN(px + py) ? hexToWorld(zone.hex) : { x: px, y: py };
  const x = on.left + on.width / 2 + (at.x - cx) * zoom;
  const y = on.top + on.height / 2 + (at.y - cy) * zoom;
  const box = { left: x - HEX * zoom, top: y - (HEX_H * zoom) / 2, width: 2 * HEX * zoom, height: HEX_H * zoom };
  return x < on.left + 8 || x > on.right - 8 || y < on.top + 8 || y > on.bottom - 8 ? null : box;
};

/** True when a tap on the middle of the box reaches this element, or the map when there is none. */
export const inReach = (box: Box, element: HTMLElement | null, card: Element | null): boolean => {
  const at = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  if (!at || card?.contains(at)) return true;
  return element ? element.contains(at) || at.contains(element) : at.closest('.living-map') !== null;
};

/** The zone whose card is open, by the button that the map keeps for it. */
export const chosenZone = (): string | null => document.querySelector<HTMLElement>('.living-map__zones [aria-pressed="true"]')?.dataset.zone ?? null;

/** True while the camera is where it was last told to rest. False in the middle of a flight or a drag. */
export const mapAtRest = (): boolean => {
  const map = document.querySelector<HTMLElement>('.living-map');
  if (!map) return true;
  const [x, y, z] = (map.dataset.view ?? '').split(',').map(Number);
  const rest = ['--view-x', '--view-y', '--view-z'].map(name => parseFloat(map.style.getPropertyValue(name)));
  return rest.some(Number.isNaN) || (Math.abs(rest[0] - x) <= 1 && Math.abs(rest[1] - y) <= 1 && Math.abs(rest[2] - z) < 0.002);
};

/** What the player has in view, as far as the page itself is the only one who knows. */
export const lookAround = (): Omit<GuideView, 'scene'> => ({
  claimOpen: findTarget('claim') !== null,
  chosen: chosenZone(),
  orders: firstShown('.act-panel') === null ? 'closed' : findTarget('policy') ? 'ready' : 'empty',
  slip: firstShown('.slip') !== null,
  sheet: firstShown('.shell__sheet')?.getAttribute('aria-label') ?? null,
});

/** What scrolls. */
const LISTS = '.shell__section, .stage__zone-body, .briefing__body';

/** Brings a control into the middle of its list when it lies outside of what shows. */
export const scrollTo = (element: HTMLElement): void => {
  const list = element.closest(LISTS);
  if (!list) return;
  const [own, view] = [element.getBoundingClientRect(), list.getBoundingClientRect()];
  if (own.top >= view.top && Math.min(own.bottom, own.top + 90) <= view.bottom) return;
  element.scrollIntoView({ block: own.height > view.height * 0.7 ? 'start' : 'center' });
};

/** The part of a control that shows: what its list has scrolled away cannot be lit. */
export const shownPart = (element: HTMLElement): Box => {
  const own = boxOf(element);
  const list = element.closest(LISTS);
  if (!list || list === element) return own;
  const view = list.getBoundingClientRect();
  const top = Math.max(own.top, view.top);
  return { ...own, top, height: Math.max(0, Math.min(own.top + own.height, view.bottom) - top) };
};
