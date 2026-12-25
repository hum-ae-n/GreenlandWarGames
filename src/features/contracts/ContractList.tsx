// Every paper the player has signed, the one that ends first on top, with what it pays and what can be done about it.
import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { previewCommand } from '../../game/commands';
import { cancelTension, DEAL_WINDOW, dealOdds } from '../../game/commands/deals';
import { TRADE_DEAL_TEMPLATES } from '../../game/commands/economyData';
import { describeCost, describeDelta, mergeDelta, signed } from '../../game/commands/effects';
import { tensionStep } from '../../game/drama';
import { dealCalm, dealIncome, runningDeals } from '../../game/economics';
import type { TradeDeal } from '../../game/economics';
import { treatyWorth } from '../../game/modifiers';
import { liftedBy } from '../../game/rivalDiplomacy';
import { AMBITIONS, ambitionOf, needOf, RULES } from '../../game/rules';
import type { CommandPreview, GameCommand, GameSession } from '../../game/session';
import { newTreaties } from '../../game/state';
import { clauseOf, treatiesOf, treatyIncome, TREATY } from '../../game/treaties';
import type { TreatyView } from '../../game/treaties';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { Emblem } from '../acts/Emblem';
import { isSpent } from '../zone/OrderBits';
import './contracts.css';

interface Button { id: string; label: string; price: string; command: GameCommand; check: CommandPreview; sure?: string; hurts?: boolean }

interface Paper {
  id: string;
  partner: FactionId;
  kind: 'Treaty' | 'Deal';
  name: string;
  pays: string;
  turnsLeft: number | null;
  /** The whole of a term, for the row of ticks. */
  term: number;
  /** Small print, or a warning. */
  note: ReactNode;
  stamp?: string;
  dull?: boolean;
  buttons: Button[];
}

export interface ContractListProps { session: GameSession; send: (command: GameCommand) => unknown }

const priceOf = (check: CommandPreview): string =>
  [check.cost.ap > 0 ? `${check.cost.ap} AP` : '', describeCost(check.cost)].filter(Boolean).join(', ') || 'Free';

/** The match is over before the paper is. */
const outlasts = (turn: number, left: number): boolean => turn + left - 1 >= RULES.maxTurns;

const treatyPaper = (session: GameSession, t: TreatyView): Paper => {
  const { game } = session;
  const { partner, name } = t;
  const them = game.factions[partner].shortName;
  const renew: GameCommand = { type: 'renew_treaty', partner, name };
  const forever: GameCommand = { type: 'renew_treaty', partner, name, forever: true };
  const notice: GameCommand = { type: 'give_notice', partner, name };
  const [a, b, c] = [renew, forever, notice].map(command => previewCommand(session, command));
  const ending = t.turnsLeft !== null && !outlasts(game.turn, t.turnsLeft);
  return {
    id: `${partner}|${name}`, partner, kind: 'Treaty', name, turnsLeft: t.turnsLeft, term: TREATY.turns,
    pays: t.suspended ? 'Pays nothing and does not count while relations are in crisis' : `${t.pays ? `${t.pays} a turn, ` : ''}${treatyWorth(game, RULES.treatyPoints)} points`,
    dull: t.suspended,
    note: t.notice
      ? t.noticeBy === game.playerFaction ? 'You have given notice. Everybody is being very polite about it.'
        : `${them} has given notice, and takes it back if relations are better than crisis when you end the turn.`
      : clauseOf(name, partner),
    stamp: t.notice ? 'Notice given' : ending && t.turnsLeft === 1 ? 'Last turn' : undefined,
    // After a notice the note says all there is to say.
    buttons: t.turnsLeft === null || t.notice ? [] : [
      { id: 'renew', label: 'Renew', price: `${TREATY.renewal} influence, +${TREATY.turns} turns`, command: renew, check: a },
      { id: 'forever', label: 'No end date', price: `${TREATY.forever} influence`, command: forever, check: b, sure: 'No way out: sign' },
      {
        id: 'notice', label: 'Give notice', price: `+${tensionStep(TREATY.noticeTension)} tension`, command: notice, check: c, hurts: true,
        sure: `Send it: ends after turn ${game.turn + 1}`,
      },
    ],
  };
};

