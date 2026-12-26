// Terms, renewal, notice and pay of a treaty. The names stay in relation.treaties, where every other rule looks for them;
// what is known about each of them is kept here. A name without a term is older than the match, or than this file, and has no end.
import type { BilateralRelation, FactionId, GameState, Resources } from '../types/game';
import { nameInText } from './acts';
import {
  affordable, costDelta, deltaParts, describeCost, describeTension, joinList, refuse, relationOf, sentence, shortName,
} from './commands/effects';
import { emit } from './events';
import { treatyWorth } from './modifiers';
import { chance } from './rng';
import { MAJOR_FACTIONS, needOf, ownGoalOf, pay, RULES } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview } from './session';
import { newTreaties, STARTING_TREATIES, updateTension } from './state';

export interface TreatyTerm {
  between: readonly [FactionId, FactionId];
  name: string;
  signedTurn: number;
  /** The last turn it is in force. Null: no end date. */
  endsTurn: number | null;
  /** Somebody has given notice: the turn. */
  noticeTurn?: number;
  /** Who has. */
  noticeBy?: FactionId;
  /** The end it had before the notice, for a partner that changes its mind. */
  endedBefore?: number;
}

declare module '../types/game' {
  interface GameState {
    /** What is known about the treaties signed in this match. Older saves lack it. */
    treatyTerms?: TreatyTerm[];
    /** Treaties that ended while this turn was resolved. They are still paid for it. */
    treatiesEnded?: { between: readonly [FactionId, FactionId]; name: string; turn: number }[];
    /** How often each kind of small print has been used, so that no line comes twice before all were read. */
    linesUsed?: Record<string, number>;
  }
}

/** Every number of the rule. */
export const TREATY = {
  /** Turns a new treaty runs, and what a renewal adds. */
  turns: 8,
  /** It can be renewed in this many last turns. */
  window: 2,
  /** Influence for a renewal, and for one without an end date. No action point. */
  renewal: 5,
  forever: 15,
  /** Tension with the partner when notice is given, in stored points. */
  noticeTension: 9,
  /** What a rival thinks of renewing. */
  rival: {
    /** Influence it keeps after paying. */
    keeps: 20,
    /** Chance that it renews on the last turn, in percent, by relations. */
    renews: { cooperation: 75, competition: 45, confrontation: 10, crisis: 0, conflict: 0 },
    /** The same for a power whose own way to win is made of treaties. It keeps a calendar. */
    collects: { cooperation: 100, competition: 90, confrontation: 50, crisis: 0, conflict: 0 },
    /** Chance each turn that it gives notice when relations are this bad. */
    notice: { crisis: 50, conflict: 100 },
  },
} as const;

/** What each kind pays both sides every turn. The influence of the first pays for its own renewal, or nobody would keep seven. Papers with other names pay in prestige, which no bank accepts. */
const PAYS: Readonly<Record<string, Partial<Resources>>> = {
  'Arctic Cooperation Treaty': { influencePoints: 1, economicOutput: 2 },
  'Arctic Security Pact': { militaryReadiness: 2 },
  'Arctic Stewardship Accord': { legitimacy: 1 },
};

/** "+2 readiness", or an empty text. */
export const treatyPays = (name: string): string => joinList(deltaParts(PAYS[name] ?? {}));

// --- Small print ---

interface Words { signed: readonly string[]; renewed: readonly string[]; ended: readonly string[]; clauses: readonly string[] }

