import type { GameEvt } from '../game/events';
import type { FactionId, Resources } from '../types/game';
import { getChiptuneEngine } from './ChiptuneEngine';
import type { Voice } from './ChiptuneEngine';

export type SoundId =
  | 'click' | 'claim' | 'capture' | 'move' | 'battleWon' | 'battleLost' | 'build' | 'deal'
  | 'refusal' | 'moneyIn' | 'moneyOut' | 'alert' | 'crisis' | 'nuclear' | 'research'
  | 'intel' | 'achievement' | 'turnEnd' | 'victory' | 'defeat'
  | 'tick' | 'spend' | 'news' | 'stamp' | 'threat' | 'season'
  | 'stage' | 'projectDone' | 'contestOpen' | 'contestWon' | 'milestone' | 'rally' | 'voteWon' | 'voteLost' | 'countdown';

type Wave = NonNullable<Voice['wave']>;

const note = (freq: number, at: number, dur: number, vol = 0.16, wave: Wave = 'triangle', to?: number): Voice =>
  ({ freq, at, dur, vol, wave, to });

const noise = (at: number, dur: number, vol: number, freq: number, filter: BiquadFilterType = 'bandpass'): Voice =>
  ({ freq, at, dur, vol, wave: 'noise', filter });

/** Evenly spaced notes. */
const run = (freqs: number[], step: number, dur: number, vol: number, wave: Wave, start = 0): Voice[] =>
  freqs.map((f, i) => note(f, start + i * step, dur, vol, wave));