const dealPaper = (session: GameSession, deal: TradeDeal): Paper => {
  const { game } = session;
  const me = game.playerFaction;
  const partner = deal.factions.find(f => f !== me)!;
  const template = TRADE_DEAL_TEMPLATES[deal.type];
  const calm = dealCalm(deal);
  const renew: GameCommand = { type: 'propose_deal', dealType: deal.type, partner };
  const cancel: GameCommand = { type: 'cancel_deal', dealId: deal.id };
  const check = previewCommand(session, renew);
  const left = deal.turnsRemaining > 0 ? deal.turnsRemaining : null;
  return {
    id: deal.id, partner, kind: 'Deal', name: deal.name, turnsLeft: left, term: template.defaultDuration,
    pays: [describeDelta(dealIncome(deal, me)), calm ? `${signed(tensionStep(-calm))} tension` : ''].filter(Boolean).join(', ') + ' a turn',
    note: deal.description,
    stamp: left === 1 && !outlasts(game.turn, 1) ? 'Last turn' : undefined,
    buttons: [
      ...(left === null ? [] : [{
        id: 'renew', label: 'Renew', command: renew, check,
        price: check.ok ? `${priceOf(check)}, ${dealOdds(game, me, deal.type, partner).chance}% chance` : `${priceOf(check)}`,
      }]),
      {
        id: 'cancel', label: 'Cancel', price: `+${tensionStep(cancelTension(deal))} tension`, command: cancel, hurts: true,
        check: previewCommand(session, cancel), sure: 'Tear it up now',
      },
    ],
  };
};

const Clock: React.FC<{ paper: Paper; turn: number }> = ({ paper: { turnsLeft: left, term }, turn }) => {
  if (left === null) return <span className="ct-clock ct-clock--open"><b aria-hidden="true">&infin;</b><small>No end date</small></span>;
  const safe = outlasts(turn, left);
  return (
    <span className={`ct-clock ${safe ? 'ct-clock--open' : left <= TREATY.window ? 'ct-clock--soon' : ''}`}>
      <b>{left}</b><small>{safe ? 'outlasts the match' : left === 1 ? 'turn left' : 'turns left'}</small>
      <span className="ct-ticks" aria-hidden="true">
        {Array.from({ length: Math.max(1, Math.min(16, term)) }, (_, i) => <i key={i} className={i < left ? 'is-left' : ''} />)}
      </span>
    </span>
  );
};

const PaperCard: React.FC<{ session: GameSession; paper: Paper; send: ContractListProps['send'] }> = ({ session: { game }, paper, send }) => {
  const [asking, setAsking] = useState<string | null>(null);
  const { partner, buttons, stamp } = paper;
  const press = (button: Button): void => {
    if (button.sure && asking !== button.id) return setAsking(button.id);
    setAsking(null);
    send(button.command);
  };
  // The same reason once, however many buttons it closes.
  const reasons = [...new Set(buttons.filter(b => !b.check.ok && !isSpent(game, b.check.reason)).map(b => b.check.reason!))];
  return (
    <li className={`ct-paper ${paper.dull ? 'ct-paper--dull' : ''} ${stamp ? 'ct-paper--stamped' : ''}`} style={{ '--ct': factionColor(partner) } as CSSProperties}>
      <Emblem faction={partner} size={34} />
      <div className="ct-copy">
        <strong>{paper.name}</strong>
        <span className="ct-with">{paper.kind} with {game.factions[partner].shortName}</span>
        <span className="ct-pays">{paper.pays}</span>
      </div>
      <Clock paper={paper} turn={game.turn} />
      <p className="ct-note">{paper.note}</p>
      {stamp && <span className="ct-stamp">{stamp}</span>}
      {buttons.length > 0 && (
        <div className="ct-buttons">
          {buttons.map(button => (
            <button
              key={button.id} type="button" disabled={!button.check.ok} onClick={() => press(button)}
              className={`ct-btn ${button.hurts ? 'ct-btn--hurts' : ''} ${asking === button.id ? 'ct-btn--sure' : ''}`}
            >
              <b>{asking === button.id ? button.sure : button.label}</b><small>{button.price}</small>
            </button>
          ))}
          {asking && <button type="button" className="ct-btn ct-btn--keep" onClick={() => setAsking(null)}><b>Leave it</b><small>Free</small></button>}
        </div>
      )}
      {reasons.map(reason => <p key={reason} className="ct-reason">{reason}</p>)}
    </li>
  );
};

