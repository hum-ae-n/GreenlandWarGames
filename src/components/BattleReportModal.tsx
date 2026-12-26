import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { playSound } from '../audio/eventSounds';
import { FACTIONS } from '../data/factions';
import { ZONES } from '../data/zones';
import { BattleStage } from '../features/zone/BattleStage';
import { OrderIcon } from '../features/zone/OrderIcon';
import { lineUp, planBattle, shortenLosses, terrainOf } from '../features/zone/battlePlan';
import type { Climate, Fighter } from '../features/zone/battlePlan';
import { Burst } from '../features/juice';
import { useSettings } from '../features/settings/settingsStore';
import { getAppState } from '../app/store';
import { tensionStep } from '../game/drama';
import type { BattleReport } from '../game/events';
import { landmarkIn, landmarkInfo, landmarkWorth } from '../game/landmarks';
import { OPERATION_SPECS, STANCES, UNIT_SPECS } from '../game/military';
import { LEADERS } from '../game/leaders';
import { battleLine } from '../app/battleLine';
import { TONE_MOODS } from '../app/leaderLines';
import type { FactionId } from '../types/game';
import { factionColor } from '../ui/factionVisuals';
import { UnitGlyph } from './MilitaryPanelParts';
import { LEADER_NAMES, PixelPortrait } from './PixelArt';
import type { LeaderId, PortraitMood } from './PixelArt';
import './BattleReportModal.css';

export interface BattleReportModalProps {
  battle: BattleReport;
  playerFaction: FactionId;
  onClose: () => void;
  /** Whether the scene plays by itself. Left out, it does for a new battle and not for one opened again. */
  play?: boolean;
  /** Season and sea ice when it was fought. Left out, they come from the running match. */
  climate?: Climate;
}

/** The turn seasons follow is in the log: a battle of the last turn is often shown when the next season has begun. */
const climateOf = (battle: BattleReport): Climate => {
  const game = getAppState().session?.game;
  if (!game) return { season: 'summer', iceExtent: 75 };
  const evt = [...(game.log ?? [])].reverse().find(e =>
    e.kind === 'battle' && (e.data === battle || (e.data.zoneId === battle.zoneId && e.data.attacker === battle.attacker && e.data.odds === battle.odds)));
  const season = evt && (game.turn - evt.turn) % 2 !== 0 ? (game.season === 'summer' ? 'winter' : 'summer') : game.season;
  return { season, iceExtent: game.globalIceExtent };
};

/** Battles already watched. Looking at the report once more does not force the scene on anyone. */
const watchedBattles = new WeakSet<BattleReport>();

const isNew = (battle: BattleReport): boolean =>
  !watchedBattles.has(battle) && !getAppState().moment?.key.startsWith('review:');

type Mood = 'won' | 'lost' | 'watched';

interface Verdict {
  mood: Mood;
  title: string;
  text: string;
}

/** The battle in one line, always from where the player stands. */
const verdictFor = (battle: BattleReport, me: FactionId): Verdict => {
  const zone = ZONES[battle.zoneId]?.name ?? battle.zoneId;
  const attacker = FACTIONS[battle.attacker].shortName;
  const defender = FACTIONS[battle.defender].shortName;
  const { operation, success, captured } = battle;

  if (battle.attacker === me) {
    const mood: Mood = success ? 'won' : 'lost';
    if (captured) return { mood, title: `You took ${zone}`, text: `Your forces broke through and drove ${defender} out.` };
    switch (operation) {
      case 'invasion':
        return { mood, title: `Your invasion of ${zone} failed`, text: `${defender} held the zone and threw your forces back.` };
      case 'strike':
        return success
          ? { mood, title: `Your strike hit ${zone}`, text: `${defender}'s forces there took heavy damage.` }
          : { mood, title: `Your strike on ${zone} failed`, text: `${defender}'s defences took the sting out of it.` };
      case 'blockade':
        return success
          ? { mood, title: `You closed ${zone}`, text: `${defender}'s warships gave way. The blockade stands.` }
          : { mood, title: `${defender} broke your blockade`, text: `Your ships could not close ${zone}.` };
      default:
        return success
          ? { mood, title: `You cleared ${zone}`, text: `${defender}'s units were driven off.` }
          : { mood, title: `${defender} fought you off`, text: `Its units still stand in ${zone}.` };
    }
  }

  if (battle.defender === me) {
    const mood: Mood = success ? 'lost' : 'won';
    if (captured) return { mood, title: `You lost ${zone}`, text: `${attacker} overran your defences and holds the zone now.` };
    if (!success) return { mood, title: 'Attack repelled', text: `Your forces in ${zone} stopped ${attacker}.` };
    switch (operation) {
      case 'strike':
        return { mood, title: `${zone} was hit`, text: `${attacker}'s strike got through. The zone is still yours to defend.` };
      case 'blockade':
        return { mood, title: `${zone} is blockaded`, text: `${attacker} beat your warships. Break the blockade to stop the losses.` };
      default:
        return { mood, title: `Driven out of ${zone}`, text: `${attacker} forced your units to fall back.` };
    }
  }

  return {
    mood: 'watched',
    title: captured ? `${attacker} took ${zone}` : success ? `${attacker} beat ${defender}` : `${defender} held off ${attacker}`,
    text: battle.description,
  };
};

