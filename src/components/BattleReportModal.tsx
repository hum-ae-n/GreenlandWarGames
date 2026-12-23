import { useCallback, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { FACTIONS } from '../data/factions';
import { ZONES } from '../data/zones';
import { BattleStage } from '../features/zone/BattleStage';
import { lineUp } from '../features/zone/battlePlan';
import type { Fighter } from '../features/zone/battlePlan';
import { Burst } from '../features/juice';
import { useSettings } from '../features/settings/settingsStore';
import { tensionStep } from '../game/drama';
import type { BattleReport } from '../game/events';
import { OPERATION_SPECS, STANCES, UNIT_SPECS } from '../game/military';
import type { FactionId } from '../types/game';
import { factionColor } from '../ui/factionVisuals';
import { UnitGlyph } from './MilitaryPanelParts';
import './BattleReportModal.css';

export interface BattleReportModalProps {
  battle: BattleReport;
  playerFaction: FactionId;
  onClose: () => void;
}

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

const Losses = ({ faction, units, me, garrisonLoss, shown }: {
  faction: FactionId; units: Fighter[]; me: FactionId;
  /** Null when no garrison took part. */
  garrisonLoss: string | null;
  /** Which results are in. Null for all. */
  shown: ReadonlySet<string> | null;
}) => (
  <section className="battle-losses" style={paint(faction)}>
    <h3>{faction === me ? 'Your losses' : `${FACTIONS[faction].shortName}'s losses`}</h3>
    <ul>
      {units.map(({ key, type, loss }) => (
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
      {garrisonLoss !== null && <li><span>Garrison</span>{!shown && <b>{garrisonLoss}</b>}</li>}
    </ul>
  </section>
);

/** One battle, staged: the two sides meet, then the verdict lands. The host supplies the backdrop. */
export const BattleReportModal = ({ battle, playerFaction, onClose }: BattleReportModalProps) => {
  const { reducedMotion } = useSettings();
  const calm = reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [done, setDone] = useState(calm);
  const [landed, setLanded] = useState<ReadonlySet<string>>(new Set());
  const button = useRef<HTMLButtonElement>(null);
  const verdict = verdictFor(battle, playerFaction);
  const attackers = useMemo(() => lineUp(battle, 'attacker'), [battle]);
  const defenders = useMemo(() => lineUp(battle, 'defender'), [battle]);

  const finish = useCallback(() => setDone(true), []);
  const land = useCallback((key: string) => setLanded(current => new Set(current).add(key)), []);

  const nameOf = (id: FactionId): string => (id === playerFaction ? 'You' : FACTIONS[id].shortName);
  const zone = ZONES[battle.zoneId]?.name ?? battle.zoneId;
  const mine = battle.attacker === playerFaction;
  const watched = verdict.mood === 'watched';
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
      className={`battle-report battle-${done ? verdict.mood : 'open'}${calm ? ' battle-still' : ''}`}
      aria-labelledby="battle-title"
      // Any click brings the scene to its end first, so the result is always seen.
      onClickCapture={event => {
        if (done) return;
        event.stopPropagation();
        finish();
        button.current?.focus();
      }}
    >
      <div className="battle-scene juice-host">
        <BattleStage
          battle={battle} attackers={attackers} defenders={defenders}
          names={{ attacker: nameOf(battle.attacker), defender: nameOf(battle.defender) }}
          odds={{ text: `${watched ? `${FACTIONS[battle.attacker].shortName}'s` : 'Your'} chance: ${chance}%`, percent: chance }}
          stamp={stampFor(battle, playerFaction)} tone={verdict.mood}
          done={done} onDone={finish} onLanded={land}
        />
        {mine && <Burst run={done && battle.captured ? 1 : 0} tone="gold" size="medium" />}
      </div>

      <div className="battle-body">
        <header className="battle-verdict" aria-live="polite">
          <h2 id="battle-title" key={done ? 'end' : 'start'}>{done ? verdict.title : `${OPERATION_SPECS[battle.operation].name}: ${zone}`}</h2>
          <p>{done ? verdict.text : `${nameOf(battle.attacker)} against ${nameOf(battle.defender).replace('You', 'you')}${stance}.`}</p>
        </header>

        <div className="battle-columns">
          <Losses faction={battle.attacker} units={attackers} me={playerFaction} garrisonLoss={null} shown={shown} />
          <Losses faction={battle.defender} units={defenders} me={playerFaction} garrisonLoss={garrison} shown={shown} />
        </div>

        <div className={`battle-after${done ? '' : ' battle-pending'}`}>
          {battle.surprise && (
            <p className={`battle-surprise${helpedMe === null ? '' : helpedMe ? ' battle-lucky' : ' battle-unlucky'}`}>
              <strong>{battle.surprise.title}.</strong> {battle.surprise.description}
            </p>
          )}
          <p>{chanceText}{stance}.</p>
          <p>{battle.worldReaction}</p>
          {!watched && (
            <p className="battle-price">
              {mine && battle.legitimacyCost > 0 && <span>-{battle.legitimacyCost} legitimacy</span>}
              {battle.tensionChange > 0 && <span>+{tensionStep(battle.tensionChange)} tension with {FACTIONS[other].shortName}</span>}
            </p>
          )}
        </div>
      </div>

      <footer className="battle-foot">
        <button ref={button} className="battle-continue" onClick={onClose} autoFocus>Continue</button>
      </footer>
    </article>
  );
};

export default BattleReportModal;
