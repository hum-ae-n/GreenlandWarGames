import type { EndType } from '../../game/events';
import { span } from '../map/util';
import type { Painter } from '../title/stage';
import { veil } from './kit';
import type { SceneMaker } from './kit';
import { climate, hegemonic, military, totalDefeat } from './scenes/sea';
import { economic, nuclear, points, scientific } from './scenes/works';
import { diplomatic, peace, regime } from './scenes/rooms';
import { lengthOf, shotsOf } from './timeline';
import type { Art } from './types';

const SCENES: Record<EndType, SceneMaker> = {
  hegemonic, economic, diplomatic, military, scientific, nobel_peace: peace, points,
  nuclear_apocalypse: nuclear, regime_collapse: regime, total_defeat: totalDefeat, climate_catastrophe: climate,
};

const CUT = 0.22;

/** The whole scene on its own clock. After the last cut the last shot simply goes on. */
export const makeFilm = (art: Art) => (w: number, h: number): Painter => {
  const shots = shotsOf(art.type);
  const makers = SCENES[art.type](art);
  // Each shot is prepared when it is first needed, so that the scene opens at once.
  const ready: (ReturnType<(typeof makers)[number]> | undefined)[] = [];
  return {
    draw(ctx, t) {
      const i = art.still ? shots.length - 1 : Math.max(0, shots.findIndex((s, k) => t < s.to || k === shots.length - 1));
      const { from, to } = shots[i];
      const since = art.still ? to - from + 0.4 : t - from;
      (ready[i] ??= makers[i](w, h))(ctx, since, since / (to - from));
      if (art.still || art.type === 'nuclear_apocalypse') return;
      const open = 1 - span(t, from, from + (i === 0 ? 0.8 : CUT));
      const close = i < shots.length - 1 ? span(t, to - CUT, to) : 0;
      veil(ctx, w, h, '#03060d', Math.max(open, close));
    },
  };
};

/** The moment shown when motion is off. */
export const stillAt = (type: EndType): number => lengthOf(type);
