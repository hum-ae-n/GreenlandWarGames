// Which moment of a match gets a scene. Pure: the match before and after, and what happened in between.
import { ZONES } from '../../data/zones';
import type { GameEvt } from '../../game/events';
import { landmarkIn, landmarkInfo } from '../../game/landmarks';
import type { GameSession } from '../../game/session';
import { endName } from '../../game/victory';
import type { FactionId } from '../../types/game';
import { SCENE_KINDS } from './types';
import type { Ground, SceneKind, SceneSpec, SpecOf } from './types';

const SPOKEN: Partial<Record<FactionId, string>> = { usa: 'The USA', eu: 'The EU' };
const ALERTS = ['peacetime', 'elevated', 'defcon3', 'defcon2', 'defcon1'];
const DANGER = ALERTS.indexOf('defcon3');

const groundOf = (zoneId: string): Ground => {
  const type = ZONES[zoneId]?.type;
  return type === 'territorial' ? 'coast' : type === 'international' || type === 'continental_shelf' ? 'ice' : 'sea';
};

const isMyBattle = (evt: GameEvt, me: FactionId): evt is GameEvt<'battle'> =>
  evt.kind === 'battle' && (evt.data.attacker === me || evt.data.defender === me);
const isMyZone = (evt: GameEvt, me: FactionId): boolean => (evt.kind === 'claim' || evt.kind === 'capture') && evt.actor === me;
const isMyLandmark = (evt: GameEvt, me: FactionId): boolean => evt.kind === 'zone_action' && evt.data.actionId === 'landmark' && evt.actor === me;
const isMyLaunch = (evt: GameEvt, me: FactionId): boolean => evt.kind === 'space' && evt.data.act === 'launch' && evt.actor === me;
const isAlarm = (evt: GameEvt): evt is GameEvt<'nuclear'> =>
  evt.kind === 'nuclear' && ALERTS.indexOf(evt.data.to) >= DANGER && ALERTS.indexOf(evt.data.to) > ALERTS.indexOf(evt.data.from);

/** Treaties of the player as "partner|name". */
const papersOf = ({ game }: GameSession): Map<string, { other: FactionId; treaty: string }> => {
  const me = game.playerFaction;
  return new Map(game.relations.filter(r => r.factions.includes(me)).flatMap(({ factions, treaties }) => {
    const other = factions.find(f => f !== me)!;
    return treaties.map((treaty): [string, { other: FactionId; treaty: string }] => [`${other}|${treaty}`, { other, treaty }]);
  }));
};

type Notice<K extends SceneKind> = (before: GameSession, session: GameSession, events: GameEvt[]) => SpecOf<K> | null;

const nameOf = (session: GameSession, zoneId: string | undefined): string => (zoneId && session.game.zones[zoneId]?.name) || 'The Arctic';

