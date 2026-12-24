// Decisions and announcements shown in the modal host. The host supplies the backdrop, layer and focus.
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  CrisisChoiceState, CrisisEventState, EnvironmentalEventState, NuclearReadinessLevel, ResourceDiscoveryState,
} from '../types/game';
import { FACTIONS } from '../data/factions';
import { useShake } from '../features/juice';
import { ZONES } from '../data/zones';
import { canWait, crisisTurnsLeft, deferralCost, isRisky } from '../game/commands/crisis';
import { standoffView } from '../game/commands/nuclear';
import type { StandoffView } from '../game/commands/nuclear';
import { tensionStep } from '../game/drama';
import type { Achievement, CrisisChoice } from '../game/drama';
import type { Dispatch, GameSession } from '../game/session';
import { previewCommand } from '../game/commands';
import { factionColor } from '../ui/factionVisuals';
import { Icon } from '../ui/Icon';
import './CrisisModal.css';

type Consequences = CrisisChoice['consequences'];

interface Chip { text: string; tone: 'good' | 'bad' | 'plain' }

const chip = (amount: number | undefined, label: string, goodWhenUp = true): Chip[] =>
  amount ? [{ text: `${amount > 0 ? '+' : ''}${amount} ${label}`, tone: (amount > 0) === goodWhenUp ? 'good' : 'bad' }] : [];

const consequenceChips = (effects: Consequences | undefined): Chip[] => {
  if (!effects) return [];
  const chips: Chip[] = [
    ...(effects.tensionChange ?? []).flatMap(t => chip(tensionStep(t.amount), `tension with ${FACTIONS[t.faction].shortName}`, false)),
    ...chip(effects.legitimacyChange, 'legitimacy'),
    ...chip(effects.economicChange, 'economy'),
    ...chip(effects.influenceChange, 'influence'),
    ...chip(effects.militaryReadinessChange, 'readiness'),
  ];
  if (effects.unitLoss) chips.push({ text: 'a unit is lost', tone: 'bad' });
  if (effects.triggerCombat)
    chips.push({ text: `fighting in ${ZONES[effects.triggerCombat.zone]?.name ?? 'the area'}`, tone: 'bad' });
  if (effects.zoneControlChange) {
    const { zone, newController } = effects.zoneControlChange;
    chips.push({ text: `${ZONES[zone]?.name ?? zone} goes to ${FACTIONS[newController].shortName}`, tone: 'plain' });
  }
  if (effects.achievementUnlock) chips.push({ text: 'achievement', tone: 'good' });
  return chips;
};

const Chips: React.FC<{ chips: Chip[] }> = ({ chips }) => (
  <span className="crisis-chips">
    {chips.length === 0 && <span className="crisis-chip">nothing changes</span>}
    {chips.map((c, i) => <span key={i} className={`crisis-chip crisis-chip-${c.tone}`}>{c.text}</span>)}
  </span>
);

interface Answer {
  tone: 'good' | 'bad' | 'plain';
  stamp: string;
  title: string;
  details: string[];
}

const AnswerCard: React.FC<{ answer: Answer; onClose: () => void }> = ({ answer, onClose }) => (
  <div className={`crisis-answer crisis-answer-${answer.tone}`} role="status">
    <span className="crisis-stamp">{answer.stamp}</span>
    <h3>{answer.title}</h3>
    {answer.details.map((line, i) => <p key={i}>{line}</p>)}
    <button type="button" className="crisis-primary" onClick={onClose} autoFocus>Continue</button>
  </div>
);

export interface CrisisModalProps {
  crisis: CrisisEventState;
  /** Lets the card say beforehand when the player cannot afford to wait. */
  session?: GameSession;
  dispatch: Dispatch;
  onClose: () => void;
}

const URGENCY: Record<CrisisEventState['urgency'], string> = {
  immediate: 'Answer now',
  urgent: 'Urgent',
  developing: 'Developing',
};

const RING = 2 * Math.PI * 26;