/** The result in two words, from where the player stands. */
const stampFor = (battle: BattleReport, me: FactionId): string => {
  if (battle.attacker === me) return battle.captured ? 'ZONE TAKEN' : battle.success ? 'VICTORY' : 'BEATEN BACK';
  if (battle.defender === me) return battle.captured ? 'ZONE LOST' : battle.success ? 'DEFEAT' : 'YOU HELD';
  return battle.success ? 'ATTACK WINS' : 'DEFENCE HOLDS';
};

const paint = (faction: FactionId): CSSProperties => ({ '--battle-faction': factionColor(faction) }) as CSSProperties;

const LEADER_SPEECH_MS = 1700;

interface Reply {
  leader: LeaderId;
  faction: FactionId;
  mood: PortraitMood;
  line: string;
}

/** What the leader on the other side says about this battle, in the colours of the side it speaks for. */
const replyTo = (battle: BattleReport): Reply | null => {
  const { session } = getAppState();
  const written = session && battleLine(session, battle);
  if (!written) return null;
  const home = LEADERS[written.leaderId].factionId;
  const faction = [battle.attacker, battle.defender].find(f => f === home) ?? (battle.success ? battle.attacker : battle.defender);
  return { leader: written.leaderId, faction, mood: TONE_MOODS[written.tone], line: written.message };
};

const LeaderReply = ({ reply, live }: { reply: Reply; live: boolean }) => {
  const [speaking, setSpeaking] = useState(live);
  useEffect(() => {
    if (!live) return;
    const timer = window.setTimeout(() => setSpeaking(false), LEADER_SPEECH_MS);
    return () => window.clearTimeout(timer);
  }, [live]);
  const { leader } = reply;
  return (
    <figure className={`battle-leader is-${reply.mood}`} style={paint(reply.faction)}>
      <PixelPortrait leader={leader} size={64} mood={reply.mood} speaking={speaking} />
      <figcaption>
        <strong>{LEADER_NAMES[leader]}</strong>
        <q>{reply.line}</q>
      </figcaption>
    </figure>
  );
};

/** What a side paid, in one line to read at a glance. */
const totalOf = (units: Fighter[], garrison: string | null): string => {
  const lost = units.filter(u => u.loss?.destroyed).length;
  const damage = units.reduce((sum, u) => sum + (u.loss && !u.loss.destroyed ? u.loss.damage : 0), 0);
  const parts = [
    lost > 0 && `${lost} ${lost === 1 ? 'unit' : 'units'} lost`,
    damage > 0 && `${damage} damage`,
  ].filter(Boolean);
  return parts.join(', ') || (garrison && garrison !== 'Unhurt' ? 'Garrison hit' : 'No losses');
};

/** The space the report leaves free below its sides' names, as a number of rows. The window decides, never the list. */
const useRows = (article: RefObject<HTMLElement>, again: unknown): number => {
  const [rows, setRows] = useState(99);
  useLayoutEffect(() => {
    const root = article.current;
    const body = root?.querySelector<HTMLElement>('.battle-body');
    const foot = root?.querySelector<HTMLElement>('.battle-foot');
    if (!root || !body || !foot) return;
    const measure = (): void => {
      const lists = [...body.querySelectorAll<HTMLElement>('.battle-losses ul')];
      // Offsets, not boxes on screen: the dialog may still be flying in.
      const top = Math.max(...lists.map(list => list.offsetTop));
      const tall = Math.max(28, ...[...body.querySelectorAll<HTMLElement>('.battle-losses li')].map(li => li.offsetHeight));
      const free = window.innerHeight - 24 - 2 - body.offsetTop - foot.offsetHeight - top;
      // A body that already scrolls is as tall as it will ever be.
      const real = body.scrollHeight > body.clientHeight ? body.clientHeight - top : free;
      setRows(Math.max(1, Math.floor(Math.min(free, real) / tall)));
    };
    measure();
    window.addEventListener('resize', measure);
    // Fonts and the portrait can arrive a moment after the first layout.
    const later = window.setTimeout(measure, 350);
    return () => {
      window.removeEventListener('resize', measure);
      window.clearTimeout(later);
    };
  }, [article, again]);
  return rows;
};

