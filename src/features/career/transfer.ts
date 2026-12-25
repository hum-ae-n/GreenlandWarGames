// The career as a file, and back. Everything that comes in is checked and nothing is trusted.
import type { MatchRecord } from '../recap/record';
import { cleanProfile } from './profile';
import type { Profile } from './profile';

const APP = 'arctic-dominion';
/** Far more than a full career needs. */
export const MAX_FILE_BYTES = 2_000_000;

export const exportCareer = (profile: Profile): string =>
  JSON.stringify({ app: APP, kind: 'career', profile: { ...profile, news: {} } }, null, 1);

export type Imported =
  | { ok: true; profile: Profile; /** Matches left out because their replay is damaged. */ dropped: number }
  | { ok: false; message: string };

export const importCareer = (text: string, isRecord: (value: unknown) => value is MatchRecord): Imported => {
  const no = (message: string): Imported => ({ ok: false, message });
  if (text.length > MAX_FILE_BYTES) return no('That file is too large to be a career file.');
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return no('That file is not a career file: it cannot be read.');
  }
  const file = data as { app?: unknown; kind?: unknown; profile?: unknown } | null;
  if (!file || typeof file !== 'object' || file.app !== APP || file.kind !== 'career') {
    return no('That file is not an Arctic Dominion career file.');
  }
  // Replays are checked on their own: a damaged one is left out and the rest is kept.
  const raw = file.profile as { recent?: unknown } | null;
  const recent = raw && typeof raw === 'object' && Array.isArray(raw.recent) ? (raw.recent as unknown[]) : null;
  if (!recent) return no('That career file is damaged: its list of matches is missing.');
  const wrong = new Set<string>();
  const profile = cleanProfile({ ...raw, recent: [], news: {} }, field => wrong.add(field));
  if (wrong.has('v')) return no('That career file is from a different version of the game.');
  if (wrong.size > 0) return no(`That career file is damaged (${[...wrong].join(', ')}). Nothing was changed.`);
  const good = recent.filter((entry): entry is MatchRecord => {
    try {
      return isRecord(entry);
    } catch {
      return false;
    }
  });
  profile.recent = good.slice(0, 5);
  return { ok: true, profile, dropped: recent.length - good.length };
};