/** The turns left, as a ring that empties. One notch for each turn the crisis began with. */
const CrisisClock: React.FC<{ left: number; total: number; waits: boolean }> = ({ left, total, waits }) => {
  const share = waits ? left / Math.max(left, total) : 0;
  const words = !waits ? 'cannot wait' : left === 1 ? 'last turn' : 'turns left';
  return (
    <span className={`crisis-clock ${left <= 1 || !waits ? 'crisis-clock-last' : ''}`} role="img" aria-label={waits ? `${left} ${left === 1 ? 'turn' : 'turns'} left to answer` : 'Must be answered now'}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle className="crisis-clock-track" cx="32" cy="32" r="26" />
        <circle
          className="crisis-clock-hand" cx="32" cy="32" r="26" transform="rotate(-90 32 32)"
          strokeDasharray={RING} strokeDashoffset={RING * (1 - share)}
        />
        <text x="32" y="33" dominantBaseline="middle" textAnchor="middle">{waits ? left : '!'}</text>
      </svg>
      <span aria-hidden="true">{words}</span>
    </span>
  );
};

export const CrisisModal: React.FC<CrisisModalProps> = ({ crisis: now, session, dispatch, onClose }) => {
  // What was on the table when the card opened. The answer clears the crisis while the card still shows its result.
  const [crisis] = useState(now);
  const [selected, setSelected] = useState<CrisisChoiceState | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const sent = useRef(false);

  const waits = canWait(crisis);
  const left = crisisTurnsLeft(crisis);
  const price = deferralCost(crisis).ip ?? 0;
  const waiting = session && !answer ? previewCommand(session, { type: 'defer_crisis' }) : null;
  const cannotWait = refused ?? (waiting && !waiting.ok ? waiting.reason ?? null : null);

  const later = (): void => {
    if (sent.current) return;
    const result = dispatch({ type: 'defer_crisis' });
    if (!result.ok) {
      setRefused(result.reason ?? 'It cannot wait.');
      return;
    }
    sent.current = true;
    setAnswer({
      tone: 'plain',
      stamp: left > 1 ? 'Not yet' : 'No answer',
      title: left > 1 ? 'You wait another turn' : 'You let time run out',
      details: [result.events.find(evt => evt.kind === 'crisis')?.text ?? ''].filter(Boolean),
    });
  };

  const confirm = (): void => {
    if (!selected || sent.current) return;
    sent.current = true;
    const result = dispatch({ type: 'resolve_crisis', choiceId: selected.id });
    if (!result.ok) {
      setAnswer({ tone: 'plain', stamp: 'No longer open', title: crisis.title, details: [result.reason ?? ''] });
      return;
    }
    const outcome = result.events.find(evt => evt.kind === 'crisis_resolved');
    const { success, rolled } = outcome?.kind === 'crisis_resolved' ? outcome.data : { success: true, rolled: false };
    const aftermath = result.events
      .filter(evt => evt !== outcome && evt.importance > 1 && ['tension', 'capture', 'battle', 'nuclear'].includes(evt.kind))
      .map(evt => evt.title);
    setAnswer({
      // Only a won roll "worked". Without a roll the order was simply carried out.
      tone: !rolled ? 'plain' : success ? 'good' : 'bad',
      stamp: !rolled ? 'Decided' : success ? 'It worked' : 'It backfired',
      title: selected.label,
      details: [outcome?.text ?? '', ...aftermath].filter(Boolean),
    });
  };

  const place = crisis.targetZone ? ZONES[crisis.targetZone]?.name : undefined;

  return (
    <article className={`crisis-card crisis-${crisis.urgency}`}>
      <header className="crisis-head crisis-head-clock">
        <div>
          <span className="crisis-urgency">{URGENCY[crisis.urgency]}</span>
          <h2>{crisis.title}</h2>
          {(crisis.instigator || place) && (
            <p className="crisis-where">
              {crisis.instigator && (
                <strong style={{ color: factionColor(crisis.instigator) }}>{FACTIONS[crisis.instigator].shortName}</strong>
              )}
              {place && <span>{place}</span>}
            </p>
          )}
        </div>
        {!answer && <CrisisClock left={left} total={left + (crisis.deferred ?? 0)} waits={waits} />}
      </header>

      {answer ? <AnswerCard answer={answer} onClose={onClose} /> : (
        <div className="crisis-body">
          <p className="crisis-text">{crisis.description}</p>
          <div className="crisis-choices" role="radiogroup" aria-label="Your response">
            {crisis.choices.map(choice => {
              const risky = isRisky(choice);
              return (
                <label key={choice.id} className={`crisis-choice ${selected?.id === choice.id ? 'crisis-choice-on' : ''}`}>
                  <input
                    type="radio" name="crisis-choice" checked={selected?.id === choice.id}
                    onChange={() => setSelected(choice)}
                  />
                  <span className="crisis-choice-head">
                    <strong>{choice.label}</strong>
                    <span className={`crisis-odds ${risky ? '' : 'crisis-odds-sure'}`}>
                      {risky ? `${choice.successChance}% chance` : 'No risk of failure'}
                    </span>
                  </span>
                  <span className="crisis-choice-text">{choice.description}</span>
                  <span className="crisis-effects">
                    <span className={`crisis-effects-label ${risky ? '' : 'crisis-effects-sure'}`}>{risky ? 'If it works' : 'What it does'}</span>
                    <Chips chips={consequenceChips(choice.consequences as Consequences)} />
                  </span>
                  {risky && (
                    <span className="crisis-effects">
                      <span className="crisis-effects-label">If it backfires</span>
                      <Chips chips={consequenceChips(choice.failureConsequences as Consequences | undefined)} />
                    </span>
                  )}
                </label>
              );
            })}
          </div>
          {waits && crisis.timeout && (
            <p className="crisis-timeout">
              <span className="crisis-effects-label">If nobody answers in time</span>
              <span className="crisis-timeout-text">{crisis.timeout.text}</span>
              <Chips chips={consequenceChips(crisis.timeout.consequences as Consequences)} />
            </p>
          )}
          <div className="crisis-foot">
            <button type="button" className="crisis-primary" disabled={!selected} onClick={confirm}>
              {selected ? `Order: ${selected.label}` : 'Choose a response'}
            </button>
            {waits && (
              <button type="button" className="crisis-later" disabled={!!cannotWait} onClick={later}>
                <strong>{left > 1 ? 'Decide later' : 'Let time run out'}</strong>
                <span>{cannotWait ?? (left > 1 ? `Costs ${price} influence` : 'When this turn ends')}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
};

export interface NuclearModalProps {
  prompt: { level: NuclearReadinessLevel; cause: string };
  /** Lets the card show the turn of the standoff, every price and every chance. */
  session?: GameSession;
  dispatch: Dispatch;
  onClose: () => void;
}

const LEVEL_TITLES: Record<NuclearReadinessLevel, string> = {
  peacetime: 'Nuclear forces stand down',
  elevated: 'Nuclear forces on alert',
  defcon3: 'DEFCON 3',
  defcon2: 'DEFCON 2',
  defcon1: 'DEFCON 1',
};

const LEVEL_TEXT: Record<NuclearReadinessLevel, string> = {
  peacetime: 'The danger has passed for now.',
  elevated: 'Crews have been called back to their posts.',
  defcon3: 'Bombers can be in the air within fifteen minutes.',
  defcon2: 'Bombers are armed. Submarine crews are waiting for orders.',
  defcon1: 'Strategic forces are at maximum readiness. One mistake is enough.',
};

/** One light for each turn a standoff can last. */
const StandoffClock: React.FC<{ view: StandoffView }> = ({ view }) => (
  <p className={`standoff-clock ${view.last ? 'standoff-clock-last' : ''}`}>
    <span className="standoff-lights" aria-hidden="true">
      {Array.from({ length: view.maxTurns }, (_, i) => <i key={i} className={i < view.turn ? 'standoff-lit' : ''} />)}
    </span>
    <span>
      <strong>You and {view.rivalName}</strong>, turn {view.turn} of {view.maxTurns}. {view.last ? 'It ends when this turn ends.' : 'It gets dearer every turn.'}
    </span>
  </p>
);

const Row: React.FC<{ label: string; chips: Chip[] }> = ({ label, chips }) => (
  <span className="crisis-effects"><span className="crisis-effects-label">{label}</span><Chips chips={chips} /></span>
);

const pay = (price: { influence: number; legitimacy: number }, sign: 1 | -1): Chip[] =>
  [...chip(sign * price.influence, 'influence'), ...chip(sign * price.legitimacy, 'legitimacy')];

const holdWords = (view: StandoffView | null): string =>
  !view ? 'They may step back first. Staying here costs more legitimacy every turn.'
    : `${view.hold.blink}% chance that ${view.rivalName} steps back first when this turn ends.`;

export const NuclearModal: React.FC<NuclearModalProps> = ({ prompt, session, dispatch, onClose }) => {
  // As it was when the card opened. The answer ends the standoff while the card still shows its result.
  const [view] = useState(() => (session ? standoffView(session.game) : null));
  const { ref, shake } = useShake();
  useEffect(() => shake('heavy'), [shake]);

  const [arming, setArming] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const sent = useRef(false);

  const decide = (choice: 'escalate' | 'maintain' | 'deescalate'): void => {
    if (sent.current) return;
    sent.current = true;
    const result = dispatch({ type: 'resolve_nuclear', choice });
    if (!result.ok) {
      setAnswer({ tone: 'plain', stamp: 'No longer open', title: LEVEL_TITLES[prompt.level], details: [result.reason ?? ''] });
      return;
    }
    if (choice === 'escalate') {
      setAnswer({ tone: 'bad', stamp: 'Launch confirmed', title: 'The order cannot be recalled', details: ['The other side has launched too.'] });
      return;
    }
    const outcome = result.events.find(evt => evt.kind === 'nuclear' && evt.scope === 'you') ?? result.events[0];
    setAnswer({
      tone: choice === 'maintain' ? 'plain' : 'good',
      stamp: choice === 'maintain' ? 'Holding' : 'It is over',
      title: outcome?.title ?? 'Your order has gone out',
      details: outcome?.text ? [outcome.text] : [],
    });
  };

  return (
    <article ref={ref} className={`crisis-card crisis-nuclear ${prompt.level === 'defcon1' ? 'crisis-brink' : ''}`}>
      <header className="crisis-head crisis-nuclear-head">
        <svg className="crisis-trefoil" viewBox="-50 -50 100 100" width="72" height="72" aria-hidden="true">
          <circle r="8" />
          {[0, 120, 240].map(angle => (
            <path key={angle} transform={`rotate(${angle})`} d="M-6.5 -11.3 -22 -38.1A44 44 0 0 1 22 -38.1L6.5 -11.3A13 13 0 0 0 -6.5 -11.3Z" />
          ))}
        </svg>
        <h2>{LEVEL_TITLES[prompt.level]}</h2>
        <p className="crisis-text">{LEVEL_TEXT[prompt.level]}</p>
      </header>

      {answer ? <AnswerCard answer={answer} onClose={onClose} /> : arming ? (
        <div className="crisis-body crisis-arming">
          <h3>Order a first strike?</h3>
          <p>This ends the match in defeat. Both sides are destroyed and nobody wins.</p>
          <button type="button" className="crisis-primary" autoFocus onClick={() => setArming(false)}>Stand down</button>
          <button type="button" className="crisis-launch" onClick={() => decide('escalate')}>Launch, and end the match</button>
        </div>
      ) : (
        <div className="crisis-body">
          {view && <StandoffClock view={view} />}
          <p className="crisis-cause"><strong>Why now:</strong> {prompt.cause.replace(/\.$/, '')}.</p>
          <div className="crisis-choices">
            <button type="button" className="crisis-choice crisis-choice-calm" onClick={() => decide('deescalate')}>
              <span className="crisis-choice-head"><strong>Step back</strong><span className="crisis-odds crisis-odds-sure">Always works</span></span>
              <span className="crisis-choice-text">Both sides stand down now, tension falls and the hotline stays open for a while.</span>
              {view && <Row label="It costs" chips={pay(view.stepBack, -1)} />}
            </button>
            <button type="button" className="crisis-choice" onClick={() => decide('maintain')}>
              <span className="crisis-choice-head">
                <strong>Hold for a turn</strong>
                {view && view.hold.war > 0 && <span className="crisis-odds standoff-war">{view.hold.war}% nuclear war</span>}
              </span>
              <span className="crisis-choice-text">{holdWords(view)}</span>
              {view && <Row label="If they do" chips={pay(view.hold.prize, 1)} />}
              {view && <Row label={view.last ? 'If not, the Arctic Council ends it' : 'If not, it goes on'} chips={pay(view.hold.price, -1)} />}
            </button>
            <button type="button" className="crisis-choice crisis-choice-strike" onClick={() => setArming(true)}>
              <strong>First strike</strong>
              <span className="crisis-choice-text">Ends the match in defeat. You will be asked to confirm.</span>
            </button>
          </div>
        </div>
      )}
    </article>
  );
};

const Card: React.FC<{ tone: string; kicker: string; title: string; onClose: () => void; children: ReactNode }> = ({
  tone, kicker, title, onClose, children,
}) => (
  <article className={`crisis-card crisis-notice crisis-notice-${tone}`}>
    <p className="crisis-notice-kind">{kicker}</p>
    <h2>{title}</h2>
    {children}
    <button type="button" className="crisis-primary" onClick={onClose} autoFocus>Continue</button>
  </article>
);

interface AchievementPopupProps {
  achievement: Achievement;
  onClose: () => void;
}

export const AchievementPopup: React.FC<AchievementPopupProps> = ({ achievement, onClose }) => (
  <Card tone={achievement.rarity} kicker={`Achievement unlocked, ${achievement.rarity}`} title={achievement.name} onClose={onClose}>
    <div className="crisis-medal" aria-hidden="true"><Icon name={achievement.icon} size={52} /></div>
    <p>{achievement.description}</p>
    <Chips chips={[
      ...chip(achievement.reward.influencePoints, 'influence'),
      ...chip(achievement.reward.economicOutput, 'economy'),
      ...chip(achievement.reward.legitimacy, 'legitimacy'),
    ]} />
  </Card>
);

interface DiscoveryPopupProps {
  discovery: ResourceDiscoveryState;
  zoneName: string;
  onClose: () => void;
}

export const DiscoveryPopup: React.FC<DiscoveryPopupProps> = ({ discovery, zoneName, onClose }) => (
  <Card tone="discovery" kicker={`Discovery in ${zoneName}`} title={discovery.name} onClose={onClose}>
    <p>{discovery.description}</p>
    <Chips chips={[
      ...chip(discovery.bonus.oil, 'oil'),
      ...chip(discovery.bonus.gas, 'gas'),
      ...chip(discovery.bonus.minerals, 'minerals'),
      ...chip(discovery.bonus.shipping, 'shipping'),
      ...chip(discovery.economicBonus, 'economy'),
    ]} />
  </Card>
);

interface EnvironmentalEventPopupProps {
  event: EnvironmentalEventState;
  onClose: () => void;
}

export const EnvironmentalEventPopup: React.FC<EnvironmentalEventPopupProps> = ({ event, onClose }) => {
  const { globalIceMelt, zoneEffects, unitEffects } = event.effects;
  const chips: Chip[] = [
    ...(globalIceMelt ? [{ text: `-${globalIceMelt}% ice cover`, tone: 'bad' as const }] : []),
    ...(zoneEffects ?? []).filter(z => z.blocked).map(z => ({
      text: `${ZONES[z.zoneId]?.name ?? z.zoneId} closed for ${z.turns} ${z.turns === 1 ? 'turn' : 'turns'}`, tone: 'bad' as const,
    })),
    ...(unitEffects ?? []).map(u => ({
      text: `${FACTIONS[u.factionId].shortName} units lose ${u.damagePercent}% strength`, tone: 'bad' as const,
    })),
  ];
  return (
    <Card tone="environment" kicker="The Arctic is changing" title={event.name} onClose={onClose}>
      <p>{event.description}</p>
      <Chips chips={chips} />
    </Card>
  );
};
