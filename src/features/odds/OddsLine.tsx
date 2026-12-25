import { useEffect } from 'react';
import { useLate } from '../news/late';
import type { OddsLineProps } from './OddsWords';
import { slate } from './slate';

/** The player's odds in the briefing and on the slip. The first turn does without them, so they come with the bookmaker's words when it ends. */
export const OddsLine: React.FC<OddsLineProps> = props => {
  const words = useLate(slate);
  useEffect(() => { if (!words) void slate.load(); }, [words]);
  return words && <words.OddsWords {...props} />;
};
