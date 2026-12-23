// Small stand-ins for the browser pieces the feedback modules touch.

export class FakeStorage {
  data = new Map<string, string>();
  /** 'full' refuses writes; 'blocked' refuses everything. */
  mode: 'ok' | 'full' | 'blocked' = 'ok';

  getItem(key: string): string | null {
    if (this.mode === 'blocked') throw new Error('SecurityError');
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.mode !== 'ok') throw new Error('QuotaExceededError');
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    if (this.mode === 'blocked') throw new Error('SecurityError');
    this.data.delete(key);
  }
}

/** Every time handed to the fake audio graph, with the clock as it was at that moment. */
export const scheduled: { time: number; now: number }[] = [];

export class FakeAudioContext {
  static last: FakeAudioContext;
  state = 'running';
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  onstatechange: (() => void) | null = null;
  buffers = 0;
  starts = 0;

  constructor() {
    FakeAudioContext.last = this;
  }

  private record = (time: number) => {
    scheduled.push({ time, now: this.currentTime });
    // The real thing throws on these.
    if (!(time >= 0) || !Number.isFinite(time)) throw new RangeError(`bad time ${time}`);
  };

  private param() {
    const record = this.record;
    return {
      value: 0,
      setValueAtTime: (_v: number, t: number) => record(t),
      linearRampToValueAtTime: (_v: number, t: number) => record(t),
      exponentialRampToValueAtTime: (_v: number, t: number) => record(t),
    };
  }

  private node() {
    return { connect: () => undefined, disconnect: () => undefined };
  }

  private source() {
    return {
      ...this.node(),
      start: (t: number) => {
        this.starts++;
        this.record(t);
      },
      stop: this.record,
    };
  }

  createGain() {
    return { ...this.node(), gain: this.param() };
  }

  createOscillator() {
    return { ...this.source(), type: 'sine', frequency: this.param() };
  }

  createBiquadFilter() {
    return { ...this.node(), type: 'lowpass', frequency: this.param(), Q: this.param() };
  }

  createBuffer(_channels: number, length: number) {
    this.buffers++;
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }

  createBufferSource() {
    return { ...this.source(), buffer: null as unknown };
  }

  resume() {
    this.state = 'running';
    this.onstatechange?.();
    return Promise.resolve();
  }
}
