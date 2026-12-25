import type { UnitType } from '../../game/military';
import { makeCanvas, mix } from './util';

/**
 * Pixel sprites drawn from text grids.
 * # outline, c faction colour, l light, d dark, w white, g grey, k dark grey, y yellow, r red, b blue, o brown, n green.
 */
const GRIDS = {
  surface_fleet: [
    '........#.........',
    '........#.........',
    '.......###........',
    '......#gg#........',
    '......#gw##.......',
    '....##gggg#.......',
    '.##.#ggwgg###.....',
    '.#gg#ggggggg#.###.',
    '#####ccccccc#####.',
    '#lcccccccccccccc#.',
    '.#dddddddddddd##..',
    '..############....',
  ],
  submarine: [
    '..........#.......',
    '.........##.......',
    '.........#........',
    '........####......',
    '.......#lccc#.....',
    '.#.....#lccc#.....',
    '.##.###########...',
    '.#c#lllllllllll##.',
    '.#ccccccccccccwc#.',
    '.##ddddddddddd##..',
    '.#.############...',
  ],
  aircraft: [
    '.##...............',
    '.#c#....####......',
    '.#cc#..#lcc#......',
    '.#lcc##lcc#.......',
    '.#lllllllllll###..',
    '#gccccccccccwbbg#.',
    '.#dddddddddddd##..',
    '.##..#cdd#..##....',
    '......#cdd#.......',
    '.......####.......',
  ],
  ground_forces: [
    '......######......',
    '.....#lllllc#.....',
    '.....#cccccc######',
    '....#ccccccc#ggg#.',
    '..##############..',
    '.#llllllllllllll#.',
    '#cccccccccccccccc#',
    '#dkdddkdddkdddkdd#',
    '.#kgkkkgkkkgkkkg#.',
    '..##############..',
  ],
  icebreaker_combat: [
    '.......##.........',
    '......#rr#........',
    '......####........',
    '....########......',
    '....#wbbwbb#......',
    '....#wwwwww#......',
    '..#########w##....',
    '.#gggggggggggg###.',
    '.#lllllllllllllc#.',
    '.#ccccccccccccc#..',
    '..#dddddddddd##...',
    '...##########.....',
  ],
  missile_battery: [
    '............###...',
    '...........#rr#...',
    '.........##wr#....',
    '........#www#.....',
    '......##ww##......',
    '.....#www#........',
    '....#ggk#.........',
    '..###gg######.....',
    '.#lllllllllll#....',
    '.#ccccccccccd#....',
    '##kg#kg##kg#kg#...',
    '..##.##..##.##....',
  ],
  cargo: [
    '..........##.',
    '..r.y.n.r.ww.',
    '.rryynnbb#wb.',
    '.rryynnbb#ww.',
    '#############',
    '.#oooooooooo#',
    '..##########.',
  ],
  oil: ['....#....', '...#k#...', '..#kkk#..', '.#kkkkk#.', '#kkkkkkk#', '#kwkkkkk#', '#kkwkkkk#', '.#kkkkk#.', '..#####..'],
  gas: ['....#....', '...#r#...', '..#rr#.#.', '.#rrrr#r#', '.#ryyrrr#', '#rryyyrr#', '#ryywyyr#', '.#yywyy#.', '..#####..'],
  minerals: ['.........', '..#####..', '.#wbbbn#.', '#wbbbbbn#', '#bbbbbbn#', '.#bbbbn#.', '..#bbn#..', '...#n#...', '....#....'],
  fish: ['.........', '...###...', '.##bbb#.#', '#wbbbbb##', '#kbbbbbb#', '#bbbbbb##', '.##bbb#.#', '...###...', '.........'],
  shipping: ['...###...', '...#w#...', '.#######.', '.#wwwww#.', '...#w#...', '##.#w#.##', '#w##w##w#', '.#wwwww#.', '..#####..'],
  choke: ['#########', '#yyy.yyy#', '.#yy.yy#.', '..#y.y#..', '..#y.y#..', '..#y.y#..', '.#yy.yy#.', '#yyy.yyy#', '#########'],
  shield: ['.#######.', '#ccclccc#', '#ccclccc#', '#lllllll#', '#ccclccc#', '#ccclccc#', '.#cclcc#.', '..#clc#..', '...###...'],
  flag: [
    '.##..........',
    '#ww#######...',
    '#ggllllllc#..',
    '#gglcccccc##.',
    '#ggccccccccd#',
    '#ggcccccccdd#',
    '#ggccccccdd#.',
    '#ggddddd##...',
    '#gg#####.....',
    '#gg#.........',
    '#gg#.........',
    '#gg#.........',
    '#gg#.........',
    '.##..........',
  ],
  storm: [
    '....####......',
    '..##gggg###...',
    '.#gwwgggggg#..',
    '#gwwgggggggg#.',
    '#ggggggggkkgg#',
    '#kkgggkkkkkkk#',
    '.############.',
    '..w..#y#..w...',
    '....#yy##...w.',
    '.w..#yyy#.....',
    '.....##y#..w..',
    '..w...##......',
  ],
  strike: [
    '##.........##',
    '#w#.......#w#',
    '#gw#.....#wg#',
    '.#gw#...#wg#.',
    '..#gw#.#wg#..',
    '...#gw#wg#...',
    '....#gwg#....',
    '.##..#w#..##.',
    '.#r#wg#gw#r#.',
    '..#rg#.#gr#..',
    '..#r##.##r#..',
    '.#o##r.r##o#.',
    '#o#.......#o#',
    '.#.........#.',
  ],
  warning: [
    '......##......',
    '.....#yy#.....',
    '.....#yy#.....',
    '....#yyyy#....',
    '....#y##y#....',
    '...#yy##yy#...',
    '...#yy##yy#...',
    '..#yyy##yyy#..',
    '..#yyyyyyyy#..',
    '.#yyyy##yyyy#.',
    '.#yyyyyyyyyy#.',
    '..##########..',
  ],
  flake: ['...#.#...', '....w....', '#.#.w.#.#', '.##www##.', 'wwwwwwwww', '.##www##.', '#.#.w.#.#', '....w....', '...#.#...'],
  // Small signs for what a rival is up to
  coin: ['..#####..', '.#yyyyy#.', '#yyywwyy#', '#yywyyyy#', '#yywyyyy#', '#yyywwyy#', '#yyyyyyy#', '.#yyyyy#.', '..#####..'],
  hammer: ['.#######.', '#ggggggg#', '#gwwgggg#', '.###o###.', '...#o#...', '...#o#...', '...#o#...', '...#o#...', '...###...'],
  talk: ['.#######.', '#wwwwwww#', '#wwwwwww#', '#w#w#w#w#', '#wwwwwww#', '#wwwwwww#', '.#ww####.', '.#w#.....', '..#......'],
  squeeze: ['##.....##', '#r#...#r#', '#rr#.#rr#', '#rrr#rrr#', '#rrr#rrr#', '#rrr#rrr#', '#rr#.#rr#', '#r#...#r#', '##.....##'],
  crane: ['.#######.', '#yyyyyyy#', '.#y###y#.', '.#y#.#k#.', '.#y#.#k#.', '.#y#..#..', '.#y#.....', '#yyy#....', '#####....'],
  cup: ['.#######.', '##yyyyy##', '#y#ywy#y#', '#y#ywy#y#', '.##yyy##.', '..#yyy#..', '...#y#...', '..#yyy#..', '..#####..'],
  ballot: ['...#####.', '...#www#.', '...#wrw#.', '#########', '#lllllll#', '#ccccccc#', '#ccwwwcc#', '#ddddddd#', '#########'],
  hold: ['.........', '.###.###.', '.#w#.#w#.', '.#w#.#w#.', '.#w#.#w#.', '.#w#.#w#.', '.#w#.#w#.', '.###.###.', '.........'],
  floe1: ['...www.....', '.wwwwwww...', 'bwwwwwwwww.', '.bbwwwbbbb.'],
  floe2: ['.www...', 'wwwwwb.', '.bbbbb.'],
  floe3: ['.ww.', 'wwww', 'bbb.'],
} satisfies Record<string, string[]>;

