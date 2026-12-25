import type { Vec } from './util';
import { hash } from './util';

/**
 * Stylised Arctic geography, drawn around the zone board rather than from a true projection:
 * the pole is in the middle, Greenland above it, Scandinavia to the right, Siberia below,
 * Alaska lower left and Canada to the left. "South" is always away from the centre.
 */

type Pt = [number, number];

interface LandShape {
  /** 'ice' keeps an ice cap, 'high' is bare arctic island, 'main' runs from tundra to forest. */
  kind: 'main' | 'ice' | 'high';
  pts: Pt[];
}

const SHAPES: LandShape[] = [
  // Eurasia: down Norway, across the Russian coast, then round the edge and up the Baltic
  {
    kind: 'main',
    pts: [
      [505, -610], [450, -575], [428, -480], [446, -395], [418, -305], [430, -215], [404, -135], [418, -70],
      [398, 0], [428, 42], [500, 66], [560, 120], [590, 200], [585, 270], [525, 305], [460, 330], [405, 362],
      [378, 415], [345, 452], [300, 452], [275, 505], [255, 450], [218, 412], [186, 372], [140, 368], [108, 412],
      [52, 446], [-8, 438], [-62, 452], [-108, 416], [-150, 372], [-205, 366], [-240, 398], [-218, 446],
      [-176, 474], [-190, 540], [-122, 565], [-66, 622], [-112, 700], [-134, 790], [-100, 838], [-56, 765],
      [-18, 676], [64, 690], [108, 770], [84, 900], [130, 1100], [90, 1500], [1600, 1500], [1600, -1500],
      [720, -1500], [660, -1050], [600, -860], [584, -752], [622, -738], [662, -820], [748, -770], [764, -640],
      [728, -520], [704, -400], [650, -262], [618, -282], [612, -400], [594, -520], [566, -650], [530, -660],
    ],
  },
  // North America: Labrador, Hudson Bay, the mainland coast, Alaska
  {
    kind: 'main',
    pts: [
      [-500, -1500], [-470, -1060], [-556, -830], [-640, -700], [-730, -650], [-870, -730], [-985, -640],
      [-965, -500], [-830, -430], [-712, -420], [-664, -330], [-672, -230], [-628, -130], [-642, -30],
      [-598, 70], [-604, 150], [-545, 196], [-462, 186], [-398, 146], [-325, 104], [-250, 112], [-206, 165],
      [-226, 224], [-268, 262], [-246, 300], [-282, 340], [-352, 330], [-376, 400], [-334, 440], [-366, 520],
      [-452, 560], [-430, 650], [-338, 736], [-300, 790], [-352, 780], [-440, 728], [-530, 690], [-650, 735],
      [-770, 910], [-830, 1500], [-1600, 1500], [-1600, -1500],
    ],
  },
  // Greenland
  {
    kind: 'ice',
    pts: [
      [-64, -186], [-112, -162], [-180, -176], [-228, -214], [-216, -270], [-238, -320], [-226, -390],
      [-244, -452], [-226, -524], [-206, -604], [-166, -682], [-132, -654], [-112, -572], [-76, -502],
      [-54, -432], [-70, -380], [-34, -320], [-50, -262], [-28, -220],
    ],
  },
  // Canadian archipelago
  { kind: 'high', pts: [[-262, -206], [-330, -182], [-384, -226], [-352, -290], [-292, -312], [-264, -270]] },
  { kind: 'high', pts: [[-398, -196], [-436, -186], [-446, -226], [-412, -244]] },
  { kind: 'high', pts: [[-372, -318], [-440, -300], [-464, -334], [-410, -362], [-366, -350]] },
  { kind: 'high', pts: [[-372, -402], [-438, -392], [-524, -424], [-552, -520], [-510, -606], [-452, -712], [-392, -700], [-402, -614], [-348, -520]] },
  { kind: 'high', pts: [[-470, -204], [-536, -226], [-598, -176], [-584, -104], [-520, -92], [-474, -130]] },
  { kind: 'high', pts: [[-508, -62], [-552, -58], [-566, -10], [-530, 22], [-500, -14]] },
  { kind: 'high', pts: [[-472, -262], [-530, -262], [-536, -304], [-488, -310]] },
  { kind: 'high', pts: [[-570, -300], [-620, -330], [-616, -390], [-570, -372]] },
  // Svalbard
  { kind: 'high', pts: [[112, -238], [148, -212], [176, -240], [186, -282], [152, -326], [128, -290]] },
  { kind: 'high', pts: [[182, -204], [214, -212], [212, -246], [188, -240]] },
  // Iceland
  { kind: 'main', pts: [[-44, -508], [-30, -530], [-46, -482], [-14, -462], [24, -452], [56, -474], [58, -514], [22, -544], [-16, -540]] },
  // Britain and Ireland
  { kind: 'main', pts: [[302, -590], [344, -580], [366, -624], [348, -684], [386, -744], [424, -850], [410, -900], [330, -890], [312, -790], [326, -706], [292, -650]] },
  { kind: 'main', pts: [[268, -712], [214, -716], [196, -790], [232, -838], [280, -790]] },
  // Novaya Zemlya
  { kind: 'high', pts: [[330, 78], [362, 66], [410, 98], [452, 150], [464, 196], [440, 200], [404, 152], [362, 112]] },
  // Severnaya Zemlya, New Siberian Islands, Wrangel, Franz Josef Land, Jan Mayen, Faroes, Shetland
  { kind: 'high', pts: [[214, 250], [234, 238], [238, 268], [220, 284]] },
  { kind: 'high', pts: [[240, 286], [256, 280], [256, 304], [242, 306]] },
  { kind: 'high', pts: [[62, 336], [88, 330], [96, 350], [70, 360]] },
  { kind: 'high', pts: [[34, 352], [52, 348], [52, 368], [38, 370]] },
  { kind: 'high', pts: [[-92, 326], [-62, 322], [-58, 344], [-88, 350]] },
  { kind: 'high', pts: [[208, 24], [228, 18], [232, 36], [212, 40]] },
  { kind: 'high', pts: [[238, 40], [254, 38], [254, 54], [240, 54]] },
  { kind: 'high', pts: [[74, -414], [86, -418], [84, -400], [72, -402]] },
  { kind: 'main', pts: [[196, -592], [210, -594], [208, -576], [196, -578]] },
  { kind: 'main', pts: [[282, -548], [294, -552], [292, -530], [280, -532]] },
  // Aleutians and Commander Islands
  { kind: 'main', pts: [[-282, 812], [-262, 806], [-258, 824], [-276, 830]] },
  { kind: 'main', pts: [[-240, 830], [-222, 828], [-220, 842], [-236, 846]] },
  { kind: 'main', pts: [[-196, 836], [-180, 830], [-176, 844], [-190, 850]] },
  // Southampton Island, Hudson Bay
  { kind: 'high', pts: [[-790, -500], [-836, -520], [-830, -566], [-784, -560]] },
];

