import type { FactionId, GameState } from '../../types/game';
import { emit } from '../events';
import { nextId } from '../rng';
import { MAJOR_FACTIONS, realmUpkeep } from '../rules';
import { adjust, isHostile, relationOf, shortName, TENSION_ORDER } from './effects';

/** Money spent now that comes back over several turns. Lives in GameState so saves keep it. */
export interface Project {
  id: string;
  kind: 'venture' | 'port' | 'icebreaker';
  name: string;
  owner: FactionId;
  /** The faction whose zone a joint venture sits in. */
  partner?: FactionId;
  zoneId?: string;
  turnsLeft: number;
  startedOnTurn: number;
}

declare module '../../types/game' {
  interface GameState {
    projects?: Project[];
  }
}

/** A venture earns its price back after five good turns and stops when relations sour. */
export const VENTURE = {
  perTurn: 9, partnerPerTurn: 3, turns: 8, tension: -8,
  /** Every venture still running makes the next one this much dearer: good partners get rare. The fourth costs more than it pays. */
  dearer: 15,
} as const;
export const PORT = { perTurn: 6, turns: 8, limit: 2 } as const;
export const ICEBREAKER = { turns: 2, capacity: 3 } as const;

export const projectsOf = (state: GameState, faction: FactionId): Project[] =>
  (state.projects ?? []).filter(p => p.owner === faction);

export const ventureIn = (state: GameState, faction: FactionId, zoneId: string): Project | undefined =>
  projectsOf(state, faction).find(p => p.kind === 'venture' && p.zoneId === zoneId);

/** Economy a new venture costs this power now. `base` is the price of the first. */
export const venturePrice = (state: GameState, faction: FactionId, base: number): number =>
  base + projectsOf(state, faction).filter(p => p.kind === 'venture').length * VENTURE.dearer;

export const addProject = (state: GameState, project: Omit<Project, 'id' | 'startedOnTurn'>): void => {
  (state.projects ??= []).push({ ...project, id: nextId(state, 'project'), startedOnTurn: state.turn });
};

/** Why a venture pays nothing this turn, or null when it pays. */
export const venturePause = (state: GameState, project: Project): string | null =>
  project.kind === 'venture' && project.partner && isHostile(relationOf(state, project.owner, project.partner))
    ? `Frozen while relations with ${shortName(state, project.partner)} are hostile`
    : null;

const hasCollapsed = (state: GameState, project: Project): boolean => {
  if (project.kind !== 'venture' || !project.partner || !project.zoneId) return false;
  if (state.zones[project.zoneId]?.controller !== project.partner) return true;
  const relation = relationOf(state, project.owner, project.partner);
  return !!relation && TENSION_ORDER.indexOf(relation.tensionLevel) >= 3;
};

/** Pays out, freezes, delivers and closes projects, and takes what a large realm costs to run. Runs once per turn from applyEconomicEffects. */
export const tickProjects = (state: GameState): void => {
  const running: Project[] = [];
  for (const project of state.projects ?? []) {
    const visible = project.owner === state.playerFaction || project.partner === state.playerFaction;

    if (hasCollapsed(state, project)) {
      if (visible)
        emit(state, {
          kind: 'deal', actor: project.partner!, target: project.owner, zoneId: project.zoneId, importance: 2,
          title: `${project.name} collapses`,
          text: `The venture is lost with ${project.turnsLeft} turns of payments still to come.`,
          data: { dealId: project.id, dealName: project.name, status: 'cancelled' },
        });
      continue;
    }

    // A frozen venture still runs down its term: souring relations cost real money.
    if (!venturePause(state, project)) {
      if (project.kind === 'venture') {
        adjust(state, project.owner, { economicOutput: VENTURE.perTurn });
        adjust(state, project.partner!, { economicOutput: VENTURE.partnerPerTurn });
      } else if (project.kind === 'port') {
        adjust(state, project.owner, { economicOutput: PORT.perTurn });
      }
    }

    project.turnsLeft--;
    if (project.turnsLeft > 0) {
      running.push(project);
      continue;
    }
    if (project.kind === 'icebreaker') adjust(state, project.owner, { icebreakerCapacity: ICEBREAKER.capacity });
    if (visible)
      emit(state, {
        kind: 'deal', actor: project.owner, target: project.partner, zoneId: project.zoneId, importance: 2,
        title: project.kind === 'icebreaker' ? 'New icebreakers launched' : `${project.name} completed`,
        text: project.kind === 'icebreaker'
          ? `+${ICEBREAKER.capacity} icebreakers. More ships raise extraction and toll income, and open frozen zones. The ice has been given notice.`
          : 'The last payment has arrived.',
        data: { dealId: project.id, dealName: project.name, status: 'expired' },
      });
  }
  state.projects = running;
  MAJOR_FACTIONS.forEach(f => adjust(state, f, { economicOutput: -realmUpkeep(state, f) }));
};
