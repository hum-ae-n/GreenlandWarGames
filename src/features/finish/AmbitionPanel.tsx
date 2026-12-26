import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FC, KeyboardEvent } from 'react';
import { AMBITIONS, AMBITION_PRICE, ambitionChoices, ambitionOf } from '../../game/ambitions';
import type { AmbitionChoice, AmbitionId } from '../../game/ambitions';
import { needOf } from '../../game/rules';
import type { GameSession, PanelProps } from '../../game/session';
import { endName } from '../../game/victory';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { MoreButton } from '../feedback/More';
import { AMBITION_ICONS, Ambitions } from './Ambitions';

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
/** The speech cannot be taken back, so an Enter this soon after opening belongs to whatever opened the panel. */
const SETTLE_MS = 500;

/** The goal as one large number and a few words: "6 zones for 2 turns". */
export const targetOf = ({ game }: GameSession, id: AmbitionId): { number: string; what: string } => {
  const me = game.playerFaction;
  const need = needOf({ ...game, ambitions: { ...game.ambitions, [me]: { id, declaredTurn: game.turn, stepsDone: 0 } } }, me);
  const turns = `for ${need.turns[id]} turns`;
  switch (id) {
    case 'hegemonic': return { number: String(need.hegemonicZones), what: `zones ${turns}` };
    case 'economic': return { number: String(need.economicIncome), what: `economy a turn ${turns}` };
    case 'diplomatic': return { number: String(need.diplomaticTreaties), what: `treaties ${turns}` };
    case 'military': return { number: `${Math.round(need.militaryRivalShare * 100)}%`, what: `at most, every rival ${turns}` };
    case 'scientific': return { number: String(need.scientificTechs), what: `final ${need.scientificTechs === 1 ? 'technology' : 'technologies'} ${turns}` };
    case 'nobel_peace': return { number: '3', what: `powers as friends ${turns}` };
  }
};

/** What the small print of one goal says. */
const SmallPrint: FC<{ choice: AmbitionChoice }> = ({ choice }) => (
  <div className="amb__print">
    <p className="amb__gives">{choice.gives}</p>
    <p className="amb__why">{choice.why}</p>
    <div className="amb__steps">{choice.steps.map(step => <span key={step}><i>{step}</i></span>)}</div>
    {!choice.bestTurn && <p>No turns left to win it. The mugs still ship.</p>}
  </div>
);

/** Where the player says what they want to win by: three cards, one of them chosen, and then a button that means it. */
const AmbitionPanel: FC<PanelProps> = ({ session, dispatch, onClose }) => {
  const { game } = session;
  const choices = useMemo(() => ambitionChoices(session), [session]);
  const [clicked, setPicked] = useState<AmbitionId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cards = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const said = ambitionOf(game, game.playerFaction);
  // The best fit is chosen from the start: it is one Enter away, and the arrows go to the others.
  const chosen = choices.find(c => c.id === clicked) ?? choices[0];
  const picked = chosen?.id;
  const opened = useRef(0);
  useEffect(() => {
    opened.current = performance.now();
    // A frame later, because the dialog takes the focus for itself as it opens.
    const frame = requestAnimationFrame(() => cards.current?.querySelector<HTMLElement>('[aria-checked=true]')?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);

  const declare = (): void => {
    if (!chosen) return;
    const result = dispatch({ type: 'declare_ambition', ambition: chosen.id });
    setError(result.ok ? null : result.reason ?? 'Not now.');
  };

  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat && performance.now() - opened.current > SETTLE_MS) declare();
      return;
    }
    const by = STEPS[event.key];
    if (!by) return;
    event.preventDefault();
    const at = choices.findIndex(c => c.id === picked);
    const next = (at + by + choices.length) % choices.length;
    setPicked(choices[next].id);
    cards.current?.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus();
  };
  return (
    <div className="amb" style={{ '--you': factionColor(game.playerFaction) } as CSSProperties}>
      <h2 className="amb__title">{said && choices.length === 0 ? 'Your ambition, on the record' : 'What do you want to win by?'}</h2>
      {choices.length > 0 ? (
        <>
          <div ref={cards} className="amb__cards" role="radiogroup" aria-label="What you want to win by" onKeyDown={onKey}>
            {choices.map((choice, i) => (
              <button
                key={choice.id} type="button" role="radio" className="amb__card" aria-checked={choice.id === picked}
                tabIndex={choice.id === picked ? 0 : -1} style={{ '--i': i } as CSSProperties} onClick={() => setPicked(choice.id)}
              >
                <span className="amb__name"><Icon name={AMBITION_ICONS[choice.id]} size={28} />{choice.name}</span>
                <span className="amb__target"><b>{targetOf(session, choice.id).number}</b>{targetOf(session, choice.id).what}</span>
                {choice.bestTurn && <span className="amb__when"><Icon name="clock" size={15} />{choice.bestTurn}<span className="amb__sr"> is the first turn on which it can be won</span></span>}
                {choice.tight && <span className="amb__tight"><Icon name="warning" size={15} />{choice.tight}</span>}
              </button>
            ))}
          </div>
          {open && (
            <div className="amb__small" id="amb-small">
              <h3>{chosen.name}</h3>
              <SmallPrint choice={chosen} />
              <p>No action point. Your goal gets easier and pays {AMBITIONS.steps.length} times.</p>
              <p>{AMBITION_PRICE}</p>
              <Ambitions session={session} />
            </div>
          )}
          <div className="amb__confirm">
            <p>No take-backs: it is on mugs by tonight.</p>
            <MoreButton about="these goals" open={open} onToggle={() => setOpen(!open)} controls="amb-small" />
            <button type="button" className="amb__say" onClick={declare} aria-description={chosen.name}>Declare it</button>
            {error && <p className="amb__error" role="alert">{error}</p>}
          </div>
        </>
      ) : said ? (
        <div className="amb__done" role="status">
          <strong>You want to win by {endName(said.id)}</strong>
          <p>Declared on turn {said.declaredTurn}. The mugs have been delivered.</p>
          {onClose && said.declaredTurn === game.turn && <button type="button" className="amb__say" onClick={onClose}>Continue</button>}
        </div>
      ) : (
        <p className="amb__lead">
          {game.outcome ? 'The match is over, and so is the question.'
            : game.turn >= AMBITIONS.fromTurn ? 'No goal can be reached in the turns that are left. The speechwriters have gone over to memoirs.'
            : `Ambitions are declared from turn ${AMBITIONS.fromTurn}. Until then everybody just wants what is best for the region.`}
        </p>
      )}
      {choices.length === 0 && <Ambitions session={session} />}
    </div>
  );
};

export default AmbitionPanel;
