import { GAME_ACTIONS, performPolicy } from '../../game/actions';
import { previewCommand } from '../../game/commands';
import { RESOURCE_LABELS, TENSION_ORDER, costDelta, relationOf, signed } from '../../game/commands/effects';
import { treatyOdds } from '../../game/reputation';
import type { ActionCost, ZoneActionId } from '../../game/rules';
import type { GameCommand, GameSession } from '../../game/session';
import { tensionPercent, tensionStep } from '../../game/drama';
import { updateTension } from '../../game/state';
import { closedSeasonLine } from '../../game/ice';
import { answerCampaigns, describeAnswer, describeCampaign, runCampaign } from '../../game/support';
import { checkZoneAction, describeZoneAction, performZoneAction } from '../../game/zoneActions';
import type { FactionId, GameState, Resources, TensionLevel } from '../../types/game';

/** What an order would do, worked out by trying it on a copy. Pure: the match and its dice stay as they are. */

export interface OutlookChip {
  text: string;
  good: boolean;
}

export interface RelationShift {
  faction: FactionId;
  /** Points of tension added. Null when only the new level is known. */
  amount: number | null;
  /** The new level, when it changes. */
  level: TensionLevel | null;
  worse: boolean;
}

export interface OrderOutlook {
  ok: boolean;
  reason?: string;
  cost: ActionCost;
  /** What the numbers do not say. */
  text: string;
  chips: OutlookChip[];
  relations: RelationShift[];
  /** Set when dice decide. A risk is something the player does not want. */
  chance: { percent: number; risk: boolean } | null;
}

type ZoneCommand = Extract<GameCommand, { type: 'zone_action' }>;
type PolicyCommand = Extract<GameCommand, { type: 'policy' }>;
type SupportCommand = Extract<GameCommand, { type: 'campaign' | 'answer_campaign' }>;

/** The match after the order, or null when dice decide: their result must not show before the player commits. */
const tryOut = (game: GameState, command: ZoneCommand | PolicyCommand | SupportCommand): GameState | null => {
  const copy = structuredClone({ ...game, log: [], turnHistory: [], eventQueue: [] });
  const me = game.playerFaction;
  if (command.type === 'zone_action') performZoneAction(copy, me, command.actionId, command.zoneId);
  else if (command.type === 'campaign') runCampaign(copy, me, command.zoneId);
  else if (command.type === 'answer_campaign') answerCampaigns(copy, me, command.zoneId);
  else performPolicy(copy, me, command.actionId, command.target, command.zoneId);
  return copy.rng?.cursor === game.rng?.cursor ? copy : null;
};

const RESOURCES = Object.keys(RESOURCE_LABELS) as (keyof Resources)[];

const resourceChips = (before: GameState, after: GameState, cost: ActionCost): OutlookChip[] => {
  const me = before.playerFaction;
  const paid = costDelta(cost);
  const chips: OutlookChip[] = [];
  (Object.keys(before.factions) as FactionId[])
    .sort((a, b) => Number(b === me) - Number(a === me))
    .forEach(id => {
      const changes = RESOURCES.map(key => {
        const raw = after.factions[id].resources[key] - before.factions[id].resources[key] - (id === me ? paid[key] ?? 0 : 0);
        return { change: Math.round(raw * 10) / 10, name: RESOURCE_LABELS[key] };
      }).filter(({ change }) => change !== 0);
      if (id === me) changes.forEach(({ change, name }) => chips.push({ text: `${signed(change)} ${name}`, good: change > 0 }));
      else if (changes.length > 0) {
        chips.push({
          text: `${before.factions[id].shortName} ${changes.map(({ change, name }) => `${signed(change)} ${name}`).join(', ')}`,
          good: changes.every(({ change }) => change < 0),
        });
      }
    });
  return chips;
};

const garrisonChips = (before: GameState, after: GameState, zoneId?: string): OutlookChip[] => {
  const me = before.playerFaction;
  const at = (state: GameState): number => (zoneId && state.zones[zoneId]?.militaryPresence[me]) || 0;
  const change = Math.round(at(after) - at(before));
  return change ? [{ text: `${signed(change)} garrison`, good: change > 0 }] : [];
};

const relationShifts = (before: GameState, after: GameState): RelationShift[] => {
  const me = before.playerFaction;
  return (Object.keys(before.factions) as FactionId[]).flatMap(faction => {
    const was = relationOf(before, me, faction);
    const is = relationOf(after, me, faction);
    if (!was || !is) return [];
    const steps = TENSION_ORDER.indexOf(is.tensionLevel) - TENSION_ORDER.indexOf(was.tensionLevel);
    const points = tensionPercent(is.tensionLevel, is.tensionValue) - tensionPercent(was.tensionLevel, was.tensionValue);
    if (steps === 0 && points === 0) return [];
    return [{
      faction,
      amount: steps === 0 ? points : null,
      level: steps === 0 ? null : is.tensionLevel,
      worse: steps === 0 ? points > 0 : steps > 0,
    }];
  });
};

