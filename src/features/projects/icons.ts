import type { GrandProjectId } from '../../game/grandProjects';
import type { IconName } from '../../ui/Icon';

const ICONS: Record<GrandProjectId, IconName> = {
  polar_cable: 'cable', floating_port: 'anchor', icebreaker_flagship: 'icebreaker', research_city: 'city',
  sensor_net: 'sonar', seed_archive: 'seed', rescue_command: 'rescue',
};

export const iconOf = (id: string): IconName => ICONS[id as GrandProjectId] ?? 'project';