const WORDS: Readonly<Record<string, Words>> = {
  'Arctic Cooperation Treaty': {
    signed: [
      'Annex C defines "ice" as water with ambitions. It took nine meetings.',
      'It exists in three languages, and disagrees with itself in two of them.',
      'Twelve pens were used for one signature. Eleven are now gifts.',
      'Article 4 obliges both sides to consult before consulting.',
      'The delegations shook hands for so long that it counts as an exchange programme.',
      'The working group will meet every month to decide what it is called.',
      'Both sides gave way on fish. Nobody has told the fish.',
      'The map in Annex B shows the coast as it was. The coast has asked for a correction.',
    ],
    renewed: [
      'The new text is the old text with a new date. It was negotiated for two days.',
      'Annex C has been updated. "Ice" now has a footnote, and the footnote has a lawyer.',
      'Both sides praised the results of the first term, and asked to be sent a list of them.',
      'The same pens were used, to show restraint. The restraint had its own reception.',
      'The working group has settled on a name. It is "the working group".',
    ],
    ended: [
      'The working group will go on meeting until somebody tells it.',
      'Annex C has lapsed, so ice is undefined again. It is taking this well.',
      'The joint logo cost more than the joint projects, and will be missed more.',
      'Both sides thanked each other for a cooperation that neither can describe.',
      'The shared office has been divided. One side has the desk, the other has the drawers.',
    ],
    clauses: [
      'Annex C: "ice" means water with ambitions.',
      'Article 4: the parties consult before consulting.',
      'Footnote 31: footnotes are not binding, this one included.',
      'Annex F lists all joint successes. Annex F is a blank page.',
      'Article 9: all disputes go to a committee, which is in dispute.',
      'Annex H: each side may claim the idea as its own. Both have.',
      'Article 12: friendship is reviewed yearly, like a parking permit.',
      'Schedule 2: fish are consulted by post.',
    ],
  },
  'Arctic Security Pact': {
    signed: [
      'An attack on one is an attack on the calendar of the other.',
      'Mutual defence covers land, sea, air and the coffee machine at the joint command.',
      'The secret annex is so secret that both sides have asked the other what is in it.',
      'The generals exchanged hats. One general has not given his back.',
      'Article 5 was already taken, so the important part is in Article 6.',
      'A hotline has been installed. It plays a hotline melody.',
      'The joint exercise is called Silent Partner. It was announced with a brass band.',
    ],
    renewed: [
      'The secret annex was renewed unread, for reasons of security.',
      'The hotline was tested for the occasion. Somebody was on hold since the first signature.',
      'The hat has been returned. The pact may now begin.',
      'Both armies have agreed to remain compatible, mainly in what they eat.',
      'The joint command keeps its coffee machine and, by extension, its purpose.',
    ],
    ended: [
      'The secret annex will be destroyed as soon as anyone admits to having it.',
      'Both armies go back to being surprised by each other at the usual rates.',
      'The hotline has been cut off. The melody goes on.',
      'The joint command is dissolved. Custody of the coffee machine is before a court.',
      'The generals said goodbye like soldiers: by e-mail, to everyone.',
    ],
    clauses: [
      'Article 6: help comes at once, office hours permitting.',
      'Secret annex: see secret annex.',
      'Article 11: hats are returned at the end of the term.',
      'Annex A defines "attack". Annex B defines "misunderstanding". They are the same page.',
      'Article 3: whoever is attacked first must say so clearly, and in triplicate.',
      'Annex C: exercises are announced in advance, so that alarm can be scheduled.',
      'Article 8: mutual trust is verified by satellite, hourly.',
      'Schedule 4: the hotline is not to be used for ordering food.',
    ],
  },
  'Arctic Stewardship Accord': {
    signed: [
      'Both sides promise to protect the Arctic from everyone who is not in the room.',
      'It was printed on recycled paper. The paper was an earlier accord.',
      'A polar bear was invited to the ceremony, and sent regrets through a scientist.',
      'The preamble apologises to the future. The rest explains why it has to wait.',
      'The targets are ambitious, voluntary, and in an appendix.',
      'Two ministers planted a tree. There are no trees here, and now there is one fewer.',
      'The delegates flew in by eleven planes to agree that something should be done about it.',
    ],
    renewed: [
      'The targets have been kept in the sense that they are still in the document.',
      'The tree did not make it. It is remembered in the new preamble.',
      'The apology to the future was extended by eight turns. The future has not replied.',
      'The review found excellent progress in the number of reviews.',
      'The bear was invited again. The scientist has stopped forwarding the letters.',
    ],
    ended: [
      'The Arctic is no longer protected on paper. The other kind is still being studied.',
      'The targets now belong to the next generation, which has also sent regrets.',
      'The apology to the future has been withdrawn on legal advice.',
      'The accord will be recycled into the next accord. That much of it worked.',
      'The preamble was put up for a prize. The rest was put in a drawer.',
    ],
    clauses: [
      'Preamble: we apologise to the future, and will write again.',
      'Article 2: targets are binding in the poetic sense.',
      'Article 9: penguins are out of scope, after a long meeting.',
      'Annex D: the photograph of the bear may be used by both sides, in turn.',
      'Article 4: emissions are cut, mostly from the printed version.',
      'Annex B: a glacier may object in writing, within ten days.',
      'Article 7: drilling is forbidden where nobody has found anything.',
      'Schedule 5: every pledge comes with a later pledge to explain it.',
    ],
  },
};