export const SOUNDS: Record<SoundId, Voice[]> = {
  click: [note(620, 0, 0.04, 0.1, 'sine')],
  // A flag planted: low thud, then a rising fifth.
  claim: [noise(0, 0.08, 0.18, 300, 'lowpass'), ...run([392, 587.33], 0.09, 0.14, 0.18, 'square', 0.04)],
  capture: [noise(0, 0.12, 0.22, 500, 'lowpass'), ...run([261.63, 392, 523.25], 0.08, 0.16, 0.17, 'square', 0.05)],
  move: [note(220, 0, 0.12, 0.1, 'sine', 330), noise(0, 0.12, 0.05, 1200)],
  battleWon: [
    noise(0, 0.3, 0.3, 600, 'lowpass'), note(90, 0, 0.3, 0.25, 'sine', 40),
    ...run([392, 392, 523.25], 0.1, 0.12, 0.18, 'square', 0.22), note(659.25, 0.52, 0.35, 0.18, 'square'),
  ],
  battleLost: [
    noise(0, 0.35, 0.3, 350, 'lowpass'), note(80, 0, 0.35, 0.25, 'sine', 35),
    ...run([329.63, 311.13, 261.63], 0.18, 0.22, 0.14, 'sawtooth', 0.2),
  ],
  build: [
    noise(0, 0.05, 0.22, 2600), noise(0.13, 0.05, 0.22, 2600),
    note(196, 0, 0.07, 0.14, 'square'), note(294, 0.13, 0.14, 0.14, 'square'),
  ],
  deal: run([523.25, 659.25, 783.99, 1046.5], 0.07, 0.22, 0.13, 'sine'),
  refusal: [note(196, 0, 0.11, 0.18, 'square'), note(147, 0.13, 0.2, 0.18, 'square')],
  moneyIn: [note(987.77, 0, 0.07, 0.11, 'square'), note(1318.5, 0.07, 0.22, 0.11, 'square')],
  moneyOut: [note(659.25, 0, 0.08, 0.1, 'square'), note(440, 0.08, 0.18, 0.1, 'square')],
  alert: [note(440, 0, 0.09, 0.15), note(660, 0.11, 0.12, 0.15)],
  crisis: [...run([740, 554.37, 740, 554.37], 0.14, 0.12, 0.17, 'square'), note(110, 0, 0.6, 0.18, 'sawtooth')],
  nuclear: [
    note(330, 0, 0.45, 0.2, 'sawtooth', 660), note(660, 0.45, 0.45, 0.2, 'sawtooth', 330),
    note(330, 0.9, 0.45, 0.2, 'sawtooth', 660), note(55, 0, 1.4, 0.25, 'sine'),
  ],
  research: [...run([440, 554.37, 659.25, 880, 1108.7], 0.06, 0.12, 0.12, 'sine'), note(1760, 0.34, 0.3, 0.07, 'sine')],
  intel: [...run([1200, 900, 1500], 0.05, 0.035, 0.08, 'square'), noise(0.16, 0.1, 0.05, 4000, 'highpass')],
  achievement: [
    ...run([523.25, 659.25, 783.99], 0.09, 0.1, 0.15, 'square'), note(1046.5, 0.28, 0.45, 0.16, 'square'),
    note(523.25, 0.28, 0.45, 0.12), noise(0.28, 0.25, 0.06, 7000, 'highpass'),
  ],
  turnEnd: [note(261.63, 0, 0.14, 0.14, 'sine'), note(196, 0.12, 0.3, 0.14, 'sine'), noise(0, 0.3, 0.05, 900)],
  victory: [
    ...run([523.25, 523.25, 523.25], 0.14, 0.1, 0.18, 'square'), note(698.46, 0.42, 0.3, 0.18, 'square'),
    note(659.25, 0.74, 0.15, 0.18, 'square'), note(698.46, 0.9, 0.15, 0.18, 'square'),
    note(1046.5, 1.06, 0.9, 0.18, 'square'), note(523.25, 1.06, 0.9, 0.14), note(130.81, 1.06, 0.9, 0.2, 'sine'),
  ],
  defeat: [
    ...run([392, 369.99, 349.23], 0.32, 0.3, 0.17, 'sawtooth'), note(293.66, 0.96, 1.1, 0.17, 'sawtooth', 220),
    note(73.42, 0.96, 1.1, 0.22, 'sine'),
  ],
  // One step of a counting number.
  tick: [note(1500, 0, 0.02, 0.12, 'sine')],
  // An action point used: a dry click over a low note.
  spend: [noise(0, 0.025, 0.3, 3200, 'highpass'), note(130.81, 0.01, 0.14, 0.24)],
  // A broadcast sting: three wire pips, then an open chord.
  news: [
    ...run([932.33, 932.33, 932.33], 0.075, 0.045, 0.09, 'square'),
    note(392, 0.24, 0.5, 0.13, 'square'), note(587.33, 0.24, 0.5, 0.12), note(880, 0.38, 0.42, 0.12),
    noise(0.24, 0.16, 0.06, 6000, 'highpass'),
  ],
  // A rubber stamp: heavy thud, then the snap of paper.
  stamp: [
    note(120, 0, 0.22, 0.35, 'sine', 42), noise(0, 0.14, 0.35, 240, 'lowpass'),
    noise(0.012, 0.045, 0.32, 4200, 'highpass'), noise(0.035, 0.1, 0.12, 1600),
  ],
  // Someone is coming: two low notes, the second a fourth down and longer.
  threat: [
    note(155.56, 0, 0.3, 0.22, 'sawtooth'), note(116.54, 0.34, 0.6, 0.24, 'sawtooth'),
    note(77.78, 0, 0.3, 0.2, 'sine'), note(58.27, 0.34, 0.6, 0.22, 'sine'),
  ],
  // The season turns: wind sweeping up, and one bell.
  season: [
    { ...noise(0, 1.2, 0.2, 280), to: 1500 },
    { ...note(1046.5, 0.4, 1, 0.13, 'sine'), ring: true },
    { ...note(1568, 0.4, 0.6, 0.05, 'sine'), ring: true },
  ],
  // A stage paid: a beam lands, two rivets, and one step up.
  stage: [
    note(110, 0, 0.16, 0.3, 'sine', 55), noise(0, 0.09, 0.3, 420, 'lowpass'),
    noise(0.13, 0.04, 0.24, 3000), noise(0.22, 0.04, 0.24, 3400),
    note(392, 0.26, 0.1, 0.15, 'square'), note(523.25, 0.35, 0.26, 0.16, 'square'),
  ],
  // The ribbon is cut: a ship's horn, then a climbing fanfare over it.
  projectDone: [
    note(98, 0, 0.9, 0.2, 'sawtooth'), note(146.83, 0, 0.9, 0.14, 'sawtooth'),
    ...run([392, 523.25, 659.25], 0.12, 0.12, 0.16, 'square', 0.3), note(783.99, 0.68, 0.75, 0.18, 'square'),
    note(523.25, 0.68, 0.75, 0.13), { ...note(1568, 0.72, 0.9, 0.07, 'sine'), ring: true }, noise(0.68, 0.35, 0.07, 7000, 'highpass'),
  ],
  // A place on the map lights up: two sonar pings and a low drum.
  contestOpen: [
    { ...note(880, 0, 0.5, 0.14, 'sine'), ring: true }, { ...note(1174.66, 0.28, 0.6, 0.14, 'sine'), ring: true },
    note(82.41, 0, 0.3, 0.24, 'sine', 50), note(82.41, 0.28, 0.3, 0.24, 'sine', 50),
  ],
  contestWon: [
    noise(0, 0.14, 0.24, 350, 'lowpass'), ...run([293.66, 440, 587.33], 0.1, 0.12, 0.17, 'square', 0.05),
    note(880, 0.36, 0.5, 0.17, 'square'), note(440, 0.36, 0.5, 0.13), noise(0.36, 0.25, 0.06, 6500, 'highpass'),
  ],
  // A crowd finds its voice: claps, then a call and its answer.
  rally: [
    noise(0, 0.04, 0.2, 1900), noise(0.11, 0.04, 0.2, 2300), noise(0.22, 0.05, 0.24, 1700),
    note(349.23, 0.26, 0.12, 0.13), note(440, 0.38, 0.12, 0.13), note(523.25, 0.5, 0.24, 0.14),
  ],
  // The count is in: a hand bell, a hymn in thirds, and cheers.
  voteWon: [
    { ...note(1046.5, 0, 0.5, 0.12, 'sine'), ring: true }, { ...note(1046.5, 0.2, 0.5, 0.12, 'sine'), ring: true },
    ...run([392, 440, 523.25], 0.15, 0.16, 0.16, 'triangle', 0.4), ...run([329.63, 349.23, 392], 0.15, 0.16, 0.11, 'triangle', 0.4),
    note(659.25, 0.86, 0.6, 0.17), note(523.25, 0.86, 0.6, 0.12), { ...noise(0.8, 0.9, 0.1, 1100), to: 2100 },
  ],
  // The same bell, and a tune that goes home.
  voteLost: [
    { ...note(1046.5, 0, 0.5, 0.1, 'sine'), ring: true },
    ...run([440, 392, 349.23], 0.2, 0.22, 0.14, 'triangle', 0.3), note(293.66, 0.92, 0.6, 0.15), note(146.83, 0.92, 0.6, 0.14, 'sine'),
  ],
  // The projector starts in a dark hall: three clicks of the reel, each under a softer and lower note, and then nothing.
  countdown: [
    ...[0, 1.15, 2.3].flatMap((at, i): Voice[] => [
      noise(at, 0.03, 0.22, 2600), { ...note([587.33, 440, 293.66][i], at, 0.9, 0.12 - i * 0.02, 'sine'), ring: true }, note(55, at, 0.5, 0.2, 'sine', 41.2),
    ]),
    noise(0, 2.9, 0.025, 5200, 'highpass'),
  ],
  milestone: [...run([659.25, 987.77], 0.1, 0.12, 0.14, 'sine'), { ...note(1318.5, 0.21, 0.5, 0.13, 'sine'), ring: true }],
};

