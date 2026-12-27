// The race for orbit: one picture, one power at a time, and one line for each tier.
import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { previewCommand } from '../../game/commands';
import { shortName } from '../../game/commands/effects';
import { CLIENTS, SATELLITES, SPACE, providerOf, programmeOf, spacePoints, tierOf } from '../../game/orbit';
import type { GameCommand, PanelProps } from '../../game/session';
import { jamTargets, launchReady, nextLaunch, skyReport, tierPrice } from '../../game/space';
import { MAJOR_POWERS } from '../../game/victory';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { Emblem } from '../acts/Emblem';
import { More } from '../feedback/More';
import { Price } from '../feedback/Signs';
import { PixelStage } from '../title/PixelStage';
import { skyView } from './view';
import { PROGRAMMES, RULES_TEXT, TIER_WORDS } from './words';
import './space.css';

/** Two CSS pixels to a point on a phone, three on a desk. */
const grain = (w: number): number => (w < 520 ? 2 : 3);

export const SpacePanel: React.FC<PanelProps> = ({ session, dispatch }) => {
  const { game } = session;
  const me = game.playerFaction;
  const [chosen, setChosen] = useState<FactionId>(me);
  const [place, setPlace] = useState('');
  const [said, setSaid] = useState('');

  const skies = useMemo(() => MAJOR_POWERS.map(id => {
    const { covered, jammed } = skyReport(game, id);
    return { id, tier: tierOf(game, id), spares: programmeOf(game, id).spares, covered, jammed };
  }), [game]);
  const make = useMemo(() => skyView(skies, chosen), [skies, chosen]);

  const words = PROGRAMMES[chosen]!;
  const mine = chosen === me;
  const { tier, spares, covered, jammed } = skies.find(s => s.id === chosen)!;
  const name = shortName(game, chosen);

  const give = (command: GameCommand): void => {
    const result = dispatch(command);
    const evt = result.events.find(e => e.kind === 'space');
    setSaid(result.ok ? `${evt?.title ?? 'Done'}. ${evt?.text ?? ''}` : result.reason ?? '');
  };

  const next = nextLaunch(game, me);
  const launch = previewCommand(session, { type: 'space_launch' });
  const targets = mine ? [] : jamTargets(game, me, chosen);
  const zoneId = targets.includes(place) ? place : targets[0] ?? 'north_pole';
  const jam: GameCommand = { type: 'space_jam', target: chosen, zoneId };
  const jamming = previewCommand(session, jam);

  return (
    <div className="orbit" style={{ '--power': factionColor(chosen) } as CSSProperties}>
      <PixelStage className="orbit__view" make={make} stillAt={6} grain={grain} fps={24} />

      <div className="orbit__powers" role="group" aria-label="Whose satellites">
        {skies.map(sky => (
          <button
            key={sky.id} type="button" aria-pressed={sky.id === chosen} style={{ '--power': factionColor(sky.id) } as CSSProperties}
            aria-label={`${sky.id === me ? 'You' : shortName(game, sky.id)}, tier ${sky.tier} of ${SPACE.tiers.length}`} onClick={() => { setChosen(sky.id); setSaid(''); }}
          >
            <Emblem faction={sky.id} size={22} />
            <strong>{sky.id === me ? 'You' : shortName(game, sky.id)}</strong>
            <span className="orbit__pips" aria-hidden="true">{SPACE.tiers.map((_, i) => <i key={i} className={i < sky.tier ? 'is-up' : ''} />)}</span>
          </button>
        ))}
      </div>

      <header className="orbit__head">
        <h2>{words.name}</h2>
        <p>{words.line}</p>
        <p className="orbit__state">
          {tier === 0 ? 'Nothing over the Arctic yet' : `${covered.length} of ${Object.keys(game.zones).length} zones covered`}
          {jammed.length > 0 && <b className="is-jammed"> {jammed.length} jammed</b>}
          <span>{spacePoints(game, chosen)} points{spares > 0 && `, ${spares} spare`}</span>
        </p>
      </header>

      {mine ? (
        <>
          <button type="button" className="ui-btn ui-btn--primary orbit__launch" disabled={!launch.ok} onClick={() => give({ type: 'space_launch' })}>
            <Icon name="space" size={20} />
            <span>{next ? `Launch: ${next.name}` : 'The sky is full'}</span>
            {next && <Price cost={launch.cost} />}
          </button>
          {!launch.ok && next && <p className="orbit__why"><Icon name="lock" size={14} />{launch.reason}</p>}
        </>
      ) : (
        <div className="orbit__jam">
          {targets.length > 0 && (
            <select aria-label="Where to jam" value={zoneId} onChange={event => setPlace(event.target.value)}>
              {targets.map(id => <option key={id} value={id}>{game.zones[id].name}</option>)}
            </select>
          )}
          <button type="button" className="ui-btn" disabled={!jamming.ok} onClick={() => give(jam)}>
            <Icon name="threat" size={18} />
            <span>Jam {SATELLITES[chosen]}</span>
            <Price cost={jamming.cost} />
          </button>
          {!jamming.ok && <p className="orbit__why"><Icon name="lock" size={14} />{jamming.reason}</p>}
        </div>
      )}
      <p className="orbit__said" role="status">{said}</p>

      <ol className="orbit__tiers" aria-label={`Tiers of ${mine ? 'your' : `${name}'s`} programme`}>
        {TIER_WORDS.map(({ name: title, covers, gives }, i) => (
          <li key={title} className={i < tier ? 'is-up' : i === tier ? 'is-next' : ''}>
            <Icon name={i < tier ? 'check' : i === tier ? 'space' : 'lock'} size={16} />
            <span><strong>{title}</strong> <small>{covers}: {gives}</small></span>
            <span className="orbit__worth">{i < tier ? `+${SPACE.tiers[i].points}` : <><b>{tierPrice(chosen, i + 1)}</b><Icon name="economy" size={13} /><span className="sign__sr"> economy, </span> +{SPACE.tiers[i].points}</>}<span className="sign__sr"> points</span></span>
          </li>
        ))}
      </ol>

      {mine && (
        <section className="orbit__clients" aria-label="Free coverage for others">
          <h3>Free coverage <small>+{SPACE.offer.points} points each</small></h3>
          {CLIENTS.map(partner => {
            const by = providerOf(game, partner);
            const command: GameCommand = { type: 'space_offer', partner };
            const check = previewCommand(session, command);
            const country = shortName(game, partner);
            return (
              <div key={partner} className="orbit__client">
                <Emblem faction={partner} size={22} />
                <span><strong>{country}</strong> <small>{by === me ? 'uses yours' : check.ok ? (by ? `uses ${SATELLITES[by]}, and could change` : 'has no signal') : check.reason}</small></span>
                {by === me ? <Icon name="check" size={18} /> : (
                  <button type="button" className="ui-btn" disabled={!check.ok} aria-label={`Offer ${country} coverage`} onClick={() => give(command)}>
                    Offer <Price cost={check.cost} />
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}

      <More about="satellites" className="orbit__more">
        <p>{words.about} {words.own}</p>
        {RULES_TEXT.map(text => <p key={text}>{text}</p>)}
        {mine && launchReady(game, me) > game.turn && <p>Your next rocket is ready on turn {launchReady(game, me)}.</p>}
      </More>
    </div>
  );
};
