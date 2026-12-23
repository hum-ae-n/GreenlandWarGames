/* eslint-disable @typescript-eslint/no-unused-vars -- a first version for others to build against; its owner fills it in and removes this line */
import type { FactionId, GameState } from '../types/game';
import type { CommandPreview } from './session';

/** One power winning over the people of a zone that another great power holds. */
export interface Campaign {
  zoneId: string;
  by: FactionId;
  /** The holder when it began. The campaign ends when the zone changes hands in any other way. */
  against: FactionId;
  /** 0-100. At 100 the zone votes when the turn ends. */
  support: number;
  startedTurn: number;
  lastTurn: number;
}

declare module '../types/game' {
  interface GameState {
    campaigns?: Campaign[];
    /** Zones each power has won by a vote. */
    votesWon?: Partial<Record<FactionId, number>>;
  }
}

export interface CampaignOption {
  zoneId: string;
  against: FactionId;
  /** Support now. */
  support: number;
  /** What one more order adds. */
  gain: number;
  /** Orders still needed, this one included. */
  orders: number;
  check: CommandPreview;
}

/** Every running campaign. All of them are public. */
export const openCampaigns = (state: GameState): Campaign[] => state.campaigns ?? [];

/** Campaigns aimed at this power's zones, most advanced first. */
export const campaignsAgainst = (state: GameState, faction: FactionId): Campaign[] =>
  openCampaigns(state).filter(c => c.against === faction).sort((a, b) => b.support - a.support);

/** Zones this power could campaign for now or once it can pay, best first. */
export const campaignOptions = (_state: GameState, _faction: FactionId): CampaignOption[] => [];

export const checkCampaign = (_state: GameState, _actor: FactionId, _zoneId: string): CommandPreview =>
  ({ ok: false, reason: 'Nobody can campaign here.', cost: { ap: 1 } });

/** Call checkCampaign first. The player and the rivals use the same one. */
export const runCampaign = (_state: GameState, _actor: FactionId, _zoneId: string): void => undefined;

/** The holder answers every campaign in one of its zones. */
export const checkAnswer = (_state: GameState, _actor: FactionId, _zoneId: string): CommandPreview =>
  ({ ok: false, reason: 'Nobody is campaigning here.', cost: { ap: 1 } });

export const answerCampaigns = (_state: GameState, _actor: FactionId, _zoneId: string): void => undefined;

/** Fades what was left alone and settles what has reached 100. Called by resolveTurn after rememberTurn. */
export const stepCampaigns = (_state: GameState): void => undefined;
