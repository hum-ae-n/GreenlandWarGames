import { factionColor } from '../../ui/factionVisuals';
import { hash, penOf, rgba } from '../map/util';
import { BoardPainter } from './board';
import { DEEP, DIM, GOLD, INK, SERIF, roundRect, setFont, shade, write } from './draw';
import { drawEmblem } from './emblem';
import type { FrameId, MatchRecord } from './record';
import { endingLine, gameAddress, settingsLine } from './shareText';
import { dayOf, headlineOf, nameOf, plural } from './words';

export const CARD_W = 1200;
export const CARD_H = 630;

type Ctx = CanvasRenderingContext2D;

const border = (ctx: Ctx, inset: number, width: number, style: string | CanvasGradient): void => {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.strokeRect(inset + width / 2, inset + width / 2, CARD_W - inset * 2 - width, CARD_H - inset * 2 - width);
};

/** Runs a drawing in each corner, turned so that 0,0 is the corner and the picture lies towards +x, +y. */
const corners = (ctx: Ctx, draw: (k: number) => void): void => {
  [[0, 0, 1, 1], [CARD_W, 0, -1, 1], [0, CARD_H, 1, -1], [CARD_W, CARD_H, -1, -1]].forEach(([x, y, sx, sy], k) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    draw(k);
    ctx.restore();
  });
};

const metal = (ctx: Ctx, stops: string[]): CanvasGradient => {
  const g = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
};

