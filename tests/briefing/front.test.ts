import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../feedback/fakes';
import type { LeaderLine } from '../../src/app/moments';
import { FRAME_WORDS, NOTE_WORDS, WORDS, noteLine, roomOn } from '../../src/features/briefing/front';
import type { Hook } from '../../src/features/briefing/hook';
import { punch, wordsIn } from '../../src/features/feedback/punch';
import { play, POWERS } from '../news/play';

vi.setConfig({ testTimeout: 400_000 });
vi.stubGlobal('localStorage', new FakeStorage());
const { automaticLine, loadLateLines } = await import('../../src/app/leaderLines');
const { frontOf } = await import('../../src/features/briefing/front');
const { forwardHook } = await import('../../src/features/briefing/hook');
const { speakersOf } = await import('../../src/features/briefing/voices');
const { gagFor } = await import('../../src/features/gags');
const { editionFor } = await import('../../src/features/news/edition');
beforeAll(loadLateLines);

describe('what is in view when a turn is over', () => {
  it('stays inside its words over whole matches, and everybody gets the stage', () => {
    const heard: Record<string, number> = {};
    let turns = 0;
    let silent = 0;
    POWERS.forEach((faction, i) => {
      let last = 0;
      play(faction, i + 1, {
        onTurn: (_, after, events) => {
          if (after.game.outcome) return;
          const spoken = automaticLine(after, events, last, true);
          if (spoken) last = after.game.turn;
          const line: LeaderLine | undefined = spoken?.kind === 'leader' ? { leaderId: spoken.leaderId, message: spoken.message, tone: spoken.tone } : undefined;
          const turn = after.game.turn - 1;
          const hook = forwardHook(after);
          const speakers = speakersOf(after, editionFor(after, turn), gagFor(after, events), line);
          const question = after.game.activeCrisis?.title;
          const { warning, voice } = frontOf(turn, hook, question, speakers, roomOn(turn));
          const all = wordsIn([warning, voice?.caption, voice?.text, question && `Next: ${question}`].filter(Boolean).join(' ')) + FRAME_WORDS;
          expect(all, `turn ${turn}: ${warning} / ${voice?.text}`).toBeLessThanOrEqual(turn <= WORDS.earlyTurns ? WORDS.early : WORDS.later);
          if (hook.tone !== 'good') expect(warning).toBeTruthy();
          // Nothing is lost: what does not stand in front is the rest.
          if (voice) expect(speakers.some(s => s.kind === voice.kind && s.text === [voice.text, voice.rest].filter(Boolean).join(' '))).toBe(true);
          turns++;
          if (voice) heard[voice.kind] = (heard[voice.kind] ?? 0) + 1;
          else silent++;
          // The note after a quiet turn: one line, whole, and never a joke in place of a danger.
          const note = noteLine(turn, hook, speakers);
          if (note) expect(wordsIn(note.text), note.text).toBeLessThanOrEqual(NOTE_WORDS);
          if (note && note.kind !== 'ahead') expect(speakers.map(s => s.text)).toContain(note.text);
          if (note && hook.tone === 'bad' && wordsIn(hook.short ?? hook.title) <= NOTE_WORDS) expect(note.kind).toBe('ahead');
        },
      });
    });
    expect(turns).toBeGreaterThan(50);
    expect(silent / turns).toBeLessThan(0.15);
    for (const kind of ['news', 'odds', 'gag', 'leader']) expect(heard[kind] ?? 0, `${kind} of ${JSON.stringify(heard)}`).toBeGreaterThan(turns * 0.08);
  });

  it('gives up good news before the end of a joke, and never a warning', () => {
    const hook = (tone: Hook['tone']): Hook => ({ kind: 'gap', tone, icon: 'flag', title: 'Ten points behind the leader', text: '' });
    const joke = { kind: 'gag' as const, caption: 'Meanwhile', text: 'one two three four five six seven eight.' };
    expect(frontOf(2, hook('good'), undefined, [joke], 10)).toMatchObject({ warning: null, voice: { rest: '' } });
    expect(frontOf(2, hook('bad'), undefined, [joke], 10).warning).toBeTruthy();
  });

  it('does not print the question as a headline as well', () => {
    const hook: Hook = { kind: 'gap', tone: 'bad', icon: 'flag', title: 'Trouble', text: '' };
    expect(frontOf(0, hook, 'Boats in the ice', [{ kind: 'news', caption: 'Tick', text: 'PANIC! Boats in the ice.' }], 30).voice).toBeNull();
  });
});

describe('a line and its rest', () => {
  it('are the whole text, cut only between sentences', () => {
    const text = 'It went up 4.5 points. Nobody asked why. "We did not ask either." The end.';
    for (const most of [1, 5, 9, 40]) {
      const { front, rest } = punch(text, most);
      expect([front, rest].filter(Boolean).join(' ')).toBe(text);
      expect(front).toMatch(/[.!?"]$/);
    }
    expect(punch(text, 1).front).toBe('It went up 4.5 points.');
  });
});
