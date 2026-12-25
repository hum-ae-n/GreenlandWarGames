import type { Season } from '../../types/game';
import type { MapStyleId } from './styles';
import type { Rgb } from './util';

/**
 * How the board is painted. Terrain, zones, ice, water and sky read their colours from here, and nothing else decides them.
 * Marks, plates, units and the colours of the powers are the same in every look, so that nobody has to learn the map twice.
 */

/** One pixel of the terrain, for a look that paints its own. */
export interface TerrainCell {
  x: number;
  y: number;
  /** 0 sea, 1 mainland, 2 bare high island, 3 ice cap. */
  kind: number;
  /** Pixels to the nearest coast. */
  coast: number;
  /** Height of the land, and of the pixel to the upper left. */
  elev: number;
  up: number;
  /** Under pack ice, on which plate, and whether that is a crack. */
  pack: boolean;
  plate: number;
  /** Distance from the middle, 1 at the rim. */
  r: number;
  /** Ordered dither, 0-1. */
  dith: number;
}

export interface Lettering {
  text: string;
  x: number;
  y: number;
  size: number;
  angle?: number;
}

export interface Look {
  id: MapStyleId;
  /** Beyond the edge of the world. */
  deep: string;
  /** The terrain is scaled up softly instead of in blocks. */
  smooth: boolean;
  /** Paints one pixel of terrain. Without it the terrain is the usual satellite-green picture. */
  cell?: (c: TerrainCell, season: Season) => Rgb;
  /** Circles and meridians. */
  grid: string;
  places: { style: string; font: string; fill: string; edge: string; extra: readonly Lettering[]; draw?: (ctx: CanvasRenderingContext2D, px: number) => void };
  free: { wash: string; crack: string; line: string };
  /** `wash` lies under the owner's colour, `tint` is how strong that colour is: a rival's, and the player's. */
  owned: { wash: string; tint: [number, number]; edge: string; shine: string; emblem: string };
  /** `room`: the share of the usual width a name may take, for letters that are wide. */
  names: { font: string; owned: string; free: string; halo: string; room?: number };
  storm: { wash: string; line: string };
  ice: { plates: readonly string[]; crack: string; lit: string; shade: string; lead: string; rim: string; rimEdge: string };
  route: { bed: string; line: string };
  /** `towns`: when the lights of the settlements are on. */
  water: { glint: Record<Season, string>; floes: boolean; snow: boolean; towns: 'winter' | 'always' | 'never' };
  /** Aurora or low sun by the season, always the aurora, or a picture of its own: a small one that is scaled up. `t` is in seconds. */
  sky: 'season' | 'aurora' | ((ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void);
  /** What lies on the glass over the whole map: darker corners, and lines so many pixels apart. */
  glass: { corner: string; lines?: { every: number; color: string } };
  /** The glass as a style sheet has it. The usual look has it in LivingMap.css. */
  css?: string;
}

const SANS = "system-ui, 'Segoe UI', Roboto, sans-serif";

export const USUAL: Look = {
  id: 'usual',
  deep: '#060d18',
  smooth: false,
  grid: 'rgba(190,225,245,0.10)',
  places: { style: '700', font: "Georgia, 'Times New Roman', serif", fill: 'rgba(236,244,250,0.92)', edge: 'rgba(4,12,22,0.8)', extra: [] },
  free: { wash: 'rgba(8,24,42,0.34)', crack: 'rgba(214,240,252,0.26)', line: 'rgba(206,232,246,0.55)' },
  owned: { wash: 'rgba(6,16,30,0.46)', tint: [0.34, 0.42], edge: 'rgba(4,10,20,0.75)', shine: 'rgba(255,255,255,0.85)', emblem: '#ffffff' },
  names: { font: SANS, owned: '#ffffff', free: '#e3f3fb', halo: 'rgba(3,9,18,0.86)' },
  storm: { wash: 'rgba(196,224,240,0.16)', line: 'rgba(226,244,252,0.34)' },
  ice: {
    plates: ['#b9d9e8', '#cbe6f1', '#dcf1f8', '#a9cddf'], crack: '#3d7494', lit: '#ffffff', shade: '#82aec6', lead: '#0f3a58',
    rim: 'rgba(244,252,255,0.95)', rimEdge: 'rgba(20,62,90,0.55)',
  },
  route: { bed: 'rgba(6,26,44,0.34)', line: 'rgba(150,236,232,0.5)' },
  water: { glint: { summer: '#d6f3f6', winter: '#7fb0cf' }, floes: true, snow: true, towns: 'winter' },
  sky: 'season',
  glass: { corner: 'rgba(3,8,16,0.5)' },
};

/** The other looks come late, because most matches never need them. A look that is locked or cannot be fetched is the usual one. */
export const loadLook = async (id: MapStyleId): Promise<Look> => {
  if (id === 'usual') return USUAL;
  try {
    const more = await import('./looksMore');
    return more.openLook(id);
  } catch {
    return USUAL;
  }
};
