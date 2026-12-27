// Decisions, their results and announcements shown in the modal host. The host supplies the backdrop, layer and focus.
// In front stand the question and its answers, as pictures and numbers. The story, every sentence and every word is behind "More".
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  CrisisChoiceState, CrisisEventState, EnvironmentalEventState, FactionId, NuclearReadinessLevel, ResourceDiscoveryState,
} from '../types/game';
import { FlowBar } from '../app/FlowBar';
import type { Aftermath, Result } from '../app/moments';
import { FACTIONS } from '../data/factions';
import { LeaderSays } from './LeaderDialog';
import { Emblem } from '../features/acts/Emblem';
import { Digest } from '../features/briefing/Digest';
import { More, MoreButton } from '../features/feedback/More';
import { punch } from '../features/feedback/punch';
import { Sign } from '../features/feedback/Signs';
import { useShake } from '../features/juice';
import { ZONES } from '../data/zones';
import { canWait, crisisTurnsLeft, deferralCost, isRisky } from '../game/commands/crisis';
import { standoffView } from '../game/commands/nuclear';
import type { StandoffView } from '../game/commands/nuclear';
import { ACHIEVEMENTS, tensionStep } from '../game/drama';
import type { Achievement, CrisisChoice } from '../game/drama';
import type { BattleReport, GameEvt } from '../game/events';
import type { Dispatch, GameSession } from '../game/session';
import { previewCommand } from '../game/commands';
import { factionColor } from '../ui/factionVisuals';
import { Icon } from '../ui/Icon';
import './CrisisModal.css';

type Consequences = CrisisChoice['consequences'];

/** One effect, in words and as a picture with a number. */
interface Chip { text: string; tone: 'good' | 'bad' | 'plain'; value: string; what: string; with?: FactionId }

/** Words in front of the card, beside its title and its answers. */
const FRONT_WORDS = 15;

const chip = (amount: number | undefined, what: string, goodWhenUp = true, faction?: FactionId): Chip[] => {
  if (!amount) return [];
  const value = `${amount > 0 ? '+' : ''}${amount}`;
  return [{
    value, what, tone: (amount > 0) === goodWhenUp ? 'good' : 'bad', text: `${value} ${what}${faction ? ` with ${FACTIONS[faction].shortName}` : ''}`,
    ...(faction ? { with: faction } : {}),
  }];
};

const consequenceChips = (effects: Consequences | undefined): Chip[] => {
  if (!effects) return [];
  const chips: Chip[] = [
    ...(effects.tensionChange ?? []).flatMap(t => chip(tensionStep(t.amount), 'tension', false, t.faction)),
    ...chip(effects.legitimacyChange, 'legitimacy'),
    ...chip(effects.economicChange, 'economy'),
    ...chip(effects.influenceChange, 'influence'),
    ...chip(effects.militaryReadinessChange, 'readiness'),
  ];
  if (effects.launchDelay) chips.push({ text: `no launch for ${effects.launchDelay} turns`, tone: 'bad', value: `${effects.launchDelay}`, what: 'launch' });
  if (effects.unitLoss) chips.push({ text: 'a unit is lost', tone: 'bad', value: '-1', what: 'unit' });
  if (effects.triggerCombat)
    chips.push({ text: `fighting in ${ZONES[effects.triggerCombat.zone]?.name ?? 'the area'}`, tone: 'bad', value: '', what: 'fighting', with: effects.triggerCombat.attacker });
  if (effects.zoneControlChange) {
    const { zone, newController } = effects.zoneControlChange;
    chips.push({ text: `${ZONES[zone]?.name ?? zone} goes to ${FACTIONS[newController].shortName}`, tone: 'plain', value: '', what: 'zone', with: newController });
  }
  if (effects.achievementUnlock) chips.push({ text: 'achievement', tone: 'good', value: '', what: 'achievement' });
  return chips;
};

/** Pictures and numbers. With `words` the whole of it. */
const Chips: React.FC<{ chips: Chip[]; words?: boolean }> = ({ chips, words = false }) => (
  <span className="crisis-chips">
    {chips.length === 0 && (words ? <span className="crisis-chip">nothing changes</span> : <span className="crisis-chip">±0</span>)}
    {chips.map((c, i) => (
      <span key={i} className={`crisis-chip crisis-chip-${c.tone}`}>
        {words ? c.text : <Sign value={c.value} what={c.what} with={c.with} name={c.with && FACTIONS[c.with].shortName} />}
      </span>
    ))}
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
        <strong className="crisis-award-name">{achievement.name}</strong>
        <Chips chips={rewardChips(achievement)} />
        <More about={achievement.name} small><p>{achievement.description}</p></More>
      </section>
    ))}
    {leaderLine && <LeaderSays {...leaderLine} />}
  </>
);

