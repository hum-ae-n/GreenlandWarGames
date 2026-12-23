import { makeCanvas } from '../map/util';
import { Film } from './film';
import type { MatchRecord } from './record';
import { lengthOf, scriptOf } from './script';

const W = 1280;
const H = 720;
const FPS = 30;

/** Best first. MP4 with H.264 plays nearly everywhere; WebM is what the others can do. */
const TYPES = [
  'video/mp4;codecs=avc1.640028', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4',
];

const videoType = (): string | null => {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  return TYPES.find(t => MediaRecorder.isTypeSupported(t)) ?? null;
};

export const canSaveVideo = (): boolean => videoType() !== null;

/**
 * Some browsers write the length of an MP4 track in the units of the whole film, so players show a second or two.
 * This writes it again in the track's own units. Anything that does not look as expected stays as it is.
 */
export const mendLength = (file: Uint8Array): Uint8Array => {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  /** Where a header of the 64-bit kind starts, within the first few kilobytes. */
  const find = (name: string): number => {
    const code = [...name].map(c => c.charCodeAt(0));
    for (let i = 0; i < Math.min(file.length - 40, 4096); i++) {
      if (code.every((c, k) => file[i + k] === c)) return file[i + 4] === 1 ? i + 4 : -1;
    }
    return -1;
  };
  const [movie, track] = [find('mvhd'), find('mdhd')];
  if (movie < 0 || track < 0) return file;
  // Version and flags 4, made 8, changed 8, units per second 4, length 8.
  const length = view.getBigUint64(movie + 24);
  const [movieUnits, trackUnits] = [view.getUint32(movie + 20), view.getUint32(track + 20)];
  if (movieUnits > 0 && length === view.getBigUint64(track + 24)) {
    view.setBigUint64(track + 24, length * BigInt(trackUnits) / BigInt(movieUnits));
  }
  return file;
};

export interface SavedVideo { blob: Blob; extension: 'mp4' | 'webm' }

/**
 * Plays the clip on a canvas nobody sees and records it, which takes as long as the clip is. Nothing leaves the browser.
 * Rejects with an AbortError when cancelled. The clock and the recorder rest while the tab is hidden.
 */
export const recordVideo = (record: MatchRecord, onProgress: (share: number) => void, signal: AbortSignal): Promise<SavedVideo> =>
  new Promise((resolve, reject) => {
    const type = videoType();
    if (!type) {
      reject(new Error('This browser cannot record video.'));
      return;
    }
    signal.throwIfAborted?.();
    const beats = scriptOf(record, 'clip');
    const total = lengthOf(beats);
    const film = new Film(record, beats);
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d', { alpha: false })!;
    film.resize(W, H, 1, H * 0.06);
    // Everything slow happens before the first frame.
    while (film.prepare(Infinity)) { /* paints */ }
    film.draw(ctx, 0);

    const stream = canvas.captureStream(FPS);
    const chunks: Blob[] = [];
    let recorder: MediaRecorder;
    let timer = 0;
    const finish = (done: () => void): void => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      signal.removeEventListener('abort', onAbort);
      stream.getTracks().forEach(t => t.stop());
      film.destroy();
      done();
    };
    const fail = (error: unknown): void => finish(() => reject(error));
    let time = 0;
    let last = 0;
    const tick = (): void => {
      if (document.hidden) return;
      const now = performance.now();
      time += Math.min(0.25, (now - last) / 1000);
      last = now;
      film.draw(ctx, Math.min(time, total - 0.001));
      onProgress(Math.min(1, time / total));
      if (time < total) return;
      window.clearInterval(timer);
      recorder.stop();
    };
    const onVisible = (): void => {
      last = performance.now();
      if (recorder.state === 'recording' && document.hidden) recorder.pause();
      else if (recorder.state === 'paused' && !document.hidden) recorder.resume();
    };
    const onAbort = (): void => {
      if (recorder.state !== 'inactive') {
        recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
        recorder.stop();
      }
      fail(new DOMException('Cancelled', 'AbortError'));
    };

    try {
      recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5_000_000 });
      recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
      recorder.onerror = () => fail(new Error('The recording stopped with an error.'));
      recorder.onstop = () => {
        const mp4 = type.includes('mp4');
        const kind = { type: type.split(';')[0] };
        const blob = new Blob(chunks, kind);
        if (blob.size === 0) fail(new Error('The recording came out empty.'));
        else if (!mp4) finish(() => resolve({ blob, extension: 'webm' }));
        else {
          blob.arrayBuffer()
            .then(bytes => finish(() => resolve({ blob: new Blob([mendLength(new Uint8Array(bytes)) as BlobPart], kind), extension: 'mp4' })))
            .catch(fail);
        }
      };
      recorder.start();
    } catch (error) {
      fail(error);
      return;
    }
    signal.addEventListener('abort', onAbort);
    document.addEventListener('visibilitychange', onVisible);
    last = performance.now();
    timer = window.setInterval(tick, 1000 / FPS);
  });
