import type { FactionId } from '../../src/types/game';
import type { GameCommand, GameSession } from '../../src/game/session';
import type { Moment } from '../../src/app/moments';

export interface TurnWalk {
  faction: FactionId;
  seed: number;
  /** The turn that ended. */
  turn: number;
  /** What the player had to pass before the first order, in this order, scenes and cards included. */
  screens: string[];
}

/** Lets the command through. Set by the mock of game/commands, so that the bot of tests/engine/bots.ts plays through the store. */
export type Send = (command: GameCommand) => { session: GameSession; ok: boolean };

interface StoreView {
  moment: Moment | null;
  session: GameSession | null;
}

/** A player with one habit: reads what is on screen, answers or closes it, and only then gives the first order. */
export class Walker {
  readonly turns: TurnWalk[] = [];
  /** Scenes that came with an order. */
  readonly orderScenes: string[] = [];
  private current: TurnWalk | null = null;

  constructor(
    private readonly faction: FactionId, private readonly seed: number,
    private readonly look: () => StoreView, private readonly close: () => void, private readonly send: Send,
  ) {}

  private see(kind: string): void {
    this.current?.screens.push(kind);
  }

  /** Closes everything that can be closed. Stops at a question. */
  private pass(): Moment | null {
    for (let i = 0; i < 40; i++) {
      const { moment, session } = this.look();
      if (!moment) return null;
      const asks = moment.kind === 'crisis' ? session!.game.activeCrisis : moment.kind === 'nuclear' && session!.game.nuclearPrompt;
      if (asks) return moment;
      if (moment.kind !== 'crisis' && moment.kind !== 'nuclear') this.see(moment.kind === 'scene' ? `scene ${moment.scene.kind}` : moment.kind);
      this.close();
    }
    throw new Error('The queue never ends.');
  }

  /** The bot wants to give this order. Everything in its way is dealt with first. */
  order(command: GameCommand): ReturnType<Send> {
    if (command.type === 'resolve_crisis' || command.type === 'resolve_nuclear') {
      let open = this.pass();
      // The bot answers the crisis first. The screen may ask the other question first.
      if (command.type === 'resolve_crisis' && open?.kind === 'nuclear') {
        this.see('nuclear');
        this.send({ type: 'resolve_nuclear', choice: 'deescalate' });
        open = this.pass();
      }
      this.see(command.type === 'resolve_crisis' ? 'crisis' : 'nuclear');
      return this.send(command);
    }
    const open = this.pass();
    if (open) throw new Error(`${command.type} while ${open.key} is still open`);
    if (this.current) this.turns.push(this.current);
    this.current = null;
    const { session } = this.look();
    if (command.type === 'end_turn') {
      const { turn } = session!.game;
      const result = this.send(command);
      // The ending is a screen of its own.
      if (!result.session.game.outcome) this.current = { faction: this.faction, seed: this.seed, turn, screens: [] };
      return result;
    }
    const result = this.send(command);
    // What an order brings counts for itself: never more than one scene.
    const { moment } = this.look();
    if (moment?.kind === 'scene') this.orderScenes.push(moment.scene.kind);
    this.pass();
    return result;
  }
}