const OTHER: Words = {
  signed: [
    'It has no annexes, which made the lawyers nervous.',
    'It was signed at a kitchen table. The table has asked for a copy.',
    'It is short, clear and polite, so an expert commission will look into it.',
    'Nobody brought a pen, so history was made with a borrowed one.',
  ],
  renewed: [
    'The borrowed pen was borrowed again.',
    'Nothing in it was changed. The expert commission calls this suspicious.',
    'The same table, the same chairs, slightly older signatures.',
  ],
  ended: [
    'The expert commission has just finished reading it.',
    'The pen was never returned. It will come up in the memoirs.',
    'It ends the way it began: quietly, and without a photographer.',
  ],
  clauses: [
    'The whole text fits on one page. The page is under review.',
    'Article 1 and only: we mean it.',
    'Signed with a borrowed pen, which is not part of the treaty.',
  ],
};

const FOREVER = [
  'Neither side can give notice now. The lawyers call it love.',
  'Nobody can give notice any more. The clause about ever after is in Annex G.',
  'There is no way out left. Both delegations checked twice, one of them hopefully.',
  'It now lasts longer than most of the ministries that signed it.',
] as const;

const REMINDERS = [
  'The pen is under Economy, Contracts.',
  'Look under Economy, Contracts. The archive has put it on top, with a small bell.',
  'Economy, Contracts is open all day. The lawyers have brought cake, in case.',
  'It can be signed under Economy, Contracts, standing up if need be.',
  'Under Economy, Contracts somebody has already clicked the pen twice.',
  'The archive at Economy, Contracts would like to know, so that it can plan its shelf.',
] as const;

const NOTICES = [
  'After 90 days it goes up a level. The level above has a waiting room.',
  'The letter thanks the partner for everything and lists nothing.',
  'It was sent by registered mail, so that both sides can be hurt at the same time.',
  'The clause was meant for emergencies. Being annoyed has been added to the list.',
] as const;

const wordsOf = (name: string): Words => WORDS[name] ?? OTHER;

/** Lines in turn, from a place that the match decides, so that nothing comes twice until everything was read. Rolls no dice. */
export const nextLine = (state: GameState, key: string, lines: readonly string[]): string => {
  const used = (state.linesUsed ??= {});
  const count = used[key] ?? 0;
  used[key] = count + 1;
  return lines[((state.rng?.seed ?? 0) + key.length + count) % lines.length];
};

/** One place for each power, so that no two papers of the same kind carry the same clause. */
const CLAUSE_ORDER: readonly FactionId[] = ['usa', 'russia', 'china', 'eu', 'canada', 'denmark', 'norway', 'indigenous', 'nato'];

/** The clause this copy of the treaty is known for. The same every time it is read. */
export const clauseOf = (name: string, partner: FactionId): string => {
  const { clauses } = wordsOf(name);
  return clauses[Math.max(0, CLAUSE_ORDER.indexOf(partner)) % clauses.length];
};

// --- What is in force ---

const joins = (r: { factions: readonly FactionId[] } | { between: readonly FactionId[] }, a: FactionId, b: FactionId): boolean => {
  const pair = 'between' in r ? r.between : r.factions;
  return pair.includes(a) && pair.includes(b);
};

/** The term of a treaty that is still in force. A term whose name has gone from the list counts for nothing: an attack tears up the list. */
const termOf = (state: GameState, a: FactionId, b: FactionId, name: string): TreatyTerm | undefined =>
  relationOf(state, a, b)?.treaties.includes(name)
    ? state.treatyTerms?.find(t => t.name === name && joins(t, a, b)) : undefined;

