/** A line of text, a button or a picture, from its top to its bottom. Nothing of this kind is ever shown in part. */
export interface Piece {
  top: number;
  bottom: number;
}

/**
 * Where to end a box that has room down to `limit`, so that every piece is either whole or not there. Pieces that stand
 * beside each other count together: a cut that is between the lines of one column may still slice the other.
 */
export const wholeCut = (pieces: readonly Piece[], limit: number): number => {
  let cut = limit;
  for (;;) {
    const sliced = pieces.filter(p => p.top < cut - 0.5 && p.bottom > cut + 0.5);
    if (sliced.length === 0) return cut;
    cut = Math.min(...sliced.map(p => p.top));
  }
};

/** Everything in a box that must not be sliced, measured from its upper edge as it is scrolled to the top. */
export const piecesOf = (box: HTMLElement): Piece[] => {
  const zero = box.getBoundingClientRect().top - box.scrollTop;
  const rects: DOMRect[] = [...box.querySelectorAll('button, img, svg, canvas')].map(e => e.getBoundingClientRect());
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    // Text for screen readers only sits in a box of one pixel, where every word is a line of its own that nobody sees.
    const holder = node.parentElement;
    if (!node.textContent?.trim() || !holder || (holder.offsetWidth <= 1 && getComputedStyle(holder).position === 'absolute')) continue;
    range.selectNodeContents(node);
    rects.push(...range.getClientRects());
  }
  return rects.filter(r => r.height > 2 && r.width > 2).map(r => ({ top: r.top - zero, bottom: r.bottom - zero }));
};
