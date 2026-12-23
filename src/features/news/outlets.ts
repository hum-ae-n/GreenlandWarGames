/** The three fictional newsrooms that cover the Arctic. Each has its own slant. */
export type OutletId = 'saltwind' | 'tick' | 'flag';

export interface Outlet {
  id: OutletId;
  name: string;
  /** Short form for tight places such as the ticker. */
  short: string;
  motto: string;
  color: string;
}

/** Also the order in which every template list is written. */
export const OUTLET_ORDER: readonly OutletId[] = ['saltwind', 'tick', 'flag'];

export const OUTLETS: Record<OutletId, Outlet> = {
  /** A cautious public broadcaster: never sure, always fair. */
  saltwind: {
    id: 'saltwind',
    name: 'Saltwind Public Broadcasting',
    short: 'Saltwind',
    motto: 'What we know so far',
    color: 'var(--accent)',
  },
  /** A loud market channel: everything is a price. */
  tick: {
    id: 'tick',
    name: 'Boreal Tick',
    short: 'Boreal Tick',
    motto: 'Cold water, hot money',
    color: 'var(--warn)',
  },
  /** A state-friendly bulletin: whoever acts was right to. */
  flag: {
    id: 'flag',
    name: 'The Steady Flag',
    short: 'Steady Flag',
    motto: 'Everything is in hand',
    color: '#ff9a8a',
  },
};
