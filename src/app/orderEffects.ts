import type { GameEvt } from '../game/events';
import type { MapEffect } from '../features/map/types';
import { clamp } from '../features/map/util';
import { describeDelta } from '../game/commands/effects';
import { SUPPORT } from '../game/support';
import { ZONE_ACTION_NAMES } from '../game/zoneActions';
import type { Resources } from '../types/game';

const gains = (delta: Partial<Resources> = {}): string =>
  describeDelta(Object.fromEntries(Object.entries(delta).filter(([, amount]) => amount > 0)));

const effectOf = (evt: GameEvt): MapEffect | null => {
  if (evt.scope !== 'you' || evt.actor === 'world') return null;
  const faction = evt.actor;
  const { zoneId } = evt;
  switch (evt.kind) {
    case 'claim':
      return zoneId ? { kind: 'claim', zoneId, faction } : null;
    case 'capture':
      if (zoneId && evt.data.peaceful) return { kind: 'vote', zoneId, faction, previousOwner: evt.data.previousOwner };
      return zoneId
        ? { kind: 'capture', zoneId, faction, previousOwner: evt.data.previousOwner, fromZoneId: evt.data.fromZoneId }
        : null;
    case 'build':
      return zoneId ? { kind: 'build', zoneId, faction, unitType: evt.data.unitType } : null;
    case 'move':
      return { kind: 'move', path: evt.data.path, faction, unitType: evt.data.unitType };
    case 'zone_action': {
      if (!zoneId) return null;
      if (evt.data.actionId === 'landmark') return { kind: 'landmark', zoneId, faction };
      const gained = gains(evt.data.delta);
      const names: Record<string, string> = ZONE_ACTION_NAMES;
      return { kind: 'float', zoneId, text: gained || names[evt.data.actionId] || 'Done', tone: gained ? 'good' : 'neutral' };
    }
    case 'project':
      return zoneId
        ? { kind: 'project', zoneId, faction, paid: evt.data.paid, stages: evt.data.stages, status: evt.data.status }
        : null;
    case 'support': {
      const { status, support } = evt.data;
      if (!zoneId || status === 'won' || status === 'faded') return null;
      const before = evt.data.before ?? support + (status === 'answered' ? SUPPORT.answer : -SUPPORT.gain);
      return { kind: 'support', zoneId, faction: evt.data.by, from: clamp(before / SUPPORT.needed, 0, 1), to: support / SUPPORT.needed };
    }
    case 'intel':
      return zoneId ? { kind: 'float', zoneId, text: 'Report received', tone: 'neutral' } : null;
    default:
      return null;
  }
};

/** What the map should show for the player's own orders, battles aside: those get a scene of their own. */
export const effectsOf = (events: GameEvt[]): MapEffect[] =>
  events.map(effectOf).filter((effect): effect is MapEffect => effect !== null);