/** Higher plays first when too many sounds arrive together. */
const WEIGHT: Record<SoundId, number> = {
  victory: 100, defeat: 100, nuclear: 90, crisis: 70, battleLost: 60, battleWon: 60, capture: 55,
  achievement: 50, research: 45, claim: 40, deal: 40, refusal: 40, build: 35, alert: 30,
  turnEnd: 30, moneyIn: 20, moneyOut: 20, intel: 20, move: 10, click: 5,
  projectDone: 75, contestWon: 58, contestOpen: 48, milestone: 47, stage: 42, voteWon: 74, voteLost: 66, rally: 44, countdown: 72,
  threat: 65, stamp: 45, news: 25, season: 22, spend: 8, tick: 0,
};

const WINDOW_MS = 500;
const MAX_PER_WINDOW = 3;
/** Rivals and the world may not take the last slot: it is kept for the player. */
const MAX_OTHERS_PER_WINDOW = 2;
const STAGGER_S = 0.13;
/** Several numbers counting at once share their ticks. */
const TICK_GAP_MS = 60;

interface Request {
  id: SoundId;
  mine: boolean;
  priority: number;
  scale: number;
}

let pending: Request[] = [];
let recent: { at: number; mine: boolean; id: SoundId }[] = [];
let lastTick = -Infinity;

