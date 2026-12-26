// The running jokes of a match. All of this is satire: nobody has said any of it. Facts and limits: docs/v3/GEOPOLITICS.md, section 4.
import { spokenZone } from '../../app/leaderLines';
import { FACTIONS } from '../../data/factions';
import { ZONES } from '../../data/zones';
import { LANDMARKS } from '../../game/landmarks';
import { count } from '../ending/words';
import type { GameEvt } from '../../game/events';
import type { AmbitionId } from '../../game/rules';
import type { FactionId } from '../../types/game';
import { ultimatumStep } from '../news/ultimatum';

/** What a thread remembers: the event of this match that started it. */
export interface Memory {
  turn: number;
  /** Whom it happened to, or who did it. */
  who: FactionId;
  other?: FactionId;
  zoneId?: string;
  /** The name of a treaty. */
  paper?: string;
  /** What the player had declared. */
  goal?: AmbitionId;
  /** Which landmark was opened. */
  building?: string;
  /** Landmarks that stand by now, whoever built them. */
  total?: number;
}

/** The names a line may use. `who` and `other` are ready for the middle of a sentence. */
export interface Names {
  turn: number;
  who: string;
  /** "the USA's", or "your government's" when the player is the joke. */
  whose: string;
  other: string;
  zone: string;
  paper: string;
  goal?: AmbitionId;
  building: string;
  total: number;
}

type Line = (n: Names) => string;

export interface Thread {
  id: string;
  /** The power the joke is on when no event decides it. Null: everyone in the room. */
  butt: FactionId | null;
  /** The event that starts it, read from what the player may know. Threads without one run in every match. */
  starts?: (evt: GameEvt) => Memory | null;
  /** The line names the event, so the joke is on whoever is in it. */
  onWho?: boolean;
  /** Speaks on the day it starts and then after this many turns each time, before all others. The lines are counted from the start. */
  every?: number;
  /** Speaks this many turns after each event that starts it, once for each, before all others. The lines are counted by the events. */
  after?: number;
  /** World events that tell the same joke. On such a turn the thread keeps quiet. */
  rests?: string[];
  /** Said in this order, at most one in each third of the match. Where there are two of a kind, the match picks one. */
  lines: readonly (readonly Line[])[];
}

/** The jokes are on those who can take it. Small countries drill and invest here too, competently and without a line of their own. */
const GREAT: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];
const isGreat = (id: GameEvt['actor']): id is FactionId => id !== 'world' && GREAT.includes(id);

const GREENLAND = ['greenland_north', 'greenland_south', 'greenland_east'];

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const namesFor = (memory: Memory, me: FactionId): Names => {
  const name = (id: FactionId): string =>
    id === me ? 'your government' : `${id === 'usa' || id === 'eu' ? 'the ' : ''}${FACTIONS[id].shortName}`;
  const who = name(memory.who);
  return {
    turn: memory.turn, who, whose: `${who}'s`,
    other: memory.other ? name(memory.other).replace('your government', 'you') : 'a rival',
    zone: memory.zoneId ? spokenZone(ZONES[memory.zoneId]?.name ?? memory.zoneId) : 'the High Arctic',
    paper: memory.paper ?? 'treaty', goal: memory.goal,
    building: memory.building ?? 'landmark', total: memory.total ?? 1,
  };
};