const isOlder = ({ factions }: BilateralRelation, name: string): boolean => (STARTING_TREATIES[factions.join('|')] ?? []).includes(name);

/** Nothing counts between powers in crisis: not the points, and not the money. */
const isSuspended = (relation: BilateralRelation | undefined): boolean =>
  relation?.tensionLevel === 'crisis' || relation?.tensionLevel === 'conflict';

const other = (pair: readonly FactionId[], me: FactionId): FactionId => pair[0] === me ? pair[1] : pair[0];

export interface TreatyView {
  partner: FactionId;
  name: string;
  /** This turn included. Null: no end date. */
  turnsLeft: number | null;
  notice: boolean;
  /** Who gave it. */
  noticeBy?: FactionId;
  /** "+2 readiness", or an empty text. */
  pays: string;
  signedInMatch: boolean;
  /** Relations are so bad that it neither pays nor counts. */
  suspended: boolean;
}

/** Every treaty of this power, those that end first on top. A name without a term is from before the match, or from an older save, and has no end. */
export const treatiesOf = (state: GameState, faction: FactionId): TreatyView[] =>
  state.relations.filter(r => r.factions.includes(faction)).flatMap(r => r.treaties.map((name): TreatyView => {
    const partner = other(r.factions, faction);
    const term = termOf(state, faction, partner, name);
    return {
      partner, name, pays: treatyPays(name), signedInMatch: !isOlder(r, name), suspended: isSuspended(r),
      turnsLeft: term?.endsTurn == null ? null : Math.max(1, term.endsTurn - state.turn + 1),
      notice: term?.noticeTurn !== undefined, ...(term?.noticeBy ? { noticeBy: term.noticeBy } : {}),
    };
  })).sort((a, b) => (a.turnsLeft ?? Infinity) - (b.turnsLeft ?? Infinity) || Number(b.signedInMatch) - Number(a.signedInMatch) || 0);

/** Treaties of this power that end in the window for a renewal, or for which notice is running, and that end before the match does. */
export const endingTreaties = (state: GameState, faction: FactionId): TreatyView[] =>
  treatiesOf(state, faction).filter(t => t.turnsLeft !== null && t.turnsLeft <= TREATY.window && state.turn + t.turnsLeft - 1 < RULES.maxTurns);

/** What the treaties of a power pay each turn. Added by collectIncome in forecast.ts. */
export const treatyIncome = (state: GameState, faction: FactionId): Partial<Resources> => {
  const total: Partial<Resources> = {};
  const add = (names: readonly string[]): void => names.forEach(name => {
    (Object.entries(PAYS[name] ?? {}) as [keyof Resources, number][]).forEach(([key, n]) => { total[key] = (total[key] ?? 0) + n; });
  });
  state.relations.filter(r => r.factions.includes(faction) && !isSuspended(r)).forEach(r => {
    add(r.treaties);
    // The last turn is paid as well. The paper has gone by the time the money comes.
    add((state.treatiesEnded ?? []).filter(e => e.turn === state.turn && joins(e, r.factions[0], r.factions[1]) && !r.treaties.includes(e.name)).map(e => e.name));
  });
  return total;
};

// --- Signing ---

/** "Runs until the end of turn 12 and pays both sides +2 readiness a turn." */
const termsText = (name: string, endsTurn: number | null): string => {
  const pays = treatyPays(name);
  const runs = endsTurn === null ? 'It has no end date' : endsTurn >= RULES.maxTurns ? 'It runs past the end of the match' : `It runs until the end of turn ${endsTurn}`;
  return `${runs}${pays ? ` and pays both sides ${pays} a turn` : ''}.`;
};

/** What a power would get by signing this now, in one line, for the screen where the player decides. */
export const treatyTerms = (state: GameState, name: string): string => {
  const pays = treatyPays(name);
  return `Runs ${TREATY.turns} turns${pays ? `, pays both sides ${pays} a turn` : ''}, ${treatyWorth(state, RULES.treatyPoints)} points each while it holds. Renewal: ${TREATY.renewal} influence.`;
};

