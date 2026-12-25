import { useState } from 'react';
import type { FactionId, GameState } from '../../types/game';
import { actOf } from '../../game/acts';
import { breakersNeeded, isLockedFor, openRoutes } from '../../game/ice';
import { UNCLAIMED_COLOR, factionColor } from '../../ui/factionVisuals';
import { emblemUrl } from './emblems';
import { countUrl, pipUrl, signUrl } from './signDraw';
import { SIGN_ORDER, isQuiet, pickSigns } from './signs';
import type { SignKind, ZoneSign } from './signs';
import { spriteUrl } from './sprites';
import type { SpriteName } from './sprites';

interface MapLegendProps {
  gameState: GameState;
  /** Owner on display, which can lag behind the real one while a turn plays. */
  ownerOf: (zoneId: string) => FactionId | null;
  startOpen: boolean;
  /** What stands on each zone. */
  signs: ReadonlyMap<string, ZoneSign[]>;
  /** Whether these are on the map now: zones to claim, rivals in reach, a realm that glows. */
  claimable: boolean;
  watched: boolean;
  frontRunner: FactionId | null;
  next: boolean;
}

/** The fact first, then what there is to say about it. */
const SIGN_LABELS: Record<SignKind, string> = {
  attack: 'Attack, politely announced',
  vote: 'Votes this turn. Smile',
  contest: 'Contested: turns left, leader',
  campaign: 'Campaign: support, next vote',
  storm: 'Closed by weather. No appeals',
  ice: 'Ice says no. Bring this many more',
  project: 'Vanity project, paid by the slice',
  intent: 'A rival\'s next move',
  garrison: 'Garrison, officially',
  choke: 'Chokepoint. Much admired',
};
const RUMOUR = 'The same, but only a rumour';

const HEX = '8,1 15,4.8 15,11.2 8,15 1,11.2 1,4.8';

const Mark: React.FC<{ look: string; color?: string; children?: React.ReactNode }> = ({ look, color, children }) => (
  <svg className={`map-legend__mark is-${look}`} viewBox="0 0 16 16" aria-hidden="true">
    {children ?? <polygon points={HEX} style={color ? { stroke: color } : undefined} />}
  </svg>
);

const SYMBOLS: { icon: SpriteName; label: string }[] = [
  { icon: 'oil', label: 'Oil' },
  { icon: 'gas', label: 'Gas' },
  { icon: 'minerals', label: 'Minerals' },
  { icon: 'fish', label: 'Fish' },
  { icon: 'shipping', label: 'Shipping' },
];

/** One example of each sign on the map, the most important first. A rumour is a sign of its own. */
const examples = (signs: MapLegendProps['signs']): { key: string; sign: ZoneSign; label: string }[] => {
  const all = [...signs.values()].flat();
  return SIGN_ORDER.flatMap(kind => {
    const here = all.filter(s => s.kind === kind);
    const row = (key: string, label: string, sign?: ZoneSign): { key: string; sign: ZoneSign; label: string }[] => (sign ? [{ key, sign, label }] : []);
    if (kind === 'garrison') return row(kind, SIGN_LABELS[kind], here.find(s => s.kind === 'garrison' && s.size !== null));
    if (kind !== 'intent') return row(kind, SIGN_LABELS[kind], here.find(s => s.mine) ?? here[0]);
    return [
      ...row('intent', SIGN_LABELS.intent, here.find(s => s.kind === 'intent' && s.intent.exact)),
      ...row('rumour', RUMOUR, here.find(s => s.kind === 'intent' && !s.intent.exact)),
    ];
  });
};

