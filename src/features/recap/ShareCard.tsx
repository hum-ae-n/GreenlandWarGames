import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../ui/Icon';
import { onPicturesLost } from '../map/util';
import { CARD_H, CARD_W, drawCard } from './card';
import type { FrameId, MatchRecord } from './record';
import { saveFile, sizeText } from './saveFile';
import { endingLine, fileName, gameAddress, shareText } from './shareText';
import { headlineOf, nameOf, plural, pointsOf } from './words';
import './ShareCard.css';

export interface ShareCardProps {
  record: MatchRecord;
  frame?: FrameId;
}

type Said = { text: string; bad?: boolean } | null;

const isNamed = (error: unknown, name: string): boolean => error instanceof DOMException && error.name === name;

/** The older way to copy, for pages that may not use the clipboard directly. */
const copyBySelecting = (text: string): boolean => {
  const field = document.createElement('textarea');
  field.value = text;
  field.style.cssText = 'position:fixed;opacity:0';
  const focused = document.activeElement;
  document.body.append(field);
  field.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    // Not allowed either.
  }
  field.remove();
  if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  return ok;
};

/** The picture and the text to share, and the three ways to do it. Nothing is sent anywhere before a click. */
export const ShareCard: React.FC<ShareCardProps> = ({ record, frame = 'plain' }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const [said, setSaid] = useState<Said>(null);
  const [byHand, setByHand] = useState(false);
  const text = useMemo(() => shareText(record, gameAddress()), [record]);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    setFile(null);
    setFailed(false);
    setSaid(null);
    setByHand(false);
    // After the first paint, so that the page around it comes up at once. The file is made now because sharing has to
    // follow the click without a pause.
    const timer = window.setTimeout(() => {
      try {
        if (!canvas.current) return;
        drawCard(canvas.current, record, frame);
        canvas.current.toBlob(blob => {
          if (!current) return;
          if (blob) setFile(new File([blob], fileName(record, 'png'), { type: 'image/png' }));
          else setFailed(true);
        }, 'image/png');
      } catch {
        setFailed(true);
      }
    }, 30);
    const unlose = canvas.current ? onPicturesLost([canvas.current], () => {
      if (canvas.current) drawCard(canvas.current, record, frame);
    }) : null;
    return () => {
      current = false;
      unlose?.();
      window.clearTimeout(timer);
    };
  }, [record, frame]);

  const say = (next: Said): void => {
    if (alive.current) setSaid(next);
  };

  const canShare = typeof navigator.share === 'function';
  const withPicture = file !== null && (navigator.canShare?.({ files: [file] }) ?? false);

  const share = async (): Promise<void> => {
    try {
      await navigator.share(withPicture ? { files: [file!], text } : { text });
      say({ text: withPicture ? 'Shared, picture and text.' : 'Shared the text. This browser cannot share the picture; download it instead.' });
    } catch (error) {
      say(isNamed(error, 'AbortError')
        ? { text: 'Nothing was shared.' }
        : { text: 'The browser refused to share. Copy the text or download the picture instead.', bad: true });
    }
  };

  const copy = async (): Promise<void> => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = copyBySelecting(text);
    }
    if (!alive.current) return;
    setByHand(!ok);
    say(ok ? { text: 'Text copied. Paste it wherever you like.' } : { text: 'The browser refused to copy. Select the text below and copy it yourself.', bad: true });
  };

  const download = (): void => {
    if (!file) return;
    try {
      saveFile(file, file.name);
      say({ text: `Download started: ${file.name}, ${sizeText(file.size)}.` });
    } catch {
      say({ text: 'The browser refused the download.', bad: true });
    }
  };

  return (
    <section className="share" aria-label="Share the result">
      <div className="share__picture">
        <canvas
          ref={canvas} width={CARD_W} height={CARD_H} role="img"
          aria-label={`${headlineOf(record)}. ${endingLine(record)}. ${nameOf(record.faction)} has ${plural(pointsOf(record), 'point')}. Seed ${record.seed}.`}
        />
        {!file && <p>{failed ? 'The picture could not be drawn. The text still works.' : 'Drawing the picture'}</p>}
      </div>
      <div className="share__buttons">
        {canShare && <button type="button" className="share__main" disabled={!file && !failed} onClick={() => void share()}><Icon name="leave" size={18} />Share</button>}
        <button type="button" onClick={() => void copy()}><Icon name="files" size={18} />Copy text</button>
        <button type="button" disabled={!file} onClick={download}><Icon name="save" size={18} />Download picture</button>
      </div>
      <p className={`share__said${said?.bad ? ' is-bad' : ''}`} role="status">{said?.text}</p>
      {byHand && <textarea readOnly rows={8} value={text} aria-label="Text of the result" onFocus={event => event.target.select()} />}
    </section>
  );
};
