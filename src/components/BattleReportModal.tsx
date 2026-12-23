import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { FACTIONS } from '../data/factions';
import { ZONES } from '../data/zones';
import { useSettings } from '../features/settings/settingsStore';
import type { BattleLoss, BattleReport } from '../game/events';
import { OPERATION_SPECS, UNIT_SPECS } from '../game/military';
import type { UnitType } from '../game/military';
import type { FactionId } from '../types/game';
import { factionColor } from '../ui/factionVisuals';
import { UnitGlyph } from './MilitaryPanel';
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

const paint = (faction: FactionId): CSSProperties => ({ '--battle-faction': factionColor(faction) }) as CSSProperties;

interface Shown {
  type: UnitType;
  loss?: BattleLoss;
}

/** Pairs each unit in the line-up with what it lost. */
const lineUp = (types: UnitType[], losses: BattleLoss[]): Shown[] => {
  const left = [...losses];
  return types.map(type => {
    const index = left.findIndex(l => l.unitType === type);
    return { type, loss: index >= 0 ? left.splice(index, 1)[0] : undefined };
  });
};

const Side = ({ faction, role, units, me }: { faction: FactionId; role: string; units: Shown[]; me: FactionId }) => (
  <div className={`battle-side battle-${role.toLowerCase()}`} style={paint(faction)}>
    <strong>{faction === me ? 'You' : FACTIONS[faction].shortName}</strong>
    <span className="battle-role">{role}</span>
    <div className="battle-line">
      {units.length === 0 && <span className="battle-garrison">Garrison only</span>}
      {units.map(({ type, loss }, i) => (
        <span
          key={i}
          className={`battle-unit${loss?.destroyed ? ' battle-dead' : loss ? ' battle-hurt' : ''}`}
          style={{ '--battle-i': i } as CSSProperties}
        >
          <UnitGlyph type={type} owner={faction} size={54} />
        </span>
      ))}
    </div>
  </div>
);

const Losses = ({ faction, units, me, garrison }: {
  faction: FactionId; units: Shown[]; me: FactionId; garrison: string;
}) => {
  const hurt = units.filter((u): u is Required<Shown> => !!u.loss);
  return (
    <section className="battle-losses" style={paint(faction)}>
      <h3>{faction === me ? 'Your losses' : `${FACTIONS[faction].shortName}'s losses`}</h3>
      {hurt.length === 0 ? <p>{units.length === 0 ? garrison : 'No units lost strength.'}</p> : (
        <ul>
          {hurt.map(({ type, loss }) => (
            <li key={loss.unitId}>
              <span>{UNIT_SPECS[type].name}</span>
              <b className={loss.destroyed ? 'battle-destroyed' : ''}>{loss.destroyed ? 'Destroyed' : `-${loss.damage}`}</b>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

/** One battle, staged: the two sides meet, then the verdict lands. The host supplies the backdrop. */
export const BattleReportModal = ({ battle, playerFaction, onClose }: BattleReportModalProps) => {
  const { reducedMotion, flashes, shake } = useSettings();
  const verdict = verdictFor(battle, playerFaction);
  const attackers = useMemo(
    () => lineUp(battle.attackerUnits, battle.losses.filter(l => l.owner === battle.attacker)), [battle]);
  const defenders = useMemo(
    () => lineUp(battle.defenderUnits, battle.losses.filter(l => l.owner === battle.defender)), [battle]);

  const mine = battle.attacker === playerFaction;
  const chance = battle.defender === playerFaction ? 100 - battle.odds : battle.odds;
  const chanceText = verdict.mood === 'watched'
    ? `${FACTIONS[battle.attacker].shortName} had a ${chance}% chance`
    : `You had a ${chance}% chance`;
  const helpedMe = battle.surprise
    && (mine ? battle.surprise.isPositive : battle.defender === playerFaction ? !battle.surprise.isPositive : null);
  const other = mine ? battle.defender : battle.attacker;

  return (
    <article
      className={`battle-report battle-${verdict.mood}${reducedMotion ? ' battle-still' : ''}${flashes ? '' : ' battle-noflash'}${shake ? '' : ' battle-noshake'}`}
      aria-labelledby="battle-title"
    >
      <div className={`battle-stage${battle.success ? ' battle-broke' : ''}`}>
        <Side faction={battle.attacker} role="Attacker" units={attackers} me={playerFaction} />
        <div className="battle-clash" aria-hidden="true"><i /><i /><i /><b /></div>
        <Side faction={battle.defender} role="Defender" units={defenders} me={playerFaction} />
      </div>

      <header className="battle-verdict">
        <h2 id="battle-title">{verdict.title}</h2>
        <p>{verdict.text}</p>
      </header>

      <div className="battle-chance">
        <span>{OPERATION_SPECS[battle.operation].name}, {ZONES[battle.zoneId]?.name ?? battle.zoneId}. {chanceText}.</span>
        <div aria-hidden="true"><i style={{ width: `${chance}%` }} /></div>
      </div>

      {battle.surprise && (
        <div className={`battle-surprise${helpedMe === null ? '' : helpedMe ? ' battle-lucky' : ' battle-unlucky'}`}>
          <strong>{battle.surprise.title}</strong>
          <p>{battle.surprise.description}</p>
        </div>
      )}

      <div className="battle-columns">
        <Losses faction={battle.attacker} units={attackers} me={playerFaction} garrison="" />
        <Losses
          faction={battle.defender} units={defenders} me={playerFaction}
          garrison={battle.captured ? 'The garrison gave up the zone.' : 'Only the garrison fought.'}
        />
      </div>

      <footer className="battle-foot">
        <p>{battle.worldReaction}</p>
        {verdict.mood !== 'watched' && (
          <p className="battle-price">
            {mine && battle.legitimacyCost > 0 && <span>-{battle.legitimacyCost} legitimacy</span>}
            {battle.tensionChange > 0 && <span>+{battle.tensionChange} tension with {FACTIONS[other].shortName}</span>}
          </p>
        )}
        <button className="battle-continue" onClick={onClose} autoFocus>Continue</button>
      </footer>
    </article>
  );
};

export default BattleReportModal;