const FRAMES: Record<FrameId, (ctx: Ctx) => void> = {
  plain: ctx => border(ctx, 0, 8, '#1f3350'),
  ice: ctx => {
    border(ctx, 0, 14, metal(ctx, ['#eefaff', '#9fd2ea', '#ffffff', '#86bdd9', '#e4f6ff']));
    border(ctx, 14, 2, 'rgba(6,20,36,0.7)');
    // Frost grows in from the corners.
    corners(ctx, k => {
      ctx.fillStyle = 'rgba(226,246,255,0.92)';
      ctx.strokeStyle = 'rgba(120,176,206,0.9)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 9; i++) {
        const along = i * 17;
        const long = (92 - i * 9) * (0.6 + hash(k * 31 + i, 4) * 0.6);
        [false, true].forEach(turned => {
          const p = (a: number, b: number): [number, number] => (turned ? [b, a] : [a, b]);
          ctx.beginPath();
          ctx.moveTo(...p(along, 0));
          ctx.lineTo(...p(along + 20, 0));
          ctx.lineTo(...p(along + 8, 12 + long * 0.7));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
      }
    });
  },
  aurora: ctx => {
    border(ctx, 0, 14, metal(ctx, ['#2ef2a4', '#39c7e8', '#8f7bff', '#e05fd0', '#39e0b0']));
    // Curtains of light that hang from the upper edge and stand on the lower one.
    [['46,242,164', 0, 1], ['143,123,255', CARD_H, -1]].forEach(([color, y, down]) => {
      for (let x = 14; x < CARD_W - 14; x += 6) {
        const k = x / 130 + (down === 1 ? 0 : 2);
        const long = 34 + 26 * Math.sin(k) + 14 * Math.sin(k * 2.7);
        const g = ctx.createLinearGradient(0, Number(y), 0, Number(y) + Number(down) * (long + 14));
        g.addColorStop(0, `rgba(${color},0.6)`);
        g.addColorStop(1, `rgba(${color},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x, down === 1 ? 14 : CARD_H - 14 - long, 6, long);
      }
    });
  },
  brass: ctx => {
    border(ctx, 0, 18, metal(ctx, ['#6d4a1c', '#c99a4b', '#7d571f', '#dcb163', '#6d4a1c']));
    border(ctx, 0, 2, '#3a2609');
    border(ctx, 18, 3, '#3a2609');
    const rivet = (x: number, y: number): void => {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, 7);
      ctx.fillStyle = '#53380f';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x - 1, y - 1, 3.4, 0, 7);
      ctx.fillStyle = '#f2d592';
      ctx.fill();
    };
    for (let x = 10; x <= CARD_W; x += (CARD_W - 20) / 10) [10, CARD_H - 10].forEach(y => rivet(x, y));
    for (let y = 10; y <= CARD_H; y += (CARD_H - 20) / 5) [10, CARD_W - 10].forEach(x => rivet(x, y));
  },
  gold: ctx => {
    const gold = metal(ctx, ['#fff1b8', '#d9a520', '#fff6d2', '#b8860b', '#ffe48a']);
    border(ctx, 0, 14, gold);
    border(ctx, 14, 3, '#3b2a02');
    border(ctx, 20, 2, gold);
    corners(ctx, () => {
      ctx.fillStyle = '#3b2a02';
      ctx.beginPath();
      [[0, 0], [74, 0], [0, 74]].forEach(p => ctx.lineTo(p[0], p[1]));
      ctx.fill();
      ctx.fillStyle = gold;
      ctx.beginPath();
      [[0, 0], [66, 0], [0, 66]].forEach(p => ctx.lineTo(p[0], p[1]));
      ctx.fill();
      ctx.strokeStyle = '#3b2a02';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(48, 6);
      ctx.lineTo(6, 48);
      ctx.stroke();
    });
  },
};

/**
 * The picture to share, 1200 by 630. Emblems only. A daily shows the result and nothing about how it came about,
 * because everybody else plays the same match that day.
 */
export const drawCard = (canvas: HTMLCanvasElement, record: MatchRecord, frame: FrameId = 'plain'): void => {
  // In memory, because the file is read from it.
  const ctx = penOf(canvas, 'memory', false)!;
  // Setting the size also clears what an earlier drawing left in the pen.
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  ctx.fillStyle = DEEP;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const board = new BoardPainter(record);
  board.resize(CARD_W, CARD_H, 1, { x: 14, y: 14, w: 602, h: CARD_H - 28 });
  board.settle(record.turns.length - 1);
  board.draw(ctx, { index: record.turns.length - 1 });
  board.destroy();
  shade(ctx, { x: 520, y: 0, w: CARD_W - 520, h: CARD_H }, [575, 0], [700, 0], 0.95);

  const x = 662;
  const w = CARD_W - x - 44;
  const { outcome, daily, table } = record;
  const accent = outcome.result === 'victory' ? GOLD : '#ff9d94';

  ctx.save();
  if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
  setFont(ctx, 19, 800);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('ARCTIC DOMINION', x, 62);
  ctx.restore();
  if (daily) write(ctx, `Daily operation, ${dayOf(daily)}`, x, 70, w, { size: 18, weight: 600, color: DIM, lines: 1 });

  const top = daily ? 106 : 88;
  drawEmblem(ctx, record.faction, x + 48, top + 48, 48);
  write(ctx, `${nameOf(record.faction)}  ·  ${outcome.result === 'victory' ? 'Victory' : 'Defeat'}`, x + 112, top + 2, w - 112, { size: 20, weight: 800, color: accent, lines: 1 });
  write(ctx, headlineOf(record), x + 112, top + 27, w - 112, { size: 42, least: 26, lines: 2, family: SERIF, color: '#ffffff', lead: 1.06 });
  let y = write(ctx, `${endingLine(record)}.`, x, top + 116, w, { size: 21, least: 18, lines: 3, weight: 600, color: INK }) + 12;

  const best = Math.max(1, ...table.map(t => t.points));
  table.forEach((row, i) => {
    const ry = y + i * 38;
    roundRect(ctx, { x, y: ry, w, h: 32 }, 5);
    ctx.fillStyle = row.faction === record.faction ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = rgba(factionColor(row.faction), 0.42);
    ctx.fillRect(x, ry, (w * Math.max(0, row.points)) / best, 32);
    ctx.fillStyle = factionColor(row.faction);
    ctx.fillRect(x, ry, 6, 32);
    ctx.restore();
    ctx.textBaseline = 'middle';
    setFont(ctx, 19, 800);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}  ${nameOf(row.faction)}`, x + 18, ry + 17);
    ctx.textAlign = 'right';
    ctx.fillText(String(row.points), x + w - 12, ry + 17);
    setFont(ctx, 16, 600);
    ctx.fillStyle = INK;
    ctx.fillText(plural(row.zones, 'zone'), x + w - 76, ry + 17);
  });
  y += table.length * 38 + 10;

  // The best award is the last one; the player's own comes first if there is one.
  const award = daily ? undefined : [...record.awards].reverse().find(a => a.faction === record.faction) ?? record.awards[record.awards.length - 1];
  if (award) {
    drawEmblem(ctx, award.faction, x + 24, y + 28, 24);
    const under = write(ctx, `Award: ${award.title}`, x + 62, y + 2, w - 62, { size: 19, least: 16, weight: 800, color: GOLD, lines: 1 });
    write(ctx, award.text, x + 62, under, w - 62, { size: 16, least: 14.5, weight: 600, color: INK, lines: 3 });
  }

  write(ctx, `${settingsLine(record)}  ·  Seed ${record.seed}`, x, CARD_H - 86, w, { size: 17, least: 14, lines: 2, weight: 600, color: DIM, lead: 1.15 });
  const address = gameAddress()?.replace(/^https?:\/\//, '').replace(/\/$/, '');
  write(ctx, `A work of satire and fiction.${address && address.length < 40 ? `  ${address}` : ''}`, x, CARD_H - 45, w, { size: 15, least: 13, lines: 1, weight: 600, color: DIM });
  FRAMES[frame]?.(ctx);
};