/** The only way to put a name into `relation.treaties` during a match. */
export const signTreaty = (state: GameState, a: FactionId, b: FactionId, name: string, options: { forever?: boolean } = {}): void => {
  const relation = relationOf(state, a, b);
  if (!relation || relation.treaties.includes(name)) return;
  relation.treaties.push(name);
  state.treatyTerms = [
    ...(state.treatyTerms ?? []).filter(t => t.name !== name || !joins(t, a, b)),
    { between: [a, b], name, signedTurn: state.turn, endsTurn: options.forever ? null : state.turn + TREATY.turns - 1 },
  ];
};

/** What the report of a signature says about the paper: its terms, and a line of small print. Call after signTreaty. */
export const signingText = (state: GameState, a: FactionId, b: FactionId, name: string): string => {
  const terms = termsText(name, termOf(state, a, b, name)?.endsTurn ?? null);
  return [a, b].includes(state.playerFaction) ? `${terms} ${nextLine(state, `signed ${name}`, wordsOf(name).signed)}` : terms;
};

// --- Renewal ---

const renewalCost = (forever: boolean): ActionCost => ({ ap: 0, ip: forever ? TREATY.forever : TREATY.renewal });

export const checkRenewal = (state: GameState, actor: FactionId, partner: FactionId, name: string, forever = false): CommandPreview => {
  const cost = renewalCost(forever);
  const relation = relationOf(state, actor, partner);
  if (!relation?.treaties.includes(name)) return refuse(cost, 'That treaty is no longer in force.');
  const them = shortName(state, partner);
  const term = termOf(state, actor, partner, name);
  if (!term || term.endsTurn === null) return refuse(cost, 'It has no end date. There is nothing to renew.');
  if (isSuspended(relation)) return refuse(cost, `${them} signs nothing while relations are at ${relation.tensionLevel}. Lower tension first.`);
  if (term.noticeTurn !== undefined) return refuse(cost, term.noticeBy === actor
    ? 'You have given notice. The stamp is dry.' : `${them} has given notice, and takes it back only when relations improve.`);
  if (term.endsTurn >= RULES.maxTurns) return refuse(cost, 'It already outlasts the match. Treaties should be so lucky.');
  const opens = term.endsTurn - TREATY.window + 1;
  if (state.turn < opens) return refuse(cost, `Can be renewed from turn ${opens}, in its last ${TREATY.window} turns.`);
  return affordable(state, actor, cost);
};

/** Assumes checkRenewal passed. */
export const renewTreaty = (state: GameState, actor: FactionId, partner: FactionId, name: string, forever = false): void => {
  const term = termOf(state, actor, partner, name);
  if (!term || term.endsTurn === null) return;
  const cost = renewalCost(forever);
  pay(state, actor, cost);
  term.endsTurn = forever ? null : term.endsTurn + TREATY.turns;
  const mine = actor === state.playerFaction;
  const involved = mine || partner === state.playerFaction;
  const [a, b] = [shortName(state, actor), shortName(state, partner)];
  emit(state, {
    kind: 'policy', actor, target: partner, importance: involved ? 2 : 1,
    title: forever ? `${a} and ${b} drop the end date of the ${name}` : `${a} renews the ${name} with ${b}`,
    text: `${mine ? `It cost ${describeCost(cost)}. ` : involved ? `${a} paid the ${cost.ip} influence. ` : ''}${termsText(name, term.endsTurn)}${
      forever ? ` ${nextLine(state, 'forever', FOREVER)}`
        : involved ? ` ${nextLine(state, `renewed ${name}`, wordsOf(name).renewed)}` : ''}`,
    data: { actionId: 'renew_treaty', accepted: true, delta: costDelta(cost) },
  });
};

// --- Notice ---

