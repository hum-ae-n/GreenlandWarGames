import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/features/title/NewGame.css', 'utf8');

describe('the new game on a phone on its side (ISS-375)', () => {
  it('puts the start button under the name, above the small print', () => {
    const low = css.slice(css.indexOf('@media (max-height: 500px) and (min-width: 601px)'), css.indexOf('@media (max-width: 600px)'));
    expect(low).toMatch(/\.pick--new \.pick-start \{ order: 1;/);
    expect(low).toMatch(/\.pick--new \.pick-body \{ order: 2; \}/);
    expect(low).toMatch(/\.pick--new \.pick-art \{ height: 44px; \}/);
  });
});
