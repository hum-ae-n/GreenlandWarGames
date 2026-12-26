import { FACTIONS } from '../../data/factions';
import { projectInfo } from '../../game/grandProjects';
import { landmarkInfo, landmarksOf } from '../../game/landmarks';
import type { EventKind, GameEvt } from '../../game/events';
import type { FactionId } from '../../types/game';
import { hash } from '../map/util';
import { heldBy, listZones, zoneName } from './facts';
import type { Facts } from './facts';
import { LIMITS, MAJORS, ZONE_ORDER, leaderOf } from './record';
import type { Award } from './record';
import { nameOf, plural } from './words';

interface Idea extends Award {
  /** How remarkable it is, about 10 to 100. */
  worth: number;
}

type Kind = (facts: Facts) => Omit<Idea, 'id'>[];

const POWERS = Object.keys(FACTIONS) as FactionId[];

const ofKind = <K extends EventKind>(f: Facts, kind: K): GameEvt<K>[] => 
  f.log.filter(e => e.kind === kind) as unknown as GameEvt<K>[];

/** Said when the log no longer reaches back to the start, so that a count never claims more than it saw. */
const since = (f: Facts): string => (f.since > 1 ? ` from turn ${f.since} on` : '');

/** One of several closing remarks. Awards that turn up often should not tell the same joke every time. */
const quip = (f: Facts, salt: number, ...lines: string[]): string => lines[Math.floor(hash(f.seed, salt) * lines.length)];

/** Powers with the highest count, if it reaches the least that is worth a prize. More than one when they are level. */
const most = <T>(items: T[], who: (item: T) => FactionId | 'world' | null | undefined, least: number): { faction: FactionId; items: T[] }[] => {
  const piles = POWERS.map(faction => ({ faction, items: items.filter(i => who(i) === faction) }));
  const top = Math.max(...piles.map(p => p.items.length));
  return top < least ? [] : piles.filter(p => p.items.length === top);
};

/** How long a power held a zone without a break, as rows of the record. */
const tenancies = (f: Facts): { zoneId: string; faction: FactionId; from: number; to: number }[] =>
  ZONE_ORDER.flatMap(zoneId => {
    const out: { zoneId: string; faction: FactionId; from: number; to: number }[] = [];
    f.maps.forEach((map, i) => {
      const faction = map[zoneId];
      const last = out[out.length - 1];
      if (last && last.faction === faction && last.to === i - 1) last.to = i;
      else if (faction) out.push({ zoneId, faction, from: i, to: i });
    });
    return out;
  });

const policies = (f: Facts, actionId: string): GameEvt<'policy'>[] =>
  ofKind(f, 'policy').filter(e => e.data.actionId === actionId && e.data.accepted);

const orders = (f: Facts, actionId: string): GameEvt<'zone_action'>[] =>
  ofKind(f, 'zone_action').filter(e => e.data.actionId === actionId);

