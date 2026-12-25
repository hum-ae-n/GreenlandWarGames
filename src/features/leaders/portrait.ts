// Every leader, painted on a 32 by 32 grid from a short description. Knows nothing about the game or React.
import type { LeaderId } from '../../components/PixelArt';

export type Mood = 'neutral' | 'pleased' | 'angry';

/** What moves in a face. `mouth` 0 is closed, 1 and 2 are the open shapes used while speaking. */
export interface Face {
  mood: Mood;
  blink: boolean;
  mouth: 0 | 1 | 2;
}

export const GRID = 32;

/**
 * A stroke is five characters: colour letter, then y, x, width and height as single digits in base 36.
 * One that starts with '=' is mirrored to the other half as well.
 */
interface Look {
  /** Skin, its shade and its light. */
  skin: string;
  /** Hair, its shade and its light. */
  hair: string;
  /** Clothes, their shade and their light. */
  suit: string;
  /** Other colours, each a letter and a hex value. `t` and `u` make a tie. */
  more?: string;
  /** Half the width of the head, row by row, from `top` (5) down to the chin. */
  head: string;
  top?: number;
  /** Half the width of the hair on top, row by row from row 1. */
  cap?: string;
  /** Behind the head: long hair, a hood. */
  back?: string;
  /** Hair and lines on the face. */
  front?: string;
  /** Clothes. */
  wear?: string;
  /** Over everything: glasses, a moustache, a pin. */
  over?: string;
  /** 1 thin, 2 heavy. */
  brow: 1 | 2;
  browColor?: string;
  eye?: string;
  /** Eyes that stay half shut. */
  cool?: boolean;
  lash?: boolean;
  /** Shows teeth when angry. */
  loud?: boolean;
  /** Half the width of the mouth, 3 by default. */
  lips?: number;
  lip?: string;
}

const FAIR = 'efbd96 cd926c ffdab6';
const WARM = 'ebbb86 c78d5b fdd8a6';
const NAVY = '28406e 1a2a4c 3d5c94';
const COAL = '323a4e 212736 4c566e';
const TIE = 'tqf26 uqf21 usg14';
const SIDES = '=h7725';

