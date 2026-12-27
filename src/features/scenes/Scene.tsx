import type { CSSProperties } from 'react';
import { FlowBar } from '../../app/FlowBar';
import { skipToEnd } from '../../app/store';
import { sceneSound } from '../../app/music';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { Player } from './Player';
import { sceneFor } from './scenes';
import { markSceneSeen } from './seen';
import type { SceneSpec, SceneWords } from './types';

export interface SceneProps {
  spec: SceneSpec;
  onDone(): void;
}

const spoken = ({ tag, head, line }: SceneWords): string => `${tag ? `${tag}: ` : ''}${head}. ${line}`;

/** One moment of the match as a cut scene. */
export const Scene: React.FC<SceneProps> = ({ spec, onDone }) => {
  const def = sceneFor(spec);
  const words = def.words(spec);
  return (
    <Player
      className={`cutscene--${spec.kind}`}
      style={words.power && { '--power': factionColor(words.power) } as CSSProperties}
      label={spoken(words)}
      length={def.length}
      still={def.still}
      make={looks => def.picture(spec, looks)}
      sound={length => {
        // Shown counts from the first frame, however soon it is skipped.
        markSceneSeen(spec.kind);
        return sceneSound(def.sound(spec), length);
      }}
      onDone={onDone}
      bar={finish => <FlowBar className="flow--over" onGo={finish} />}
      onEscape={skipToEnd}
    >
      {() => (
        <div className="cutscene__low">
          {words.tag && <p className="cutscene__tag">{words.tag}</p>}
          <h2 className="cutscene__head">{words.head}</h2>
          <p className="cutscene__line">{words.icon && <Icon name={words.icon} size={26} />}<span>{words.line}</span></p>
        </div>
      )}
    </Player>
  );
};
