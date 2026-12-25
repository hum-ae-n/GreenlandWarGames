import { factionColor } from '../../ui/factionVisuals';
import { TAU, clamp, easeInOut, easeOut, easeOutBack, rgba, span } from '../map/util';
import { BoardPainter } from './board';
import { DEEP, DIM, GOLD, INK, SERIF, roundRect, setFont, shade, write } from './draw';
import type { Rect } from './draw';
import { drawEmblem } from './emblem';
import { drawRace } from './race';
import type { MatchRecord } from './record';
import { beatAt } from './script';
import type { Beat } from './script';
import { dateOf, difficultyName, headlineOf, howOf, nameOf, plural } from './words';

interface Layout {
  tall: boolean;
  /** Where the zones go. Nothing lies over it: no words, no dark ground, no buttons. */
  board: Rect;
  /** Where words and the race go. */
  side: Rect;
  /** Size of running text. */
  u: number;
}

/** `foot` is kept free of words, for the buttons that lie on the film. */
const layoutOf = (w: number, h: number, foot: number): Layout => {
  const tall = w < h * 1.12;
  if (tall) {
    const u = clamp(Math.min(w * 0.04, h * 0.02), 13, 34);
    const bh = Math.min(h * 0.5, w * 1.02);
    // The dark ground of the words starts two lines above the end of this room.
    return { tall, u, board: { x: 0, y: u * 0.5, w, h: bh - u * 2 }, side: { x: u * 1.2, y: bh + u * 1.2, w: w - u * 2.4, h: h - bh - foot - u * 1.8 } };
  }
  const u = clamp(6 + h * 0.0165, 12, 34);
  const bw = Math.min(w * 0.62, h * 1.16);
  const x = Math.max(bw + u, w * 0.62);
  return {
    // The dark ground begins five lines left of the words; the bar and the buttons lie in the foot.
    tall, u, board: { x: 0, y: 0, w: Math.min(bw, x - u * 5), h: h - foot },
    side: { x, y: h * 0.07, w: Math.min(w - x - u * 1.6, u * 30), h: h * 0.93 - foot },
  };
};

const TITLES: Partial<Record<MatchRecord['outcome']['type'], string>> = {
  nuclear_apocalypse: 'How the Arctic went dark',
  climate_catastrophe: 'How the Arctic melted',
  regime_collapse: 'How a government fell',
  total_defeat: 'How the Arctic was lost',
};
export const filmTitle = (record: MatchRecord): string =>
  TITLES[record.outcome.type] ?? (record.outcome.result === 'victory' ? 'How the Arctic was won' : 'How the Arctic got away');

/** What a beat says, for screen readers. Turns stay silent; there are too many of them. */
export const spoken = (record: MatchRecord, beat: Beat): string => {
  switch (beat.kind) {
    case 'title': return `${filmTitle(record)}. ${nameOf(record.faction)}, ${plural(record.outcome.turn, 'turn')}.`;
    case 'turning': return `Turning point, turn ${record.turns[beat.index].turn}. ${record.turningPoint?.text ?? ''}`;
    case 'result': return `${headlineOf(record)}. ${howOf(record)}.`;
    case 'award': {
      const a = record.awards[beat.award];
      return `Award ${beat.award + 1} of ${record.awards.length}: ${a.title}, ${nameOf(a.faction)}. ${a.text}`;
    }
    default: return '';
  }
};

/**
 * Draws any moment of the recap. The picture depends on the time only, so the film, its stills and the saved video
 * are all the same drawing.
 */
export class Film {
  private readonly painter: BoardPainter;
  private w = 0;
  private h = 0;
  private layout: Layout = layoutOf(16, 9, 0);

  constructor(readonly record: MatchRecord, readonly beats: Beat[]) {
    this.painter = new BoardPainter(record);
  }

  /** The part of the picture the zones keep to. */
  get safe(): Rect {
    return this.layout.board;
  }

  /** The corners of a zone as the film shows it, at any moment: the picture of the board never moves. */
  corners(zoneId: string): { x: number; y: number }[] {
    return this.painter.corners(zoneId);
  }

