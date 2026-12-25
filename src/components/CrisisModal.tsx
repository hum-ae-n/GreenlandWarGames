// Decisions, their results and announcements shown in the modal host. The host supplies the backdrop, layer and focus.
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  CrisisChoiceState, CrisisEventState, EnvironmentalEventState, NuclearReadinessLevel, ResourceDiscoveryState,
} from '../types/game';
import type { Aftermath, Result } from '../app/moments';
import { FACTIONS } from '../data/factions';
import { LeaderSays } from './LeaderDialog';
import { useShake } from '../features/juice';
import { ZONES } from '../data/zones';
import { canWait, crisisTurnsLeft, deferralCost, isRisky } from '../game/commands/crisis';
import { standoffView } from '../game/commands/nuclear';
import type { StandoffView } from '../game/commands/nuclear';
import { ACHIEVEMENTS, tensionStep } from '../game/drama';
import type { Achievement, CrisisChoice } from '../game/drama';
import type { BattleReport } from '../game/events';
import type { Dispatch, GameSession } from '../game/session';
import { previewCommand } from '../game/commands';
import { factionColor } from '../ui/factionVisuals';
import { Icon } from '../ui/Icon';
import { useMediaQuery } from '../ui/useMediaQuery';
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

const rewardChips = ({ reward }: Achievement): Chip[] => [
  ...chip(reward.influencePoints, 'influence'),
  ...chip(reward.economicOutput, 'economy'),
  ...chip(reward.legitimacy, 'legitimacy'),
];

/** Achievements and the leader's line, told where the rest of the story is. */
const After: React.FC<{ after: Aftermath }> = ({ after: { achievements, leaderLine } }) => (
  <>
    {achievements.flatMap(id => ACHIEVEMENTS[id] ?? []).map(achievement => (
      <section key={achievement.id} className={`crisis-award crisis-notice-${achievement.rarity}`} aria-label="Achievement unlocked">
        <span className="crisis-award-medal" aria-hidden="true"><Icon name={achievement.icon} size={28} /></span>
        <span className="crisis-award-copy">
          <small>Achievement unlocked, {achievement.rarity}</small>
          <strong>{achievement.name}</strong>
          <span>{achievement.description}</span>
        </span>
        <Chips chips={rewardChips(achievement)} />
      </section>
    ))}
    {leaderLine && <LeaderSays {...leaderLine} />}
  </>
);

/** Under a scene that belongs to something else, such as a battle report. */
export const AfterScene: React.FC<{ after: Aftermath }> = ({ after }) => (
  <div className="crisis-after"><After after={after} /></div>
);

