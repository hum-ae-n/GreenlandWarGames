import { useMemo, useRef, useState } from 'react';
import type { CSSProperties, FC, KeyboardEvent } from 'react';
import { AMBITIONS, AMBITION_PRICE, ambitionChoices, ambitionOf } from '../../game/ambitions';
import type { AmbitionId } from '../../game/ambitions';
import type { PanelProps } from '../../game/session';
import { endName } from '../../game/victory';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { AMBITION_ICONS, Ambitions } from './Ambitions';

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Where the player says what they want to win by: three cards, one of them chosen, and then a button that means it. */
const AmbitionPanel: FC<PanelProps> = ({ session, dispatch, onClose }) => {
  const { game } = session;
  const choices = useMemo(() => ambitionChoices(session), [session]);
  const [picked, setPicked] = useState<AmbitionId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cards = useRef<HTMLDivElement>(null);
  const said = ambitionOf(game, game.playerFaction);
  const chosen = choices.find(c => c.id === picked);

  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const by = STEPS[event.key];
    if (!by) return;
    event.preventDefault();
    const at = choices.findIndex(c => c.id === picked);
    const next = at < 0 ? 0 : (at + by + choices.length) % choices.length;
    setPicked(choices[next].id);
    cards.current?.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus();
  };
  const declare = (): void => {
    if (!chosen) return;
    const result = dispatch({ type: 'declare_ambition', ambition: chosen.id });
    setError(result.ok ? null : result.reason ?? 'Not now.');
  };

  return (
    <div className="amb" style={{ '--you': factionColor(game.playerFaction) } as CSSProperties}>
      {choices.length > 0 ? (
        <>
          <p className="amb__lead">
            Three goals, no action point. The one you declare gets easier, and pays you three times on the way. You cannot take it back:
            it will be on mugs by the evening.
          </p>
          <div ref={cards} className="amb__cards" role="radiogroup" aria-label="What you want to win by" onKeyDown={onKey}>
            {choices.map((choice, i) => (
              <button
                key={choice.id} type="button" role="radio" className="amb__card" aria-checked={choice.id === picked}
                tabIndex={choice.id === picked || (!picked && i === 0) ? 0 : -1} style={{ '--i': i } as CSSProperties} onClick={() => setPicked(choice.id)}
              >
                <span className="amb__name"><Icon name={AMBITION_ICONS[choice.id]} size={24} />{choice.name}</span>
                <span className="amb__gives">{choice.gives}</span>
                <span className="amb__why">{choice.why}</span>
                <span className="amb__steps">{choice.steps.map(step => <span key={step}><i>{step}</i></span>)}</span>
                <span className="amb__when"><Icon name="clock" size={15} />{choice.bestTurn ? `Possible by turn ${choice.bestTurn}` : 'Too late to win this way'}</span>
              </button>
            ))}
          </div>
          <div className="amb__confirm">
            <p>{AMBITION_PRICE}</p>
            <button type="button" className="amb__say" aria-disabled={!chosen} onClick={declare}>
              {chosen ? `Declare it: ${chosen.name}` : 'Choose one of the three'}
            </button>
            {error && <p className="amb__error" role="alert">{error}</p>}
          </div>
        </>
      ) : said ? (
        <div className="amb__done" role="status">
          <strong>You want to win by {endName(said.id)}</strong>
          <p>Declared on turn {said.declaredTurn}. The mugs have been delivered.</p>
          {onClose && said.declaredTurn === game.turn && <button type="button" className="amb__say" onClick={onClose}>Back to the map</button>}
        </div>
      ) : (
        <p className="amb__lead">
          {game.outcome ? 'The match is over, and so is the question.'
            : `Ambitions are declared from turn ${AMBITIONS.fromTurn}. Until then everybody just wants what is best for the region.`}
        </p>
      )}
      <h3>What has been declared</h3>
      <Ambitions session={session} />
    </div>
  );
};

export default AmbitionPanel;
