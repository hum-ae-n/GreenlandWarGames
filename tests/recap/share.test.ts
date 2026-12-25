import { describe, expect, it } from 'vitest';
import { buildRecord } from '../../src/features/recap/build';
import { leaderOf } from '../../src/features/recap/record';
import type { MatchRecord } from '../../src/features/recap/record';
import { beatAt, lengthOf, scriptOf, stillsOf } from '../../src/features/recap/script';
import { fileName, gameAddress, leaderStrip, shareText } from '../../src/features/recap/shareText';
import { mendLength } from '../../src/features/recap/video';
import { playMatch } from '../engine/bots';
import { PLAYED_AT, collapseAt } from './matches';

const plain = [1, 2, 3, 4].map(seed => buildRecord(playMatch('usa', seed, 'competent').session, PLAYED_AT)!);
const daily = (record: MatchRecord): MatchRecord => ({ ...record, daily: '2026-05-31' });

describe('the text to share', () => {
  it('has one square per turn for who led', () => {
    for (const record of plain) {
      const strip = [...leaderStrip(record).join('')];
      expect(strip.length).toBe(record.outcome.turn);
      const color = { usa: '🟦', russia: '🟥', china: '🟨', eu: '🟪' } as Record<string, string>;
      record.turns.slice(1).forEach((t, i) => expect(strip[i]).toBe(color[leaderOf(t) ?? ''] ?? '⬜'));
    }
  });

  it('has result, points, difficulty and seed', () => {
    const [record] = plain;
    const text = shareText(record, 'https://example.org/');
    expect(text).toContain(String(record.table.find(r => r.faction === 'usa')!.points));
    expect(text).toContain(`Seed ${record.seed}`);
    expect(text).toContain('Diplomat');
    expect(text.endsWith('https://example.org/')).toBe(true);
    expect(text.length).toBeLessThan(500);
  });

  it('gives nothing away about a daily', () => {
    for (const record of plain.map(daily)) {
      const text = shareText(record, null);
      expect(text).toContain('31 May 2026');
      record.awards.forEach(a => {
        expect(text).not.toContain(a.title);
        expect(text).not.toContain(a.text);
      });
      record.turns.flatMap(t => t.notes).forEach(note => expect(text).not.toContain(note));
      if (record.turningPoint) expect(text).not.toContain(record.turningPoint.text);
      expect(text).not.toMatch(/turning|award/i);
      // Everything but squares, numbers and the fixed lines stays the same whatever happened in the match.
      const other = { ...record, turns: record.turns.map(t => ({ ...t, notes: ['Something else'] })), awards: [], turningPoint: null };
      expect(shareText(other, null)).toBe(text);
    }
  });

  it('names an address only when others can open it', () => {
    const at = (href: string): string | null => gameAddress(new URL(href) as unknown as Location);
    expect(at('https://play.example.org/arctic/index.html?x=1')).toBe('https://play.example.org/arctic/');
    ['http://localhost:4173/', 'http://192.168.0.4/', 'file:///home/a/index.html', 'http://box.local/'].forEach(u => expect(at(u)).toBeNull());
  });

  it('makes a file name that every system takes', () => {
    expect(fileName(daily(plain[0]), 'png')).toMatch(/^[a-z0-9-]+\.png$/);
  });
});

describe('the film', () => {
  it('runs 20 to 40 seconds, and the video 10 to 20', () => {
    for (const record of plain) {
      const film = lengthOf(scriptOf(record, 'film'));
      expect(film).toBeGreaterThanOrEqual(20);
      expect(film).toBeLessThanOrEqual(40);
      const clip = lengthOf(scriptOf(record, 'clip'));
      expect(clip).toBeGreaterThanOrEqual(10);
      expect(clip).toBeLessThanOrEqual(20);
    }
  });

  it('is shorter for a short match, and shows every turn and award once', () => {
    const short = buildRecord(collapseAt('eu', 2, 9), PLAYED_AT)!;
    expect(lengthOf(scriptOf(short, 'film'))).toBeLessThan(lengthOf(scriptOf(plain[0], 'film')) - 8);
    for (const record of [short, ...plain]) {
      const beats = scriptOf(record, 'film');
      expect(beats.flatMap(b => ('index' in b ? [b.index] : []))).toEqual(record.turns.slice(1).map((_, i) => i + 1));
      expect(beats.filter(b => b.kind === 'award').length).toBe(record.awards.length);
      expect(beats.every((b, i) => b.to > b.from && b.from === (i ? beats[i - 1].to : 0))).toBe(true);
      expect(stillsOf(beats).length).toBe(2 + record.awards.length + (record.turningPoint ? 1 : 0));
      expect(beatAt(beats, 1e9)).toBe(beats[beats.length - 1]);
    }
  });
});

describe('the length of a saved MP4', () => {
  const header = (name: string, units: number, length: number): number[] => {
    const box = new DataView(new ArrayBuffer(44));
    [...name].forEach((c, i) => box.setUint8(4 + i, c.charCodeAt(0)));
    box.setUint8(8, 1);
    box.setUint32(28, units);
    box.setBigUint64(32, BigInt(length));
    return [...new Uint8Array(box.buffer)];
  };
  const trackLength = (file: Uint8Array): bigint => new DataView(file.buffer).getBigUint64(44 + 32);

  it('is put right when the track has it in the wrong units, and otherwise left alone', () => {
    const file = (track: number): Uint8Array => new Uint8Array([...header('mvhd', 1000, 17630), ...header('mdhd', 30000, track), ...Array(60).fill(0)]);
    expect(trackLength(mendLength(file(17630)))).toBe(528900n);
    expect(trackLength(mendLength(file(528900)))).toBe(528900n);
    expect(mendLength(new Uint8Array(500))).toEqual(new Uint8Array(500));
  });
});