/** Every kind of award. Each looks at the match and offers itself to whoever earned it, or to nobody. */
export const AWARD_KINDS: Record<string, Kind> = {
  // ---- the map
  landlord: f => {
    const turns = f.rows.length - 1;
    if (!f.whole || turns < 2) return [];
    const kept = tenancies(f).filter(t => t.from === 0 && t.to === turns);
    return POWERS.flatMap(faction => {
      const all = kept.filter(t => t.faction === faction).map(t => t.zoneId);
      if (all.length === 0) return [];
      // That Greenland kept Greenland is no story.
      const others = all.filter(id => !zoneName(id).includes(nameOf(faction)));
      const zones = others.length > 0 ? others : all;
      const zone = zones[Math.floor(hash(f.seed, faction.length + 3) * zones.length)];
      return [{
        faction, worth: 12 + Math.min(turns, 20), title: 'Most patient landlord',
        text: `${nameOf(faction)} kept ${zoneName(zone)} for ${plural(turns, 'turn')}. ${
          quip(f, 11, 'Nobody has asked about the deposit.', 'The rent went up twice. The view did not change.', 'The spare key is still under the ice.')}`,
      }];
    });
  },
  revolving_door: f => {
    if (!f.whole) return [];
    const counts = ZONE_ORDER.map(zoneId => ({
      zoneId, n: f.maps.filter((m, i) => i > 0 && f.maps[i - 1][zoneId] && m[zoneId] !== f.maps[i - 1][zoneId]).length,
    })).sort((a, b) => b.n - a.n);
    const { zoneId, n } = counts[0];
    const faction = f.maps[f.maps.length - 1][zoneId];
    return n < 3 || !faction ? [] : [{
      faction, worth: 50 + n * 7, title: 'Keeper of the revolving door',
      text: `${zoneName(zoneId)} changed hands on ${n} turns. ${nameOf(faction)} happened to be standing in it when the music stopped.`,
    }];
  },
  growth: f => {
    const [first, last] = [f.maps[0], f.maps[f.maps.length - 1]];
    const rows = POWERS.map(faction => ({ faction, a: heldBy(first, faction).length, b: heldBy(last, faction).length }));
    const top = Math.max(...rows.map(r => r.b - r.a));
    return top < 2 ? [] : rows.filter(r => r.b - r.a === top).map(({ faction, a, b }) => ({
      faction, worth: 34 + top * 5, title: 'Property ladder, top rung',
      text: `${nameOf(faction)} started with ${a === 0 ? 'no zones' : plural(a, 'zone')} and finished with ${b}. ${
        quip(f, 12, 'The moving vans are still running.', 'It now needs a bigger fridge magnet.', 'The estate agent has retired early.')}`,
    }));
  },
  downsizing: f => {
    const [first, last] = [f.maps[0], f.maps[f.maps.length - 1]];
    const rows = POWERS.map(faction => ({ faction, a: heldBy(first, faction).length, b: heldBy(last, faction).length }));
    const top = Math.max(...rows.map(r => r.a - r.b));
    return top < 2 ? [] : rows.filter(r => r.a - r.b === top).map(({ faction, a, b }) => ({
      faction, worth: 46 + top * 6, title: 'Boldest downsizing',
      text: `${nameOf(faction)} went from ${plural(a, 'zone')} to ${b === 0 ? 'none' : b}. The heating bill has never looked better.`,
    }));
  },
  still_life: f => {
    const [first, last] = [f.maps[0], f.maps[f.maps.length - 1]];
    return POWERS.flatMap(faction => {
      const a = heldBy(first, faction);
      if (a.length < 2 || a.join() !== heldBy(last, faction).join()) return [];
      return [{
        faction, worth: 26 + a.length * 2, title: 'Least redecorated map',
        text: `${nameOf(faction)} finished with exactly the ${a.length} zones it started with. If it is not broken, do not annex it.`,
      }];
    });
  },
  boomerang: f => {
    if (!f.whole) return [];
    const stays = tenancies(f);
    return stays.flatMap(a => {
      const b = stays.find(x => x.zoneId === a.zoneId && x.faction === a.faction && x.from > a.to);
      if (!b) return [];
      const away = f.rows[b.from].turn - f.rows[a.to].turn;
      return [{
        faction: a.faction, worth: 52 + Math.min(20, away * 2), title: 'Lost and found',
        text: `${nameOf(a.faction)} lost ${zoneName(a.zoneId)} and had it back ${plural(away - 1, 'turn')} later. It was behind the sofa.`,
      }];
    });
  },
  short_stay: f => {
    if (!f.whole) return [];
    return tenancies(f)
      .filter(t => t.from > 0 && t.to === t.from && t.to < f.rows.length - 1)
      .map(t => ({
        faction: t.faction, worth: 50, title: 'Shortest lease',
        text: `${nameOf(t.faction)} held ${zoneName(t.zoneId)} at the end of turn ${f.rows[t.from].turn} and not one turn longer. The boxes stayed packed.`,
      }));
  },
  estate: f => {
    const last = f.maps[f.maps.length - 1];
    const counts = POWERS.map(faction => ({ faction, n: heldBy(last, faction).length }));
    const top = Math.max(...counts.map(c => c.n));
    return top < 2 ? [] : counts.filter(c => c.n === top).map(({ faction, n }) => ({
      faction, worth: 18 + n, title: 'Longest fence to paint',
      text: `${nameOf(faction)} finished with ${n} of ${ZONE_ORDER.length} zones, and nobody held more. Somebody has to shovel all that.`,
    }));
  },
  // ---- the table
  early_party: f => {
    const [winner] = f.table;
    const turns = f.rows.slice(1).map(leaderOf);
    return MAJORS.filter(m => m !== winner.faction).flatMap(faction => {
      const n = turns.filter(t => t === faction).length;
      return n < 4 || n * 2 <= turns.length ? [] : [{
        faction, worth: 60 + n, title: 'Earliest victory party',
        text: `${nameOf(faction)} led on points at the end of ${n} turns and did not win. The cake has been quietly put back.`,
      }];
    });
  },
  so_close: f => {
    const { outcome } = f.game;
    const [first, second] = f.table;
    const gap = first.points - second.points;
    return outcome?.type !== 'points' || gap > 40 || gap < 1 ? [] : [{
      faction: second.faction, worth: 86 - gap, title: 'Shiniest silver medal',
      text: `${nameOf(second.faction)} finished ${plural(gap, 'point')} behind ${nameOf(first.faction)}. Several recounts have been suggested.`,
    }];
  },
  climber: f => {
    // The opening counts only when it was recorded with points.
    const early = f.rows.find(r => r.turn >= 1);
    if (!early || f.rows.length < 6) return [];
    const order = [...MAJORS].sort((a, b) => (early.points[b] ?? 0) - (early.points[a] ?? 0));
    return MAJORS.flatMap(faction => {
      const from = order.indexOf(faction) + 1;
      const to = f.table.findIndex(r => r.faction === faction) + 1;
      const level = MAJORS.filter(m => m !== faction && early.points[m] === early.points[faction]).length > 0;
      return from - to < 2 || level ? [] : [{
        faction, worth: 48 + (from - to) * 10, title: 'Best use of the stairs',
        text: `${nameOf(faction)} stood number ${from} of 4 on turn ${early.turn} and finished number ${to}. The lift was out of order.`,
      }];
    });
  },
  headroom: f => {
    const last = f.table[f.table.length - 1];
    return [{
      faction: last.faction, worth: 8, title: 'Most room to improve',
      text: `${nameOf(last.faction)} finished number ${f.table.length} of ${f.table.length} with ${plural(last.points, 'point')}. From here the only way is north.`,
    }];
  },
  // ---- flags and deals
  surveyor: f => most(ofKind(f, 'claim'), e => e.actor, 2).map(({ faction, items }) => ({
    faction, worth: 36 + items.length * 6, title: 'Keenest surveyor',
    text: `${nameOf(faction)} planted ${items.length} flags on empty ice${since(f)}. Flags are cheaper by the dozen.`,
  })),
  persuader: f => most(ofKind(f, 'capture').filter(e => e.data.peaceful), e => e.actor, 1).map(({ faction, items }) => ({
    faction, worth: 74 + items.length * 6, title: 'Most persuasive leaflet',
    text: `${nameOf(faction)} won over ${listZones(items.map(e => e.zoneId ?? ''))} by a vote${since(f)}. The posters had a very good seal on them.`,
  })),
  treaty_pen: f => {
    const signed = policies(f, 'propose_treaty').flatMap(e => [e.actor, e.target]);
    return most(signed, x => x, 3).map(({ faction, items }) => ({
      faction, worth: 20 + items.length * 3, title: 'Driest fountain pen',
      text: `${nameOf(faction)} put its name to ${items.length} treaties${since(f)}. ${
        quip(f, 13, 'It is believed to have read some of them.', 'The small print is now a zone of its own.', 'Ink freezes at minus ten, so it signed quickly.')}`,
    }));
  },
  protester: f => most(policies(f, 'diplomatic_protest'), e => e.actor, 2).map(({ faction, items }) => ({
    faction, worth: 38 + items.length * 4, title: 'Sternest letter writer',
    text: `${nameOf(faction)} lodged ${items.length} formal protests${since(f)}. ${
      quip(f, 14, 'The filing cabinet has asked for a second drawer.', 'Each one ended with "kind regards".', 'The stapler has been decorated.')}`,
  })),
  sanctions: f => most(ofKind(f, 'sanction').filter(e => e.data.status === 'imposed'), e => e.actor, 2).map(({ faction, items }) => ({
    faction, worth: 44 + items.length * 4, title: 'Longest list of banned goods',
    text: `${nameOf(faction)} imposed sanctions ${items.length} times${since(f)}. Cheese was spared at the last minute.`,
  })),
  volunteer: f => most(ofKind(f, 'opportunity').filter(e => e.data.status === 'taken'), e => e.actor, 4).map(({ faction, items }) => ({
    faction, worth: 24 + items.length * 2, title: 'Cannot say no',
    text: `${nameOf(faction)} accepted ${items.length} offers${since(f)}. Its diary is now a legal document in three countries.`,
  })),
  driller: f => most(orders(f, 'extract'), e => e.actor, 5).map(({ faction, items }) => ({
    faction, worth: 24 + items.length, title: 'Deepest pockets, literally',
    text: `${nameOf(faction)} ordered ${items.length} rounds of extraction${since(f)}. The seabed would like a word.`,
  })),
  // ---- shows of strength
  showman: f => most(policies(f, 'show_of_force'), e => e.actor, 3).map(({ faction, items }) => ({
    faction, worth: 40 + items.length * 3, title: 'Best attended air show',
    text: `${nameOf(faction)} staged ${items.length} shows of force${since(f)}. Souvenir programmes are still available.`,
  })),
  expansionist: f => most(ofKind(f, 'capture').filter(e => !e.data.peaceful && e.data.previousOwner), e => e.actor, 2)
    .map(({ faction, items }) => ({
      faction, worth: 48 + items.length * 5, title: 'Loosest reading of a map',
      text: `${nameOf(faction)} took zones from other powers ${items.length} times${since(f)}. Its cartographers are paid by the hour.`,
    })),
  bad_host: f => most(
    ofKind(f, 'battle').filter(e => !e.data.success), e => e.data.defender, 2,
  ).map(({ faction, items }) => ({
    faction, worth: 48 + items.length * 6, title: 'Least welcoming host',
    text: `${nameOf(faction)} turned back ${items.length} attacks${since(f)}. The doormat says only "no".`,
  })),
  optimist: f => ofKind(f, 'battle').filter(e => !e.data.success && e.data.odds >= 80).map(e => ({
    faction: e.data.attacker, worth: 46 + (e.data.odds - 80) * 2, title: 'Most confident forecast',
    text: `${nameOf(e.data.attacker)} moved on ${zoneName(e.data.zoneId)} on turn ${e.turn} at odds of ${Math.round(e.data.odds)}%, and found the other ${100 - Math.round(e.data.odds)}%.`,
  })),
  long_shot: f => ofKind(f, 'battle').filter(e => e.data.success && e.data.odds <= 45).map(e => ({
    faction: e.data.attacker, worth: 60 + (45 - e.data.odds), title: 'Luckiest coin',
    text: `${nameOf(e.data.attacker)} got its way at ${zoneName(e.data.zoneId)} on turn ${e.turn} at odds of ${Math.round(e.data.odds)}%. The planners say they knew.`,
  })),
  traffic: f => most(orders(f, 'blockade'), e => e.actor, 2).map(({ faction, items }) => ({
    faction, worth: 44 + items.length * 4, title: 'Finest traffic jam',
    text: `${nameOf(faction)} ordered ${items.length} blockades${since(f)}. Delays of up to a decade were reported.`,
  })),
  harbour: f => most(ofKind(f, 'build'), e => e.actor, 5).map(({ faction, items }) => ({
    faction, worth: 26 + items.length * 2, title: 'Fullest car park',
    text: `${nameOf(faction)} ordered ${items.length} new units${since(f)}. Finding a space is now a military operation.`,
  })),
  // ---- works and contests
  ribbon: f => ofKind(f, 'project').filter(e => e.data.status === 'finished').flatMap(e => {
    const info = projectInfo(e.data.projectId);
    return !info || e.actor === 'world' ? [] : [{
      faction: e.actor, worth: 34 + info.stages * 3, title: 'Largest pair of scissors',
      text: `${nameOf(e.actor)} finished the ${info.name} on turn ${e.turn}. ${
        quip(f, 15, 'The ribbon has its own exclusion zone.', 'It opens to the public never.', 'Only the coffee machine is behind schedule.')}`,
    }];
  }),
  vanity: f => most([...landmarksOf(f.game)], l => l.by, 2).map(({ faction, items }) => ({
    faction, worth: 46 + items.length * 5, title: 'Emptiest cloakroom',
    text: `${nameOf(faction)} built ${items.length} landmarks. ${
      quip(f, 16, 'All their visitors together would fit in the lift, if it worked.', 'They close at four, in case somebody comes.', 'Each has a gift shop, and it sells the same mug.')}`,
  })),
  housewarming: f => landmarksOf(f.game).flatMap(l => {
    const holder = f.game.zones[l.zoneId]?.controller;
    return !holder || holder === l.by ? [] : [{
      faction: holder, worth: 62, title: 'Best present never given',
      text: `${nameOf(holder)} finished with the ${landmarkInfo(l.id).name} that ${nameOf(l.by)} built on turn ${l.turn}. A thank-you card is on its way.`,
    }];
  }),
  roadworks: f => {
    const works = ofKind(f, 'project').filter(e => e.actor !== 'world' && e.data.status !== 'finished' && e.data.status !== 'lost');
    return works.flatMap(e => {
      const { projectId, paid, stages } = e.data;
      const later = f.log.some(x => x !== e && x.kind === 'project' && x.data.projectId === projectId && f.log.indexOf(x) > f.log.indexOf(e)
        && (x.actor === e.actor || x.target === e.actor));
      const info = projectInfo(projectId);
      const last = f.rows[f.rows.length - 1].turn;
      return later || !info || e.actor === 'world' || last - e.turn < 4 ? [] : [{
        faction: e.actor, worth: 40 + paid * 3, title: 'Longest roadworks',
        text: `${nameOf(e.actor)} paid for ${paid} of ${stages} stages of the ${info.name} and stopped on turn ${e.turn}. The cones remain.`,
      }];
    });
  },
  contests: f => most(
    ofKind(f, 'flashpoint').filter(e => e.data.status === 'settled' && e.data.winner), e => e.data.winner, 2,
  ).map(({ faction, items }) => ({
    faction, worth: 40 + items.length * 5, title: 'Fullest trophy cabinet',
    text: `${nameOf(faction)} won ${items.length} contested sites${since(f)}, the last of them ${zoneName(items[items.length - 1].zoneId ?? '')}. Please do not touch the glass.`,
  })),
  scholar: f => most(ofKind(f, 'research').filter(e => e.data.status === 'completed'), e => e.actor, 3).map(({ faction, items }) => ({
    faction, worth: 30 + items.length * 2, title: 'Most footnotes',
    text: `${nameOf(faction)} completed ${items.length} technologies${since(f)}. Peer review is still looking for its gloves.`,
  })),
  // ---- nerves
  gambler: f => {
    const rolled = ofKind(f, 'crisis_resolved').filter(e => e.data.rolled && e.actor !== 'world');
    const lost = rolled.filter(e => !e.data.success).length;
    if (rolled.length < 3 || (lost > 0 && lost < rolled.length)) return [];
    const faction = rolled[0].actor as FactionId;
    return [{
      faction, worth: 64 + rolled.length * 3, title: lost ? 'Worst poker face' : 'Best poker face',
      text: `${nameOf(faction)} took ${rolled.length} gambles in a crisis${since(f)} and ${lost ? 'lost' : 'won'} every one. ${lost ? 'The dice have been sent for testing.' : 'It is no longer welcome at cards.'}`,
    }];
  },
  inbox: f => most(ofKind(f, 'crisis_resolved'), e => e.actor, 5).map(({ faction, items }) => ({
    faction, worth: 24 + items.length * 2, title: 'Fullest inbox',
    text: `${nameOf(faction)} answered ${items.length} crises${since(f)}. Every one of them was marked urgent.`,
  })),
  steady_hand: f => {
    if (f.game.outcome?.type === 'nuclear_apocalypse') return [];
    const talks = ofKind(f, 'nuclear').filter(e =>
      e.actor !== 'world' && e.data.cause === 'Back-channel talks worked' && e.data.to !== e.data.from);
    return most(talks, e => e.actor, 1).map(({ faction, items }) => ({
      faction, worth: 54 + items.length * 6, title: 'Calmest telephone voice',
      text: `${nameOf(faction)} talked nuclear readiness down ${items.length === 1 ? 'once' : `${items.length} times`}${since(f)}. The hold music helped.`,
    }));
  },
};

