// How much a card says before anyone asks for more. Pure.

/** Words that may stand on a card that waits to be read, its buttons included. */
export const IN_VIEW = 25;
/** "Continue" and "More" */
const BUTTONS = 2;

export const wordCount = (...texts: (string | undefined)[]): number =>
  texts.join(' ').split(/\s+/).filter(part => /[\p{L}\p{N}]/u.test(part)).length;

/** As many of the lines as there is room for beside the rest, from the first on. The others wait behind "More". */
export const linesInView = (lines: readonly string[], ...rest: string[]): string[] => {
  let left = IN_VIEW - BUTTONS - wordCount(...rest);
  const shown: string[] = [];
  for (const line of lines) {
    left -= wordCount(line);
    if (left < 0) break;
    shown.push(line);
  }
  return shown;
};