/** Under a scene that belongs to something else, such as a battle report. */
export const AfterScene: React.FC<{ after: Aftermath }> = ({ after }) => (
  <div className="crisis-after"><After after={after} /></div>
);

/** What an answer brought: the outcome in one line, a reward and what the other side has to say. */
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
  const { front, rest } = punch(details.join(' '), FRONT_WORDS);
  return (
    <article className={`crisis-card crisis-answer crisis-answer-${tone}${read ? ' crisis-answer-read' : ''}`}>
      <div className="crisis-answer-story" role="status">
        <span className="crisis-stamp">{stamp}</span>
        <h2>{title}</h2>
        {front && <p>{front}</p>}
        {battle && (
          <button type="button" className="crisis-watch" onClick={() => onShowBattle(battle)}>
            <Icon name="swords" size={18} />Watch the battle
          </button>
        )}
        <More about={subject}><p>{subject}. {rest}</p></More>
      </div>
      <After after={result} />
      <FlowBar ref={button} onGo={onClose} mark="crisis-confirm" />
    </article>
  );
};

/** The question is the last step of the turn, so the turn itself is told in its first lines. */
const Account: React.FC<{ session?: GameSession; events?: GameEvt[] }> = ({ session, events }) => (session && events ? <Digest session={session} events={events} /> : null);

/** The last answer, told at the top of the next question. */
const Told: React.FC<{ result: Result; whole: boolean }> = ({ result, whole }) => (
  <aside className={`crisis-told crisis-answer-${result.tone}`} aria-label="Your last answer">
    <p><strong>{result.stamp}: {result.title}.</strong>{whole && ` ${result.details.join(' ')}`}</p>
    {whole && <After after={result} />}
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

export interface CrisisModalProps {
  crisis: CrisisEventState;
  /** Lets the card say beforehand when the player cannot afford to wait. */
  session?: GameSession;
  dispatch: Dispatch;
  /** Only used when the question turns out to be settled. After an answer the store turns the page. */
  onClose: () => void;
  /** What the answer before this one brought. */
  told?: Result;
  /** What the turn brought that has just ended, when no page has told it. */
  turn?: GameEvt[];
}

const RING = 2 * Math.PI * 26;

/** The turns left, as a ring that empties. */
const CrisisClock: React.FC<{ left: number; total: number; waits: boolean }> = ({ left, total, waits }) => {
  const share = waits ? left / Math.max(left, total) : 0;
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
    </span>
  );
};

/** The chance as a number and a bar. What cannot go wrong is a full one: a tick here read as an answer already chosen. */
const Odds: React.FC<{ percent?: number }> = ({ percent = 100 }) => (
  <span className="crisis-odds" role="img" aria-label={percent === 100 ? 'Always works' : `${percent}% chance`}><b>{percent}%</b><i><i style={{ width: `${percent}%` }} /></i></span>
);

interface AnswerProps {
  n: number;
  label: string;
  /** The sentence and the effects in words are on show. */
  open: boolean;
  chosen: boolean;
  text: string;
  className?: string;
  /** At the right of the label. */
  odds: ReactNode;
  children: ReactNode;
  onChoose(): void;
}

/** One answer: its label, its odds, and its price and effects as pictures. The sentence comes when it is chosen. */
const Answer: React.FC<AnswerProps> = ({ n, label, open, chosen, text, className = '', odds, children, onChoose }) => (
  <label className={`crisis-choice${chosen ? ' crisis-choice-on' : ''}${className ? ` ${className}` : ''}`}>
    <input type="radio" name="crisis-choice" checked={chosen} onChange={onChoose} aria-label={label} aria-description={chosen ? 'Chosen' : undefined} />
    <span className="crisis-choice-head">
      <strong>
        <i className="crisis-mark" aria-hidden="true">{chosen && <Icon name="check" size={12} />}</i>
        <Key n={n} />{label}
        {chosen && <span className="crisis-sr"> Chosen</span>}
      </strong>
      {odds}
    </span>
    {open && <span className="crisis-choice-text">{text}</span>}
    {children}
  </label>
);

