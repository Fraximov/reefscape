import type { StudioLayout } from '../storage/repository';
import type { PlacedRock, ReefProject, TankConfig } from '../types/schema';
import { mmToMeters } from '../utils/units';
import { defaultOverlays } from './reefLighting';
import { starterRocks } from './starterRocks';
import type { StarterRockId } from './starterRocks';

const composition: [StarterRockId, x: number, z: number, yaw: number][] = [
  ['base-boulder', -221, 73, -.07],
  ['pillar-spire', -241, -105, 0],
  ['reef-arch', 174, 50, -.14],
];

export function demoRocks(tank: TankConfig): PlacedRock[] {
  return composition.map(([assetId, x, z, yaw], index) => ({
    instanceId: `demo-${index + 1}`,
    assetId,
    name: starterRocks[assetId].name,
    position: [mmToMeters(x), mmToMeters(tank.sandDepthMm), mmToMeters(z)],
    rotation: [0, yaw, 0],
    scale: 1,
    visible: true,
    locked: false,
    buildStep: index + 1,
  }));
}

export function firstDemoLayout(project: ReefProject): StudioLayout {
  return {
    project: { ...project, placedRocks: demoRocks(project.tank) },
    view: 'isometric',
    wet: true,
    projection: 'perspective',
    overlays: defaultOverlays,
  };
}