const flush = (): void => {
  const batch = pending.sort((a, b) => b.priority - a.priority);
  pending = [];
  const now = Date.now();
  recent = recent.filter(r => now - r.at < WINDOW_MS && now >= r.at);
  const engine = getChiptuneEngine();
  let played = 0;

  for (const req of batch) {
    const final = req.id === 'victory' || req.id === 'defeat';
    if (!final) {
      if (recent.length >= MAX_PER_WINDOW) continue;
      if (!req.mine && recent.filter(r => !r.mine).length >= MAX_OTHERS_PER_WINDOW) continue;
    }
    if (recent.some(r => r.id === req.id)) continue;
    const delay = played * STAGGER_S;
    const voices = delay ? SOUNDS[req.id].map(v => ({ ...v, at: v.at + delay })) : SOUNDS[req.id];
    if (!engine.playVoices(voices, req.scale)) return;
    recent.push({ at: now, mine: req.mine, id: req.id });
    played++;
  }
};

const enqueue = (req: Request): void => {
  pending.push(req);
  if (pending.length === 1) queueMicrotask(flush);
};

/** Play an interface sound that has no game event, such as 'turnEnd' or 'refusal'. */
export const playSound = (id: SoundId): void => {
  // Ticks stay outside the queue, so they never take a place from a sound that matters.
  if (id === 'tick') {
    const now = Date.now();
    if (now >= lastTick && now - lastTick < TICK_GAP_MS) return;
    lastTick = now;
    getChiptuneEngine().playVoices(SOUNDS.tick);
    return;
  }
  enqueue({ id, mine: true, priority: 100 + WEIGHT[id], scale: 1 });
};

const money = (delta: Partial<Resources> | undefined): SoundId | null => {
  const amount = delta?.economicOutput ?? 0;
  return amount > 0 ? 'moneyIn' : amount < 0 ? 'moneyOut' : null;
};