/** One outcome. In front a tick or a cross says which it is, and behind "More" a few words do. */
const Outcome: React.FC<{ kind: 'sure' | 'works' | 'fails'; label: string; chips: Chip[]; words: boolean }> = ({ kind, label, chips, words }) => (
  <span className={`crisis-effects is-${kind}`}>
    {words ? <span className="crisis-effects-label">{label}</span>
      : kind !== 'sure' && <span className="crisis-effects-sign" role="img" aria-label={label}><Icon name={kind === 'works' ? 'check' : 'close'} size={14} /></span>}
    <Chips chips={chips} words={words} />
  </span>
);

interface FootProps {
  chosen: boolean;
  onConfirm(): void;
  /** What "Decide later" costs, and why it cannot be done. Missing when the question cannot wait. */
  later?: { cost: ReactNode; problem: string | null; onPress(): void };
}

const Foot: React.FC<FootProps> = ({ chosen, onConfirm, later }) => (
  <FlowBar label="Confirm answer" onGo={onConfirm} waits={chosen ? undefined : 'Choose an answer first.'} className="crisis-bar" mark="crisis-confirm">
    {later && (
      <button type="button" className="crisis-later" disabled={!!later.problem} aria-label="Decide later" aria-description={later.problem ?? undefined} onClick={later.onPress}>
        <strong>Decide later</strong>{later.cost}
      </button>
    )}
  </FlowBar>
);

/** Brings a chosen answer into view and takes the keyboard there. */
const focusAnswer = (choices: HTMLElement | null, index: number): void => {
  const radio = choices?.querySelectorAll('input')[index];
  radio?.focus({ preventScroll: true });
  radio?.closest('label')?.scrollIntoView({ block: 'nearest' });
};

