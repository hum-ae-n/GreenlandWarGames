import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { playSound } from '../../audio/eventSounds';
import type { GameState } from '../../types/game';
import { Icon } from '../../ui/Icon';
import { useFocusTrap } from '../../ui/useFocusTrap';
import { saveFile, sizeText } from '../recap/saveFile';
import { getSettings } from '../settings/settingsStore';
import type { MapEngine } from './engine';
import { CAPTION_H, captionOf, drawCaption, takePhoto } from './photo';
import { SHOW_ALL } from './types';
import type { Shown } from './types';
import { onPicturesLost, penOf, sizeCanvas, watchSize } from './util';
import './PhotoMode.css';

export interface PhotoModeProps {
  engine: MapEngine;
  gameState: GameState;
  onClose: () => void;
}

/** The last picture, held up for a moment. */
interface Print {
  url: string;
  text: string;
}

const PRINT_MS = 4500;

/** The bottom line of the picture, as it will be in the file. */
const Caption: React.FC<{ gameState: GameState }> = ({ gameState }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const caption = useMemo(() => captionOf(gameState), [gameState]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = (): void => {
      const ratio = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const ctx = penOf(canvas, 'memory');
      sizeCanvas(canvas, w * ratio, CAPTION_H * ratio);
      ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (ctx) drawCaption(ctx, w, 0, caption);
    };
    const unwatch = watchSize(canvas, draw);
    const unlose = onPicturesLost([canvas], draw);
    return () => {
      unwatch();
      unlose();
    };
  }, [caption]);

  return (
    <canvas ref={ref} className="photo__caption" style={{ height: CAPTION_H }} role="img"
      aria-label={`Line on the picture: ${caption.left}. ${caption.middle}. ${caption.right}.`} />
  );
};

/** The map alone, to frame and to save as a picture. Nothing on the board changes. Loaded when it is first opened. */
export const PhotoMode: React.FC<PhotoModeProps> = ({ engine, gameState, onClose }) => {
  const root = useFocusTrap();
  const [show, setShow] = useState<Shown>(SHOW_ALL);
  const [busy, setBusy] = useState(false);
  const [print, setPrint] = useState<Print | null>(null);
  const [failed, setFailed] = useState(false);
  const alive = useRef(true);

  // The style sheet of the map stage hides everything else while this is set.
  useLayoutEffect(() => {
    document.documentElement.dataset.photo = '';
    return () => {
      delete document.documentElement.dataset.photo;
    };
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => engine.setPhoto(show), [engine, show]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === 'Escape' || (event.key.toLowerCase() === 'p' && !event.repeat)) onClose();
      else if (!engine.moveByKey(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    // Before anything else sees the key: this is the only thing open.
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [engine, onClose]);

  useEffect(() => {
    if (!print) return;
    const timer = window.setTimeout(() => setPrint(null), PRINT_MS);
    return () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(print.url);
    };
  }, [print]);

  const save = async (): Promise<void> => {
    setBusy(true);
    setFailed(false);
    try {
      const { blob, w, h } = await takePhoto(engine.parts, show, captionOf(gameState));
      saveFile(blob, `arctic-dominion-turn-${gameState.turn}.png`);
      if (!alive.current) return;
      playSound('stamp');
      setPrint({ url: URL.createObjectURL(blob), text: `${w} by ${h}, ${sizeText(blob.size)}` });
    } catch {
      if (alive.current) setFailed(true);
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const toggle = (part: keyof Shown, label: string) => (
    <button type="button" className="photo__toggle" aria-pressed={show[part]} onClick={() => setShow({ ...show, [part]: !show[part] })}>
      <Icon name={show[part] ? 'check' : 'close'} size={16} />
      {label}
    </button>
  );

  return (
    <div ref={root} className="photo" role="dialog" aria-modal="true" aria-label="Photo mode" tabIndex={-1}>
      <div className="photo__bar" data-map-ui>
        <div className="photo__toggles" role="group" aria-label="Show on the map">
          {toggle('names', 'Names')}
          {toggle('marks', 'Marks')}
        </div>
        <button type="button" className="ui-btn ui-btn--primary photo__save" onClick={() => void save()} disabled={busy}>
          <Icon name="camera" size={20} />
          {busy ? 'Saving…' : <span>Save <span className="photo__long">picture</span></span>}
        </button>
        <button type="button" className="ui-btn photo__close" onClick={onClose} aria-label="Close" title="Close (Esc)">
          <Icon name="close" size={18} />
          <span className="photo__long">Close</span>
        </button>
      </div>

      <p className="photo__help">
        <span className="photo__keys">Move: drag or arrow keys. Zoom: wheel, + and -.</span>
        <span className="photo__touch">Drag to move, pinch to zoom.</span>
      </p>

      <div className="photo__print-slot" role="status">
        {failed && <p className="photo__failed">The picture could not be made. Try again with a smaller window.</p>}
        {print && (
          <figure className={`photo__print${getSettings().reducedMotion ? ' is-still' : ''}`} key={print.url}>
            <img src={print.url} alt="" />
            <figcaption><strong>Picture saved</strong>{print.text}</figcaption>
          </figure>
        )}
      </div>

      <Caption gameState={gameState} />
    </div>
  );
};