export const checkNotice = (state: GameState, actor: FactionId, partner: FactionId, name: string): CommandPreview => {
  const cost: ActionCost = { ap: 0 };
  const relation = relationOf(state, actor, partner);
  if (!relation?.treaties.includes(name)) return refuse(cost, 'That treaty is no longer in force.');
  if (isOlder(relation, name)) return refuse(cost, 'It is older than this match, and has outlived better governments.');
  const term = termOf(state, actor, partner, name);
  if (!term || term.endsTurn === null) return refuse(cost, 'A treaty without an end date has no way out either. That was the selling point.');
  if (term.noticeTurn !== undefined) return refuse(cost, 'Notice has been given already.');
  if (term.endsTurn <= state.turn + 1) return refuse(cost, `It ends by itself after turn ${term.endsTurn}. Save the stamp.`);
  return { cost, ok: true };
};

/** The end of a treaty for which notice is given now: it runs one more turn after this one. */
const serve = (state: GameState, term: TreatyTerm, by: FactionId): void => {
  term.endedBefore = term.endsTurn ?? undefined;
  term.noticeTurn = state.turn;
  term.noticeBy = by;
  term.endsTurn = Math.min(term.endsTurn ?? Infinity, state.turn + 1);
};

/** Assumes checkNotice passed. */
export const giveNotice = (state: GameState, actor: FactionId, partner: FactionId, name: string): void => {
  const term = termOf(state, actor, partner, name);
  if (!term) return;
  serve(state, term, actor);
  updateTension(state, actor, partner, TREATY.noticeTension);
  emit(state, {
    kind: 'policy', actor, target: partner, importance: [actor, partner].includes(state.playerFaction) ? 2 : 1,
    title: `${shortName(state, actor)} gives notice on the ${name} with ${shortName(state, partner)}`,
    text: `${sentence(describeTension(state, actor, partner, TREATY.noticeTension))} It ends after turn ${term.endsTurn}. ${nextLine(state, 'notice', NOTICES)}`,
    data: { actionId: 'give_notice', accepted: true },
  });
};

/** A partner that has had enough. The player hears of it one whole turn before the end. */
const partnerGivesNotice = (state: GameState, term: TreatyTerm, by: FactionId): void => {
  serve(state, term, by);
  const them = shortName(state, by);
  const to = other(term.between, by);
  const mine = to === state.playerFaction;
  emit(state, {
    kind: 'deal', actor: by, target: to, importance: mine ? 2 : 1,
    title: `${them} gives notice on the ${term.name}`,
    text: mine ? `It ends after turn ${term.endsTurn}, unless relations are better than crisis by then. ${nextLine(state, 'notice', NOTICES)}`
      : `It ends after turn ${term.endsTurn}.`,
    data: { dealName: term.name, status: 'cancelled' },
  });
};

const takeBack = (state: GameState, term: TreatyTerm): void => {
  const by = term.noticeBy!;
  const mine = term.between.includes(state.playerFaction);
  term.endsTurn = Math.max(term.endedBefore ?? 0, state.turn + 1);
  delete term.noticeTurn;
  delete term.noticeBy;
  delete term.endedBefore;
  emit(state, {
    kind: 'policy', actor: by, target: other(term.between, by), importance: mine ? 2 : 1,
    title: `${shortName(state, by)} takes back its notice on the ${term.name}`,
    text: `It runs until the end of turn ${term.endsTurn} again.${mine ? ' The letter was a draft, it says, and the signature on it was a rehearsal.' : ''}`,
    data: { actionId: 'notice_withdrawn', accepted: true },
  });
};

// --- Every turn ---

/** Is it worth the money to this rival? It helps nobody to a Grand Alliance, and never spends its last influence. */
const rivalRenews = (state: GameState, term: TreatyTerm, by: FactionId): boolean => {
  const partner = other(term.between, by);
  const level = relationOf(state, by, partner)!.tensionLevel;
  const crowns = MAJOR_FACTIONS.includes(partner) && newTreaties(state, partner) >= needOf(state, partner).diplomaticTreaties - 1;
  return !crowns && checkRenewal(state, by, partner, term.name).ok
    && state.factions[by].resources.influencePoints >= TREATY.renewal + TREATY.rival.keeps
    && chance(state, TREATY.rival[ownGoalOf(by) === 'diplomatic' ? 'collects' : 'renews'][level]);
};