/** Where a stated change in tension leaves the player with each power. */
export const shiftsFrom = (game: GameState, changes: { faction: FactionId; amount: number }[]): RelationShift[] => {
  const copy: GameState = {
    ...game, relations: structuredClone(game.relations), eventQueue: [], rng: game.rng && { ...game.rng },
  };
  changes.forEach(({ faction, amount }) => updateTension(copy, game.playerFaction, faction, amount));
  const moved = relationShifts(game, copy);
  return changes.filter(c => c.amount !== 0).map(({ faction, amount }) => ({
    faction, amount: tensionStep(amount), worse: amount > 0, level: moved.find(m => m.faction === faction)?.level ?? null,
  }));
};

/** Drops the parts of a description that the chips already show with their real numbers. */
const withoutNumbers = (text: string): string => {
  const left = text
    .split(/[.,] /)
    .filter(part => !/tension/i.test(part) && !/(^|\s)[+-]\d/.test(part) && !/^\d+ \w+$/.test(part) && !/\bloses\b/.test(part));
  return left.map((part, i) => (i === 0 ? part[0].toUpperCase() + part.slice(1) : part)).join(', ');
};

const withoutTension = (text: string): string => text.split('. ').filter(part => !/tension/i.test(part)).join('. ');

export const zoneOutlook = (session: GameSession, command: ZoneCommand): OrderOutlook => {
  const { game } = session;
  const { ok, reason, cost } = previewCommand(session, command);
  const text = describeZoneAction(game, game.playerFaction, command.actionId, command.zoneId);
  const roll = /(\d+)% chance of (.*)/.exec(text);
  const base = { ok, reason, cost, chips: [], relations: [], chance: roll ? { percent: Number(roll[1]), risk: false } : null };
  // A toll booth with the season closed would take the order and pay nothing.
  const closed = command.actionId === 'toll' ? closedSeasonLine(game) : '';
  if (closed) return { ...base, ok: false, reason: reason ?? closed, text: '' };
  if (!ok || roll) return { ...base, text: roll ? roll[2][0].toUpperCase() + roll[2].slice(1) : text };
  const after = tryOut(game, command);
  if (!after) return { ...base, text };
  const chips = [...garrisonChips(game, after, command.zoneId), ...resourceChips(game, after, cost)];
  return {
    ...base, chips, relations: relationShifts(game, after),
    text: chips.length > 0 ? withoutNumbers(text) : withoutTension(text),
  };
};

/** Winning a zone over, or answering those who try. */
export const supportOutlook = (session: GameSession, command: SupportCommand): OrderOutlook => {
  const { game } = session;
  const { ok, reason, cost } = previewCommand(session, command);
  const describe = command.type === 'campaign' ? describeCampaign : describeAnswer;
  const after = ok ? tryOut(game, command) : null;
  return {
    ok, reason, cost, chips: [], chance: null,
    text: ok ? describe(game, game.playerFaction, command.zoneId) : '',
    relations: after ? relationShifts(game, after) : [],
  };
};

export const policyOutlook = (session: GameSession, command: PolicyCommand): OrderOutlook => {
  const { game } = session;
  const { ok, reason, cost } = previewCommand(session, command);
  const text = GAME_ACTIONS.find(a => a.id === command.actionId)?.description ?? '';
  const risk = /(\d+)% risk/.exec(text);
  const treaty = command.actionId === 'propose_treaty' && command.target
    ? treatyOdds(game, game.playerFaction, command.target).chance : null;
  const chance = treaty !== null ? { percent: treaty, risk: false } : risk ? { percent: Number(risk[1]), risk: true } : null;
  const after = ok && !chance ? tryOut(game, command) : null;
  return { ok, reason, cost, text, chips: [], relations: after ? relationShifts(game, after) : [], chance };
};

/** Why an action makes no sense here at all, however much the player could pay. Null when only means are missing. */
export const misfit = (game: GameState, actionId: ZoneActionId, zoneId: string): string | null => {
  const me = game.playerFaction;
  const faction = game.factions[me];
  const funded: GameState = {
    ...game,
    actionPoints: { ...game.actionPoints, [me]: 99 },
    usedThisTurn: [],
    factions: {
      ...game.factions,
      [me]: { ...faction, resources: { ...faction.resources, influencePoints: 9999, economicOutput: 9999, legitimacy: 100 } },
    },
  };
  const check = checkZoneAction(funded, me, actionId, zoneId);
  return check.ok ? null : check.reason ?? 'Not possible here.';
};