export const CrisisModal: React.FC<CrisisModalProps> = ({ crisis: now, session, dispatch, onClose, told, turn }) => {
  // What was on the table when the card opened. The answer clears the crisis before the page has turned.
  const [crisis] = useState(now);
  const [selected, setSelected] = useState<CrisisChoiceState | null>(null);
  const [settled, setSettled] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const choices = useRef<HTMLDivElement>(null);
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

  const choose = (index: number): void => {
    setSelected(crisis.choices[index]);
    focusAnswer(choices.current, index);
  };
  useNumberKeys(settled ? 0 : crisis.choices.length, choose, () => { if (selected && !settled) order(selected); });

  const place = crisis.targetZone ? ZONES[crisis.targetZone]?.name : undefined;
  // Once an answer is chosen the question has been read: its short line makes way for the joke. More still has all of it.
  const reading = !!selected && !open;

  return (
    <article className={`crisis-card crisis-${crisis.urgency}`}>
      {!told && !reading && <Account session={session} events={turn} />}
      <header className="crisis-head crisis-head-clock">
        <div>
          <h2>{crisis.instigator && <Emblem faction={crisis.instigator} size={26} />}{crisis.title}</h2>
          {!reading && <p className="crisis-text">{crisis.short ?? punch(crisis.description, FRONT_WORDS).front}</p>}
        </div>
        {!settled && <CrisisClock left={left} total={left + (crisis.deferred ?? 0)} waits={waits} />}
      </header>

      {settled ? <Refused title="No longer open" reason={settled} onClose={onClose} /> : (
        <div className="crisis-body">
          {told && !reading && <Told result={told} whole={open} />}
          <div className="crisis-more">
            <MoreButton about="this crisis" open={open} onToggle={() => setOpen(!open)} controls="crisis-story" />
            {open && (
              <div id="crisis-story" className="crisis-story">
                <p>{crisis.description}</p>
                {(crisis.instigator || place) && (
                  <p className="crisis-where">
                    {crisis.instigator && <strong style={{ color: factionColor(crisis.instigator) }}>{FACTIONS[crisis.instigator].shortName}</strong>}
                    {place && <span>{place}</span>}
                  </p>
                )}
                {waits && crisis.timeout && (
                  <p className="crisis-timeout">
                    <span className="crisis-effects-label">If nobody answers in time</span>
                    <span className="crisis-timeout-text">{crisis.timeout.text}</span>
                    <Chips chips={consequenceChips(crisis.timeout.consequences as Consequences)} words />
                  </p>
                )}
              </div>
            )}
          </div>
          <div ref={choices} className="crisis-choices" role="radiogroup" aria-label="Your answer">
            {crisis.choices.map((choice, i) => {
              const risky = isRisky(choice);
              const chosen = selected?.id === choice.id;
              return (
                <Answer
                  key={choice.id} n={i + 1} label={choice.label} text={choice.description} open={open || chosen} chosen={chosen}
                  odds={<Odds percent={risky ? choice.successChance : undefined} />} onChoose={() => setSelected(choice)}
                >
                  <Outcome kind={risky ? 'works' : 'sure'} label={risky ? 'If it works' : 'What it does'} chips={consequenceChips(choice.consequences as Consequences)} words={open} />
                  {risky && <Outcome kind="fails" label="If it backfires" chips={consequenceChips(choice.failureConsequences as Consequences | undefined)} words={open} />}
                </Answer>
              );
            })}
          </div>
          {(refused || (open && cannotWait)) && <p className="crisis-refusal" role="alert">{cannotWait}</p>}
          <Foot
            chosen={!!selected} onConfirm={() => selected && order(selected)}
            later={waits ? {
              problem: cannotWait, onPress: later,
              cost: left > 1 ? <Sign value={`-${price}`} what="influence" /> : <span className="crisis-later-last">Time runs out</span>,
            } : undefined}
          />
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
  /** What the turn brought that has just ended, when no page has told it. */
  turn?: GameEvt[];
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
const StandoffClock: React.FC<{ view: StandoffView; words: boolean }> = ({ view, words }) => (
  <p className={`standoff-clock ${view.last ? 'standoff-clock-last' : ''}`}>
    <Emblem faction={view.rival} size={24} />
    <span className="standoff-lights" role="img" aria-label={`Turn ${view.turn} of ${view.maxTurns} of the standoff with ${view.rivalName}`}>
      {Array.from({ length: view.maxTurns }, (_, i) => <i key={i} className={i < view.turn ? 'standoff-lit' : ''} />)}
    </span>
    {words && (
      <span><strong>You and {view.rivalName}</strong>, turn {view.turn} of {view.maxTurns}. {view.last ? 'It ends when this turn ends.' : 'It gets dearer every turn.'}</span>
    )}
  </p>
);

const pay = (price: { influence: number; legitimacy: number }, sign: 1 | -1): Chip[] =>
  [...chip(sign * price.influence, 'influence'), ...chip(sign * price.legitimacy, 'legitimacy')];

const holdWords = (view: StandoffView | null): string =>
  !view ? 'They may step back first. Staying here costs more legitimacy every turn.'
    : `${view.hold.blink}% chance that ${view.rivalName} steps back first when this turn ends.`;

type Stance = 'deescalate' | 'maintain' | 'escalate';
const STANCES: readonly Stance[] = ['deescalate', 'maintain', 'escalate'];

export const NuclearModal: React.FC<NuclearModalProps> = ({ prompt, session, dispatch, onClose, told, turn }) => {
  // As it was when the card opened. The answer ends the standoff before the page has turned.
  const [view] = useState(() => (session ? standoffView(session.game) : null));
  const { ref, shake } = useShake();
  useEffect(() => shake('heavy'), [shake]);

  const [arming, setArming] = useState(false);
  const [settled, setSettled] = useState<string | null>(null);
  const [stance, setStance] = useState<Stance | null>(null);
  const [open, setOpen] = useState(false);
  const choices = useRef<HTMLDivElement>(null);
  const sent = useRef(false);

  const decide = (choice: Stance): void => {
    if (sent.current) return;
    sent.current = true;
    const result = dispatch({ type: 'resolve_nuclear', choice });
    if (!result.ok) setSettled(result.reason ?? 'This is no longer open.');
  };
  const confirm = (): void => {
    if (stance === 'escalate') setArming(true);
    else if (stance) decide(stance);
  };
  const choose = (index: number): void => {
    setStance(STANCES[index]);
    focusAnswer(choices.current, index);
  };
  useNumberKeys(arming || settled ? 0 : STANCES.length, choose, () => { if (!arming && !settled) confirm(); });

  const answer = (id: Stance): Pick<AnswerProps, 'n' | 'chosen' | 'open' | 'onChoose'> =>
    ({ n: STANCES.indexOf(id) + 1, chosen: stance === id, open: open || stance === id, onChoose: () => setStance(id) });

  return (
    <article ref={ref} className={`crisis-card crisis-nuclear ${prompt.level === 'defcon1' ? 'crisis-brink' : ''}`}>
      {!told && !arming && <Account session={session} events={turn} />}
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
          {told && <Told result={told} whole={open} />}
          {view && <StandoffClock view={view} words={open} />}
          <div className="crisis-more">
            <MoreButton about="this standoff" open={open} onToggle={() => setOpen(!open)} controls="standoff-story" />
            {open && <p id="standoff-story" className="crisis-story"><strong>Why now:</strong> {prompt.cause.replace(/\.$/, '')}.</p>}
          </div>
          <div ref={choices} className="crisis-choices" role="radiogroup" aria-label="Your answer">
            {/* The name that the scripts press first is only on it until it is chosen. */}
            <Answer
              {...answer('deescalate')} label="Step back" className={stance === 'deescalate' ? 'crisis-choice-back' : 'crisis-choice-back crisis-choice-calm'} odds={<Odds />}
              text="Both sides stand down now, tension falls and the hotline stays open for a while."
            >
              {view && <Outcome kind="sure" label="It costs" chips={pay(view.stepBack, -1)} words={open} />}
            </Answer>
            <Answer
              {...answer('maintain')} label="Hold for a turn" text={holdWords(view)}
              odds={(
                <>
                  {view && view.hold.war > 0 && <span className="crisis-odds standoff-war" role="img" aria-label={`${view.hold.war}% nuclear war`}><Icon name="nuclear" size={16} />{view.hold.war}%</span>}
                  {view && <Odds percent={view.hold.blink} />}
                </>
              )}
            >
              {view && <Outcome kind="works" label="If they do" chips={pay(view.hold.prize, 1)} words={open} />}
              {view && <Outcome kind="fails" label={view.last ? 'If not, the Arctic Council ends it' : 'If not, it goes on'} chips={pay(view.hold.price, -1)} words={open} />}
            </Answer>
            <Answer
              {...answer('escalate')} label="First strike" className="crisis-choice-strike" text="Ends the match in defeat. You will be asked to confirm."
              odds={<span className="crisis-odds" role="img" aria-label="Ends the match in defeat"><Icon name="nuclear" size={20} /></span>}
            >
              {null}
            </Answer>
          </div>
          <Foot chosen={!!stance} onConfirm={confirm} />
        </div>
      )}
    </article>
  );
};

const Card: React.FC<{ tone: string; kicker: string; title: string; text: string; more?: Aftermath; onClose: () => void; children: ReactNode }> = ({
  tone, kicker, title, text, more, onClose, children,
}) => {
  const { front, rest } = punch(text, FRONT_WORDS);
  return (
    <article className={`crisis-card crisis-notice crisis-notice-${tone}`}>
      <p className="crisis-notice-kind">{kicker}</p>
      <h2>{title}</h2>
      {children}
      <p>{front}</p>
      {rest && <More about={title}><p>{rest}</p></More>}
      {more && <After after={more} />}
      <button type="button" className="crisis-primary" onClick={onClose} autoFocus>Continue</button>
    </article>
  );
};

interface AchievementPopupProps {
  achievement: Achievement;
  more?: Aftermath;
  onClose: () => void;
}

export const AchievementPopup: React.FC<AchievementPopupProps> = ({ achievement, more, onClose }) => (
  <Card tone={achievement.rarity} kicker="Achievement" title={achievement.name} text={achievement.description} more={more} onClose={onClose}>
    <div className="crisis-medal" aria-hidden="true"><Icon name={achievement.icon} size={52} /></div>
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
  <Card tone="discovery" kicker={zoneName} title={discovery.name} text={discovery.description} more={more} onClose={onClose}>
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
  const chips: Chip[] = globalIceMelt ? [{ text: `-${globalIceMelt}% ice cover`, tone: 'bad', value: `-${globalIceMelt}%`, what: 'ice' }] : [];
  const told: string[] = [
    ...(zoneEffects ?? []).filter(z => z.blocked).map(z => `${ZONES[z.zoneId]?.name ?? z.zoneId}: closed for ${z.turns} ${z.turns === 1 ? 'turn' : 'turns'}.`),
    ...(unitEffects ?? []).map(u => `${FACTIONS[u.factionId].shortName} units lose ${u.damagePercent}% strength.`),
  ];
  return (
    <Card tone="environment" kicker="Weather" title={event.name} text={event.description} more={more} onClose={onClose}>
      {chips.length > 0 && <Chips chips={chips} />}
      {told.length > 0 && <ul className="crisis-facts">{told.map(line => <li key={line}>{line}</li>)}</ul>}
    </Card>
  );
};