const HOW_MANY = 5;
/** What a power that already has a prize must add to get another before one that has none. */
const SHARE = 45;

/**
 * Three to five awards, the best last. They go to as many powers as the match allows, the player among them where it earned one.
 * The same match always gives the same ones.
 */
export const pickAwards = (facts: Facts, player: FactionId): Award[] => {
  const ideas: Idea[] = Object.entries(AWARD_KINDS).flatMap(([id, kind], k) =>
    kind(facts).map((idea, i): Idea => ({ id, ...idea, worth: idea.worth + hash(facts.seed + k * 101, i) * 26 })));
  const picked: Idea[] = [];
  const has = (faction: FactionId): number => picked.filter(p => p.faction === faction).length;
  const value = (idea: Idea): number =>
    idea.worth - has(idea.faction) * SHARE + (idea.faction === player && has(player) === 0 ? 14 : 0);
  while (picked.length < HOW_MANY) {
    const [best] = ideas.filter(i => !picked.some(p => p.id === i.id) && has(i.faction) < 2).sort((a, b) => value(b) - value(a));
    // The fourth and fifth have to be worth the wait.
    if (!best || (picked.length >= 3 && value(best) < 20)) break;
    picked.push(best);
  }
  return picked.sort((a, b) => a.worth - b.worth).map(({ id, faction, title, text }) => ({
    id, faction, title, text: text.length > LIMITS.text ? `${text.slice(0, LIMITS.text - 1)}…` : text,
  }));
};