const NOTICES: { [K in SceneKind]: Notice<K> } = {
  battle: ({ game: { log = [] } }, session, events) => {
    const me = session.game.playerFaction;
    const fight = events.find((evt): evt is GameEvt<'battle'> => isMyBattle(evt, me));
    if (!fight || log.some(evt => isMyBattle(evt, me))) return null;
    const { attacker, defender, zoneId } = fight.data;
    return { kind: 'battle', me, foe: attacker === me ? defender : attacker, zone: nameOf(session, zoneId), attacking: attacker === me };
  },
  tension: ({ game: { log = [] } }, { game }, events) => {
    const alarm = events.find(isAlarm);
    if (!alarm || log.some(isAlarm)) return null;
    return { kind: 'tension', me: game.playerFaction, level: (5 - ALERTS.indexOf(alarm.data.to)) as 3 | 2 | 1 };
  },
  act: (_before, _session, events) => {
    const act = actIn(events);
    return act && { kind: 'act', act };
  },
  ambition: ({ game: { log = [] } }, { game }, events) => {
    const isSpeech = (evt: GameEvt): boolean =>
      evt.kind === 'world' && evt.data.eventId === 'ambition_declared' && evt.actor !== 'world' && evt.actor !== game.playerFaction;
    const speech = events.find(isSpeech);
    const rival = speech?.actor as FactionId | undefined;
    const goal = rival && game.ambitions?.[rival]?.id;
    if (!rival || !goal || log.some(isSpeech)) return null;
    return { kind: 'ambition', rival, who: SPOKEN[rival] ?? game.factions[rival].shortName, goal: endName(goal) };
  },
  route: ({ game: { log = [] } }, session, events) => {
    const isRoute = (evt: GameEvt): evt is GameEvt<'world'> => evt.kind === 'world' && evt.data.eventId.startsWith('route_');
    const opened = events.find(isRoute);
    return opened && !log.some(isRoute) ? { kind: 'route', route: ROUTES[opened.data.eventId] ?? nameOf(session, opened.zoneId) } : null;
  },
  broken: (before, session, events) => {
    const { game } = session;
    const me = game.playerFaction;
    const held = papersOf(before);
    // A letter ends it later, a battle or a rival's answer at once. One that has simply run out was not broken.
    const letter = events.find(evt => (evt.kind === 'policy' && evt.data.actionId === 'give_notice' && evt.actor === me)
      || (evt.kind === 'deal' && evt.data.status === 'cancelled' && evt.target === me && held.has(`${evt.actor}|${evt.data.dealName}`)));
    if (letter) {
      const other = (letter.actor === me ? letter.target : letter.actor) as FactionId;
      const said = letter.kind === 'deal' ? letter.data.dealName : [...held.values()].find(p => p.other === other && letter.title.includes(p.treaty))?.treaty;
      return { kind: 'broken', me, other, treaty: said ?? 'The treaty', mine: letter.actor === me };
    }
    const after = papersOf(session);
    const ranOut = (treaty: string): boolean => events.some(evt => evt.kind === 'deal' && evt.data.status === 'expired' && evt.data.dealName === treaty);
    const torn = [...held].find(([key, { treaty }]) => !after.has(key) && !ranOut(treaty))?.[1];
    const attacked = torn && events.some(evt => evt.kind === 'battle' && evt.data.attacker === me && evt.data.defender === torn.other);
    return torn ? { kind: 'broken', me, ...torn, mine: !!attacked } : null;
  },
  signed: (before, session) => {
    const held = papersOf(before);
    const fresh = [...papersOf(session)].find(([key]) => !held.has(key))?.[1];
    return fresh ? { kind: 'signed', me: session.game.playerFaction, ...fresh } : null;
  },
  zone: ({ game: { log = [] } }, session, events) => {
    const me = session.game.playerFaction;
    const taken = events.find(evt => isMyZone(evt, me) && evt.zoneId);
    if (!taken || log.some(evt => isMyZone(evt, me))) return null;
    return { kind: 'zone', me, zone: nameOf(session, taken.zoneId), ground: groundOf(taken.zoneId!), voted: taken.kind === 'capture' && !!taken.data.peaceful };
  },
  launch: ({ game: { log = [] } }, { game }, events) => {
    const me = game.playerFaction;
    return events.some(evt => isMyLaunch(evt, me)) && !log.some(evt => isMyLaunch(evt, me)) ? { kind: 'launch', me } : null;
  },
  landmark: ({ game: { log = [] } }, { game }, events) => {
    const me = game.playerFaction;
    const opened = events.find(evt => isMyLandmark(evt, me) && evt.zoneId);
    const building = opened && landmarkIn(game, opened.zoneId!);
    if (!building || log.some(evt => isMyLandmark(evt, me))) return null;
    return { kind: 'landmark', me, id: building.id, name: landmarkInfo(building.id).name, ground: groundOf(building.zoneId) };
  },
};

const ROUTES: Record<string, string> = { route_nsr: 'Northern Sea Route', route_nwp: 'Northwest Passage', route_pole: 'Transpolar Route' };

/** The act that begins with the coming turn, when one does. */
export const actIn = (events: readonly GameEvt[]): 2 | 3 | null => {
  const ids = events.flatMap(evt => (evt.kind === 'world' ? [evt.data.eventId] : []));
  return ids.includes('act_3') ? 3 : ids.includes('act_2') ? 2 : null;
};

/** Under this key the match remembers that a scene has been shown. */
export const sceneKey = (scene: SceneSpec): string => `scene:${scene.kind}${scene.kind === 'act' ? `_${scene.act}` : ''}`;

/**
 * The one scene for what has just happened, or null. When several are due the rarest wins and the others are not kept for later.
 * `wanted` leaves kinds out, for a player who has seen them and wants each only once.
 */
export const sceneAfter = (
  before: GameSession, session: GameSession, events: GameEvt[], wanted: (kind: SceneKind) => boolean = () => true,
): SceneSpec | null => {
  // The ending is a scene of its own.
  if (session.game.outcome) return null;
  const seen = session.game.cardsSeen ?? [];
  for (const kind of SCENE_KINDS) {
    const scene = wanted(kind) ? NOTICES[kind](before, session, events) : null;
    if (scene && !seen.includes(sceneKey(scene))) return scene;
  }
  return null;
};