export const MapLegend = ({ gameState, ownerOf, startOpen, signs, claimable, watched, frontRunner, next }: MapLegendProps) => {
  const [open, setOpen] = useState(startOpen);
  const counts = new Map<FactionId | null, number>();
  Object.keys(gameState.zones).forEach(id => {
    const o = ownerOf(id);
    counts.set(o, (counts.get(o) ?? 0) + 1);
  });
  const free = counts.get(null) ?? 0;
  const owners = [...counts]
    .filter((e): e is [FactionId, number] => e[0] !== null)
    .sort((a, b) => b[1] - a[1]);

  const me = gameState.playerFaction;
  const water = Object.keys(gameState.zones).filter(id => breakersNeeded(gameState, id) > 0);
  // Dots only stand on the board in the last act, and never beside a sign.
  const pip = actOf(gameState.turn) === 3 ? [...signs.values()].flat().find(isQuiet) : undefined;
  const folded = Math.max(0, ...[...signs.values()].map(list => pickSigns(list).folded));

  return (
    <section className={`map-legend${open ? ' is-open' : ''}`} data-map-ui aria-label="Map legend">
      <button type="button" className="map-legend__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Legend</span>
        <span className="map-legend__chevron" aria-hidden="true" />
      </button>
      {open && (
        <div className="map-legend__body" data-map-scroll>
          <ul className="map-legend__owners">
            {owners.map(([id, n]) => (
              <li key={id} className={id === gameState.playerFaction ? 'is-you' : undefined}>
                <img src={emblemUrl(id)} alt="" />
                <span>{gameState.factions[id]?.shortName ?? id}{id === gameState.playerFaction ? ' (you)' : ''}</span>
                <b>{n}</b>
              </li>
            ))}
            {free > 0 && (
              <li>
                <i className="is-free" style={{ borderColor: UNCLAIMED_COLOR }} />
                <span>Unclaimed</span>
                <b>{free}</b>
              </li>
            )}
          </ul>
          <ul className="map-legend__signs">
            {next && (
              <li>
                <span className="map-legend__pic"><Mark look="next"><path d="M2.5 1.5 8 6l5.5-4.5M2.5 8 8 12.5 13.5 8" style={{ stroke: factionColor(me) }} /></Mark></span>
                <span>Next step to your goal. Go here</span>
              </li>
            )}
            {examples(signs).map(({ key, sign, label }) => (
              <li key={key}><span className="map-legend__pic"><img srcSet={`${signUrl(sign)} 2x`} alt="" /></span><span>{label}</span></li>
            ))}
            {pip && (
              <li><span className="map-legend__pic"><img srcSet={`${pipUrl(pip)} 2x`} alt="" /></span><span>Somebody else&apos;s business. Point to pry</span></li>
            )}
            {folded > 0 && (
              <li><span className="map-legend__pic"><img srcSet={`${countUrl(folded)} 2x`} alt="" /></span><span>More drama here. Point or tap</span></li>
            )}
            {claimable && (
              <li><span className="map-legend__pic"><Mark look="claim" color={factionColor(me)} /></span><span>You can claim it</span></li>
            )}
            {watched && (
              <li><span className="map-legend__pic"><Mark look="watch" /></span><span>Rivals in reach, as usual</span></li>
            )}
            {frontRunner && (
              <li><span className="map-legend__pic"><Mark look="winner" color={factionColor(frontRunner)} /></span><span>About to win. Glowing already</span></li>
            )}
            {water.some(id => isLockedFor(gameState, me, id)) && (
              <li>
                <span className="map-legend__pic"><Mark look="ice"><polygon points={HEX} /><polygon points="8,3.4 12.9,6 12.9,10 8,12.6 3.1,10 3.1,6" /></Mark></span>
                <span>Solid ice, white rim: shut</span>
              </li>
            )}
            {water.some(id => !isLockedFor(gameState, me, id)) && (
              <li>
                <span className="map-legend__pic"><Mark look="lead"><polygon points={HEX} /><path d="M1.6 8.6 6 11l4-1.6 4.4 2.2" /></Mark></span>
                <span>Ice with a channel: you pass</span>
              </li>
            )}
            {openRoutes(gameState).length > 0 && (
              <li>
                <span className="map-legend__pic"><Mark look="route"><path d="M1.5 11.5C5 4 9 13 14.5 4.5" /></Mark></span>
                <span>Sea route. Busier if it pays you</span>
              </li>
            )}
          </ul>
          <ul className="map-legend__symbols">
            {SYMBOLS.map(s => (
              <li key={s.icon}>
                <img src={spriteUrl(s.icon)} alt="" />
                <span>{s.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};
