// What the walkthrough finds in the panels, what a crisis card shows once an answer is chosen, and the new page of How to play.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ActionPanel } from '../../src/components/ActionPanel';
import { CrisisModal } from '../../src/components/CrisisModal';
import { Tutorial } from '../../src/components/Tutorial';
import { PLAYABLE_FACTIONS } from '../../src/data/factions';
import { wordsIn as wordsOfText } from '../../src/features/feedback/punch';
import { policiesOf } from '../../src/game/actions';
import { CRISES, createBoatsInIceCrisis } from '../../src/game/drama';
import { createSession } from '../../src/game/session';
import type { CrisisEventState } from '../../src/types/game';
import { wordsIn } from '../coplay/names';

vi.setConfig({ testTimeout: 60_000 });

/** A component renders here without a browser, so a state that a press would set is handed to it instead: by its turn in line. */
const preset = vi.hoisted(() => ({ at: -1, value: null as unknown, count: 0 }));
vi.mock('react', async original => {
  const react = await original<typeof import('react')>();
  const useState = (initial?: unknown): unknown => {
    const own = react.useState(initial);
    return preset.count++ === preset.at ? [preset.value, own[1]] : own;
  };
  const useSyncExternalStore = <T,>(_: unknown, snapshot: () => T): T => snapshot();
  return { ...react, default: { ...react, useState, useSyncExternalStore }, useState, useSyncExternalStore };
});
vi.mock('../../src/features/map/emblems', async original => ({
  ...await original<typeof import('../../src/features/map/emblems')>(), emblemUrl: () => '',
}));

const nothing = (): undefined => undefined;
const ok = () => ({ ok: true, events: [] }) as never;
const withState = (at: number, value: unknown, render: () => string): string => {
  Object.assign(preset, { at, value, count: 0 });
  try { return render(); } finally { preset.at = -1; }
};

describe('the first policy of the walkthrough (ISS-377)', () => {
  it.each(PLAYABLE_FACTIONS)('is a peaceful trade for %s, never an order to the military', faction => {
    for (const seed of [1, 2, 3, 4]) {
      const session = createSession(faction, seed, { guided: true });
      const html = renderToStaticMarkup(createElement(ActionPanel, { session, dispatch: ok, selectedZone: null }));
      const marked = [...html.matchAll(/<button[^>]*data-guide="policy"[^>]*>/g)].map(m => /aria-label="([^"]+)"/.exec(m[0])![1]);
      expect(marked).toHaveLength(1);
      const action = policiesOf(faction).find(a => a.name === marked[0])!;
      expect(action.category).toBe('economic');
      expect(action.needsTarget || action.needsOwnZone || action.military).toBeFalsy();
    }
  });
});

describe('a crisis (ISS-374, ISS-364)', () => {
  const crises = (): CrisisEventState[] => {
    const { game } = createSession('usa', 3);
    game.turn = 6;
    game.zones.greenland_south.controller = 'usa';
    return [...CRISES.filter(c => !c.when || c.when(game)).map(c => c.make(game)), createBoatsInIceCrisis(game)] as unknown as CrisisEventState[];
  };
  const card = (crisis: CrisisEventState): string => renderToStaticMarkup(<CrisisModal crisis={crisis} dispatch={ok} onClose={nothing} />);
  /** The second state of the card is the chosen answer. */
  const chosen = (crisis: CrisisEventState, i: number): string => withState(1, crisis.choices[i], () => card(crisis));

  it('draws a sure thing as a full bar, not as a tick that looks like a choice', () => {
    for (const crisis of crises()) {
      const html = card(crisis);
      expect(html).not.toContain('crisis-odds-sure');
      for (const choice of crisis.choices) {
        if (choice.successChance === undefined) expect(html).toContain('aria-label="Always works"><b>100%</b>');
      }
      expect(html).not.toContain('Chosen');
    }
  });

  it('marks the chosen answer and says so', () => {
    const [crisis] = crises();
    const html = chosen(crisis, 1);
    expect(html.match(/crisis-choice-on/g)).toHaveLength(1);
    expect(html.match(/aria-description="Chosen"/g)).toHaveLength(1);
    expect(html).toContain('<span class="crisis-sr"> Chosen</span>');
  });

  it('keeps at most 40 words in view once an answer is chosen, with every name still there', () => {
    for (const crisis of crises()) crisis.choices.forEach((choice, i) => {
      const html = chosen(crisis, i);
      // What is kept for screen readers only is not in view.
      const seen = html.replace(/<span class="crisis-sr">[^<]*<\/span>/g, '').replace(/<span class="sign__sr">[^<]*<\/span>/g, '');
      expect(wordsIn(seen), `${crisis.title}: ${choice.label}`).toBeLessThanOrEqual(40);
      // The joke stays whole.
      expect(wordsOfText(choice.description)).toBeGreaterThan(0);
      expect(html).toContain(choice.description.slice(0, 20).replace(/'/g, '&#x27;'));
      crisis.choices.forEach(other => expect(html).toContain(`aria-label="${other.label.replace(/'/g, '&#x27;')}"`));
      expect(html).toContain('Confirm answer');
    });
  });
});

describe('How to play on landmarks', () => {
  it('has a tile, and at most 34 words on its page', () => {
    const hub = renderToStaticMarkup(<Tutorial onComplete={nothing} />);
    expect(hub).toContain('<span>Landmarks</span>');
    // The first state of the window is the page that is open.
    const page = withState(0, 'landmarks', () => renderToStaticMarkup(<Tutorial onComplete={nothing} />));
    expect(page).toContain('whoever takes it');
    expect(wordsIn(page)).toBeLessThanOrEqual(34);
  });
});
