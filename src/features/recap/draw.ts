import type { MatchRecord } from './record';

export interface Rect { x: number; y: number; w: number; h: number }

export const FONT = "system-ui, 'Segoe UI', Roboto, sans-serif";
export const SERIF = "Georgia, 'Times New Roman', serif";
export const INK = '#e6eef8';
export const DIM = '#a9bbd1';
export const GOLD = '#ffd97a';
export const DEEP = '#060d18';

export const setFont = (ctx: CanvasRenderingContext2D, size: number, weight = 700, family = FONT): void => {
  ctx.font = `${weight} ${Math.round(size * 10) / 10}px ${family}`;
};

/** Breaks a text into lines that fit. The last allowed line ends in dots when there is more. */
export const wrap = (ctx: CanvasRenderingContext2D, text: string, width: number, max = 9): string[] => {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (!line || ctx.measureText(next).width <= width) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= max) return lines;
  let end = lines[max - 1];
  while (end && ctx.measureText(`${end}…`).width > width) end = end.slice(0, -1);
  return [...lines.slice(0, max - 1), `${end.trimEnd()}…`];
};

interface TextStyle {
  size: number;
  /** Smallest size it may shrink to so that it fits on `lines` lines. */
  least?: number;
  lines?: number;
  weight?: number;
  family?: string;
  color?: string;
  align?: 'left' | 'center' | 'right';
  /** Line height as a share of the size. */
  lead?: number;
}

/** Writes a text into a column with its first line's top at y. Returns the y under it. */
export const write = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, style: TextStyle): number => {
  const { least = style.size, lines: max = 9, weight = 700, family = FONT, color = INK, align = 'left', lead = 1.25 } = style;
  let { size } = style;
  setFont(ctx, size, weight, family);
  let lines = wrap(ctx, text, width, 99);
  const wide = (): boolean => lines.some(l => ctx.measureText(l).width > width);
  while (size > least && (lines.length > max || wide())) {
    size = Math.max(least, size * 0.94);
    setFont(ctx, size, weight, family);
    lines = wrap(ctx, text, width, 99);
  }
  lines = wrap(ctx, text, width, max);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  const left = align === 'left' ? x : align === 'center' ? x + width / 2 : x + width;
  lines.forEach((l, i) => ctx.fillText(l, left, y + size * 0.92 + i * size * lead));
  return y + size * lead * lines.length;
};

export const roundRect = (ctx: CanvasRenderingContext2D, r: Rect, radius: number): void => {
  const k = Math.min(radius, r.w / 2, r.h / 2);
  ctx.beginPath();
  ctx.moveTo(r.x + k, r.y);
  ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, k);
  ctx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, k);
  ctx.arcTo(r.x, r.y + r.h, r.x, r.y, k);
  ctx.arcTo(r.x, r.y, r.x + r.w, r.y, k);
  ctx.closePath();
};

/** Fades one side of a picture into the dark, so that words can stand on it. */
export const shade = (ctx: CanvasRenderingContext2D, r: Rect, from: [number, number], to: [number, number], alpha: number): void => {
  const g = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
  g.addColorStop(0, 'rgba(6,13,24,0)');
  g.addColorStop(0.55, `rgba(6,13,24,${alpha * 0.82})`);
  g.addColorStop(1, `rgba(6,13,24,${alpha})`);
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y, r.w, r.h);
};

/** The turns on which a zone changed hands or the turning point fell. */
export const eventfulTurns = (record: MatchRecord): { index: number; changes: number; turning: boolean }[] =>
  record.turns.flatMap((row, index) => {
    if (index === 0) return [];
    const before = record.turns[index - 1].owners;
    const changes = [...row.owners].filter((c, i) => c !== before[i]).length;
    const turning = record.turningPoint?.turn === row.turn;
    return changes > 0 || turning ? [{ index, changes, turning }] : [];
  });