/** What an answer brought, all of it: the outcome, shots fired, a reward and what the other side has to say. */
export const ResultPage: React.FC<{ result: Result; read?: boolean; onShowBattle: (battle: BattleReport) => void; onClose: () => void }> = ({
  result, read = false, onShowBattle, onClose,
}) => {
  const { tone, stamp, title, subject, details, battle } = result;
  const button = useRef<HTMLButtonElement>(null);
  // After the dialog has taken the focus for itself, and without scrolling away from the result on a small screen.
  useEffect(() => {
    const timer = window.setTimeout(() => button.current?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <article className={`crisis-card crisis-answer crisis-answer-${tone}${read ? ' crisis-answer-read' : ''}`}>
      <div className="crisis-answer-story" role="status">
        <p className="crisis-answer-subject">{subject}</p>
        <span className="crisis-stamp">{stamp}</span>
        <h2>{title}</h2>
        {details.map((line, i) => <p key={i}>{line}</p>)}
        {battle && (
          <button type="button" className="crisis-watch" onClick={() => onShowBattle(battle)}>
            <Icon name="swords" size={18} />{read ? 'See the exchange again' : 'See the exchange of fire'}
          </button>
        )}
      </div>
      <After after={result} />
      <footer className="crisis-answer-foot">
        <button ref={button} type="button" className="crisis-primary" onClick={onClose}>Continue</button>
      </footer>
    </article>
  );
};

/** The last answer, told at the top of the next question. */
const Told: React.FC<{ result: Result }> = ({ result }) => (
  <aside className={`crisis-told crisis-answer-${result.tone}`} aria-label="Your last answer">
    <p><strong>{result.stamp}: {result.title}.</strong> {result.details.join(' ')}</p>
    <After after={result} />
  </aside>
);

/** The question was settled elsewhere, for example in another window. */
const Refused: React.FC<{ title: string; reason: string; onClose: () => void }> = ({ title, reason, onClose }) => (
  <div className="crisis-body crisis-refused" role="status">
    <h3>{title}</h3>
    <p>{reason}</p>
    <button type="button" className="crisis-primary" onClick={onClose} autoFocus>Continue</button>
  </div>
);

/** Keys 1 to 9 while this is open. Nothing is decided by a number alone. */
const useNumberKeys = (count: number, pick: (index: number) => void, enter?: () => void): void => {
  const latest = useRef({ count, pick, enter });
  latest.current = { count, pick, enter };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const now = latest.current;
      const index = Number(event.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < now.count) {
        event.preventDefault();
        now.pick(index);
        return;
      }
      // A focused button answers Enter by itself.
      if (event.key !== 'Enter' || !now.enter || (event.target instanceof Element && event.target.closest('button'))) return;
      event.preventDefault();
      now.enter();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
};

const Key: React.FC<{ n: number }> = ({ n }) => <kbd className="crisis-key" aria-hidden="true">{n}</kbd>;

/** On these screens a choice shows all it does only once it is picked. The first press opens it, the second one gives the order. */
const FOLDED = '(max-width: 480px), (max-height: 500px) and (min-width: 620px)';

export interface CrisisModalProps {
  crisis: CrisisEventState;
  /** Lets the card say beforehand when the player cannot afford to wait. */
  session?: GameSession;
  dispatch: Dispatch;
  /** Only used when the question turns out to be settled. After an answer the store turns the page. */
  onClose: () => void;
  /** What the answer before this one brought. */
  told?: Result;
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

export const CrisisModal: React.FC<CrisisModalProps> = ({ crisis: now, session, dispatch, onClose, told }) => {
  // What was on the table when the card opened. The answer clears the crisis before the page has turned.
  const [crisis] = useState(now);
  const [selected, setSelected] = useState<CrisisChoiceState | null>(null);
  const [settled, setSettled] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const choices = useRef<HTMLDivElement>(null);
  const folded = useMediaQuery(FOLDED);
  const sent = useRef(false);

  const waits = canWait(crisis);
  const left = crisisTurnsLeft(crisis);
  const price = deferralCost(crisis).ip ?? 0;
  const waiting = session ? previewCommand(session, { type: 'defer_crisis' }) : null;
  const cannotWait = refused ?? (waiting && !waiting.ok ? waiting.reason ?? null : null);

  const later = (): void => {
    if (sent.current) return;
    const result = dispatch({ type: 'defer_crisis' });
    if (result.ok) sent.current = true;
    else setRefused(result.reason ?? 'It cannot wait.');
  };

  const order = (choice: CrisisChoiceState): void => {
    if (sent.current) return;
    sent.current = true;
    const result = dispatch({ type: 'resolve_crisis', choiceId: choice.id });
    if (!result.ok) setSettled(result.reason ?? 'This is no longer open.');
  };

  const choose = (choice: CrisisChoiceState): void => {
    setSelected(choice);
    const radio = choices.current?.querySelectorAll('input')[crisis.choices.indexOf(choice)];
    radio?.focus({ preventScroll: true });
    radio?.closest('label')?.scrollIntoView({ block: 'nearest' });
  };

  /**
   * One press gives an order that cannot go wrong, as long as everything it does can be read. Anything that rolls dice
   * takes two: the choice and the button.
   */
  const press = (event: React.MouseEvent, choice: CrisisChoiceState): void => {
    // The browser passes the click on to the radio button inside. That one only selects.
    if (event.target instanceof HTMLInputElement) return;
    event.preventDefault();
    if (event.detail > 1) return;
    if (!isRisky(choice) && (!folded || selected?.id === choice.id)) order(choice);
    else choose(choice);
  };

  useNumberKeys(settled ? 0 : crisis.choices.length, index => choose(crisis.choices[index]), () => { if (selected && !settled) order(selected); });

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
        {!settled && <CrisisClock left={left} total={left + (crisis.deferred ?? 0)} waits={waits} />}
      </header>

      {settled ? <Refused title="No longer open" reason={settled} onClose={onClose} /> : (
        <div className="crisis-body">
          {told && <Told result={told} />}
          <p className="crisis-text">{crisis.description}</p>
          <div ref={choices} className="crisis-choices" role="radiogroup" aria-label="Your response">
            {crisis.choices.map((choice, i) => {
              const risky = isRisky(choice);
              return (
                <label
                  key={choice.id} onClick={event => press(event, choice)}
                  className={`crisis-choice${risky ? '' : ' crisis-choice-sure'}${selected?.id === choice.id ? ' crisis-choice-on' : ''}`}
                >
                  <input
                    type="radio" name="crisis-choice" checked={selected?.id === choice.id}
                    onChange={() => setSelected(choice)}
                  />
                  <span className="crisis-choice-head">
                    <strong><Key n={i + 1} />{choice.label}</strong>
                    <span className={`crisis-odds ${risky ? '' : 'crisis-odds-sure'}`}>
                      {risky ? `${choice.successChance}% chance` : folded ? 'No risk of failure' : 'No risk, one click decides'}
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
            <button type="button" className="crisis-primary" disabled={!selected} onClick={() => selected && order(selected)}>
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
  /** Only used when the question turns out to be settled. After an answer the store turns the page. */
  onClose: () => void;
  /** What the answer before this one brought. */
  told?: Result;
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

export const NuclearModal: React.FC<NuclearModalProps> = ({ prompt, session, dispatch, onClose, told }) => {
  // As it was when the card opened. The answer ends the standoff before the page has turned.
  const [view] = useState(() => (session ? standoffView(session.game) : null));
  const { ref, shake } = useShake();
  useEffect(() => shake('heavy'), [shake]);

  const [arming, setArming] = useState(false);
  const [settled, setSettled] = useState<string | null>(null);
  const choices = useRef<HTMLDivElement>(null);
  const sent = useRef(false);

  const decide = (choice: 'escalate' | 'maintain' | 'deescalate'): void => {
    if (sent.current) return;
    sent.current = true;
    const result = dispatch({ type: 'resolve_nuclear', choice });
    if (!result.ok) setSettled(result.reason ?? 'This is no longer open.');
  };

  // The number only moves the focus. Enter then presses the button, as it does everywhere.
  useNumberKeys(arming || settled ? 0 : 3, index => choices.current?.querySelectorAll('button')[index]?.focus());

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

      {settled ? <Refused title="No longer open" reason={settled} onClose={onClose} /> : arming ? (
        <div className="crisis-body crisis-arming">
          <h3>Order a first strike?</h3>
          <p>This ends the match in defeat. Both sides are destroyed and nobody wins.</p>
          <button type="button" className="crisis-primary" autoFocus onClick={() => setArming(false)}>Stand down</button>
          <button type="button" className="crisis-launch" onClick={() => decide('escalate')}>Launch, and end the match</button>
        </div>
      ) : (
        <div className="crisis-body">
          {told && <Told result={told} />}
          {view && <StandoffClock view={view} />}
          <p className="crisis-cause"><strong>Why now:</strong> {prompt.cause.replace(/\.$/, '')}.</p>
          <div ref={choices} className="crisis-choices">
            <button type="button" className="crisis-choice crisis-choice-calm" onClick={() => decide('deescalate')}>
              <span className="crisis-choice-head"><strong><Key n={1} />Step back</strong><span className="crisis-odds crisis-odds-sure">Always works</span></span>
              <span className="crisis-choice-text">Both sides stand down now, tension falls and the hotline stays open for a while.</span>
              {view && <Row label="It costs" chips={pay(view.stepBack, -1)} />}
            </button>
            <button type="button" className="crisis-choice" onClick={() => decide('maintain')}>
              <span className="crisis-choice-head">
                <strong><Key n={2} />Hold for a turn</strong>
                {view && view.hold.war > 0 && <span className="crisis-odds standoff-war">{view.hold.war}% nuclear war</span>}
              </span>
              <span className="crisis-choice-text">{holdWords(view)}</span>
              {view && <Row label="If they do" chips={pay(view.hold.prize, 1)} />}
              {view && <Row label={view.last ? 'If not, the Arctic Council ends it' : 'If not, it goes on'} chips={pay(view.hold.price, -1)} />}
            </button>
            <button type="button" className="crisis-choice crisis-choice-strike" onClick={() => setArming(true)}>
              <strong><Key n={3} />First strike</strong>
              <span className="crisis-choice-text">Ends the match in defeat. You will be asked to confirm.</span>
            </button>
          </div>
        </div>
      )}
    </article>
  );
};

const Card: React.FC<{ tone: string; kicker: string; title: string; more?: Aftermath; onClose: () => void; children: ReactNode }> = ({
  tone, kicker, title, more, onClose, children,
}) => (
  <article className={`crisis-card crisis-notice crisis-notice-${tone}`}>
    <p className="crisis-notice-kind">{kicker}</p>
    <h2>{title}</h2>
    {children}
    {more && <After after={more} />}
    <button type="button" className="crisis-primary" onClick={onClose} autoFocus>Continue</button>
  </article>
);

interface AchievementPopupProps {
  achievement: Achievement;
  more?: Aftermath;
  onClose: () => void;
}

export const AchievementPopup: React.FC<AchievementPopupProps> = ({ achievement, more, onClose }) => (
  <Card tone={achievement.rarity} kicker={`Achievement unlocked, ${achievement.rarity}`} title={achievement.name} more={more} onClose={onClose}>
    <div className="crisis-medal" aria-hidden="true"><Icon name={achievement.icon} size={52} /></div>
    <p>{achievement.description}</p>
    <Chips chips={rewardChips(achievement)} />
  </Card>
);

interface DiscoveryPopupProps {
  discovery: ResourceDiscoveryState;
  zoneName: string;
  more?: Aftermath;
  onClose: () => void;
}

export const DiscoveryPopup: React.FC<DiscoveryPopupProps> = ({ discovery, zoneName, more, onClose }) => (
  <Card tone="discovery" kicker={`Discovery in ${zoneName}`} title={discovery.name} more={more} onClose={onClose}>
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
  more?: Aftermath;
  onClose: () => void;
}

export const EnvironmentalEventPopup: React.FC<EnvironmentalEventPopupProps> = ({ event, more, onClose }) => {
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
    <Card tone="environment" kicker="The Arctic is changing" title={event.name} more={more} onClose={onClose}>
      <p>{event.description}</p>
      <Chips chips={chips} />
    </Card>
  );
};