const LOOKS: Record<LeaderId, Look> = {
  trump: {
    skin: 'ee9a55 c56f30 ffc183', hair: 'f4cd62 cf9a35 ffeaa0', suit: NAVY, more: 't d8242f u 9c1420',
    head: '77888888888888899887765',
    cap: '08aaaaa',
    front: 'h65l1 h75c1 h8581 h9531 =j7624 h7k51 h8n21 k3872 k4a81 k5dc1 k68c1 j6n31 j7g51 jaa11 j8b31 k2ga1 =lc931 =le931',
    wear: 'tqe43 tte43 uqe41 uth14',
    brow: 1, browColor: 'e2b455', eye: '4f7fae', lips: 2, loud: true,
  },
  putin: {
    skin: 'efc19c c98f6b ffe0c3', hair: 'b59768 8a6f48 d0b688', suit: COAL, more: 't 7a2230 u 561520',
    head: '5677888888888887776655', top: 3,
    front: 'h2c81 h3a41 h3i41 h4921 h4l21 =h5814 =h7715 j3k21 k2d41 l4d61 l5c51 dga12 dgl12 =dja11',
    wear: TIE,
    brow: 1, eye: '6c9fc2', cool: true,
  },
  xi: {
    skin: WARM, hair: '272d42 161a29 4c5472', suit: NAVY, more: 't c92c36 u 8f1c26',
    head: '88999999999999999987654',
    cap: '06899aa',
    front: '=h6732 =h8622 h77a1 h7h61 k38a1 k47c1 k5a71 h8781 j6k41',
    wear: `${TIE} tsm11`,
    brow: 2,
  },
  kim: {
    skin: WARM, hair: '232840 131726 474f70', suit: '3d434f 2a2f39 58606f', more: 'a d8343f',
    head: '89999aaaaaaaaaaaaa99876',
    cap: '8899999a',
    front: 'k28b1 k3851 k4781 j6cc1 j7i61 =j9711 =j8621',
    wear: 'cpb93 fpb91 erf25 ftf11 fvf11 arl22 =esa42',
    brow: 1, loud: true,
  },
  burnham: {
    skin: FAIR, hair: '3a302c 231c1a 5e504a', suit: '2f3440 1f232c 474e5d', more: 'a f2c230 y e8ebf0 z b9c0cb',
    head: '77888888888888888876655',
    cap: '0799aaa9',
    front: '=h7736 h67a1 h7781 h8751 h9731 h7k41 h8m21 k2a91 k38c1 k49b1 k5b81 j5h51 j6j41',
    wear: 'yqc83 dqd62 dse42 =zqb23 =zsd12 =cqa24 =erb13 atl21 aul21',
    brow: 2, browColor: '2b2320', eye: '4a3a2c', lash: true,
  },
  macron: {
    skin: FAIR, hair: '6b4a34 472f20 916c4d', suit: NAVY, more: 't 1b2740 u 101a2e',
    head: '77888888888888877665544',
    cap: '0578999',
    front: `${SIDES} h7931 h7j41 h88 k3991 k4891 k59a1 k6871 j5i71 j6i61 lfg14`.replace(' h88', ''),
    wear: `${TIE} wqe11 wqh11`,
    brow: 2, browColor: '4e3626', eye: '4f7fa6',
  },
  merz: {
    skin: 'f0c3a0 cb946f ffe0c6', hair: 'b9b4ad 8b867f dad6cf', suit: '39414f 262c37 525c6d', more: 't 3f6fa8 u 2b4f7c g 8ea0b4 a d9efff',
    head: '56778888888888888776655', top: 3,
    front: '=h9716 =h8812 =ja714 h4981 h3b81 k3c71 h5821 l5b91 l6a61 dbb91 dda61 =dja12 =dkb11',
    wear: TIE,
    over: '=gc961 =gd911 =gde11 =ge911 =gee11 =gfa41 gdf21 =ad911',
    brow: 1, browColor: '8f877e', eye: '5a83a3', cool: true, lips: 3,
  },
  carney: {
    skin: FAIR, hair: '54565f 383a42 7f828c', suit: '535b6a 3a414e 6d7687', more: 't 2f6da8 u 1f4c7a a d8343f',
    head: '77888888888888888776655',
    cap: '0578998',
    front: `${SIDES} h7971 h78g1 h8851 k39a1 k4881 k58b1 k69a1 j6j41`,
    wear: `${TIE} asl21 atl11`,
    brow: 2, browColor: '4c4a4c', eye: '5a7f9a',
  },
  nato_chief: {
    skin: FAIR, hair: 'a08f7d 78695a c9bcad', suit: NAVY, more: 't 3b7cc4 u 2a5a92 g 2b3040 a b9dcff',
    head: '77888888888888888877655',
    cap: '0689a99',
    front: `${SIDES} h78g1 h8861 k39b1 k47c1 k57e1 k6a91 j6j51`,
    wear: `${TIE} arl11 asl11 atl11 ask31`,
    over: '=gc961 =gd911 =gde11 =ge911 =gee11 =gfa41 gdf21',
    brow: 1, browColor: '84715f', eye: '4e7f9e', lips: 4,
  },
  eu_president: {
    skin: FAIR, hair: 'ecc979 c4993f ffe6a8', suit: '3d6fd0 2b4f9e 6493ee', more: 'a f7e3a1',
    head: '77888888888888877766544',
    cap: '079aabb',
    back: 'h65m9 hf5m5 jk6k2',
    front: 'h75k1 h8571 h9561 =ha528 =hi532 h8n41 =j8b31 h8k71 k28a1 k37c1 k46a1 k5a91 =ka614 =je713',
    wear: 'spd64 dpd61 wsd61 =fqb27 aqd61',
    brow: 1, browColor: 'b98f4a', eye: '4e7f9e', lash: true, lip: 'd0505f',
  },
  frederiksen: {
    skin: FAIR, hair: 'bd944b 8f6832 dcb676', suit: '3a4054 262b3a 565e78', more: 'a c2374a',
    head: '77888888888888877766544',
    cap: '0579a99',
    back: '=h9634 =hd63c',
    front: '=h7733 =ha713 h7961 h7j41 h8841 =j9713 k3981 k4791 k5881 k66a1 j2g15 =kf712 =ji617',
    wear: 'spd63 dpd61 ard63 atf21 =fqa27',
    brow: 1, browColor: '8a6535', eye: '5b86a5', lash: true, lip: 'cc5a62',
  },
  nielsen: {
    skin: 'e9b78d c18557 ffd6af', hair: '4c3729 32241b 71543f', suit: 'eceff4 bcc5d2 ffffff', more: 'a d23b46 g 8d98a8 z a87a58 y d29e74',
    head: '77888888888888888887665',
    cap: '068999a',
    front: '=h7724 h67c1 h7751 h7m41 h8721 k3a71 k4881 k5991 j4i51 j5j51 =zj712 =zl821 =ym832 =zo931 zod61 zpd61 yje41 =ykb12',
    wear: 'cpac3 eqc81 crba2 =esa16 gqf26 gqc31 gqh31 =apa31 auac1',
    brow: 2, browColor: '3b2a1f', eye: '3f5a6b',
  },
  store: {
    skin: FAIR, hair: '948d8a 6b6563 bfb9b4', suit: COAL, more: 't b23a48 u 842934',
    head: '777888888888888887766554', top: 4,
    cap: '05789',
    front: '=h6726 h5971 h58g1 h6831 h6l21 k2b91 k3981 k4891 j5k31 =dh914 =d8a11 d8d61',
    wear: TIE,
    brow: 1, browColor: '726965', eye: '5f87a3',
  },
  stubb: {
    skin: 'e2a877 bb7a4e f8ca9b', hair: '8b7560 645242 b19c84', suit: NAVY, more: 't 6fa0d6 u 4c78ab',
    head: '77888888888888888776665',
    cap: '6799999',
    front: `${SIDES} h7951 h7j41 k1b81 k2a71 k3891 k4981 k5b61 j6h71 j5l41`,
    wear: TIE,
    brow: 2, browColor: '66523f', eye: '5d8f9f', lips: 4,
  },
  modi: {
    skin: 'bc8557 935f39 dba875', hair: 'e6e6e4 b9bcc4 ffffff', suit: 'ee9a3a c27324 ffbd63', more: 'a fff3d6 g 6d5c4a',
    head: '77888888888888888887655',
    cap: '0689999',
    front: `${SIDES} h78g1 h8851 k39a1 k48a1 k5a91 j6i61 =hf713 =hi817 =hk924 hm8g2 ho9e1 hpb91 jqc81 hjac3 =ji911 =jk811 =jn921 jpc81 =kl923 kod61`,
    wear: '=aqa36 aqd61 asf23 esf13 =fqd15',
    over: '=gc961 =gd911 =gde11 =ge911 =gee11 =gfa41 gdf21 hjba1 =hkb21 jjg11',
    brow: 2, browColor: 'c9c9cc', eye: '3a2a20',
  },
  erdogan: {
    skin: 'dea676 b57a4f f5c89a', hair: '8f8a88 625e5d b9b4b0', suit: NAVY, more: 't 35507c u 22365a',
    head: '678888888888888888777665', top: 4,
    cap: '005779',
    front: '=h6726 h5a31 h5j31 k3b81 k4a61 j4j31 da9e1 =df921 =di913 =dgb11',
    wear: TIE,
    over: 'hjd61 hkc81 jkc11 jkj11 jjg11',
    brow: 2, browColor: '57504a', eye: '4a3a2a', loud: true,
  },
  indigenous_elder: {
    skin: 'b57c50 895634 d29c6d', hair: 'b9b6b6 87858c dedde2', suit: '3f6474 2a4653 5b8798',
    more: 'a 38a59b t d0503f v efe4cd z c9b795 g 27303f',
    head: '778888999999988888877665', top: 4,
    cap: '05789',
    back: 'v65m8 ve4o6 vk3qb z65m1 =z7417 =zd317 =zk216 vq1u2 =zq115',
    front: '=h6735 h5941 h5j41 =j5e13 k2c41 k3a51 k4951 =kb712 =hc613 =hh62d =kh61d =jm621 =jp621 =tk621 =an621 =ts621 d9c81 =dg913 =dkb12 =dg821',
    wear: 'vpc83 zrd61 =tua61 atc81 =at861 =atk11 tue41',
    // Reading glasses, far down the nose, and a badge she has not taken off since 1996.
    over: '=gf951 gfe41 =gg911 =ggd11 =gh941 wsm43 tsm41 guo11',
    brow: 2, browColor: '95908f', eye: '3f2c20',
  },
  lukashenko: {
    skin: 'edb68d c88961 ffd6ae', hair: '8a857b 625d55 b3aea3', suit: '4a5548 343d33 667262', more: 't b0303a u 7f1f27',
    head: '67888999999999999988765', top: 3,
    front: '=h7628 =h6712 h3b61 h4a31 h5991 h4j21 h6931 k4d51 k3c31 j5i41 da9e1 =ja616',
    wear: TIE,
    over: 'hic81 hjaa1 hjb31 hka31 hkj31 =hjb51 jje41 kic31',
    brow: 2, browColor: '5f5850', eye: '5f7f8a', loud: true,
  },
};

