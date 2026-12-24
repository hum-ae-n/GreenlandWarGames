import { describe, expect, it } from 'vitest';
import { SECTION_KEYS, SHORTCUTS, shortcutFor } from '../../src/features/shortcuts/keys';
import type { KeyPress } from '../../src/features/shortcuts/keys';

const press = (key: string, more: Partial<KeyPress> = {}): KeyPress => ({
  key, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, repeat: false, target: { tagName: 'BODY' }, ...more,
});
const open = { covered: false, on: true };

describe('the shortcut table', () => {
  it('answers every key it lists', () => {
    SHORTCUTS.forEach(({ key, shift, run }) => {
      expect(shortcutFor(press(key, { shiftKey: shift ?? false }), open)).toEqual(run);
    });
  });

  it('uses no key twice', () => {
    const keys = SHORTCUTS.map(s => `${s.key}|${s.shift ?? false}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('has 1 to 6 for the sections', () => {
    expect(SECTION_KEYS.map(s => s.key)).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('tells N from Shift and N, and does not mind Caps Lock', () => {
    expect(shortcutFor(press('n'), open)).toEqual({ type: 'zone', step: 1 });
    expect(shortcutFor(press('N'), open)).toEqual({ type: 'zone', step: 1 });
    expect(shortcutFor(press('N', { shiftKey: true }), open)).toEqual({ type: 'zone', step: -1 });
    expect(shortcutFor(press('E'), open)).toEqual({ type: 'endTurn' });
  });

  it('knows ? on a keyboard that needs Shift for it', () => {
    expect(shortcutFor(press('?', { shiftKey: true }), open)).toEqual({ type: 'list' });
  });

  it('leaves other keys alone', () => {
    ['a', ' ', 'Enter', 'Tab', '7', '0', 'ArrowLeft'].forEach(key => expect(shortcutFor(press(key), open)).toBeNull());
  });
});

describe('when shortcuts stay quiet', () => {
  const every = SHORTCUTS.map(s => press(s.key, { shiftKey: s.shift ?? false }));

  it('while something is typed', () => {
    const fields = [
      { tagName: 'INPUT', type: 'text' }, { tagName: 'INPUT', type: 'number' }, { tagName: 'INPUT' },
      { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }, { tagName: 'DIV', isContentEditable: true },
    ];
    fields.forEach(target => every.forEach(p => expect(shortcutFor({ ...p, target }, open)).toBeNull()));
    every.forEach(p => expect(shortcutFor({ ...p, isComposing: true }, open)).toBeNull());
  });

  it('but not on a slider, a switch or a button', () => {
    const controls = [{ tagName: 'INPUT', type: 'range' }, { tagName: 'INPUT', type: 'checkbox' }, { tagName: 'BUTTON' }];
    controls.forEach(target => expect(shortcutFor(press('e', { target }), open)).toEqual({ type: 'endTurn' }));
  });

  it('with Ctrl, Alt or Meta', () => {
    (['ctrlKey', 'altKey', 'metaKey'] as const).forEach(held =>
      every.forEach(p => expect(shortcutFor({ ...p, [held]: true }, open)).toBeNull()));
  });

  it('while a dialog, a film or a battle is open', () => {
    every.forEach(p => expect(shortcutFor(p, { covered: true, on: true })).toBeNull());
  });

  it('on a held key, and on one that something else has used', () => {
    every.forEach(p => expect(shortcutFor({ ...p, repeat: true }, open)).toBeNull());
    every.forEach(p => expect(shortcutFor({ ...p, defaultPrevented: true }, open)).toBeNull());
  });

  it('when they are switched off, except Escape', () => {
    const live = every.map(p => shortcutFor(p, { covered: false, on: false })).filter(Boolean);
    expect(live).toEqual([{ type: 'close' }]);
  });
});
