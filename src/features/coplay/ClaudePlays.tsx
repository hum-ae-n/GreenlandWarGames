import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { PixelPortrait } from '../../components/PixelArt';
import { FACTIONS, PLAYABLE_FACTIONS } from '../../data/factions';
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../../game/difficulty';
import type { DifficultyId } from '../../game/difficulty';
import type { FactionId } from '../../types/game';
import { Icon } from '../../ui/Icon';
import { FACTION_VISUALS, factionColor } from '../../ui/factionVisuals';
import { promptFor } from './prompt';
import './ClaudePlays.css';

interface ClaudePlaysProps {
  onBack(): void;
  /** 'page' on the title, with room and scrolling of its own. 'inset' in a window that has both already. */
  look?: 'page' | 'inset';
}

const SAID_MS = 2400;

const gameUrl = (): string => (typeof window === 'undefined' ? '' : window.location.origin + window.location.pathname);

const canShare = (): boolean => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

/** A prompt for the Claude browser extension, which then plays the match while the player watches. */
export const ClaudePlays: React.FC<ClaudePlaysProps> = ({ onBack, look = 'page' }) => {
  const [faction, setFaction] = useState<FactionId>('usa');
  const [difficulty, setDifficulty] = useState<DifficultyId>(DEFAULT_DIFFICULTY);
  const [said, setSaid] = useState<'copied' | 'selected' | null>(null);
  const text = useMemo(() => promptFor({ faction, difficulty, url: gameUrl() }), [faction, difficulty]);
  const box = useRef<HTMLTextAreaElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => back.current?.focus({ preventScroll: true }), []);

  // What was copied is no longer what the box shows.
  useEffect(() => {
    setSaid(null);
    if (box.current) box.current.scrollTop = 0;
  }, [text]);

  useEffect(() => {
    if (said !== 'copied') return;
    const timer = window.setTimeout(() => setSaid(null), SAID_MS);
    return () => window.clearTimeout(timer);
  }, [said]);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setSaid('copied');
    } catch {
      // Not allowed here: the player copies by hand, and the text is already selected.
      box.current?.focus();
      box.current?.select();
      setSaid('selected');
    }
  };

  const share = (): void => {
    // Closing the sheet without choosing anything also counts as a failure. It is none.
    navigator.share({ title: 'Arctic Dominion', text }).catch(() => undefined);
  };

  return (
    <div
      className={`coplay coplay--${look}`}
      style={{ '--power': factionColor(faction) } as React.CSSProperties}
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onBack();
      }}
    >
      <header className="coplay__head">
        <button ref={back} type="button" className="coplay__back" onClick={onBack}><Icon name="chevronLeft" size={20} />Back</button>
        <h2>Let Claude play</h2>
      </header>

      <p className="coplay__what">Claude plays the match. You watch, and take the credit.</p>

      <fieldset className="coplay__powers">
        <legend className="coplay__sr">Power</legend>
        {PLAYABLE_FACTIONS.map(power => {
          const { leader } = FACTION_VISUALS[power];
          return (
            <label key={power} className={power === faction ? 'is-on' : undefined} style={{ '--power': factionColor(power) } as React.CSSProperties}>
              <input type="radio" name={`${id}-power`} value={power} checked={power === faction} onChange={() => setFaction(power)} />
              {leader && <span className="coplay__face" aria-hidden="true"><PixelPortrait leader={leader} size={64} /></span>}
              <strong>{FACTIONS[power].shortName}</strong>
            </label>
          );
        })}
      </fieldset>

      <fieldset className="coplay__levels">
        <legend className="coplay__sr">Difficulty</legend>
        {DIFFICULTIES.map(({ id: level, name }) => (
          <label key={level} className={level === difficulty ? 'is-on' : undefined}>
            <input type="radio" name={`${id}-level`} value={level} checked={level === difficulty} onChange={() => setDifficulty(level)} />
            {name}
          </label>
        ))}
      </fieldset>

      <ol className="coplay__steps">
        <li>Open the Claude extension in Chrome.</li>
        <li>Paste the prompt.</li>
        <li>Watch. Snacks are your department.</li>
      </ol>

      <div className="coplay__send">
        <button type="button" className="coplay__copy" onClick={() => void copy()}>
          <Icon name={said === 'copied' ? 'check' : 'files'} size={22} />
          {said === 'copied' ? 'Copied' : 'Copy prompt'}
        </button>
        {canShare() && <button type="button" className="coplay__share" onClick={share}><Icon name="leave" size={20} />Share</button>}
      </div>
      <p className="coplay__said" role="status">
        {said === 'copied' ? <span className="coplay__sr">Copied</span> : said === 'selected' && 'Copying is blocked here. The text is selected: copy it yourself.'}
      </p>
      <p className="coplay__phone">The extension needs Chrome on a computer. Send the prompt there.</p>

      <textarea ref={box} className="coplay__prompt" readOnly value={text} aria-label="The prompt" spellCheck={false} />
    </div>
  );
};