const expire = (state: GameState, term: TreatyTerm): void => {
  const [a, b] = term.between;
  const relation = relationOf(state, a, b)!;
  relation.treaties = relation.treaties.filter(name => name !== term.name);
  state.treatyTerms = state.treatyTerms!.filter(t => t !== term);
  (state.treatiesEnded ??= []).push({ between: term.between, name: term.name, turn: state.turn });
  const me = state.playerFaction;
  if (!term.between.includes(me)) {
    emit(state, {
      kind: 'deal', actor: a, target: b, importance: 1,
      title: `The ${term.name} between ${nameInText(state, a)} and ${nameInText(state, b)} has ended`,
      text: 'Neither side renewed it. Each says that the other forgot.',
      data: { dealName: term.name, status: 'expired' },
    });
    return;
  }
  const partner = other(term.between, me);
  const { ended } = wordsOf(term.name);
  const pays = treatyPays(term.name);
  emit(state, {
    kind: 'deal', actor: me, target: partner, importance: 2,
    title: `The ${term.name} with ${shortName(state, partner)} has ended`,
    text: `-${treatyWorth(state, RULES.treatyPoints)} points${pays ? `, and no more ${pays} a turn` : ''}. ${nextLine(state, `ended ${term.name}`, ended)}`,
    data: { dealName: term.name, status: 'expired' },
  });
};

/** One note for everything that can be renewed from the coming turn on. */
const warn = (state: GameState): void => {
  const me = state.playerFaction;
  const soon = (state.treatyTerms ?? []).filter(t => t.between.includes(me) && t.noticeTurn === undefined
    && t.endsTurn === state.turn + TREATY.window && t.endsTurn < RULES.maxTurns);
  if (soon.length === 0) return;
  const [first] = soon;
  const names = joinList(soon.map(t => `the ${t.name} with ${nameInText(state, other(t.between, me))}`));
  emit(state, {
    kind: 'deal', actor: 'world', target: me, importance: 2,
    title: soon.length === 1 ? `${TREATY.window} turns left on ${names}` : `${soon.length} treaties end after turn ${first.endsTurn}`,
    text: `${soon.length === 1 ? `It ends after turn ${first.endsTurn}.` : `They are ${names}.`} Renewing costs ${TREATY.renewal} influence${
      soon.length === 1 ? '' : ' each'} and no action point. ${nextLine(state, 'reminder', REMINDERS)}`,
    data: { dealName: first.name, status: 'expired' },
  });
};

/** Called by resolveTurn right after rememberVotes: notices run out, terms end, rivals renew. */
export const stepTreaties = (state: GameState): void => {
  state.treatiesEnded = [];
  if (!state.treatyTerms?.length) return;
  // An attack or a story may have cleared the names. What is not on the list has no term.
  state.treatyTerms = state.treatyTerms.filter(t => termOf(state, t.between[0], t.between[1], t.name) === t);
  // The match ends here, and nothing runs out while the points are being counted.
  if (state.turn >= RULES.maxTurns) return;
  const me = state.playerFaction;

  for (const term of [...state.treatyTerms]) {
    if (term.endsTurn === null) continue;
    const [a, b] = term.between;
    const relation = relationOf(state, a, b)!;
    const rivals = term.between.filter(f => f !== me).sort((x, y) => Number(ownGoalOf(y) === 'diplomatic') - Number(ownGoalOf(x) === 'diplomatic'));
    if (term.noticeTurn !== undefined && term.noticeBy !== me && !isSuspended(relation)) takeBack(state, term);
    if (term.endsTurn <= state.turn) {
      const payer = term.noticeTurn === undefined ? rivals.find(f => rivalRenews(state, term, f)) : undefined;
      if (payer) renewTreaty(state, payer, other(term.between, payer), term.name);
      else expire(state, term);
      continue;
    }
    if (term.noticeTurn !== undefined || !isSuspended(relation) || term.endsTurn <= state.turn + 1) continue;
    if (chance(state, TREATY.rival.notice[relation.tensionLevel as 'crisis' | 'conflict'])) partnerGivesNotice(state, term, rivals[0]);
  }
  warn(state);
};
