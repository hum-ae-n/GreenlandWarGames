import { describe, expect, it } from 'vitest';
import { ZONE_FACTS } from '../../src/data/zoneFacts';
import { ZONES } from '../../src/data/zones';

describe('a line for every zone', () => {
  it('has one for each zone and none for a zone that is not there', () => {
    expect(Object.keys(ZONE_FACTS).sort()).toEqual(Object.keys(ZONES).sort());
  });

  it.each(Object.entries(ZONE_FACTS))('%s is short enough to read at a glance', (_, line) => {
    expect(line.length).toBeGreaterThan(10);
    expect(line.length).toBeLessThanOrEqual(110);
    expect(line).toMatch(/[.!?]$/);
  });
});