export type SpriteName = keyof typeof GRIDS;
export type ResourceKey = 'oil' | 'gas' | 'minerals' | 'fish' | 'shipping';

const FIXED: Record<string, string> = {
  '#': '#07111f', w: '#f2f8fc', g: '#a9b8c6', k: '#2c3a4a', y: '#ffd24a', r: '#ff6a4d', b: '#6cc3e8', o: '#8a5a34', n: '#58b7a0',
};

const cache = new Map<string, HTMLCanvasElement>();

/** A sprite in a faction colour, one canvas pixel per grid cell. */
export const sprite = (name: SpriteName, color = '#8fb2cc'): HTMLCanvasElement => {
  const id = `${name}|${color}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const grid: string[] = GRIDS[name];
  const w = Math.max(...grid.map(r => r.length));
  const canvas = makeCanvas(w, grid.length);
  const ctx = canvas.getContext('2d')!;
  const tint: Record<string, string> = { c: color, l: mix(color, '#ffffff', 0.45), d: mix(color, '#0a1424', 0.4) };
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const fill = tint[row[x]] ?? FIXED[row[x]];
      if (!fill) continue;
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, 1, 1);
    }
  });
  cache.set(id, canvas);
  return canvas;
};

export const isUnitType = (t: string): t is UnitType =>
  t === 'surface_fleet' || t === 'submarine' || t === 'aircraft' || t === 'ground_forces'
  || t === 'icebreaker_combat' || t === 'missile_battery';

/** Draws a sprite centred on x, y with the given width. */
export const drawSprite = (
  ctx: CanvasRenderingContext2D, name: SpriteName, color: string | undefined,
  x: number, y: number, width: number, flip = false,
): void => {
  const s = sprite(name, color);
  const h = (width * s.height) / s.width;
  ctx.imageSmoothingEnabled = false;
  if (flip) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(-1, 1);
    ctx.drawImage(s, -width / 2, -h / 2, width, h);
    ctx.restore();
  } else ctx.drawImage(s, x - width / 2, y - h / 2, width, h);
};

/** Icon as a data address for HTML images in the legend. */
export const spriteUrl = (name: SpriteName, color?: string): string => sprite(name, color).toDataURL();
