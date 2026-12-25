import type { Season } from '../../types/game';
import { readProfile } from '../career/profile';
import { TOWNS } from './land';
import { USUAL } from './looks';
import type { Look, TerrainCell } from './looks';
import { mapStyleOpen } from './styles';
import type { MapStyleId } from './styles';
import { CELL } from './terrain';
import { WORLD_X, WORLD_Y } from './geometry';
import { TAU, clamp, hash, lerp, rgb } from './util';
import type { Rgb } from './util';

/** The looks that are opened by playing. */

const blend = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const shade = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** The pixel lies on a line that is one pixel wide at this distance from the coast. */
const near = (coast: number, at: number): boolean => Math.abs(coast - at) < 0.52;

// ------------------------------------------------------------- sea chart

const PAPER = rgb('#efe3c2');
const SHOAL = rgb('#b9d3cb');
const SHELF = rgb('#d6dcc4');
const INK = rgb('#2f3b46');
const DEPTH = rgb('#8fa9a4');
const LAND = rgb('#dcc089');
const HILL = rgb('#a98a55');
const SNOW = rgb('#f7f2e2');
const FLOE = rgb('#f4f4ea');
const FLOE_LINE = rgb('#a5b9b8');

/** Paper with a little grain, so that nothing on it is one flat colour. */
const paper = (c: Rgb, { x, y, r }: TerrainCell): Rgb =>
  shade(c, (1 - (hash(x, y) - 0.5) * 0.045 - (hash(x >> 4, y >> 3) - 0.5) * 0.025) * clamp(1.05 - r * 0.2, 0.76, 1));

const chartCell = (c: TerrainCell, season: Season): Rgb => {
  const { kind, coast, elev, up, pack, plate, x, y } = c;
  if (kind === 0) {
    if (coast < 1) return INK;
    if (pack) {
      if (plate === 0) return paper(FLOE_LINE, c);
      // Stippled, as a draughtsman does who is paid by the hour.
      return paper((x + y * 3) % 7 === 0 && y % 2 === 0 ? blend(FLOE, FLOE_LINE, 0.55) : FLOE, c);
    }
    if (near(coast, 5) || near(coast, 13) || near(coast, 25)) return paper(DEPTH, c);
    return paper(coast < 5 ? SHOAL : coast < 13 ? blend(SHOAL, SHELF, 0.6) : coast < 25 ? SHELF : PAPER, c);
  }
  if (coast < 1) return blend(INK, LAND, 0.25);
  const white = kind === 3 ? elev > 0.3 : kind === 2 ? elev > 0.55 : elev > (season === 'winter' ? 0.52 : 0.78);
  // Hachures: short strokes on the slopes that face away from the light.
  const steep = up - elev;
  if (steep > 0.035 && (x + y) % 3 === 0) return paper(blend(white ? SNOW : LAND, HILL, white ? 0.5 : 0.85), c);
  if (Math.floor(elev * 6) !== Math.floor(up * 6)) return paper(blend(white ? SNOW : LAND, HILL, 0.42), c);
  return paper(white ? SNOW : season === 'winter' ? blend(LAND, SNOW, 0.35) : LAND, c);
};

