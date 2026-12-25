// The offers themselves. Each one is built from the match as it stands and returns null when it would make no sense.
import type { FactionId, GameState, MapZone, MilitaryUnitState } from '../../types/game';
import { neighborsOf } from '../adjacency';
import { UNIT_SPECS, garrisonOf, isAlive } from '../military';
import type { UnitType } from '../military';
import { pick } from '../rng';
import type { ActionCost } from '../rules';
import { activePlans, heatBetween, planOf, threatsTo } from '../threats';
import { MAJOR_POWERS, standings } from '../victory';
import { isHostile, relationOf, shortName, TENSION_ORDER } from './effects';
import type { OfferEffect } from './offerEffects';

export interface OfferOption {
  id: string;
  label: string;
  /** Besides the one action point. */
  cost: Omit<ActionCost, 'ap'>;
  effects: OfferEffect[];
}

export interface Offer {
  title: string;
  /** One sentence. */
  text: string;
  zoneId?: string;
  partner?: FactionId;
  options: OfferOption[];
}

export interface OfferTemplate {
  id: string;
  /** How likely it is next to the others that fit. 1 if missing. */
  weight?: number;
  make: (state: GameState) => Offer | null;
  /** Why the reason behind the offer has gone, or null while it still makes sense. */
  over?: (state: GameState, offer: { zoneId?: string; partner?: FactionId; options: { effects: OfferEffect[] }[] }) => string | null;
}

// --- Reading the match ---

const REGIONAL: readonly FactionId[] = ['canada', 'denmark', 'norway'];

const zonesOf = (s: GameState, faction: FactionId): MapZone[] =>
  Object.values(s.zones).filter(z => z.controller === faction);

const pickFrom = <T>(s: GameState, items: readonly T[]): T | null => (items.length > 0 ? pick(s, items) : null);

const home = (s: GameState, fits: (zone: MapZone) => boolean = () => true): MapZone | null =>
  pickFrom(s, zonesOf(s, s.playerFaction).filter(fits));

/** A regional state with land that is still on speaking terms. */
const neighbour = (s: GameState): FactionId | null =>
  pickFrom(s, REGIONAL.filter(f => zonesOf(s, f).length > 0 && !isHostile(relationOf(s, s.playerFaction, f))));

/** The major power with the worst relations to the player. */
export const rival = (s: GameState): FactionId =>
  MAJOR_POWERS.filter(f => f !== s.playerFaction)
    .sort((a, b) => heatBetween(s, s.playerFaction, b) - heatBetween(s, s.playerFaction, a))[0];

const level = (s: GameState, other: FactionId): number =>
  TENSION_ORDER.indexOf(relationOf(s, s.playerFaction, other)?.tensionLevel ?? 'competition');

const rankOf = (s: GameState): number => standings(s).findIndex(row => row.faction === s.playerFaction);

const signed = (s: GameState, other: FactionId, treaty: string): boolean =>
  relationOf(s, s.playerFaction, other)?.treaties.includes(treaty) ?? false;

/** The partner has to be willing to talk. */
const soured = (s: GameState, { partner }: { partner?: FactionId }): string | null =>
  partner && isHostile(relationOf(s, s.playerFaction, partner)) ? `${shortName(s, partner)} no longer wants to deal with you.` : null;

// --- Short ways to write effects ---

export const gain = (delta: Extract<OfferEffect, { kind: 'gain' }>['delta'], who?: FactionId): OfferEffect =>
  ({ kind: 'gain', delta, ...(who ? { who } : {}) });
export const tension = (other: FactionId, change: number): OfferEffect => ({ kind: 'tension', with: other, change });
const garrison = (zoneId: string, change: number): OfferEffect => ({ kind: 'garrison', zoneId, change });
const intel = (zoneId: string): OfferEffect => ({ kind: 'intel', zoneId });

// --- The offers ---

