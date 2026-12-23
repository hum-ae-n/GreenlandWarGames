import type { FactionId } from '../types/game';
import type { LeaderId } from '../components/PixelArt';

export interface FactionVisual {
  /** Fill and border colour. Readable as text on the dark panels (at least 4.5:1). */
  color: string;
  /** Two-letter or three-letter code used where an emoji flag would not render on Windows. */
  code: string;
  leader: LeaderId | null;
}

export const FACTION_VISUALS: Record<FactionId, FactionVisual> = {
  usa: { color: '#5b9bff', code: 'US', leader: 'trump' },
  russia: { color: '#ff5f56', code: 'RU', leader: 'putin' },
  china: { color: '#ffc93c', code: 'CN', leader: 'xi' },
  eu: { color: '#b08cff', code: 'EU', leader: 'eu_president' },
  canada: { color: '#ff9f6b', code: 'CA', leader: 'carney' },
  denmark: { color: '#4fd08a', code: 'DK', leader: 'frederiksen' },
  norway: { color: '#3fd0d8', code: 'NO', leader: 'store' },
  nato: { color: '#9db4d6', code: 'NATO', leader: 'nato_chief' },
  indigenous: { color: '#e0a96d', code: 'IND', leader: 'indigenous_elder' },
};

export const UNCLAIMED_COLOR = '#5f7f9f';

export const factionColor = (id: FactionId | null | undefined): string =>
  id ? FACTION_VISUALS[id].color : UNCLAIMED_COLOR;