/** Jokes that run in every match. The order spreads the powers evenly over the turns. */
export const STANDING: readonly Thread[] = [
  {
    id: 'base', butt: 'usa', rests: ['night_map'],
    lines: [
      [
        () => 'Washington announces a new Arctic base. Asked about its size, its purpose and its date, it confirms the name.',
        () => 'There is now a firm date for the new American base in the Arctic: soon.',
      ],
      [
        () => 'The American base with no date is on schedule. The schedule is expected next year.',
        () => 'The American base with no date has a logo, a motto and a gift shop. The gift shop is open.',
      ],
      [
        () => 'Veterans of the American base with no date hold their first reunion. They are still waiting to be posted.',
        () => 'The American base with no date will be ready soon. This is no longer an announcement. It is a tradition.',
      ],
    ],
  },
  {
    id: 'near', butt: 'china',
    lines: [
      [
        () => 'China, a near-Arctic state, has measured the distance again. It is now slightly nearer.',
        () => 'China reminds everyone that it is a near-Arctic state. Asked how near, it says: "Diplomatically."',
      ],
      [
        () => 'China has revised its distance to the Arctic downwards once more. Geographers call the trend strategic.',
        () => 'China, a near-Arctic state, has published a new map. The distance is now shown in goodwill instead of kilometres.',
      ],
      [
        () => 'China is now so near the Arctic that Norway has asked it to keep the noise down after ten.',
        () => 'China drops the word "near" from "near-Arctic state". A spokesman says that it was only ever there for modesty.',
      ],
    ],
  },
  {
    id: 'yard', butt: 'eu', rests: ['warship_price'],
    lines: [
      [() => 'The new Danish warships now cost 37 billion kroner, one more than last time. The shipyard is still a field, though a well-drained one.'],
      [() => '38 billion kroner for the Danish warships. The field has been given a fence, the first part of the project to arrive on time.'],
      [() => '39 billion. A delegation has finally visited the field where the Danish shipyard is not. A cow declined to comment on the delivery date.'],
    ],
  },
  {
    id: 'tunnel', butt: 'russia',
    lines: [
      [
        () => 'Moscow reports progress on the tunnel under the Bering Strait: both ends now appear in the same drawing.',
        () => 'Moscow presents its tunnel under the Bering Strait. The model is to scale, and the scale is also being built.',
      ],
      [
        () => 'The tunnel under the Bering Strait is half finished. It is the half with the ribbon.',
        () => 'The tunnel under the Bering Strait has a light at the end of it. It is a projector.',
      ],
      [
        () => 'Moscow opens the Bering tunnel to journalists. It is eleven metres long and ends in a brochure.',
        () => 'The first passenger of the Bering tunnel has come out. He reports excellent signs, in both directions, on the same wall.',
      ],
    ],
  },
  {
    id: 'chair', butt: null, rests: ['council_chair'],
    lines: [
      [
        () => 'The Arctic Council spends an hour in the wrong video call. The minutes describe it as its most productive session in years.',
        () => 'The Arctic Council has kept a chair free for whoever turns up first. The chair is leading on attendance.',
      ],
      [
        () => 'The empty chair at the Arctic Council is praised for its constructive silence. No other position avoided a veto.',
        () => 'The Arctic Council cannot find the button that ends the meeting. Three delegations have moved in.',
      ],
      [
        () => 'The empty chair at the Arctic Council is re-elected unanimously. Its victory speech is called the finest of the decade.',
        () => 'The empty chair at the Arctic Council asks for a deputy. The workload of not being there has become too much for one chair.',
      ],
    ],
  },
  {
    id: 'font', butt: 'eu',
    lines: [
      [
        () => 'The EU has agreed on an Arctic policy. The font is still under negotiation.',
        () => 'The EU has sent the Arctic a questionnaire. The deadline for replies is generous, though not by the standards of the ice.',
      ],
      [
        () => 'The EU\'s Arctic policy now has a font. Two members have secured an exemption from the italics.',
        () => 'The EU\'s Arctic policy enters its next phase, which is called the preparatory phase. The previous phase prepared for it.',
      ],
      [
        () => 'The EU\'s Arctic policy is published, on recycled paper. The ice it describes is no longer available.',
        () => 'The EU\'s Arctic policy is finished and will be reviewed in ten years. The ice has asked not to be kept waiting.',
      ],
    ],
  },
];

/** What is left of a rival's move, two turns later. It is true whether the player answered or not. */
const OBSTACLES: Record<AmbitionId, Line> = {
  hegemonic: n => `The man whom ${n.who} sent on turn ${n.turn} to make your zones unhappy has settled in one of them. He is very happy, and has stopped writing.`,
  economic: n => `${n.who} has been losing money since turn ${n.turn} so that you cannot earn it. Its treasurer calls this a lead.`,
  diplomatic: n => `Since turn ${n.turn} ${n.who} has been after one of your friends. It has now found out how much that friend eats, and asks how you managed.`,
  military: n => `${n.who} has measured its army against yours every morning since turn ${n.turn}. It has begun to wear heels.`,
  scientific: n => `${n.who} has had doubts about your science since turn ${n.turn}. Its own committee is now checking if snow is cold, and needs more time.`,
  nobel_peace: n => `The trouble that ${n.who} made for you on turn ${n.turn} was traced to a crossword. The clue was "neighbour", and the answer was "walrus".`,
};

/** "the only landmark", "both landmarks", "all seven landmarks". */
const allOf = (total: number): string => (total < 2 ? 'the only landmark' : total === 2 ? 'both landmarks' : `all ${count(total)} landmarks`);

