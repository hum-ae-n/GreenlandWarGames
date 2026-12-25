import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { inThirdPerson } from '../../app/leaderLines';
import { LEADER_NAMES, PixelPortrait } from '../../components/PixelArt';
import type { LeaderId, PortraitMood } from '../../components/PixelArt';
import { nextTreaty } from '../../game/actions';
import { clockOf } from '../../game/ambitions';
import { previewCommand } from '../../game/commands';
import { SANCTION_TYPES } from '../../game/commands/deals';
import { relationOf } from '../../game/commands/effects';
import { SANCTION_TEMPLATES } from '../../game/commands/economyData';
import { tensionPercent, tensionStep } from '../../game/drama';
import { LEADERS } from '../../game/leaders';
import { rivalView } from '../../game/rivalMind';
import type { RivalView } from '../../game/rivalMind';
import type { ActionCost } from '../../game/rules';
import type { GameCommand, GameSession, PanelProps } from '../../game/session';
import { MAJOR_POWERS, endName } from '../../game/victory';
import type { FactionId, TensionLevel } from '../../types/game';
import { FACTION_VISUALS, factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { PowerAmbition } from '../finish/Ambitions';
import { CostTags, OrderNoteBox } from '../zone/OrderBits';
import { useOrder } from '../zone/useOrder';
import { policyOutlook } from '../zone/outlook';
import { LeaderStage } from './LeaderStage';
import './RivalDossier.css';

export interface RivalDossierProps extends PanelProps {
  faction: FactionId;
  onFaction(faction: FactionId): void;
  onTalk(faction: FactionId): void;
  onShowZone(zoneId: string): void;
}

const ORDER = Object.keys(FACTION_VISUALS) as FactionId[];

const MOOD: Record<TensionLevel, PortraitMood> = {
  cooperation: 'pleased', competition: 'neutral', confrontation: 'angry', crisis: 'angry', conflict: 'angry',
};
const HEAT: TensionLevel[] = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];

const MEMORIES_SHOWN = 5;
const WEIGHT = ['', 'Fading', 'Clear', 'Deep'];

const TAB_KEYS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

const Card: React.FC<{ icon: IconName; title: string; className?: string; children: ReactNode }> = ({ icon, title, className = '', children }) => (
  <section className={`dossier__card ${className}`}>
    <h3><Icon name={icon} size={16} />{title}</h3>
    {children}
  </section>
);

// ---------------------------------------------------------------- what they want

const Agendas: React.FC<{ session: GameSession; view: RivalView; major: boolean }> = ({ session, view, major }) => {
  const { publicAgenda, hiddenAgenda } = view;
  if (!publicAgenda) {
    return (
      <Card icon="objectives" title="What they want">
        <p className="dossier__dim">
          {major
            ? 'Their plans are not known yet. They become clear after your next End Turn.'
            : 'They are not racing for the Arctic. They look after their own zones and choose their friends.'}
        </p>
      </Card>
    );
  }
  return (
    <Card icon="objectives" title="What they want">
      {major && (
        <div className="dossier__agenda is-ambition">
          <span className="dossier__tag">To win the match</span>
          <PowerAmbition session={session} faction={view.faction} named={false} />
        </div>
      )}
      <div className="dossier__agenda">
        <span className="dossier__tag">In public</span>
        <strong>{publicAgenda.name}</strong>
        <p>{publicAgenda.text}</p>
      </div>
      {hiddenAgenda ? (
        <div className="dossier__agenda is-secret">
          <span className="dossier__tag">In secret</span>
          <strong>{hiddenAgenda.name}</strong>
          <p>{hiddenAgenda.text}</p>
        </div>
      ) : (
        <div className="dossier__agenda is-locked">
          <span className="dossier__tag"><Icon name="lock" size={14} />In secret</span>
          <p>There is a second plan. {view.reportsMissing === 1 ? 'One more intelligence report on them reveals it.' : 'Two intelligence reports on them reveal it.'}</p>
        </div>
      )}
    </Card>
  );
};

// ---------------------------------------------------------------- what they remember

