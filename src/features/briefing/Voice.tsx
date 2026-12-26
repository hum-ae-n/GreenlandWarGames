// Whoever has the stage this turn, with one line and a picture. The others are behind "More".
import type { CSSProperties } from 'react';
import { TONE_MOODS } from '../../app/leaderLines';
import type { LeaderLine } from '../../app/moments';
import { PixelPortrait } from '../../components/PixelArt';
import type { GameSession } from '../../game/session';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { press } from '../news/edition';
import type { Edition } from '../news/edition';
import { useLate } from '../news/late';
import { OUTLETS } from '../news/outlets';
import { oddsView } from '../odds/view';
import type { Voice } from './front';
import { printed } from './voices';
import './Voice.css';

export interface VoiceProps {
  voice: Voice;
  session: GameSession;
  edition: Edition;
  leaderLine?: LeaderLine;
  /** No picture behind the headline, for the slip. */
  small?: boolean;
  still?: boolean;
}

/** The bookmaker's slate: the player's odds in chalk, and which way they went. */
const Slate: React.FC<{ session: GameSession }> = ({ session }) => {
  const view = oddsView(session);
  if (!view) return null;
  const { mine, move } = view;
  return (
    <span className={`voice__slate is-${move}`} role="img" aria-label={`Your odds: ${mine.text}, ${move === 'first' ? 'the opening price' : move === 'same' ? 'as before' : move}`}>
      <b>{mine.text}</b>
      {(move === 'shorter' || move === 'longer') && <Icon name={move === 'shorter' ? 'chevronUp' : 'chevronDown'} size={18} />}
    </span>
  );
};

export const VoiceStage: React.FC<VoiceProps> = ({ voice, session, edition, leaderLine, small = false, still = false }) => {
  const words = useLate(press);
  const { kind, text, caption } = voice;
  const { lead } = printed(edition);
  const color = kind === 'news' && lead ? OUTLETS[lead.outlet].color
    : kind === 'leader' ? 'var(--accent)' : kind === 'odds' ? factionColor(session.game.playerFaction) : 'var(--ice)';
  const picture = kind === 'news' && !small && words && lead;
  return (
    <figure className={`voice voice--${kind}${small ? ' voice--small' : ''}${picture ? ' has-picture' : ''}${still ? ' is-still' : ''}`} style={{ '--voice': color } as CSSProperties}>
      {picture && <words.NewsScene kind={lead.kind} color={lead.color} still={still} className="voice__scene" />}
      {kind === 'leader' && leaderLine && <PixelPortrait leader={leaderLine.leaderId} size={small ? 44 : 72} mood={TONE_MOODS[leaderLine.tone]} />}
      {kind === 'odds' && <Slate session={session} />}
      <div className="voice__copy">
        <figcaption>{caption}</figcaption>
        <blockquote>{text}</blockquote>
      </div>
    </figure>
  );
};