const soundFor = (evt: GameEvt, player: FactionId | undefined): SoundId | null => {
  switch (evt.kind) {
    case 'claim': return 'claim';
    case 'capture':
      if (evt.data.peaceful) return player && evt.data.previousOwner === player ? 'voteLost' : 'voteWon';
      return player && evt.data.previousOwner === player && evt.actor !== player ? 'battleLost' : 'capture';
    case 'build': return 'build';
    case 'move': return 'move';
    case 'battle': {
      if (evt.scope === 'you') return evt.data.success ? 'battleWon' : 'battleLost';
      if (player && evt.data.defender === player) return evt.data.success ? 'battleLost' : 'battleWon';
      return 'battleLost';
    }
    case 'zone_action': return money(evt.data.delta) ?? 'click';
    case 'policy': return !evt.data.accepted ? 'refusal' : money(evt.data.delta) ?? 'deal';
    case 'income': return money(evt.data.delta);
    case 'intel': return 'intel';
    case 'deal':
      return evt.data.status === 'signed' ? 'deal' : evt.data.status === 'refused' ? 'refusal' : 'moneyOut';
    case 'sanction': return evt.data.status === 'imposed' ? 'moneyOut' : 'deal';
    case 'tension': {
      const order = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];
      return order.indexOf(evt.data.to) > order.indexOf(evt.data.from) ? 'alert' : 'deal';
    }
    // Putting the answer off is the player's own quiet order, not another alarm.
    case 'crisis': return evt.scope === 'you' ? 'click' : 'crisis';
    // Without a roll nothing succeeded or failed: the choice was simply carried out.
    case 'crisis_resolved': return evt.data.choiceId === 'timeout' ? 'refusal' : evt.data.rolled === false ? 'click' : evt.data.success ? 'deal' : 'refusal';
    case 'discovery': return 'research';
    case 'environment': return 'alert';
    // The countdown has a sound of its own, which waits for its card. A speech is a fanfare for whoever gives it.
    case 'world': return evt.data.eventId === 'final_countdown' ? null
      : evt.data.eventId === 'emergency_session' ? (evt.target === player ? 'refusal' : 'stamp')
        : evt.data.eventId === 'ambition_declared' ? (evt.scope === 'you' ? 'rally' : 'news') : 'alert';
    case 'research':
      return evt.data.status === 'completed' ? 'research' : evt.data.status === 'started' ? 'click' : 'refusal';
    case 'nuclear': {
      const order = ['peacetime', 'elevated', 'defcon3', 'defcon2', 'defcon1'];
      const from = order.indexOf(evt.data.from);
      const to = order.indexOf(evt.data.to);
      return to >= 0 && from >= 0 && to < from ? 'deal' : 'nuclear';
    }
    case 'achievement': return 'achievement';
    case 'goal': return 'alert';
    case 'threat': return player && evt.target === player ? 'threat' : null;
    case 'opportunity':
      return evt.data.status === 'offered' ? 'alert' : evt.data.status === 'taken' ? 'deal' : null;
    case 'project': {
      const mine = evt.scope === 'you';
      if (evt.data.status === 'finished') return mine ? 'projectDone' : 'alert';
      if (evt.data.status === 'lost') return mine ? 'refusal' : null;
      return mine ? 'stage' : 'build';
    }
    case 'flashpoint':
      if (evt.data.status === 'opened') return 'contestOpen';
      if (evt.data.status === 'settled')
        return player && evt.data.winner === player ? 'contestWon' : evt.target === player ? 'refusal' : 'alert';
      return evt.scope === 'you' ? 'claim' : 'alert';
    case 'support':
      // The change of hands that follows a won vote has the sound.
      if (evt.data.status === 'won') return null;
      if (evt.data.status === 'faded') return evt.scope === 'you' ? 'refusal' : null;
      return evt.data.status === 'answered' && evt.scope !== 'you' ? 'refusal'
        : player && evt.data.against === player && evt.scope !== 'you' ? 'alert' : 'rally';
    case 'space': return evt.data.act === 'launch' ? 'stage' : evt.data.act === 'jam' ? 'alert' : 'deal';
    case 'intent': return 'intel';
    case 'reaction': return evt.data.mood === 'pleased' ? 'deal' : 'alert';
    case 'milestone': return 'milestone';
    case 'end': return evt.data.result === 'victory' ? 'victory' : 'defeat';
    default: return null;
  }
};

/**
 * Call once for each event a command returns. Pass the player's faction so attacks on
 * the player sound like it. At most about three sounds play in half a second.
 */
export const playEventSound = (evt: GameEvt, playerFaction?: FactionId): void => {
  try {
    const id = soundFor(evt, playerFaction);
    if (!id) return;
    // Opportunities are only ever offered to the player.
    const mine = evt.scope === 'you' || evt.kind === 'opportunity'
      || (playerFaction !== undefined && evt.target === playerFaction);
    // Rivals' and the world's routine news is not worth a sound.
    if (!mine && evt.importance < 2) return;
    enqueue({
      id,
      mine,
      priority: (mine ? 100 : 0) + evt.importance * 10 + WEIGHT[id],
      scale: mine || id === 'nuclear' ? 1 : 0.6,
    });
  } catch (error) {
    console.warn('Sound skipped:', error);
  }
};
