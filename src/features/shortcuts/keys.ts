/** The one table of shortcuts. The key handler and the list under "?" both read it. */

/** 1 to 6, in the order in which the screen shows them. */
export const SECTION_KEYS = [
  { key: '1', id: 'actions', label: 'Actions' },
  { key: '2', id: 'military', label: 'Military' },
  { key: '3', id: 'log', label: 'Log' },
  { key: '4', id: 'economy', label: 'Economy' },
  { key: '5', id: 'tech', label: 'Technology' },
  { key: '6', id: 'objectives', label: 'Objectives' },
] as const;

export type ShortcutSection = (typeof SECTION_KEYS)[number]['id'];

export type Shortcut =
  | { type: 'endTurn' | 'undo' | 'music' | 'photo' | 'list' | 'close' }
  /** 1 for the next zone of interest, -1 for the one before. */
  | { type: 'zone'; step: 1 | -1 }
  | { type: 'section'; id: ShortcutSection };

export interface ShortcutRow {
  /** What the list shows on the key caps. */
  caps: string[];
  /** What the event calls the key, in lower case. */
  key: string;
  shift?: boolean;
  does: string;
  group: 'Turn' | 'Map' | 'Sections' | 'Game';
  run: Shortcut;
}

export const SHORTCUTS: ShortcutRow[] = [
  { caps: ['E'], key: 'e', does: 'End turn', group: 'Turn', run: { type: 'endTurn' } },
  { caps: ['U'], key: 'u', does: 'Undo the last order', group: 'Turn', run: { type: 'undo' } },
  { caps: ['N'], key: 'n', shift: false, does: 'Next important zone', group: 'Map', run: { type: 'zone', step: 1 } },
  { caps: ['Shift', 'N'], key: 'n', shift: true, does: 'The one before', group: 'Map', run: { type: 'zone', step: -1 } },
  { caps: ['P'], key: 'p', does: 'Photo mode', group: 'Map', run: { type: 'photo' } },
  ...SECTION_KEYS.map(({ key, id, label }): ShortcutRow => ({ caps: [key], key, does: label, group: 'Sections', run: { type: 'section', id } })),
  { caps: ['M'], key: 'm', does: 'Music on or off', group: 'Game', run: { type: 'music' } },
  { caps: ['?'], key: '?', does: 'This list', group: 'Game', run: { type: 'list' } },
  { caps: ['Esc'], key: 'escape', does: 'Close', group: 'Game', run: { type: 'close' } },
];

/** The parts of a keyboard event that decide. */
export interface KeyPress {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  repeat: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
  target: unknown;
}

/** Inputs that take no letters or digits. */
const SILENT_INPUTS = ['checkbox', 'radio', 'range', 'button', 'submit', 'reset'];

/** The focus is in something that takes text, or in a list that jumps to the letter typed. */
const isTyping = (target: unknown): boolean => {
  const { tagName, type, isContentEditable } = (target ?? {}) as { tagName?: string; type?: string; isContentEditable?: boolean };
  if (isContentEditable) return true;
  if (tagName === 'INPUT') return !SILENT_INPUTS.includes(type ?? 'text');
  return tagName === 'TEXTAREA' || tagName === 'SELECT';
};

export interface KeyContext {
  /** A dialog, a film, a battle or photo mode has the screen. */
  covered: boolean;
  /** The setting "Keyboard shortcuts". Escape works without it. */
  on: boolean;
}

/** What a key press asks for, or null when it is not for us. */
export const shortcutFor = (press: KeyPress, { covered, on }: KeyContext): Shortcut | null => {
  if (covered || press.defaultPrevented || press.repeat || press.isComposing) return null;
  if (press.ctrlKey || press.altKey || press.metaKey || isTyping(press.target)) return null;
  const key = press.key.toLowerCase();
  const row = SHORTCUTS.find(s => s.key === key && (s.shift === undefined || s.shift === press.shiftKey));
  return row && (on || row.run.type === 'close') ? row.run : null;
};
