/* eslint-disable @typescript-eslint/no-unused-vars -- a first version for others to build against; its owner fills it in and removes this line */
import type { FC } from 'react';
import type { GameSession } from '../../game/session';
import type { FactionId } from '../../types/game';
import type { FrameId, MatchRecord } from './record';

export type { Award, AwardId, FrameId, MatchRecord, RecordTurn } from './record';

/** Null until the match has an outcome. `playedAt` comes from the caller; the same session and time give the same record. */
export const buildRecord = (_session: GameSession, _playedAt: number): MatchRecord | null => null;

/** Who held each zone at the end of a recorded turn. */
export const ownersAt = (_record: MatchRecord, _index: number): Record<string, FactionId | null> => ({});

/** False for anything that is not a whole, sane record, e.g. from an imported profile. */
export const isRecord = (_value: unknown): _value is MatchRecord => false;

/** The 20-40 second film of the match. Calls onDone once, at the end or when skipped. */
export const Recap: FC<{ record: MatchRecord; onDone(): void }> = () => null;

/** The map turn by turn: play, pause, scrub, save as video where possible. */
export const Replay: FC<{ record: MatchRecord }> = () => null;

/** The share picture with its buttons. */
export const ShareCard: FC<{ record: MatchRecord; frame?: FrameId }> = () => null;
