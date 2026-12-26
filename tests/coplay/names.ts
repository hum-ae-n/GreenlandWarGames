// Accessible names out of rendered markup, for tests that have no browser. Knows what the markup of this game uses, and no more.

interface Node { tag: string; attrs: Record<string, string>; children: (Node | string)[]; parent: Node | null }

const VOID = new Set(['input', 'br', 'img', 'hr', 'path', 'circle', 'rect', 'use', 'line', 'polygon', 'ellipse']);
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#x27': "'", '#39': "'", nbsp: ' ' };
const plain = (text: string): string => text.replace(/&(#?\w+);/g, (all, name: string) => ENTITIES[name] ?? all);

const parse = (html: string): Node => {
  const root: Node = { tag: '', attrs: {}, children: [], parent: null };
  let at = root;
  for (const [, comment, close, open, attrs, selfClosed, text] of
    html.matchAll(/(<!--[\s\S]*?-->)|<\/([\w-]+)>|<([\w-]+)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g)) {
    if (comment) continue;
    if (close) {
      if (at.tag === close && at.parent) at = at.parent;
    } else if (open) {
      const found = Object.fromEntries([...(attrs ?? '').matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map(m => [m[1], plain(m[2] ?? '')]));
      const node: Node = { tag: open, attrs: found, children: [], parent: at };
      at.children.push(node);
      if (!selfClosed && !VOID.has(open)) at = node;
    } else if (text) at.children.push(plain(text));
  }
  return root;
};

const all = (node: Node): Node[] => node.children.flatMap(c => (typeof c === 'string' ? [] : [c, ...all(c)]));
const tidy = (text: string): string => text.replace(/\s+/g, ' ').trim();
const INLINE = new Set(['i', 'b', 'em', 'u', 'strong', 'span']);

const textOf = (node: Node): string => node.children.map(c => {
  if (typeof c === 'string') return c;
  if (c.attrs['aria-hidden'] === 'true' || c.tag === 'script' || c.tag === 'style') return '';
  const own = c.attrs['aria-label'] ?? (c.tag === 'svg' ? '' : textOf(c));
  return INLINE.has(c.tag) ? own : ` ${own} `;
}).join('');

const CONTROLS = new Set(['button', 'a', 'input', 'select', 'textarea', 'summary']);
const ROLES = new Set(['button', 'radio', 'checkbox', 'tab', 'link']);

export interface FoundControl { name: string; tag: string; disabled: boolean }

/** Every control in the markup with the name that assistive technology, or an agent, reads. */
export const controlsIn = (html: string): FoundControl[] => {
  const nodes = all(parse(html));
  const byId = (id: string): Node | undefined => nodes.find(n => n.attrs.id === id);
  const nameOf = (node: Node): string => {
    const { attrs } = node;
    if (attrs['aria-labelledby']) return tidy(attrs['aria-labelledby'].split(' ').map(id => { const n = byId(id); return n ? textOf(n) : ''; }).join(' '));
    if (attrs['aria-label']) return tidy(attrs['aria-label']);
    if (['input', 'select', 'textarea'].includes(node.tag)) {
      for (let up = node.parent; up; up = up.parent) if (up.tag === 'label') return tidy(textOf(up));
      const label = nodes.find(n => n.tag === 'label' && attrs.id && n.attrs.for === attrs.id);
      return label ? tidy(textOf(label)) : '';
    }
    return tidy(textOf(node)) || tidy(attrs.title ?? '');
  };
  return nodes.filter(n => CONTROLS.has(n.tag) || ROLES.has(n.attrs.role ?? ''))
    .map(n => ({ name: nameOf(n), tag: n.tag, disabled: 'disabled' in n.attrs || n.attrs['aria-disabled'] === 'true' }));
};

export const namesIn = (html: string): string[] => controlsIn(html).map(c => c.name);

/** Words with a letter in them that a sighted player reads. Hidden and folded text does not count. */
export const wordsIn = (html: string): number => {
  const root = parse(html);
  return tidy(textOf(root)).split(' ').filter(w => /\p{L}/u.test(w)).length;
};