/** Lakes and inland seas cut out of the land. */
const LAKES: Pt[][] = [
  [[545, 372], [600, 350], [640, 390], [604, 440], [560, 420]],
  [[-760, -90], [-820, -110], [-840, -50], [-790, -20]],
  [[-860, -230], [-930, -250], [-960, -210], [-880, -196]],
  [[806, -330], [840, -350], [856, -310], [820, -296]],
  [[300, 860], [320, 850], [420, 1010], [400, 1030]],
];

/** Big rivers, as [width, points]. */
const RIVERS: [number, Pt[]][] = [
  [9, [[280, 490], [330, 590], [420, 690], [540, 800], [700, 900]]],
  [9, [[205, 395], [240, 540], [250, 700], [330, 860]]],
  [9, [[82, 440], [110, 560], [60, 640], [150, 760], [260, 900]]],
  [8, [[-600, 100], [-690, 60], [-760, -10], [-800, -60], [-880, -210]]],
  [7, [[-376, 420], [-450, 440], [-540, 380], [-640, 420]]],
];

/** Rough coastline: splits every side with a repeatable sideways push. */
const roughen = (pts: Pt[], seed: number): Vec[] => {
  let cur: Vec[] = pts.map(([x, y]) => ({ x, y }));
  for (let pass = 0; pass < 5; pass++) {
    const next: Vec[] = [];
    cur.forEach((a, i) => {
      const b = cur[(i + 1) % cur.length];
      next.push(a);
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 9 || len > 500) return;
      const push = (hash(seed * 977 + i, pass * 31 + 7) - 0.5) * 0.34;
      next.push({ x: (a.x + b.x) / 2 - (b.y - a.y) * push, y: (a.y + b.y) / 2 + (b.x - a.x) * push });
    });
    cur = next;
  }
  return cur;
};