const Losses = ({ faction, units, me, garrisonLoss, shown, rows }: {
  faction: FactionId; units: Fighter[]; me: FactionId;
  /** Null when no garrison took part. */
  garrisonLoss: string | null;
  /** Which results are in. Null for all. */
  shown: ReadonlySet<string> | null;
  /** How many rows there is room for. */
  rows: number;
}) => {
  const list = shortenLosses(units, garrisonLoss !== null, rows);
  return (
    <section className="battle-losses" style={paint(faction)}>
      <h3>{faction === me ? 'Your losses' : `${FACTIONS[faction].shortName}'s losses`}</h3>
      {!shown && <p className="battle-total">{totalOf(units, garrisonLoss)}</p>}
      {shown && <p className="battle-total battle-counting">In battle</p>}
      <ul>
        {list.shown.map(({ key, type, loss }) => (
          <li key={key}>
            <UnitGlyph type={type} owner={faction} size={27} />
            <span>{UNIT_SPECS[type].name}</span>
            {(!shown || (loss && shown.has(key))) && (
              <b className={loss?.destroyed ? 'battle-destroyed' : loss ? '' : 'battle-unhurt'}>
                {loss ? (loss.destroyed ? 'Lost' : `-${loss.damage}`) : 'Unhurt'}
              </b>
            )}
          </li>
        ))}
        {list.more > 0 && <li className="battle-more">+{list.more} more</li>}
        {garrisonLoss !== null && <li><span>Garrison</span>{!shown && <b>{garrisonLoss}</b>}</li>}
      </ul>
    </section>
  );
};