  resize(w: number, h: number, scale: number, foot = 0): void {
    this.w = w;
    this.h = h;
    this.layout = layoutOf(w, h, foot);
    this.painter.resize(w, h, scale, this.layout.board);
  }

  prepare(ms: number): boolean {
    return this.painter.prepare(ms);
  }

  destroy(): void {
    this.painter.destroy();
  }

  /** The context has to be in CSS pixels. `still` leaves out everything that only makes sense in motion. */
  draw(ctx: CanvasRenderingContext2D, time: number, still = false): void {
    const { record, w, h } = this;
    const beat = beatAt(this.beats, time);
    const length = beat.to - beat.from;
    const s = still ? length : clamp(time - beat.from, 0, length);
    const k = s / length;
    const last = record.turns.length - 1;
    ctx.fillStyle = DEEP;
    ctx.fillRect(0, 0, w, h);
    switch (beat.kind) {
      case 'title':
        this.painter.draw(ctx, { index: 0 });
        this.title(ctx, s, still);
        break;
      case 'turn':
      case 'turning': {
        const slow = beat.kind === 'turning';
        const t = slow ? span(k, 0.16, 0.66) : span(k, 0, 0.86);
        this.painter.draw(ctx, { index: beat.index, t });
        // The turning point is shown by light, so that no zone ever leaves the picture.
        if (slow) {
          const power = still ? 1 : easeInOut(span(k, 0, 0.2)) * (1 - easeInOut(span(k, 0.86, 1)));
          const breath = still ? 0.5 : 0.5 + 0.5 * Math.sin(s * 5);
          this.painter.light(ctx, this.painter.changed(beat.index), power, still ? 1 : span(k, 0.14, 0.5), breath);
        }
        this.panel(ctx);
        this.turn(ctx, beat.index, beat.index - 1 + easeInOut(t), slow, slow ? easeOut(span(s, 0.1, 0.6)) : 1);
        break;
      }
      case 'result':
        this.painter.draw(ctx, { index: last });
        this.panel(ctx);
        this.result(ctx, s);
        break;
      case 'award':
        this.painter.draw(ctx, { index: last });
        this.award(ctx, beat.award, s, still);
    }
    if (still) return;
    // Opens from the dark, and the cut to the awards goes through it.
    const dark = beat.kind === 'title' ? 1 - span(s, 0, 0.5)
      : time >= this.beats[this.beats.length - 1].to - 0.35 ? span(time, this.beats[this.beats.length - 1].to - 0.35, this.beats[this.beats.length - 1].to) : 0;
    if (dark > 0) {
      ctx.globalAlpha = dark;
      ctx.fillStyle = DEEP;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }

  /** The dark ground that words stand on. */
  private panel(ctx: CanvasRenderingContext2D): void {
    const { w, h, layout: { tall, board, side, u } } = this;
    if (tall) {
      const y = board.y + board.h;
      shade(ctx, { x: 0, y, w, h: h - y }, [0, y], [0, side.y + u], 0.96);
    } else {
      const x = side.x - u * 5;
      shade(ctx, { x, y: 0, w: w - x, h }, [x, 0], [side.x + u * 3, 0], 0.94);
    }
  }

  private title(ctx: CanvasRenderingContext2D, s: number, still: boolean): void {
    const { record, w, h, layout: { u, tall } } = this;
    if (tall) this.panel(ctx);
    ctx.fillStyle = 'rgba(6,13,24,0.62)';
    ctx.fillRect(0, 0, w, h);
    const r = tall ? w * 0.17 : Math.min(h * 0.15, w * 0.09);
    const y = h * 0.3;
    const pop = still ? 1 : Math.max(0.01, easeOutBack(span(s, 0.15, 0.75)));
    drawEmblem(ctx, record.faction, w / 2, y, r * pop);
    const rise = easeOut(span(s, 0.45, 1));
    ctx.globalAlpha = rise;
    const width = Math.min(w - u * 3, u * 34);
    const x = (w - width) / 2;
    const under = write(ctx, filmTitle(record), x, y + r + u * 1.3 + (1 - rise) * u, width,
      { size: u * (tall ? 2.3 : 2.7), least: u * 1.3, lines: 2, family: SERIF, align: 'center', color: '#ffffff', lead: 1.12 });
    ctx.globalAlpha = easeOut(span(s, 0.8, 1.3));
    const facts = [nameOf(record.faction), difficultyName(record), plural(record.outcome.turn, 'turn')];
    write(ctx, facts.join('  ·  '), x, under + u * 0.7, width, { size: u * 1.1, lines: 2, align: 'center', color: DIM });
    ctx.globalAlpha = 1;
  }

  private turn(ctx: CanvasRenderingContext2D, index: number, pos: number, turning: boolean, show: number): void {
    const { record, layout: { u, side, tall } } = this;
    const row = record.turns[index];
    let y = side.y;
    ctx.textBaseline = 'alphabetic';
    if (turning) {
      setFont(ctx, u * 0.95, 800);
      const label = `TURNING POINT  ·  TURN ${row.turn}`;
      const wide = Math.min(side.w, ctx.measureText(label).width + u * 1.4);
      roundRect(ctx, { x: side.x, y, w: wide * show, h: u * 1.9 }, u * 0.3);
      ctx.fillStyle = GOLD;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#241a02';
      ctx.fillText(label, side.x + u * 0.7, y + u * 1.28);
      ctx.restore();
      y += u * 2.5;
      ctx.globalAlpha = show;
      write(ctx, record.turningPoint?.text ?? '', side.x, y, side.w,
        { size: u * (tall ? 1.2 : 1.32), least: u * 0.95, lines: tall ? 4 : 6, weight: 650, color: '#ffffff' });
      ctx.globalAlpha = 1;
    } else {
      write(ctx, `Turn ${row.turn}`, side.x, y, side.w, { size: u * (tall ? 1.7 : 2.4), weight: 800, color: '#ffffff', lead: 1.1 });
      if (tall) write(ctx, dateOf(record, row.turn), side.x, y + u * 0.45, side.w, { size: u * 1.05, weight: 600, color: DIM, align: 'right' });
      else write(ctx, dateOf(record, row.turn), side.x, y + u * 2.7, side.w, { size: u * 1.15, weight: 600, color: DIM });
      y += u * (tall ? 2.2 : 4.7);
      const most = tall || side.h < u * 26 ? 1 : 2;
      row.notes.slice(0, most).forEach(note => {
        ctx.fillStyle = 'rgba(108,198,255,0.8)';
        ctx.fillRect(side.x, y + u * 0.18, u * 0.18, u * 1.05);
        y = write(ctx, note, side.x + u * 0.7, y, side.w - u * 0.7, { size: u * 1.05, least: u * 0.9, lines: 2, weight: 600, color: INK }) + u * 0.4;
      });
    }
    const height = tall ? Math.max(u * 7.5, side.h - u * 7.6) : Math.min(side.h * 0.52, side.w * 0.8);
    drawRace(ctx, { x: side.x, y: side.y + side.h - height, w: side.w, h: height }, record, pos, u * 0.95);
  }

  private result(ctx: CanvasRenderingContext2D, s: number): void {
    const { record, layout: { u, side, tall } } = this;
    const { outcome, table } = record;
    const r = u * (tall ? 2 : 3);
    const show = easeOut(span(s, 0, 0.5));
    drawEmblem(ctx, outcome.winner, side.x + r, side.y + r * 0.95, r * Math.max(0.01, easeOutBack(span(s, 0, 0.5))));
    ctx.globalAlpha = show;
    let y: number;
    if (tall) {
      y = write(ctx, headlineOf(record), side.x + r * 2.5, side.y, side.w - r * 2.5, { size: u * 1.7, least: u * 1.1, lines: 1, family: SERIF, color: '#ffffff' });
      y = write(ctx, howOf(record), side.x + r * 2.5, y, side.w - r * 2.5, { size: u, least: u * 0.85, lines: 3, weight: 600, color: DIM });
      y = Math.max(y, side.y + r * 2) + u * 0.7;
    } else {
      y = write(ctx, headlineOf(record), side.x, side.y + r * 2 + u * 0.6, side.w, { size: u * 2.2, least: u * 1.4, lines: 2, family: SERIF, color: '#ffffff', lead: 1.1 });
      y = write(ctx, howOf(record), side.x, y + u * 0.4, side.w, { size: u * 1.08, least: u * 0.9, lines: 4, weight: 600, color: DIM }) + u;
    }
    ctx.globalAlpha = 1;
    const room = side.y + side.h - y;
    const rowH = clamp(room / table.length, u * 1.45, u * 2.7);
    const top = Math.max(1, ...table.map(t => t.points));
    table.forEach((t, i) => {
      const k = easeOut(span(s, 0.35 + i * 0.14, 1.1 + i * 0.14));
      if (k <= 0) return;
      const ry = y + i * rowH;
      const bh = rowH - u * 0.35;
      ctx.globalAlpha = Math.min(1, k * 2);
      roundRect(ctx, { x: side.x, y: ry, w: side.w, h: bh }, 4);
      ctx.fillStyle = t.faction === record.faction ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.055)';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = rgba(factionColor(t.faction), 0.42);
      ctx.fillRect(side.x, ry, side.w * (Math.max(0, t.points) / top) * k, bh);
      ctx.fillStyle = factionColor(t.faction);
      ctx.fillRect(side.x, ry, u * 0.28, bh);
      ctx.restore();
      ctx.textBaseline = 'middle';
      setFont(ctx, u * 1.05, 800);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${i + 1}  ${nameOf(t.faction)}`, side.x + u * 0.8, ry + bh / 2 + 1);
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.round(t.points * k)), side.x + side.w - u * 0.6, ry + bh / 2 + 1);
      setFont(ctx, u * 0.85, 600);
      ctx.fillStyle = INK;
      ctx.fillText(plural(t.zones, 'zone'), side.x + side.w - u * 4, ry + bh / 2 + 1);
    });
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
  }

  private award(ctx: CanvasRenderingContext2D, index: number, s: number, still: boolean): void {
    const { record, w, h, layout: { u, tall } } = this;
    const award = record.awards[index];
    const color = factionColor(award.faction);
    if (tall) this.panel(ctx);
    ctx.fillStyle = `rgba(6,13,24,${index === 0 && !still ? 0.82 * easeOut(span(s, 0, 0.4)) : 0.82})`;
    ctx.fillRect(0, 0, w, h);
    const r = tall ? w * 0.19 : Math.min(h * 0.16, w * 0.1);
    const [cx, cy] = [w / 2, h * (tall ? 0.34 : 0.3)];
    // Rays behind the badge
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(still ? 0 : s * 0.16);
    const glow = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 3.1);
    glow.addColorStop(0, rgba(color, 0.42));
    glow.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = glow;
    ctx.globalAlpha = easeOut(span(s, 0.1, 0.7));
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * 3.1, (i * TAU) / 12, (i * TAU) / 12 + 0.27);
      ctx.fill();
    }
    ctx.restore();
    drawEmblem(ctx, award.faction, cx, cy, r * (still ? 1 : Math.max(0.01, easeOutBack(span(s, 0, 0.45)))));

    const width = Math.min(w - u * 3, u * 33);
    const x = (w - width) / 2;
    const rise = easeOut(span(s, 0.25, 0.65));
    ctx.globalAlpha = rise;
    let y = cy + r + u * 0.9 + (1 - rise) * u * 0.8;
    y = write(ctx, `Award ${index + 1} of ${record.awards.length}  ·  ${nameOf(award.faction)}`, x, y, width,
      { size: u * 1.02, align: 'center', color: DIM, lines: 1 });
    y = write(ctx, award.title, x, y + u * 0.2, width,
      { size: u * (tall ? 2 : 2.4), least: u * 1.2, lines: 2, family: SERIF, align: 'center', color: GOLD, lead: 1.14 });
    ctx.globalAlpha = easeOut(span(s, 0.5, 0.95));
    write(ctx, award.text, x, y + u * 0.6, width, { size: u * 1.25, least: u, lines: 6, weight: 600, align: 'center', color: INK, lead: 1.35 });
    ctx.globalAlpha = 1;
  }
}
