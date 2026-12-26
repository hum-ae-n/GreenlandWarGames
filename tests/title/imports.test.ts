import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve(__dirname, '../../src');
const FORBIDDEN = [/^app\/store\.ts$/, /^game\/commands\//, /^game\/victory\.ts$/, /^game\/rules\.ts$/];

/** The page with the prompt quotes the rules, so it needs them. It loads when somebody goes near its button, and nothing else may bring it in. */
const ON_REQUEST = 'features/coplay/';

/** What a file really loads. Imports of types alone leave no trace in the build. */
const importsOf = (code: string, lazily: boolean): string[] => {
  const plain = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const found = [
    ...plain.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[\w*{][^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/gm),
    ...(lazily ? plain.matchAll(/\bimport\(\s*['"]([^'"]+)['"]/g) : []),
  ];
  return found.map(match => match[1]).filter(path => path.startsWith('.') && !path.endsWith('.css'));
};

const locate = (from: string, path: string): string => {
  const base = resolve(dirname(from), path);
  const hit = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map(end => base + end).find(file => /\.tsx?$/.test(file) && existsSync(file));
  if (!hit) throw new Error(`${relative(SRC, from)} imports ${path}, which is not there`);
  return hit;
};

/** Every file that can be reached, with the way to it. */
const reach = (entry: string, lazily = true): Map<string, string[]> => {
  const seen = new Map<string, string[]>();
  const visit = (file: string, way: string[]): void => {
    const name = relative(SRC, file);
    if (seen.has(name)) return;
    seen.set(name, [...way, name]);
    importsOf(readFileSync(file, 'utf8'), lazily).forEach(path => visit(locate(file, path), [...way, name]));
  };
  visit(resolve(SRC, entry), []);
  return seen;
};

describe('first load', () => {
  it.each([
    'features/title/index.ts', 'features/intro/index.ts', 'features/intro/introLength.ts',
    'app/music.ts', 'app/titleSlots.ts', 'features/guide/progress.ts',
  ])('%s never reaches the rules or the store', entry => {
    const bad = [...reach(entry)].filter(([name, way]) => FORBIDDEN.some(rule => rule.test(name)) && !way.some(step => step.startsWith(ON_REQUEST)));
    expect(bad.map(([, way]) => way.join(' -> '))).toEqual([]);
  });

  // The app fetches the rules on purpose, but only once the title is up.
  it('holds no rules, no intro and no match', () => {
    const first = [...reach('main.tsx', false).keys()];
    expect(first).toContain('features/title/TitleScreen.tsx');
    expect(first.filter(name => FORBIDDEN.some(rule => rule.test(name)))).toEqual([]);
    expect(first.filter(name => /^app\/(Game|GameLayout|ModalHost)\.tsx$|^features\/intro\/(?!introLength)/.test(name))).toEqual([]);
  });

  it('leaves the new-game step, the portraits and the intro for later', () => {
    const first = [...reach('features/title/index.ts', false).keys()];
    const later = [...reach('features/title/index.ts').keys()];
    expect(later).toContain('features/title/NewGame.tsx');
    expect(later).toContain('features/coplay/ClaudePlays.tsx');
    expect(first.filter(file => file.startsWith(ON_REQUEST))).toEqual([]);
    for (const file of ['features/title/NewGame.tsx', 'features/title/Credits.tsx', 'components/PixelArt.tsx', 'features/title/vignettes.ts']) {
      expect(first).not.toContain(file);
    }
    expect(first.filter(file => file.startsWith('features/intro/'))).toEqual([]);
  });

  it('would notice a way to the rules', () => {
    const names = [...reach('app/store.ts').keys()];
    expect(names).toContain('game/rules.ts');
    expect(names.some(name => name.startsWith('game/commands/'))).toBe(true);
  });
});