const Memories: React.FC<{ session: GameSession; view: RivalView }> = ({ session: { game }, view }) => {
  const list = [...view.memory]
    .sort((a, b) =>
      Number(b.about === game.playerFaction) - Number(a.about === game.playerFaction) || b.weight - a.weight || b.turn - a.turn)
    .slice(0, MEMORIES_SHOWN);
  return (
    <Card icon="log" title="What they remember">
      {list.length === 0 && <p className="dossier__dim">Nothing yet, neither good nor bad.</p>}
      <ul className="dossier__memories">
        {list.map(({ id, kind, text, turn, effect, weight }) => (
          <li key={id} className={`is-${kind}`}>
            <span className="dossier__weight" role="img" aria-label={`${kind === 'favour' ? 'Favour' : 'Slight'}. ${WEIGHT[Math.max(1, Math.min(3, Math.ceil(weight)))]} memory.`}>
              {[1, 2, 3].map(n => <i key={n} className={n <= Math.ceil(weight) ? 'is-on' : ''} />)}
            </span>
            <div>
              <strong>{inThirdPerson(text)}</strong> <span className="dossier__turn">turn {turn}</span>
              <p>{effect}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
};

// ---------------------------------------------------------------- what binds and divides

interface Bond {
  key: string;
  icon: IconName;
  tone: 'good' | 'bad';
  text: string;
  detail?: string;
  lift?: string;
}

const bondsWith = ({ game, economy }: GameSession, faction: FactionId): Bond[] => {
  const me = game.playerFaction;
  return [
    ...(relationOf(game, me, faction)?.treaties ?? []).map((name): Bond => ({ key: name, icon: 'dove', tone: 'good', text: name })),
    ...economy.tradeDeals
      .filter(d => d.isActive && d.factions.includes(me) && d.factions.includes(faction))
      .map((d): Bond => ({
        key: d.id, icon: 'handshake', tone: 'good', text: d.name.split(' with ')[0],
        detail: d.turnsRemaining < 0 ? 'no end date' : `${d.turnsRemaining} ${d.turnsRemaining === 1 ? 'turn' : 'turns'} left`,
      })),
    ...economy.activeSanctions.flatMap((s): Bond[] => {
      const name = s.name.split(' against ')[0];
      if (s.targetFaction === faction && s.imposedBy.includes(me))
        return [{ key: s.id, icon: 'warning', tone: 'bad', text: name, detail: 'imposed by you', lift: s.id }];
      if (s.targetFaction === me && s.imposedBy.includes(faction))
        return [{ key: s.id, icon: 'warning', tone: 'bad', text: name, detail: 'imposed on you' }];
      return [];
    }),
  ];
};

// ---------------------------------------------------------------- what can be done

interface Deed {
  id: string;
  icon: IconName;
  title: string;
  text: string;
  cost: ActionCost;
  /** Why it cannot be done now. */
  reason?: string;
  command: GameCommand;
}

const deedsFor = (session: GameSession, faction: FactionId): Deed[] => {
  const { game } = session;
  const treaty = nextTreaty(game, game.playerFaction, faction);
  const offer: GameCommand = { type: 'policy', actionId: 'propose_treaty', target: faction };
  const offered = policyOutlook(session, offer);
  const spy: GameCommand = { type: 'policy', actionId: 'intelligence_gathering', target: faction };
  const spied = policyOutlook(session, spy);

  // The mildest sanction that is possible now. The economy panel has them all.
  const inForce = session.economy.activeSanctions
    .filter(s => s.targetFaction === faction && s.imposedBy.includes(game.playerFaction)).map(s => s.type);
  const left = SANCTION_TYPES.filter(type => !inForce.includes(type));
  const sanctions = (left.length > 0 ? left : [...SANCTION_TYPES])
    .sort((a, b) => SANCTION_TEMPLATES[a].legitimacyCost - SANCTION_TEMPLATES[b].legitimacyCost)
    .map(type => {
      const command: GameCommand = { type: 'impose_sanction', sanctionType: type, target: faction };
      return { type, command, check: previewCommand(session, command) };
    });
  const sanction = sanctions.find(s => s.check.ok) ?? sanctions[0];
  const template = SANCTION_TEMPLATES[sanction.type];

  const meet: GameCommand = { type: 'call_session', target: faction };
  const council = previewCommand(session, meet);
  const clock = clockOf(game, faction);

  return [
    ...(clock ? [{
      id: 'session', icon: 'clock' as const, title: 'Emergency session', cost: council.cost, command: meet,
      reason: council.ok ? undefined : council.reason,
      text: `Its clock stands at ${clock.held} of ${clock.needed} turns for ${endName(clock.type)}. This takes one back.`,
    }] : []),
    {
      id: 'treaty', icon: 'dove', title: 'Propose treaty', cost: offered.cost, command: offer,
      reason: offered.ok ? undefined : offered.reason,
      text: treaty ? `${treaty}. ${offered.chance?.percent ?? 0}% chance that they sign.` : 'You have signed every treaty there is.',
    },
    {
      id: 'spy', icon: 'eye', title: 'Gather intelligence', cost: spied.cost, command: spy,
      reason: spied.ok ? undefined : spied.reason, text: `Their resources, forces and ${MAJOR_POWERS.includes(faction) ? 'exact next move' : 'enemies'}.`,
    },
    {
      id: 'sanction', icon: 'warning', title: 'Impose sanction', cost: sanction.check.cost, command: sanction.command,
      reason: sanction.check.ok ? undefined : sanction.check.reason,
      text: `${template.name}. They lose ${template.effects.economicPenalty}% of their economy. +${tensionStep(template.tensionIncrease)} tension.`,
    },
  ];
};

// ---------------------------------------------------------------- the file

/** People go by their last name, offices by all of it. */
const spokenName = (leader: LeaderId): string =>
  // Three of the four words are the last name.
  leader === 'eu_president' ? LEADER_NAMES[leader].split(' ').slice(1).join(' ') : ['nato_chief', 'indigenous_elder'].includes(leader) ? `the ${LEADER_NAMES[leader]}` : LEADER_NAMES[leader].split(' ').pop()!;

/** One rival at a time: who leads it, what it wants, what it remembers, what it does next, and what you can do about it. */
export const RivalDossier: React.FC<RivalDossierProps> = ({ session, dispatch, faction, onFaction, onTalk, onShowZone }) => {
  const { game } = session;
  const { note, send, clear } = useOrder(dispatch, game.turn);
  const rivals = ORDER.filter(id => id !== game.playerFaction && game.factions[id]);
  const shown = rivals.includes(faction) ? faction : rivals[0];
  const open = (next: FactionId): void => { clear(); onFaction(next); };
  const step = (by: number): FactionId => rivals[(rivals.indexOf(shown) + by + rivals.length) % rivals.length];

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const target = event.key === 'Home' ? rivals[0] : event.key === 'End' ? rivals[rivals.length - 1]
      : TAB_KEYS[event.key] ? step(TAB_KEYS[event.key]) : null;
    if (!target) return;
    event.preventDefault();
    open(target);
    event.currentTarget.querySelector<HTMLElement>(`[data-faction="${target}"]`)?.focus();
  };

  const power = game.factions[shown];
  const { leader } = FACTION_VISUALS[shown];
  const relation = relationOf(game, game.playerFaction, shown);
  const level = relation?.tensionLevel ?? 'competition';
  const percent = relation ? tensionPercent(level, relation.tensionValue) : 0;
  const view = rivalView(game, shown);
  const bonds = bondsWith(session, shown);
  const zone = view.intent?.zoneId ? game.zones[view.intent.zoneId] : undefined;
  const major = MAJOR_POWERS.includes(shown);
  const over = !!game.outcome;

  return (
    <div className="dossier" style={{ '--side': factionColor(shown) } as CSSProperties}>
      <div className="dossier__tabs" role="tablist" aria-label="Powers" onKeyDown={onTabKey}>
        {rivals.map(id => {
          const { leader: face, code } = FACTION_VISUALS[id];
          return (
            <button
              key={id} type="button" role="tab" data-faction={id}
              id={`dossier-tab-${id}`} aria-controls="dossier-file" aria-selected={id === shown} tabIndex={id === shown ? 0 : -1}
              aria-label={game.factions[id].shortName}
              style={{ '--side': factionColor(id) } as CSSProperties} onClick={() => open(id)}
            >
              {face && <PixelPortrait leader={face} size={32} />}
              <span aria-hidden="true">{code}</span>
            </button>
          );
        })}
      </div>

      <div className="dossier__file" id="dossier-file" role="tabpanel" aria-labelledby={`dossier-tab-${shown}`}>
        <div className="dossier__left">
          {leader && (
            <LeaderStage className="dossier__stage" leader={leader} mood={MOOD[level]} size={160}>
              <button type="button" className="dossier__turnpage" aria-label={`Previous: ${game.factions[step(-1)].shortName}`} onClick={() => open(step(-1))}>
                <Icon name="chevronLeft" size={22} />
              </button>
              <button type="button" className="dossier__turnpage is-next" aria-label={`Next: ${game.factions[step(1)].shortName}`} onClick={() => open(step(1))}>
                <Icon name="chevronRight" size={22} />
              </button>
              <header className="dossier__plate">
                <h2>{power.name}</h2>
                <p>{LEADER_NAMES[leader]}<br />{LEADERS[leader].title}</p>
              </header>
            </LeaderStage>
          )}

          <div className={`dossier__relation is-${HEAT.indexOf(level)}`}>
            <div><span>Tension with you</span><b>{percent}%</b><em>{level}</em></div>
            <div className="dossier__meter" role="meter" aria-label="Tension with you" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
              <i style={{ transform: `scaleX(${percent / 100})` }} />
            </div>
          </div>

          <Card icon="sonar" title="Next move" className="dossier__next">
            <p className={view.intent ? '' : 'dossier__dim'}>{view.intent?.text ?? 'Nothing is known about their next move.'}</p>
            {view.intent?.detail === 'rough' && <p className="dossier__dim">A rough guess. An intelligence report makes it exact.</p>}
            {zone && (
              <button type="button" className="ui-btn dossier__zone" onClick={() => onShowZone(zone.id)}>
                <Icon name="locate" size={16} />Show {zone.name}
              </button>
            )}
          </Card>
        </div>

        <div className="dossier__right">
          <Agendas session={session} view={view} major={major} />
          <Memories session={session} view={view} />
          <Card icon="handshake" title="Between you">
            {bonds.length === 0 && <p className="dossier__dim">No treaties, no deals, no sanctions.</p>}
            <ul className="dossier__bonds">
              {bonds.map(({ key, icon, tone, text, detail, lift }) => (
                <li key={key} className={`is-${tone}`}>
                  <Icon name={icon} size={16} />
                  <span><strong>{text}</strong>{detail && <small>{detail}</small>}</span>
                  {lift && !over && (
                    <button type="button" className="ui-btn" onClick={() => send({ type: 'lift_sanction', sanctionId: lift })}>Lift</button>
                  )}
                </li>
              ))}
            </ul>
          </Card>
          <Card icon="files" title="Known strength">
            <dl className="dossier__means">
              <div><dt>Zones</dt><dd>{Object.values(game.zones).filter(z => z.controller === shown).length}</dd></div>
              <div><dt>Points</dt><dd>{Math.round(power.victoryPoints)}</dd></div>
              <div><dt>Legitimacy</dt><dd>{Math.round(power.resources.legitimacy)}</dd></div>
            </dl>
          </Card>
        </div>
      </div>

      <OrderNoteBox note={note} onDismiss={clear} />

      {!over && (
        <div className="dossier__deeds" role="group" aria-label={`What you can do about ${power.shortName}`}>
          {leader && (
            <button type="button" className="dossier__deed is-talk" onClick={() => onTalk(shown)}>
              <strong><Icon name="news" size={18} />Talk</strong>
              <span>{shown === 'denmark' ? 'Nielsen picks up. Every second time it is Frederiksen.'
                : `Hear what ${spokenName(leader)} has to say to you.`}</span>
              <CostTags cost={{ ap: 0 }} />
            </button>
          )}
          {deedsFor(session, shown).map(({ id, icon, title, text, cost, reason, command }) => (
            // Stays reachable by keyboard when it is not possible, so that the reason can be read.
            <button
              key={id} type="button" className={`dossier__deed${id === 'session' ? ' is-urgent' : ''}`} aria-disabled={!!reason}
              onClick={() => { if (!reason) send(command); }}
            >
              <strong><Icon name={reason ? 'lock' : icon} size={18} />{title}</strong>
              <span>{reason ?? text}</span>
              <CostTags cost={cost} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
