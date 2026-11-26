import type { RockAsset } from '../types/schema';

export type StarterRockId = NonNullable<RockAsset['proceduralPreset']>;

interface StarterRock {
  id: StarterRockId;
  name: string;
  dimensionsMm: RockAsset['dimensionsMm'];
}

export const starterRocks = {
  'base-boulder': { id: 'base-boulder', name: 'Base Boulder', dimensionsMm: { x: 240, y: 160, z: 180 } },
  'flat-shelf': { id: 'flat-shelf', name: 'Flat Shelf', dimensionsMm: { x: 300, y: 85, z: 210 } },
  'reef-arch': { id: 'reef-arch', name: 'Reef Arch', dimensionsMm: { x: 320, y: 190, z: 170 } },
  'branch-tonga': { id: 'branch-tonga', name: 'Tonga Branch', dimensionsMm: { x: 280, y: 140, z: 190 } },
  'pillar-spire': { id: 'pillar-spire', name: 'Pillar Spire', dimensionsMm: { x: 150, y: 290, z: 150 } },
  'cave-ledge': { id: 'cave-ledge', name: 'Cave Ledge', dimensionsMm: { x: 260, y: 150, z: 200 } },
} as const satisfies Record<StarterRockId, StarterRock>;

export function getStarterRock(id: string): StarterRock | undefined {
  return Object.hasOwn(starterRocks, id) ? starterRocks[id as StarterRockId] : undefined;
}