/** A compass rose, for a pole from which every direction is south. */
const rose = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, px: number): void => {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(47,59,70,0.8)';
  ctx.lineWidth = Math.max(1.6, px);
  [1, 0.9, 0.36].forEach(k => {
    ctx.beginPath();
    ctx.arc(0, 0, size * k, 0, TAU);
    ctx.stroke();
  });
  for (let i = 0; i < 16; i++) {
    const long = i % 4 === 0 ? 1.22 : i % 2 === 0 ? 0.84 : 0.56;
    ctx.save();
    ctx.rotate((i * TAU) / 16);
    const wide = size * (i % 2 ? 0.05 : 0.13);
    [-1, 1].forEach(side => {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(side * wide, -size * 0.24);
      ctx.lineTo(0, -size * long);
      ctx.closePath();
      ctx.fillStyle = side < 0 ? '#2f3b46' : i % 4 === 0 ? '#b4472f' : '#efe3c2';
      ctx.fill();
    });
    ctx.restore();
  }
  ctx.font = `700 ${size * 0.34}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#2f3b46';
  ['S', 'S', 'S', 'S'].forEach((letter, i) => ctx.fillText(letter, Math.sin((i * TAU) / 4) * size * 1.42, -Math.cos((i * TAU) / 4) * size * 1.42));
  ctx.restore();
};

/** Three humps and a head: every honest chart has one. */
const serpent = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number, px: number): void => {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(47,59,70,0.85)';
  ctx.lineWidth = Math.max(2.2, 1.2 * px);
  ctx.lineCap = 'round';
  ctx.beginPath();
  [-1, 0, 1].forEach(i => {
    ctx.moveTo(i * s * 0.62 - s * 0.24, 0);
    ctx.arc(i * s * 0.62, 0, s * 0.24, Math.PI, 0);
  });
  ctx.moveTo(s * 1.12, 0);
  ctx.quadraticCurveTo(s * 1.2, -s * 0.62, s * 1.46, -s * 0.56);
  ctx.lineTo(s * 1.72, -s * 0.42);
  ctx.lineTo(s * 1.42, -s * 0.36);
  ctx.moveTo(-s * 1.05, 0);
  ctx.lineTo(-s * 1.26, -s * 0.3);
  ctx.lineTo(-s * 1.32, -s * 0.06);
  ctx.stroke();
  ctx.fillStyle = '#b4472f';
  ctx.fillRect(s * 1.44, -s * 0.52, s * 0.07, s * 0.07);
  ctx.restore();
};

/** Paper has no weather. */
const noSky: Look['sky'] = (ctx, w, h) => ctx.clearRect(0, 0, w, h);

const CHART: Look = {
  ...USUAL,
  id: 'chart',
  deep: '#a99a78',
  smooth: true,
  cell: chartCell,
  grid: 'rgba(47,59,70,0.3)',
  places: {
    style: 'italic 700', font: "Georgia, 'Times New Roman', serif", fill: '#3a3a35', edge: 'rgba(240,229,198,0.85)',
    extra: [
      { text: 'Here be submarines', x: 340, y: -436, size: 11 },
      { text: 'All directions: south', x: -528, y: 252, size: 11 },
      { text: 'Unsurveyed. Claimed twice', x: 560, y: 830, size: 17 },
    ],
    draw: (ctx, px) => {
      rose(ctx, -526, 330, 40, px);
      serpent(ctx, 334, -458, 20, px);
    },
  },
  free: { wash: 'rgba(250,244,226,0.42)', crack: 'rgba(60,84,96,0.4)', line: 'rgba(47,59,70,0.75)' },
  owned: { wash: 'rgba(70,58,44,0.3)', tint: [0.56, 0.68], edge: 'rgba(38,32,28,0.88)', shine: 'rgba(255,252,240,0.95)', emblem: '#fff8e4' },
  names: { font: "Georgia, 'Times New Roman', serif", owned: '#1d1a18', free: '#26313a', halo: 'rgba(250,243,223,0.92)' },
  storm: { wash: 'rgba(90,104,116,0.2)', line: 'rgba(62,78,92,0.42)' },
  ice: {
    plates: ['#f3f1e6', '#eceee6', '#fbf8ee', '#e3e8e2'], crack: '#5d7680', lit: '#ffffff', shade: '#b4c3c2', lead: '#8fb9b6',
    rim: 'rgba(255,253,244,0.98)', rimEdge: 'rgba(47,59,70,0.8)',
  },
  route: { bed: 'rgba(250,243,223,0.5)', line: 'rgba(176,60,40,0.6)' },
  water: { glint: { summer: '#7fa09c', winter: '#8d9a98' }, floes: false, snow: false, towns: 'never' },
  sky: noSky,
  glass: { corner: 'rgba(74,48,20,0.42)' },
};

// ------------------------------------------------------------- night pass

const ABYSS = rgb('#02060f');
const DARK_SEA = rgb('#071526');
const SHORE = rgb('#12314b');
const GROUND = rgb('#0b1118');
const RIDGE = rgb('#23303f');
const MOON_SNOW = rgb('#51677f');
const MOON_ICE = rgb('#33506d');
const ICE_CRACK = rgb('#0c2034');
const LAMP = rgb('#ffd98a');
const GLOW = rgb('#a8642a');

let lamps: Float32Array | null = null;
const LAMP_STEP = 16;
const LAMP_W = Math.ceil((WORLD_X * 2) / LAMP_STEP);

/** How much light there is around each town, on a coarse grid. */
const lampAt = (x: number, y: number): number => {
  if (!lamps) {
    const h = Math.ceil((WORLD_Y * 2) / LAMP_STEP);
    lamps = new Float32Array(LAMP_W * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < LAMP_W; i++) {
      const wx = i * LAMP_STEP - WORLD_X;
      const wy = j * LAMP_STEP - WORLD_Y;
      let sum = 0;
      TOWNS.forEach(([tx, ty], n) => {
        const wide = 26 + hash(n, 77) * 46;
        sum += Math.exp(-((tx - wx) ** 2 + (ty - wy) ** 2) / (wide * wide));
      });
      // The south never sleeps.
      lamps[j * LAMP_W + i] = Math.min(1, sum + clamp((Math.hypot(wx, wy) - 820) / 1500, 0, 0.42));
    }
  }
  return lamps[Math.floor((y * CELL) / LAMP_STEP) * LAMP_W + Math.floor((x * CELL) / LAMP_STEP)];
};

const nightCell = (c: TerrainCell): Rgb => {
  const { kind, coast, elev, up, pack, plate, r, x, y, dith } = c;
  const light = clamp(1.25 - r * 0.7, 0.5, 1.15);
  if (kind === 0) {
    if (pack) return shade(plate === 0 ? ICE_CRACK : blend(MOON_ICE, MOON_SNOW, (plate - 1) * 0.28 + dith * 0.12), light);
    if (coast < 1) return shade(SHORE, light);
    return shade(blend(DARK_SEA, ABYSS, clamp(coast / 34 + dith * 0.12, 0, 1)), light);
  }
  const lamp = lampAt(x, y);
  const spark = hash(x * 3 + 1, y * 7 + 5);
  // Lights stand in strings along the coast and thin out inland.
  if (lamp > 0.12 && spark > 1 - lamp * (coast < 9 ? 0.34 : 0.13)) return blend(GLOW, LAMP, clamp(lamp + spark - 0.6, 0, 1));
  const white = kind === 3 ? elev > 0.28 : elev > 0.58;
  const slope = clamp(0.5 + (elev - up) * 5, 0, 1);
  const base = white ? blend(shade(MOON_SNOW, 0.55), MOON_SNOW, slope) : blend(GROUND, RIDGE, clamp(elev * 0.7 + slope * 0.35, 0, 1));
  return blend(shade(base, light), GLOW, lamp * 0.3);
};

const NIGHT: Look = {
  ...USUAL,
  id: 'night',
  deep: '#01030a',
  cell: nightCell,
  grid: 'rgba(130,170,220,0.09)',
  places: { style: '700', font: USUAL.names.font, fill: 'rgba(190,210,232,0.62)', edge: 'rgba(1,4,10,0.85)', extra: [{ text: 'CAMERA 4, DENIES EVERYTHING', x: 0, y: 880, size: 13 }] },
  free: { wash: 'rgba(2,7,16,0.4)', crack: 'rgba(150,190,226,0.18)', line: 'rgba(150,186,220,0.5)' },
  owned: { wash: 'rgba(1,4,12,0.55)', tint: [0.28, 0.38], edge: 'rgba(0,2,8,0.85)', shine: 'rgba(255,255,255,0.9)', emblem: '#ffffff' },
  ice: {
    plates: ['#4d6c8a', '#5b7b99', '#6b8caa', '#44627f'], crack: '#0d2236', lit: '#b9d4ee', shade: '#31506d', lead: '#020a16',
    rim: 'rgba(214,234,255,0.9)', rimEdge: 'rgba(2,10,24,0.8)',
  },
  route: { bed: 'rgba(0,4,10,0.45)', line: 'rgba(255,206,120,0.42)' },
  water: { glint: { summer: '#5d86ae', winter: '#5d86ae' }, floes: true, snow: false, towns: 'always' },
  sky: 'aurora',
  glass: { corner: 'rgba(0,1,6,0.78)' },
};

// -------------------------------------------------------------- war room

const TUBE = rgb('#020a06');
const TUBE_LIT = rgb('#04150c');
const PHOSPHOR = rgb('#3bd880');
const DIM = rgb('#0f3d25');
const FAINT = rgb('#0a2417');

const warCell = (c: TerrainCell): Rgb => {
  const { kind, coast, elev, up, pack, plate, x, y, r } = c;
  const fade = clamp(1.2 - r * 0.55, 0.45, 1);
  const even = y % 2 === 0;
  if (kind === 0) {
    if (coast < 1) return shade(PHOSPHOR, 0.78 * fade);
    // Ice is a screen of dots: the machine has one colour and is proud of it.
    if (pack) return shade(plate === 0 ? TUBE : x % 3 === 0 && y % 3 === 0 ? blend(DIM, PHOSPHOR, 0.42) : FAINT, fade);
    if (near(coast, 4)) return shade(DIM, fade);
    return x % 13 === 0 && y % 13 === 0 ? shade(DIM, fade) : even ? TUBE : TUBE_LIT;
  }
  if (Math.floor(elev * 8) !== Math.floor(up * 8)) return shade(blend(DIM, PHOSPHOR, elev * 0.4), fade);
  return shade(even ? FAINT : blend(FAINT, DIM, 0.3 + (kind === 3 ? 0.3 : 0)), fade);
};

const MONO = "ui-monospace, 'Cascadia Mono', Consolas, Menlo, monospace";

/** The beam of a radar: once round in twelve seconds, with a tail that fades. */
const sweep: Look['sky'] = (ctx, w, h, t) => {
  ctx.clearRect(0, 0, w, h);
  const at = ((t / 12) % 1) * TAU;
  const steps = 26;
  for (let i = 0; i < steps; i++) {
    ctx.fillStyle = `rgba(110,255,170,${0.17 * (1 - i / steps) ** 2})`;
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2);
    // The slices overlap a little, or there would be seams between them.
    ctx.arc(w / 2, h / 2, w * 0.49, at - (i + 1) * 0.045 - 0.004, at - i * 0.045);
    ctx.fill();
  }
};

const WAR: Look = {
  ...USUAL,
  id: 'war',
  deep: '#010503',
  cell: warCell,
  grid: 'rgba(80,240,150,0.34)',
  places: {
    style: '700', font: MONO, fill: 'rgba(120,246,172,0.82)', edge: 'rgba(1,8,4,0.9)',
    extra: [
      { text: 'SECTOR 7: PENGUINS (UNCONFIRMED)', x: 470, y: 760, size: 13 },
      { text: 'BIG BOARD. DO NOT LEAN', x: -640, y: 560, size: 13 },
    ],
  },
  free: { wash: 'rgba(0,8,4,0.34)', crack: 'rgba(90,240,160,0.2)', line: 'rgba(120,246,172,0.62)' },
  owned: { wash: 'rgba(0,6,3,0.62)', tint: [0.27, 0.38], edge: 'rgba(0,5,2,0.9)', shine: 'rgba(255,255,255,0.95)', emblem: '#ffffff' },
  names: { font: MONO, owned: '#f4fff8', free: '#a5f7c6', halo: 'rgba(0,8,4,0.92)', room: 0.9 },
  storm: { wash: 'rgba(120,246,172,0.12)', line: 'rgba(160,255,200,0.34)' },
  ice: {
    plates: ['#1d6b44', '#24794e', '#2d8a5b', '#185b39'], crack: '#02110a', lit: '#8dffc0', shade: '#0e3f27', lead: '#010805',
    rim: 'rgba(190,255,218,0.95)', rimEdge: 'rgba(0,20,10,0.85)',
  },
  route: { bed: 'rgba(0,8,4,0.5)', line: 'rgba(120,246,172,0.5)' },
  water: { glint: { summer: '#1d6b44', winter: '#1d6b44' }, floes: false, snow: false, towns: 'never' },
  sky: sweep,
  glass: { corner: 'rgba(0,6,2,0.8)', lines: { every: 3, color: 'rgba(0,10,4,0.3)' } },
};

const glassCss = ({ glass: { corner, lines } }: Look): string => [
  ...(lines ? [`repeating-linear-gradient(0deg, ${lines.color} 0 1px, transparent 1px ${lines.every}px)`] : []),
  `radial-gradient(ellipse at center, transparent 58%, ${corner} 100%)`,
].join(', ');
const glazed = (look: Look): Look => ({ ...look, css: glassCss(look) });

export const MORE: Record<Exclude<MapStyleId, 'usual'>, Look> = { chart: glazed(CHART), night: glazed(NIGHT), war: glazed(WAR) };

/** The look, if this career has opened it. */
export const openLook = (id: MapStyleId, profile = readProfile()): Look =>
  (id !== 'usual' && mapStyleOpen(profile, id) ? MORE[id] : USUAL);