/** Treaties and deals in one list, and under it the sanctions that somebody has laid on the player. Give it the `send` of useOrder. */
const ContractList: React.FC<ContractListProps> = ({ session, send }) => {
  const { game, economy } = session;
  const me = game.playerFaction;
  const treaties = treatiesOf(game, me);
  const deals = runningDeals(game, economy, me);
  const papers = [
    ...treaties.filter(t => t.signedInMatch).map(t => treatyPaper(session, t)), ...deals.map(d => dealPaper(session, d)),
  ].sort((a, b) => (a.turnsLeft ?? Infinity) - (b.turnsLeft ?? Infinity) || 0);
  const older = treaties.filter(t => !t.signedInMatch);
  const against = economy.activeSanctions.filter(s => s.targetFaction === me);
  const pays = describeDelta(mergeDelta(treatyIncome(game, me), ...deals.map(d => dealIncome(d, me))));
  const signedNow = newTreaties(game, me);
  const need = needOf(game, me);
  const needed = need.diplomaticTreaties;
  const alliance = `${signedNow} of ${needed} treaties for a Grand Alliance, held ${need.turns.diplomatic} turns in a row`;
  // A goal not yet declared can still make the list shorter.
  const eased = !ambitionOf(game, me) && AMBITIONS.eases.treaties > 0
    ? ` Declare it your goal and ${needed - AMBITIONS.eases.treaties} will do.` : '';

  return (
    <div className="ct">
      <div className="ct-sum">
        <p className="ct-sum__pay"><Icon name="coins" size={20} /><span>{pays ? <><b>{pays}</b> a turn from everything you have signed</> : 'Nothing you have signed pays anything'}</span></p>
        <div className="ct-alliance" role="img" aria-label={`${alliance}.${eased}`}>
          {Array.from({ length: needed }, (_, i) => <i key={i} className={i < signedNow ? 'is-on' : ''} />)}
          <span aria-hidden="true">{alliance}.{eased}</span>
        </div>
      </div>

      {against.length > 0 && (
        <section aria-label="Sanctions against you">
          <h3>Sanctions against you</h3>
          <ul className="ct-list">
            {against.map(sanction => (
              <li key={sanction.id} className="ct-sanction">
                <Emblem faction={sanction.imposedBy[0]} size={34} />
                <div className="ct-copy">
                  <strong>{sanction.name}</strong>
                  <span className="ct-loss">
                    You lose {sanction.effects.economicPenalty}% of your economy and {sanction.effects.influencePenalty} influence a turn
                  </span>
                </div>
                <p className="ct-note">{sanction.reason ? `Stated reason: ${sanction.reason}` : 'No reason was given, which is also a reason.'}</p>
                <p className="ct-reason">{liftedBy(game, sanction)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Treaties and deals">
        <h3>Treaties and deals{papers.length > 1 ? ', those that end first on top' : ''}</h3>
        {papers.length === 0 && <p className="ct-empty">0 papers. Sign a treaty under Policies or a deal under Deals. The archive has bought a cabinet and is hopeful.</p>}
        <ul className="ct-list">{papers.map(paper => <PaperCard key={paper.id} session={session} paper={paper} send={send} />)}</ul>
        {papers.length > 0 && (
          <p className="ct-empty">A treaty can be renewed in its last {TREATY.window} turns{DEAL_WINDOW === TREATY.window ? ', and so can a deal' : `, a deal in its last ${DEAL_WINDOW}`}. Partners sometimes pay for a treaty themselves, if the week was good.</p>
        )}
      </section>

      {older.length > 0 && (
        <details className="ct-older">
          <summary>{older.length} older than this match<Icon name="chevronDown" size={18} /></summary>
          <ul>
            {older.map(({ partner, name }) => (
              <li key={`${partner}${name}`} style={{ '--ct': factionColor(partner) } as CSSProperties}><b>{game.factions[partner].shortName}</b>{name}</li>
            ))}
          </ul>
          <p className="ct-empty">0 points, no pay and no end date. They let your units pass and bring help when you are attacked. An attack on the partner tears them up.</p>
        </details>
      )}
    </div>
  );
};

export default ContractList;