const OUTLINE = '#0b1220';
const digit = (c: string): number => parseInt(c, 36);

type Pixels = (string | undefined)[];

const paint = (id: LeaderId, { mood, blink, mouth }: Face): Pixels => {
  const look = LOOKS[id];
  const px: Pixels = new Array(GRID * GRID);
  const triple = (letters: string, colors: string): [string, string][] =>
    colors.split(' ').map((hex, i) => [letters[i], `#${hex}`]);
  const more = (look.more ?? '').split(' ');
  const pal: Record<string, string> = {
    w: '#f6f7fa', o: '#1b1d2a', m: '#5c1d26',
    r: `#${look.lip ?? 'b9605a'}`, b: `#${look.browColor ?? look.hair.slice(7, 13)}`, i: `#${look.eye ?? '2c2018'}`,
    ...Object.fromEntries([...triple('sdl', look.skin), ...triple('hjk', look.hair), ...triple('cef', look.suit)]),
    ...Object.fromEntries(more.flatMap((letter, i) => (i % 2 ? [] : [[letter, `#${more[i + 1]}`]]))),
  };

  const box = (color: string, y: number, x: number, w: number, h = 1): void => {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) if (i >= 0 && i < GRID && j >= 0 && j < GRID) px[j * GRID + i] = pal[color];
  };
  /** The same on both halves. */
  const pair = (color: string, y: number, x: number, w: number, h = 1): void => {
    box(color, y, x, w, h);
    box(color, y, GRID - x - w, w, h);
  };
  const strokes = (list = ''): void => list.split(' ').filter(Boolean).forEach(token => {
    const [c, y, x, w, h] = token.replace('=', '');
    (token[0] === '=' ? pair : box)(c, digit(y), digit(x), digit(w), digit(h));
  });
  /** A round shape lit from the left: a row of half widths around the middle. */
  const solid = (widths: string, top: number, [base, shade, light]: string): void => [...widths].forEach((c, row) => {
    const half = digit(c);
    if (!half) return;
    box(base, top + row, 16 - half, half * 2);
    box(shade, top + row, 13 + half, 3);
    box(light, top + row, 16 - half, 1);
  });

  strokes(look.back);
  // Shoulders, shirt and neck.
  solid('8bdeff', 26, 'cef');
  if (look.more?.includes('u')) {
    [6, 6, 4, 4, 2, 2].forEach((w, i) => box('w', 26 + i, 16 - w / 2, w));
    pair('e', 26, 11, 2, 2);
    pair('e', 28, 12, 2, 2);
    pair('e', 30, 14, 1, 2);
  }
  box('d', 22, 12, 8, 4);
  strokes(look.wear);

  const top = look.top ?? 5;
  const ear = 15 - digit(look.head[13 - top]);
  pair('s', 13, ear, 1, 4);
  pair('d', 14, ear, 1, 2);
  solid(look.head, top, 'sds');
  box('l', 15, 9, 3, 2);
  box('l', 7, 11, 5, 2);

  // Eyes at rows 13 and 14, brows above them, the nose between.
  const angry = mood === 'angry';
  const pleased = mood === 'pleased';
  if (blink) {
    pair('o', 14, 10, 4);
  } else {
    pair('w', 13, 10, 4, 2);
    pair('i', 13, 11, 2, 2);
    pair('o', 14, 12, 1);
    pair('o', 12, 10, 4);
    if (look.lash) pair('o', 12, 9, 1);
    if (look.cool || pleased) pair('o', 13, 10, 4);
    if (look.cool) pair('d', 12, 10, 4);
    if (pleased) {
      // The cheeks push the eyes into arcs.
      pair('s', 14, 10, 4);
      pair('o', 14, 10, 1);
      pair('o', 14, 13, 1);
      pair('s', 12, 10, 4);
      pair('s', 13, 10, 1);
      pair('s', 13, 13, 1);
      pair('o', 13, 11, 2);
    }
    if (angry) {
      pair('o', 12, 9, 3);
      pair('o', 13, 12, 2);
      pair('d', 15, 10, 4);
    }
  }
  box('d', 15, 17, 1, 3);
  box('l', 14, 15, 1, 3);
  box('d', 18, 14, 4);
  box('s', 17, 14, 3);
  box('l', 17, 15, 1);

  strokes(look.front);
  if (look.cap) solid(look.cap, 1, 'hjk');
  strokes(look.front?.split(' ').filter(s => /^=?[hjk][1-7]/.test(s)).join(' '));

  const heavy = look.brow === 2;
  if (pleased) {
    pair('b', 9, 10, 4);
    pair('b', 10, 9, 1);
    if (heavy) pair('b', 10, 10, 1);
  } else if (angry) {
    pair('b', 9, 8, 2);
    pair('b', 10, 9, 3);
    pair('b', 11, 11, 4);
    if (heavy) pair('b', 11, 10, 2);
    pair('d', 10, 14, 1, 1);
    pair('d', 9, 14, 1, 1);
  } else {
    pair('b', 10, 9, 5);
    if (heavy) pair('b', 11, 9, 4);
  }

  // The mouth sits at row 21.
  const w = look.lips ?? 3;
  const left = 16 - w;
  if (pleased) {
    pair('r', 17, 9, 2);
    pair('d', 19, left - 2, 1);
    pair('o', 20, left - 1, 1);
    box('m', 21, left, w * 2);
    box('w', 21, left + (mouth ? 0 : 1), w * 2 - (mouth ? 0 : 2));
    box('m', 22, left + 1, w * 2 - 2);
    if (mouth) {
      box('m', 22, left, w * 2, mouth);
      box('r', 21 + mouth, 14, 4);
    }
  } else if (angry) {
    const teeth = look.loud || mouth > 0;
    box('o', 20, left, w * 2);
    pair('o', 21, left - 1, 1);
    pair('o', 22, left - 1, 1);
    if (teeth) {
      box('w', 21, left, w * 2);
      box('m', 22, left, w * 2, Math.max(1, mouth));
      if (mouth) box('r', 21 + mouth, 14, 4);
    } else {
      box('r', 21, left, w * 2);
    }
  } else if (mouth) {
    box('m', 21, 17 - w, w * 2 - 2, mouth + 1);
    box('w', 21, 17 - w, w * 2 - 2);
    box('r', 21 + mouth, 15, 2);
  } else {
    box('o', 21, left, w * 2);
    box('r', 22, left + 1, w * 2 - 2);
  }
  strokes(look.over);

  // A dark edge, so that every hair colour reads on light and dark panels.
  const filled = px.slice();
  for (let i = 0; i < px.length; i++) {
    const x = i % GRID;
    if (!filled[i] && ((x > 0 && filled[i - 1]) || (x < GRID - 1 && filled[i + 1]) || filled[i - GRID] || filled[i + GRID]))
      px[i] = OUTLINE;
  }
  return px;
};

/** One outline per colour, so a picture is a handful of shapes and never a thousand squares. */
export const mergePixels = (px: Pixels, width: number): [color: string, path: string][] => {
  const paths = new Map<string, string>();
  for (let i = 0; i < px.length;) {
    const color = px[i];
    let end = i + 1;
    while (end % width !== 0 && px[end] === color) end++;
    if (color) paths.set(color, `${paths.get(color) ?? ''}M${i % width} ${Math.floor(i / width)}h${end - i}v1h${i - end}z`);
    i = end;
  }
  return [...paths];
};

const cache = new Map<string, [string, string][]>();

/** The picture of a leader as coloured shapes. Each is worked out once. */
export const portraitShapes = (id: LeaderId, face: Face): [color: string, path: string][] => {
  const key = `${id}${face.mood}${face.blink}${face.mouth}`;
  let shapes = cache.get(key);
  if (!shapes) cache.set(key, shapes = mergePixels(paint(id, face), GRID));
  return shapes;
};

export const LEADER_IDS = Object.keys(LOOKS) as LeaderId[];