/** One battle, staged: the two sides meet, then the verdict lands. The host supplies the backdrop. */
export const BattleReportModal = ({ battle, playerFaction, onClose, play, climate }: BattleReportModalProps) => {
  const { reducedMotion, speed } = useSettings();
  const calm = reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [staged, setStaged] = useState(() => !calm && speed !== 'instant' && (play ?? isNew(battle)));
  const [round, setRound] = useState(0);
  const [done, setDone] = useState(!staged);
  const [landed, setLanded] = useState<ReadonlySet<string>>(new Set());
  const button = useRef<HTMLButtonElement>(null);
  const report = useRef<HTMLElement>(null);
  const rows = useRows(report, done);
  const verdict = verdictFor(battle, playerFaction);
  const attackers = useMemo(() => lineUp(battle, 'attacker'), [battle]);
  const defenders = useMemo(() => lineUp(battle, 'defender'), [battle]);

  const plan = useMemo(() => planBattle(battle, attackers, defenders), [battle, attackers, defenders]);
  const reply = useMemo(() => replyTo(battle), [battle]);
  // The weather of the battle does not change while its report is open.
  const [terrain] = useState(() => terrainOf(battle.zoneId, climate ?? climateOf(battle)));

  const finish = useCallback(() => setDone(true), []);
  // The result sounds once: with the stamp, or at once when the scene is skipped. A report opened again stays silent.
  const rung = useRef(false);
  const [fresh] = useState(() => play ?? isNew(battle));
  const { mood } = verdict;
  const ring = useCallback(() => {
    if (rung.current) return;
    rung.current = true;
    playSound('stamp');
    if (mood !== 'watched') playSound(mood === 'won' ? 'battleWon' : 'battleLost');
  }, [mood]);
  useEffect(() => {
    watchedBattles.add(battle);
    if (done && (fresh || staged)) ring();
  }, [battle, done, fresh, staged, ring]);

  // The first press of anything brings the result; only the next one can close the report.
  useEffect(() => {
    if (done) return;
    const skip = (event: Event): void => {
      if (event instanceof KeyboardEvent && !['Escape', 'Enter', ' '].includes(event.key)) return;
      if (event instanceof KeyboardEvent && event.repeat) return;
      event.preventDefault();
      event.stopPropagation();
      finish();
      button.current?.focus({ preventScroll: true });
    };
    document.addEventListener('click', skip, true);
    document.addEventListener('keydown', skip, true);
    return () => {
      document.removeEventListener('click', skip, true);
      document.removeEventListener('keydown', skip, true);
    };
  }, [done, finish]);

  const watchAgain = (): void => {
    setLanded(new Set());
    rung.current = false;
    setStaged(true);
    setRound(n => n + 1);
    setDone(false);
  };
  const land = useCallback((key: string) => setLanded(current => new Set(current).add(key)), []);

  const nameOf = (id: FactionId): string => (id === playerFaction ? 'You' : FACTIONS[id].shortName);
  const zone = ZONES[battle.zoneId]?.name ?? battle.zoneId;
  const mine = battle.attacker === playerFaction;
  const watched = verdict.mood === 'watched';
  // Opened again later, somebody may have built there since.
  const [prize] = useState(() => {
    const game = fresh && battle.captured && getAppState().session?.game;
    const landmark = game && landmarkIn(game, battle.zoneId);
    return landmark ? { name: landmarkInfo(landmark.id).name, points: landmarkWorth(game, battle.zoneId) } : null;
  });
  const chance = battle.defender === playerFaction ? 100 - battle.odds : battle.odds;
  const promised = mine && battle.oddsRange;
  const chanceText = watched ? `${FACTIONS[battle.attacker].shortName} had a ${chance}% chance`
    : promised ? `The estimate was ${promised[0]} to ${promised[1]}%. Your real chance was ${chance}%`
      : `You had a ${chance}% chance`;
  const helpedMe = battle.surprise
    && (mine ? battle.surprise.isPositive : battle.defender === playerFaction ? !battle.surprise.isPositive : null);
  const other = mine ? battle.defender : battle.attacker;
  const stance = battle.stance && battle.stance !== 'standard' ? `, ${STANCES[battle.stance].name.toLowerCase()}` : '';
  const garrisonFought = battle.operation === 'invasion' || battle.operation === 'strike';
  const garrison = !garrisonFought ? null
    : battle.captured ? 'Gave up' : battle.garrisonLoss ? `-${battle.garrisonLoss}` : 'Unhurt';
  const shown = done ? null : landed;

  return (
    <article
      ref={report}
      className={`battle-report battle-${done ? verdict.mood : 'open'}${calm ? ' battle-still' : ''}`}
      aria-labelledby="battle-title"
    >
      <div className="battle-scene juice-host">
        <BattleStage
          key={round} battle={battle} plan={plan} terrain={terrain} still={calm} attackers={attackers} defenders={defenders}
          names={{ attacker: nameOf(battle.attacker), defender: nameOf(battle.defender) }}
          stamp={stampFor(battle, playerFaction)} tone={verdict.mood}
          done={done} onDone={finish} onStamp={ring} onLanded={land}
        />
        {mine && <Burst run={done && staged && battle.captured ? 1 : 0} tone="gold" size="medium" />}
      </div>

      <div className="battle-body">
        <header className="battle-verdict" aria-live="polite">
          <h2 id="battle-title" key={done ? 'end' : 'start'}>{done ? verdict.title : `${OPERATION_SPECS[battle.operation].name}: ${zone}`}</h2>
          <p>{done ? verdict.text : `${nameOf(battle.attacker)} against ${nameOf(battle.defender).replace('You', 'you')}${stance}.`}</p>
          {done && prize && !watched && (
            <p className={`battle-prize is-${verdict.mood}`}><OrderIcon name="landmark" size={18} />{prize.name} <b>{mine ? '+' : '\u2212'}{prize.points} points</b></p>
          )}
          {!done && (
            <div className="battle-odds">
              <span>{watched ? `${FACTIONS[battle.attacker].shortName}'s` : 'Your'} chance: <b>{chance}%</b></span>
              <i aria-hidden="true"><i style={{ width: `${chance}%` }} /></i>
            </div>
          )}
        </header>

        <div className="battle-columns">
          <Losses faction={battle.attacker} units={attackers} me={playerFaction} garrisonLoss={null} shown={shown} rows={rows} />
          <Losses faction={battle.defender} units={defenders} me={playerFaction} garrisonLoss={garrison} shown={shown} rows={rows} />
        </div>

        {done && reply && <LeaderReply reply={reply} live={staged && !calm} />}

        <div className={`battle-after${done ? '' : ' battle-pending'}`}>
          {battle.surprise && (
            <p className={`battle-surprise${helpedMe === null ? '' : helpedMe ? ' battle-lucky' : ' battle-unlucky'}`}>
              <strong>{battle.surprise.title}.</strong> {battle.surprise.description}
            </p>
          )}
          {!watched && (
            <p className="battle-price">
              {mine && battle.legitimacyCost > 0 && <span>-{battle.legitimacyCost} legitimacy</span>}
              {battle.tensionChange > 0 && <span>+{tensionStep(battle.tensionChange)} tension with {FACTIONS[other].shortName}</span>}
            </p>
          )}
          <p>{chanceText}{stance}.</p>
          <p>{battle.worldReaction}</p>
        </div>
      </div>

      <footer className="battle-foot">
        {!calm && (
          <button className="battle-again" onClick={watchAgain} disabled={!done}>{staged ? 'Watch again' : 'Watch the battle'}</button>
        )}
        <button ref={button} className="battle-continue" onClick={onClose} autoFocus>{done ? 'Continue' : 'Skip'}</button>
      </footer>
    </article>
  );
};

export default BattleReportModal;