export const OFFER_TEMPLATES: readonly OfferTemplate[] = [
  {
    id: 'runway_lease',
    over: soured,
    make: s => {
      const host = pickFrom(s, REGIONAL.filter(f =>
        zonesOf(s, f).length > 0 && !isHostile(relationOf(s, s.playerFaction, f)) && !signed(s, f, 'Runway Lease')));
      const zone = host && pickFrom(s, zonesOf(s, host));
      if (!host || !zone) return null;
      const foe = rival(s);
      return {
        title: `A runway in ${zone.name}`,
        text: `${shortName(s, host)} has a long runway it can no longer afford, and it is asking you first.`,
        zoneId: zone.id, partner: host,
        options: [
          { id: 'lease', label: 'Lease it for the air force', cost: { eo: 35 },
            effects: [{ kind: 'treaty', with: host, name: 'Runway Lease' }, gain({ militaryReadiness: 6 }), tension(foe, 9)] },
          { id: 'weather', label: 'Fund a weather station there', cost: { ip: 15 },
            effects: [gain({ legitimacy: 4 }), tension(host, -12)] },
          { id: 'cargo', label: 'Pass it to a cargo airline', cost: { legitimacy: 3 },
            effects: [gain({ economicOutput: 28 })] },
        ],
      };
    },
  },
  {
    id: 'crippled_ship',
    weight: 1.6,
    over: (s, { zoneId, options }) => {
      const id = options.flatMap(o => o.effects).flatMap(e => (e.kind === 'harm' ? [e.unitId] : []))[0];
      const ship = s.militaryUnits.find(u => u.id === id && isAlive(u));
      if (!ship) return 'The ship has gone down.';
      return ship.location !== zoneId || ship.strength >= 90 ? 'The ship is under way again.' : null;
    },
    make: s => {
      const ship = pickFrom(s, s.militaryUnits.filter((u: MilitaryUnitState) =>
        isAlive(u) && u.owner !== s.playerFaction && MAJOR_POWERS.includes(u.owner)
        && UNIT_SPECS[u.type as UnitType].naval && u.strength < 70));
      if (!ship) return null;
      const zone = s.zones[ship.location];
      const owner = shortName(s, ship.owner);
      return {
        title: `Distress call from ${zone.name}`,
        text: `A damaged ship from ${owner} is drifting without power, and you are the first to hear it.`,
        zoneId: zone.id, partner: ship.owner,
        options: [
          { id: 'tow', label: 'Tow it to safety', cost: { eo: 20 },
            effects: [tension(ship.owner, -24), gain({ legitimacy: 3 }), { kind: 'repair', unitId: ship.id, amount: 30 }] },
          { id: 'shadow', label: 'Follow it and take notes', cost: { ip: 10 },
            effects: [gain({ militaryReadiness: 7 }), intel(zone.id), tension(ship.owner, 6)] },
          { id: 'board', label: 'Board it under salvage law', cost: { legitimacy: 5 },
            effects: [{ kind: 'harm', unitId: ship.id, amount: 40 }, gain({ influencePoints: 20 }), tension(ship.owner, 30)] },
        ],
      };
    },
  },
  {
    id: 'ore_licence',
    over: soured,
    make: s => {
      const zone = home(s, z => z.resources.minerals >= 1 && z.resources.minerals <= 7);
      const critic = neighbour(s);
      if (!zone || !critic) return null;
      return {
        title: `Miners want ${zone.name}`,
        text: `A mining house offers cash for the seabed off ${zone.name}, and ${shortName(s, critic)} is already objecting.`,
        zoneId: zone.id, partner: critic,
        options: [
          { id: 'sell', label: 'Sell the licence', cost: { legitimacy: 4 },
            effects: [gain({ economicOutput: 45 }), tension(critic, 12)] },
          { id: 'strict', label: 'Sell it with strict terms', cost: { ip: 15 },
            effects: [gain({ economicOutput: 25, legitimacy: 2 })] },
          { id: 'state', label: 'Dig it yourself', cost: { eo: 35 },
            effects: [{ kind: 'field', zoneId: zone.id, add: { minerals: 3 } }] },
        ],
      };
    },
  },
  {
    id: 'hungry_garrison',
    weight: 1.3,
    over: (s, { zoneId }) => (zoneId && garrisonOf(s.zones[zoneId]) < 1 ? 'There is no garrison left to feed.' : null),
    make: s => {
      const near = zonesOf(s, s.playerFaction).flatMap(z => neighborsOf(z.id)).map(id => s.zones[id]);
      const zone = pickFrom(s, [...new Set(near)].filter(z =>
        z.controller && z.controller !== s.playerFaction && garrisonOf(z) >= 5 && level(s, z.controller) >= 2));
      if (!zone) return null;
      const owner = zone.controller!;
      return {
        title: `Empty stores in ${zone.name}`,
        text: `A storm sank the supply ship, and the garrison of ${shortName(s, owner)} next door is down to its last crates.`,
        zoneId: zone.id, partner: owner,
        options: [
          { id: 'feed', label: 'Let a relief convoy through', cost: { eo: 25 },
            effects: [tension(owner, -24), gain({ legitimacy: 4 })] },
          { id: 'close', label: 'Close the last road', cost: { ip: 20 },
            effects: [garrison(zone.id, -5), tension(owner, 12)] },
          { id: 'photos', label: 'Publish the photographs', cost: { ip: 10 },
            effects: [gain({ legitimacy: -8, influencePoints: -10 }, owner), tension(owner, 9)] },
        ],
      };
    },
  },
  {
    id: 'ice_forecast',
    make: s => {
      const foe = rival(s);
      const ice = Math.round(s.globalIceExtent);
      return {
        title: 'A forecast nobody else has',
        text: `With the ice at ${ice}%, a polar institute can predict where it opens next, if someone lends a hand.`,
        partner: foe,
        options: [
          { id: 'lend', label: 'Lend them a ship', cost: { eo: 25 },
            effects: [gain({ icebreakerCapacity: 2, legitimacy: 3 })] },
          { id: 'sell', label: 'Sell it to the shipping lines', cost: { legitimacy: 3 },
            effects: [gain({ economicOutput: 30 })] },
          { id: 'publish', label: 'Publish it for everyone', cost: { ip: 10 },
            effects: [gain({ legitimacy: 5 }), tension(foe, -8)] },
        ],
      };
    },
  },
  {
    id: 'dock_strike',
    make: s => {
      const zone = home(s, z => z.resources.shipping >= 4);
      if (!zone) return null;
      return {
        title: `Dockers walk out in ${zone.name}`,
        text: 'Forty ships are waiting, the insurers are calling, and the strikers want a warm harbour office.',
        zoneId: zone.id,
        options: [
          { id: 'pay', label: 'Meet their demands', cost: { eo: 30 },
            effects: [gain({ legitimacy: 7 })] },
          { id: 'navy', label: 'Unload with navy crews', cost: { legitimacy: 5 },
            effects: [gain({ economicOutput: 35, militaryReadiness: -4 })] },
          { id: 'talk', label: 'Send a mediator', cost: { ip: 20 },
            effects: [gain({ economicOutput: 18, legitimacy: 3 })] },
        ],
      };
    },
  },
  {
    id: 'budget_row',
    over: (s, { partner }) => (partner && s.factions[partner].resources.legitimacy >= 80
      ? `Support in ${shortName(s, partner)} has recovered, and the row is over.` : null),
    make: s => {
      const foe = pickFrom(s, MAJOR_POWERS.filter(f =>
        f !== s.playerFaction && level(s, f) >= 1 && s.factions[f].resources.legitimacy < 70));
      if (!foe) return null;
      const name = shortName(s, foe);
      return {
        title: `${name} argues over its Arctic budget`,
        text: `Support there has slipped to ${Math.floor(s.factions[foe].resources.legitimacy)}, and both camps would like to hear from you.`,
        partner: foe,
        options: [
          { id: 'fund', label: 'Back the critics in secret', cost: { ip: 20 },
            effects: [{
              kind: 'gamble', chance: 60,
              win: [gain({ legitimacy: -12, influencePoints: -15 }, foe)],
              lose: [tension(foe, 18), gain({ legitimacy: -6 })],
            }] },
          { id: 'deal', label: 'Give the moderates a success', cost: { ip: 25 },
            effects: [tension(foe, -27)] },
          { id: 'hire', label: 'Hire the engineers it lays off', cost: { eo: 30 },
            effects: [gain({ militaryReadiness: 6 }), gain({ militaryReadiness: -12 }, foe), tension(foe, 9)] },
        ],
      };
    },
  },
  {
    id: 'half_built_ship',
    over: soured,
    make: s => {
      const zone = home(s, z => z.resources.shipping >= 3);
      const friend = neighbour(s);
      if (!zone || !friend) return null;
      return {
        title: `A half-built ship in ${zone.name}`,
        text: 'The yard has gone bankrupt with a reinforced hull still on the slipway.',
        zoneId: zone.id, partner: friend,
        options: [
          { id: 'finish', label: 'Finish it for the navy', cost: { eo: 55 },
            effects: [{ kind: 'unit', unitType: 'icebreaker_combat', zoneId: zone.id, strength: 60 }] },
          { id: 'parts', label: 'Strip it for spare parts', cost: { eo: 15 },
            effects: [{ kind: 'repair', amount: 15 }, gain({ militaryReadiness: 4 })] },
          { id: 'give', label: `Give it to the coast guard of ${shortName(s, friend)}`, cost: { ip: 10 },
            effects: [tension(friend, -15), gain({ legitimacy: 3 })] },
        ],
      };
    },
  },
  {
    id: 'cable_landing',
    make: s => {
      const zone = home(s);
      const foe = rival(s);
      const target = pickFrom(s, zonesOf(s, foe));
      if (!zone || !target) return null;
      return {
        title: `A data cable wants to land in ${zone.name}`,
        text: 'The company needs a beach, a building and a government that asks few questions.',
        zoneId: zone.id, partner: foe,
        options: [
          { id: 'open', label: 'Build an open exchange', cost: { eo: 35 },
            effects: [{ kind: 'income', name: `Cable station in ${zone.name}`, turns: 8 }] },
          { id: 'listen', label: 'Add a quiet room for the services', cost: { eo: 20 },
            effects: [gain({ militaryReadiness: 7 }), intel(target.id), tension(foe, 12)] },
          { id: 'fee', label: 'Take the landing fee and look away', cost: { legitimacy: 3 },
            effects: [gain({ economicOutput: 28 })] },
        ],
      };
    },
  },
  {
    id: 'fishing_row',
    over: soured,
    make: s => {
      const zone = home(s, z => z.resources.fish >= 3);
      const fleet = neighbour(s);
      if (!zone || !fleet) return null;
      return {
        title: `Trawlers crowd ${zone.name}`,
        text: `The fleet of ${shortName(s, fleet)} has followed the cod across your line.`,
        zoneId: zone.id, partner: fleet,
        options: [
          { id: 'share', label: 'Sell them a quota', cost: { ip: 10 },
            effects: [gain({ economicOutput: 15 }), tension(fleet, -12)] },
          { id: 'fine', label: 'Fine every boat', cost: { legitimacy: 3 },
            effects: [gain({ economicOutput: 34 }), tension(fleet, 12)] },
          { id: 'patrol', label: 'Patrol the grounds together', cost: { eo: 15 },
            effects: [gain({ militaryReadiness: 6 }), tension(fleet, -9)] },
        ],
      };
    },
  },
  {
    id: 'host_talks',
    make: s => {
      if (s.turn < 5) return null;
      const foe = rival(s);
      const others = MAJOR_POWERS.filter(f => f !== s.playerFaction);
      return {
        title: 'The next summit needs a host',
        text: 'The usual venue has flooded, and three delegations are asking whether you have rooms.',
        partner: foe,
        options: [
          { id: 'all', label: 'Host everyone', cost: { ip: 35 },
            effects: [gain({ legitimacy: 5 }), ...others.map(f => tension(f, -9))] },
          { id: 'one', label: `Invite only ${shortName(s, foe)}`, cost: { ip: 20 },
            effects: [tension(foe, -21)] },
          { id: 'boycott', label: 'Refuse, and say why', cost: { legitimacy: 4 },
            effects: [gain({ influencePoints: 25 }), tension(foe, 9)] },
        ],
      };
    },
  },
  {
    id: 'common_front',
    weight: 1.3,
    over: (s, { partner }) => (standings(s)[0].faction !== partner && partner
      ? `${shortName(s, partner)} no longer leads.` : null),
    make: s => {
      if (rankOf(s) < 2) return null;
      const table = standings(s);
      const leader = table[0].faction;
      const partner = table.slice(1).find(row => row.faction !== s.playerFaction)!.faction;
      const name = shortName(s, leader);
      return {
        title: `Quiet talk about ${name}`,
        text: `${name} leads with ${table[0].points} points, and ${shortName(s, partner)} would rather you both did something about it.`,
        partner: leader,
        options: [
          { id: 'join', label: 'Join the common front', cost: { ip: 20 },
            effects: [gain({ influencePoints: -20, legitimacy: -5 }, leader), tension(partner, -12), tension(leader, 12)] },
          { id: 'silence', label: `Sell your silence to ${name}`, cost: { legitimacy: 6 },
            effects: [gain({ economicOutput: 45 }), tension(leader, -9)] },
          { id: 'neutral', label: 'Tell both that you are neutral', cost: { ip: 10 },
            effects: [gain({ legitimacy: 5 })] },
        ],
      };
    },
  },
  {
    id: 'front_runner',
    weight: 1.3,
    over: s => (rankOf(s) !== 0 ? 'You no longer lead, so nobody is nervous.' : null),
    make: s => {
      const zone = home(s, z => garrisonOf(z) <= 26);
      if (rankOf(s) !== 0 || !zone) return null;
      const second = standings(s)[1].faction;
      const name = shortName(s, second);
      return {
        title: 'Your lead makes others nervous',
        text: `${name} is sounding out the smaller capitals about holding you back.`,
        zoneId: zone.id, partner: second,
        options: [
          { id: 'share', label: `Cut ${name} into a contract`, cost: { eo: 35 },
            effects: [tension(second, -27)] },
          { id: 'expose', label: 'Publish their letters', cost: { ip: 15 },
            effects: [gain({ influencePoints: -15, legitimacy: -4 }, second), tension(second, 9)] },
          { id: 'parade', label: `Hold a parade in ${zone.name}`, cost: { eo: 25 },
            effects: [gain({ militaryReadiness: 8 }), garrison(zone.id, 3), tension(second, 6)] },
        ],
      };
    },
  },
  {
    id: 'open_water',
    make: s => {
      const zone = home(s, z => z.resources.shipping <= 8);
      if (!zone || s.globalIceExtent >= 72) return null;
      return {
        title: `Open water off ${zone.name}`,
        text: `With ${Math.round(s.globalIceExtent)}% ice left, a channel that was shut for a century is now a shortcut.`,
        zoneId: zone.id,
        options: [
          { id: 'chart', label: 'Chart it and mark it', cost: { eo: 35 },
            effects: [{ kind: 'field', zoneId: zone.id, add: { shipping: 2 } }] },
          { id: 'permits', label: 'Sell permits to anyone', cost: { ip: 10 },
            effects: [gain({ economicOutput: 34, legitimacy: -2 })] },
          { id: 'reserve', label: 'Leave it to the whales', cost: { eo: 10 },
            effects: [gain({ legitimacy: 5 }), {
              kind: 'standing', decision: 'environmental_protection', scale: 0.5, text: 'a better name on the environment',
            }] },
        ],
      };
    },
  },
  {
    id: 'drifting_station',
    make: s => {
      const crew = pickFrom(s, MAJOR_POWERS.filter(f => f !== s.playerFaction && level(s, f) >= 1));
      const friend = neighbour(s);
      if (!crew || !friend) return null;
      return {
        title: 'A research camp is adrift',
        text: `Nine scientists from ${shortName(s, crew)} are on an ice floe that split in the night.`,
        partner: crew,
        options: [
          { id: 'rescue', label: 'Send a helicopter now', cost: { eo: 20 },
            effects: [tension(crew, -21), gain({ legitimacy: 2 })] },
          { id: 'question', label: 'Fetch them, and copy their data', cost: { ip: 10 },
            effects: [gain({ militaryReadiness: 5, icebreakerCapacity: 1 }), tension(crew, 6)] },
          { id: 'credit', label: `Let ${shortName(s, friend)} lead the rescue`, cost: { ip: 10 },
            effects: [tension(friend, -12), tension(crew, -9)] },
        ],
      };
    },
  },
  {
    id: 'weak_spot',
    weight: 1.4,
    over: (s, { zoneId }) => (zoneId && garrisonOf(s.zones[zoneId]) > 24 ? 'The garrison is strong enough without them.' : null),
    make: s => {
      const warned = threatsTo(s, s.playerFaction).map(t => s.zones[t.zoneId]);
      const zone = [...warned, ...zonesOf(s, s.playerFaction).sort((a, b) => garrisonOf(a) - garrisonOf(b))]
        .find(z => garrisonOf(z) <= 20);
      const friend = neighbour(s);
      if (!zone || !friend) return null;
      const foe = rival(s);
      return {
        title: `Volunteers gather in ${zone.name}`,
        text: `The garrison there stands at ${garrisonOf(zone)}, and people have started turning up with their own rifles.`,
        zoneId: zone.id, partner: friend,
        options: [
          { id: 'arm', label: 'Train and equip them', cost: { eo: 25 },
            effects: [garrison(zone.id, 6)] },
          { id: 'mines', label: 'Mine the approaches instead', cost: { legitimacy: 4 },
            effects: [garrison(zone.id, 9), tension(foe, 9)] },
          { id: 'rangers', label: `Ask ${shortName(s, friend)} for rangers`, cost: { ip: 15 },
            effects: [garrison(zone.id, 4), tension(friend, -9)] },
        ],
      };
    },
  },
  {
    id: 'lost_drone',
    make: s => {
      const zone = home(s);
      const foe = rival(s);
      const base = pickFrom(s, zonesOf(s, foe));
      if (!zone || !base || level(s, foe) < 1) return null;
      const name = shortName(s, foe);
      return {
        title: `A drone comes down in ${zone.name}`,
        text: `It carries no flag, but the parts say ${name} and the memory is intact.`,
        zoneId: zone.id, partner: foe,
        options: [
          { id: 'study', label: 'Take it apart', cost: { ip: 10 },
            effects: [gain({ militaryReadiness: 7 }), intel(base.id), tension(foe, 9)] },
          { id: 'return', label: 'Hand it back quietly', cost: { eo: 10 },
            effects: [tension(foe, -15)] },
          { id: 'cameras', label: 'Show it to the cameras', cost: { ip: 10 },
            effects: [tension(foe, 6), {
              kind: 'gamble', chance: 65,
              win: [gain({ legitimacy: -9 }, foe), gain({ legitimacy: 5 })],
              lose: [gain({ legitimacy: -5 })],
            }] },
        ],
      };
    },
  },
  {
    id: 'neighbour_votes',
    over: soured,
    make: s => {
      const host = pickFrom(s, REGIONAL.filter(f =>
        zonesOf(s, f).length > 0 && !isHostile(relationOf(s, s.playerFaction, f)) && !signed(s, f, 'Friendship Accord')));
      if (!host) return null;
      const name = shortName(s, host);
      return {
        title: `${name} goes to the polls`,
        text: 'One candidate wants closer ties with you, and the race is too close to call.',
        partner: host,
        options: [
          { id: 'back', label: 'Back the friendly candidate', cost: { ip: 20 },
            effects: [{
              kind: 'gamble', chance: 60,
              win: [{ kind: 'treaty', with: host, name: 'Friendship Accord' }, tension(host, -9)],
              lose: [tension(host, 18), gain({ legitimacy: -4 })],
            }] },
          { id: 'wait', label: 'Congratulate whoever wins', cost: { ip: 10 },
            effects: [tension(host, -12), gain({ legitimacy: 2 })] },
          { id: 'trade', label: 'Open a trade office meanwhile', cost: { eo: 25 },
            effects: [{ kind: 'income', name: `Trade office in ${name}`, turns: 6 }] },
        ],
      };
    },
  },
  {
    id: 'village_council',
    make: s => {
      const zone = home(s, z => z.resources.oil <= 8 && z.resources.gas <= 9);
      if (!zone) return null;
      return {
        title: `The villages of ${zone.name} ask for a say`,
        text: 'Their council wants a vote on what is drilled, and where.',
        zoneId: zone.id, partner: 'indigenous',
        options: [
          { id: 'council', label: 'Sign a shared council', cost: { eo: 25 },
            effects: [gain({ legitimacy: 6 }), {
              kind: 'standing', decision: 'indigenous_support', scale: 0.5, text: 'a better name on human rights',
            }] },
          { id: 'jobs', label: 'Offer jobs instead', cost: { ip: 15 },
            effects: [gain({ economicOutput: 20, legitimacy: 2 })] },
          { id: 'drill', label: 'Drill before the vote', cost: { legitimacy: 6 },
            effects: [{ kind: 'field', zoneId: zone.id, add: { oil: 2, gas: 1 } }, tension('indigenous', 15)] },
        ],
      };
    },
  },
  {
    id: 'hospital_ship',
    weight: 1.5,
    over: s => (s.militaryUnits.some(u => u.owner === s.playerFaction && isAlive(u) && u.strength < 90)
      ? null : 'None of your units needs repairs any more.'),
    make: s => {
      const hurt = s.militaryUnits.filter(u => u.owner === s.playerFaction && isAlive(u) && u.strength < 75);
      if (hurt.length === 0) return null;
      const foe = rival(s);
      const zone = s.zones[pick(s, hurt).location];
      return {
        title: `A repair ship passes ${zone.name}`,
        text: `Its owners know that ${hurt.length === 1 ? 'one of your units is' : `${hurt.length} of your units are`} limping, and have named a price.`,
        zoneId: zone.id, partner: foe,
        options: [
          { id: 'hire', label: 'Hire the whole ship', cost: { eo: 35 },
            effects: [{ kind: 'repair', amount: 25 }] },
          { id: 'share', label: `Share it with ${shortName(s, foe)}`, cost: { eo: 15 },
            effects: [{ kind: 'repair', amount: 10 }, tension(foe, -12)] },
          { id: 'reserves', label: 'Call up the reserves instead', cost: { legitimacy: 4 },
            effects: [gain({ militaryReadiness: 12 })] },
        ],
      };
    },
  },
  {
    id: 'winter_fuel',
    over: soured,
    make: s => {
      const friend = neighbour(s);
      if (!friend) return null;
      const foe = rival(s);
      return {
        title: 'Two bidders for your winter fuel',
        text: `You have a surplus, ${shortName(s, friend)} is running low, and ${shortName(s, foe)} pays more.`,
        partner: friend,
        options: [
          { id: 'friend', label: `Sell to ${shortName(s, friend)}`, cost: { ip: 5 },
            effects: [gain({ economicOutput: 15 }), tension(friend, -12)] },
          { id: 'rival', label: `Sell to ${shortName(s, foe)}`, cost: { legitimacy: 4 },
            effects: [gain({ economicOutput: 38 }), tension(foe, -6), tension(friend, 9)] },
          { id: 'keep', label: 'Keep it for the fleet', cost: { eo: 15 },
            effects: [gain({ militaryReadiness: 9 })] },
        ],
      };
    },
  },
  {
    id: 'attack_order',
    // The ultimatum already asks for an answer, so the clerk is an extra and not a second one.
    weight: 1.2,
    over: (s, { partner, zoneId }) => {
      const plan = partner && planOf(s, partner);
      // While a turn is being resolved, an attack due this turn has already been fought or dropped.
      const ahead = plan && plan.zoneId === zoneId && (s.phase === 'planning' || plan.turn > s.turn);
      return ahead || !partner ? null : `The order from ${shortName(s, partner)} is out of date.`;
    },
    make: s => {
      const plan = activePlans(s).find(p => p.turn > s.turn && s.zones[p.zoneId].controller === s.playerFaction);
      if (!plan) return null;
      const zone = s.zones[plan.zoneId];
      const name = shortName(s, plan.by);
      if (garrisonOf(zone) > 24) return null;
      return {
        title: `A clerk from ${name} wants to talk`,
        text: `He says he has read the order for ${zone.name}, and that not everyone there wants to sign it.`,
        zoneId: zone.id, partner: plan.by,
        options: [
          { id: 'buy', label: 'Buy the plan and prepare', cost: { ip: 20 },
            effects: [garrison(zone.id, 6), gain({ militaryReadiness: 4 })] },
          { id: 'leak', label: 'Leak the order to the press', cost: { ip: 15 },
            effects: [{
              kind: 'gamble', chance: 55,
              win: [{ kind: 'stand_down', by: plan.by }, gain({ legitimacy: -6 }, plan.by)],
              lose: [tension(plan.by, 12)],
            }] },
          { id: 'hire', label: 'Give him a desk in your ministry', cost: { eo: 25 },
            effects: [gain({ militaryReadiness: 5 }), gain({ legitimacy: -4 }, plan.by)] },
        ],
      };
    },
  },
];