const tracePoly = (ctx: CanvasRenderingContext2D, pts: Vec[]): void => {
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
};

/** Paints the land as flat colours in world space: red = main, green = high islands, blue = ice cap. */
export const paintLandMask = (ctx: CanvasRenderingContext2D): void => {
  SHAPES.forEach((s, i) => {
    ctx.fillStyle = s.kind === 'main' ? '#f00' : s.kind === 'high' ? '#0f0' : '#00f';
    tracePoly(ctx, roughen(s.pts, i + 1));
    ctx.fill();
  });
  ctx.globalCompositeOperation = 'destination-out';
  LAKES.forEach((l, i) => {
    tracePoly(ctx, roughen(l, i + 90));
    ctx.fill();
  });
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  RIVERS.forEach(([w, pts]) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  });
  ctx.globalCompositeOperation = 'source-over';
};

/** Faint country names on the land around the board. */
export const PLACE_NAMES: { text: string; x: number; y: number; size: number; angle?: number }[] = [
  { text: 'CANADA', x: -800, y: 60, size: 46, angle: -1.45 },
  { text: 'ALASKA', x: -500, y: 460, size: 34, angle: 0.35 },
  { text: 'SIBERIA', x: 210, y: 610, size: 50 },
  { text: 'RUSSIA', x: 730, y: 300, size: 46, angle: 1.1 },
  { text: 'SCANDINAVIA', x: 512, y: -330, size: 24, angle: 1.5 },
  { text: 'ICELAND', x: 9, y: -500, size: 13 },
  { text: 'BAFFIN', x: -462, y: -530, size: 17, angle: 1.2 },
  { text: 'KAMCHATKA', x: -96, y: 752, size: 13, angle: 1.45 },
  { text: 'BRITAIN', x: 362, y: -800, size: 18, angle: 1.3 },
  { text: 'EUROPE', x: 860, y: -700, size: 44 },
];

/** Settlements whose lights show in winter. */
export const TOWNS: Pt[] = [
  [462, 372], [490, 350], [440, 20], [436, -190], [470, -430], [520, -560], [-20, -520], [-206, -540], [-120, -560],
  [-318, 122], [-360, 380], [-440, 520], [-560, 660], [300, 480], [196, 420], [60, 480], [-70, 470], [-196, 400],
  [-620, 120], [-690, -300], [560, 480], [640, 540], [700, 180], [640, -200], [720, -100], [620, 60], [330, 640],
  [160, 700], [-520, -560], [350, -640], [360, -780], [250, -780], [780, 420], [820, 40], [-760, -340], [148, -262],
];

/** Shipping lanes in world space with the zones that must be passable for them to be open. `route` is an id of SEA_ROUTES in game/ice.ts. */
export const ROUTES: { route?: string; zones: string[]; pts: Pt[] }[] = [
  { route: 'nsr', zones: ['nsr_west', 'laptev', 'east_siberian', 'chukchi_ru', 'nsr_east'], pts: [[350, 285], [300, 398], [225, 345], [160, 330], [100, 385], [0, 412], [-58, 318], [-88, 200], [-150, 142], [-212, 192], [-250, 300], [-284, 390], [-290, 470], [-240, 580], [-200, 720]] },
  { zones: ['norwegian_sea', 'barents_no', 'kara'], pts: [[390, -640], [385, -480], [370, -330], [350, -210], [360, -90], [345, 30], [290, 60], [290, 130], [340, 220], [380, 290]] },
  { zones: ['giuk_gap'], pts: [[-60, -1000], [-20, -780], [40, -620], [110, -545], [190, -490], [270, -500], [360, -540]] },
  { route: 'nwp', zones: ['nwp_west', 'beaufort_ca', 'nwp_east', 'canadian_archipelago'], pts: [[-300, -720], [-320, -560], [-330, -390], [-400, -376], [-480, -350], [-452, -284], [-456, -150], [-480, -70], [-440, 40], [-330, 60], [-220, 100], [-190, 200], [-232, 300], [-280, 390]] },
  { route: 'pole', zones: ['fram_strait', 'north_pole', 'high_arctic_east'], pts: [[110, -545], [62, -420], [24, -290], [6, -170], [-6, -60], [26, 40], [96, 96], [84, 210], [14, 300], [-90, 352], [-150, 330], [-225, 340], [-285, 385], [-290, 470], [-240, 580], [-200, 720]] },
];