/** Jokes that this match has to earn. Every line names what started them. */
export const EARNED: readonly Thread[] = [
  {
    // The emergency session: the emergency ends, the session does not.
    id: 'session', butt: null, every: 3,
    starts: evt => (evt.kind === 'world' && evt.data.eventId === 'emergency_session' && evt.actor !== 'world'
      ? { turn: evt.turn, who: evt.actor, other: evt.target } : null),
    lines: [
      [
        n => `The emergency session about ${n.other} on turn ${n.turn} is over. The delegates agree on one point: the biscuits were not the emergency.`,
        n => `${n.who} called the emergency session of turn ${n.turn}. It began four hours late, because nobody wanted to seem alarmed.`,
      ],
      [
        n => `Two delegates to the emergency session of turn ${n.turn} are still in the room. They were told to wait until it was urgent.`,
        n => `The minutes of the emergency session of turn ${n.turn} are out. They spell "urgent" in five ways and define it in none.`,
      ],
      [
        n => `The emergency session of turn ${n.turn} is to become permanent. An emergency session has been called to prevent this.`,
        n => `The emergency exit of the Arctic Council, in use since turn ${n.turn}, now has a queue, a ticket machine and a permanent representative.`,
      ],
      [
        n => `The emergency of turn ${n.turn} has been promoted. It is a department now, with a deputy emergency and its own car park.`,
      ],
    ],
  },
  {
    // A move against the player's goal: the move is over, and somebody has made a career of it. First by the goal it was about.
    id: 'obstacle', butt: null, onWho: true, after: 2,
    starts: evt => (evt.kind === 'world' && evt.data.eventId === 'counter_raised' && isGreat(evt.actor) ? { turn: evt.turn, who: evt.actor } : null),
    lines: [
      [n => OBSTACLES[n.goal ?? 'hegemonic'](n)],
      [
        n => `The move that ${n.who} made against you on turn ${n.turn} has become a department. It is called Obstacles, and nobody can find the way in.`,
        n => `The plan that ${n.who} made against you on turn ${n.turn} has won a prize for plans. The jury praised how little it was troubled by events.`,
      ],
      [
        n => `The office from which ${n.who} has worked against you since turn ${n.turn} has a waiting room now. There is a chair in it with your name on.`,
        n => `Since turn ${n.turn} one man in the service of ${n.who} has stood in your way for a living. He has asked for a transfer, and for a chair.`,
      ],
      [
        n => `Everybody who has ever worked against you now holds an annual dinner. ${n.who}, a member since turn ${n.turn}, brings the potato salad.`,
      ],
    ],
  },
  {
    // The ultimatum: the threat goes away, the deadline stays on in the building.
    id: 'deadline', butt: null, onWho: true, every: 4,
    starts: evt => (ultimatumStep(evt) === 'ultimatum' && isGreat(evt.actor) ? { turn: evt.turn, who: evt.actor, zoneId: evt.zoneId } : null),
    lines: [
      [
        n => `The ultimatum that ${n.who} sent on turn ${n.turn} was typed twice. The first copy demanded ${n.zone} from the photocopier.`,
        n => `${n.who} sent its ultimatum of turn ${n.turn} by registered post. Nobody was in, so ${n.zone} can collect it at the counter.`,
      ],
      [
        n => `The deadline that ${n.who} set on turn ${n.turn} has been extended to cover people who were in the canteen.`,
        n => `${n.who} still has the podium from its ultimatum of turn ${n.turn}. It is hired by the day, and nobody dares to give it notice.`,
      ],
      [
        n => `The red line that ${n.who} drew on turn ${n.turn} has been repainted. It is orange now, and a little further back.`,
        n => `An intern has found the "or else" from the ultimatum of turn ${n.turn}. ${n.who} had filed it under catering.`,
      ],
      [
        n => `${n.whose} ultimatum of turn ${n.turn} is a school text now. Pupils are asked what the author wanted. So was the author.`,
      ],
      [
        n => `The last chance that ${n.who} gave on turn ${n.turn} celebrates its anniversary. It has been given eleven times since, and it still fits.`,
      ],
    ],
  },
  {
    // Landmarks: they multiply, and nobody comes. The joke counts them.
    id: 'landmark', butt: null, onWho: true, every: 4,
    starts: evt => (evt.kind === 'zone_action' && evt.data.actionId === 'landmark' && isGreat(evt.actor)
      ? { turn: evt.turn, who: evt.actor, zoneId: evt.zoneId, building: LANDMARKS.find(l => evt.title.includes(l.name))?.name } : null),
    lines: [
      [
        n => `The ${n.building}, opened by ${n.who} on turn ${n.turn}, has a guest book. So far the wind has signed it.`,
        n => `The ${n.building} that ${n.who} opened on turn ${n.turn} has had a visitor. He asked for the toilet, which is in phase two.`,
      ],
      [
        n => `The Arctic has one guide for ${allOf(n.total)}. He has been ${n.total < 2 ? 'talking to himself' : 'running'} since turn ${n.turn}.`,
        n => `Somebody has to dust ${allOf(n.total)}. The post has been advertised since turn ${n.turn}, with a photograph of a warmer place.`,
      ],
      [
        n => `The keepers of ${allOf(n.total)} in the Arctic have founded a union. They meet in the ${n.building} of turn ${n.turn}, because nobody disturbs them there.`,
        n => `A tour of ${allOf(n.total)} takes nine days. No tourist has finished it since turn ${n.turn}, but two of them have married.`,
      ],
      [
        n => `The ${n.building} of turn ${n.turn} is now protected as ancient. It is the oldest of ${count(n.total)}, and the paint is nearly dry.`,
      ],
      [
        n => `Penguins have written to ask why ${allOf(n.total)} went to the other pole. The ${n.building} of turn ${n.turn} is the one they wanted.`,
      ],
    ],
  },
  {
    id: 'receipt', butt: null, onWho: true,
    starts: evt => (ultimatumStep(evt) === 'ultimatum_paid' && isGreat(evt.actor) ? { turn: evt.turn, who: evt.actor, zoneId: evt.zoneId } : null),
    lines: [
      [n => `${n.who} got what it asked for on turn ${n.turn} and has entered it in the books as "friendship, various".`],
      [n => `An auditor asks ${n.who} about the payment of turn ${n.turn}. He is told that ${n.zone} was never in danger, and shown the door that it was never in danger behind.`],
      [n => `${n.who} has framed the envelope from turn ${n.turn}. It hangs beside a map of ${n.zone}, and both are described as gifts.`],
    ],
  },
  {
    id: 'ours', butt: null, onWho: true,
    starts: evt => (evt.kind === 'capture' && evt.data.peaceful && evt.data.previousOwner && evt.actor !== 'world'
      ? { turn: evt.turn, who: evt.data.previousOwner, other: evt.actor, zoneId: evt.zoneId } : null),
    lines: [
      [
        n => `${n.zone} voted for ${n.other} on turn ${n.turn}. ${n.who} thanks the voters for this clear result and announces that the zone is now its own, for ever.`,
        n => `${n.who} has studied the vote it lost in ${n.zone} on turn ${n.turn} and concludes that it won, if you count from the other end.`,
      ],
      [
        n => `${n.who} still sends ${n.zone} a birthday card every year, addressed to "our zone". It lost the vote there on turn ${n.turn}.`,
        n => `${n.who} opens a visitor centre for ${n.zone}, which it lost on turn ${n.turn}. It stands in another zone, and the sign says "Ours".`,
      ],
      [
        n => `In ${n.whose} schoolbooks, turn ${n.turn} is now the Great Victory of ${n.zone}. ${n.zone} returns the medal every year, unopened.`,
      ],
    ],
  },
  {
    id: 'steps', butt: null, onWho: true, rests: ['lease_sale'],
    starts: evt => (evt.kind === 'policy' && evt.data.actionId === 'resource_extraction' && isGreat(evt.actor)
      ? { turn: evt.turn, who: evt.actor, zoneId: evt.zoneId } : null),
    lines: [
      [
        n => `The drilling that ${n.who} ordered in ${n.zone} on turn ${n.turn} has passed step one of eleven. There was cake.`,
        n => `Step one of eleven is done in ${n.zone}, where ${n.who} ordered drilling on turn ${n.turn}. The celebration used up the budget for step two.`,
      ],
      [n => `Step two of eleven is complete in ${n.zone}, where ${n.who} ordered drilling on turn ${n.turn}. It consisted of booking the room for step three.`],
      [n => `Step four of eleven in ${n.zone}. No oil yet, but the cake left over from turn ${n.turn} is now a protected archaeological find.`],
    ],
  },
  {
    id: 'hotel', butt: null, onWho: true,
    starts: evt => ((evt.kind === 'capture' || evt.kind === 'claim') && evt.zoneId && GREENLAND.includes(evt.zoneId) && isGreat(evt.actor)
      ? { turn: evt.turn, who: evt.actor, zoneId: evt.zoneId } : null),
    lines: [
      [n => `${n.who} got ${n.zone} on turn ${n.turn} and has now counted the hotel beds. The troops live on a cruise ship with an onion soup buffet.`],
      [n => `The hotel ship off ${n.zone}, there since turn ${n.turn}, reports excellent morale. Combat readiness has been moved to after the buffet.`],
      [n => `${n.who} tries to send home the hotel ship that came to ${n.zone} on turn ${n.turn}. The soldiers have taken up positions around the dessert trolley.`],
    ],
  },
  {
    id: 'pipeline', butt: 'russia', rests: ['pipeline_toast'],
    starts: evt => (evt.kind === 'policy' && evt.data.actionId === 'propose_treaty' && evt.data.accepted && evt.actor !== 'world' && evt.target
      && [evt.actor, evt.target].some(f => f === 'china' || f === 'russia')
      ? { turn: evt.turn, who: evt.actor, other: evt.target } : null),
    lines: [
      [n => `Everyone was signing on turn ${n.turn}, so Russia and China nearly signed their pipeline too. The price was left blank so as not to spoil the evening.`],
      [n => `Russia and China have nearly signed the pipeline again. Since turn ${n.turn} the project has consumed more champagne than steel.`],
      [n => `The pipeline that Russia and China have been toasting since turn ${n.turn} is complete: four hundred glasses, no valves.`],
    ],
  },
  {
    id: 'ribbon', butt: null, onWho: true,
    starts: evt => (evt.kind === 'zone_action' && evt.data.actionId === 'invest' && isGreat(evt.actor)
      ? { turn: evt.turn, who: evt.actor, zoneId: evt.zoneId } : null),
    lines: [
      [n => `The joint venture that ${n.who} paid for in ${n.zone} on turn ${n.turn} is officially open. The ribbon was the largest item delivered so far.`],
      [
        n => `The ribbon of turn ${n.turn} in ${n.zone} is cut a second time, for a minister who had missed the photograph.`,
        n => `The venture of turn ${n.turn} in ${n.zone} employs four people now. Three of them look after the ribbon.`,
      ],
      [n => `${capital(n.whose)} venture of turn ${n.turn} in ${n.zone} has turned its first profit. It sells ribbon.`],
    ],
  },
  {
    id: 'waiver', butt: 'usa', onWho: true, rests: ['sanctions_waiver'],
    starts: evt => {
      if (evt.kind === 'sanction' && evt.data.status === 'imposed' && evt.actor !== 'world')
        return { turn: evt.turn, who: evt.actor, other: evt.target };
      return evt.kind === 'world' && evt.data.eventId === 'sanctions_waiver' ? { turn: evt.turn, who: 'usa', other: 'russia' } : null;
    },
    lines: [
      [n => `${n.whose} sanctions of turn ${n.turn} are the toughest in history. They do not apply on days ending in y.`],
      [n => `The waiver for ${n.whose} sanctions of turn ${n.turn} has been extended. It now also covers people who have not heard of the sanctions.`],
      [n => `${n.whose} sanctions against ${n.other} have been in full force since turn ${n.turn}, in a binder. The binder is on a shelf. The shelf has a waiver.`],
    ],
  },
  {
    // A treaty has a date now, so somebody has to keep saving it.
    id: 'renewal', butt: null, onWho: true,
    starts: evt => (evt.kind === 'policy' && evt.data.actionId === 'renew_treaty' && isGreat(evt.actor)
      ? { turn: evt.turn, who: evt.actor, other: evt.target, paper: / renews the (.+) with /.exec(evt.title)?.[1] } : null),
    lines: [
      [
        n => `On turn ${n.turn} ${n.who} renewed the ${n.paper} with ${n.other}. Both sides had meant to read it this time.`,
        n => `The ${n.paper} that ${n.who} renewed on turn ${n.turn} was signed in the usual hall. The caterers know it better than the lawyers.`,
      ],
      [
        n => `The ${n.paper}, saved by ${n.who} on turn ${n.turn}, has been found to contain a recipe. It is the only part that anybody has carried out.`,
        n => `Since ${n.who} renewed the ${n.paper} on turn ${n.turn}, two ministers have retired from the working group. They were waiting for the working group.`,
      ],
      [
        n => `School classes now visit the ${n.paper}, which ${n.who} renewed on turn ${n.turn}. It has not been opened since. The guide says that this is why it holds.`,
      ],
    ],
  },
];
