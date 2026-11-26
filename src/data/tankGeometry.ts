import type { TankConfig } from '../types/schema';
import { mmToMeters } from '../utils/units';

export function waterlineHeight(tank: TankConfig) {
  return mmToMeters(tank.innerDimensionsMm.height - tank.waterlineOffsetMm);
}

export function coralGrowthHeight(tank: TankConfig) {
  const sand = mmToMeters(tank.sandDepthMm);
  return sand + (waterlineHeight(tank) - sand) * 2 / 3;
}

export function overflowLayout(tank: TankConfig) {
  const { overflowBox, innerDimensionsMm } = tank;
  if (!overflowBox.enabled) return null;

  const tankLength = mmToMeters(innerDimensionsMm.length);
  const tankDepth = mmToMeters(innerDimensionsMm.width);
  const tankHeight = mmToMeters(innerDimensionsMm.height);
  const length = Math.min(mmToMeters(overflowBox.lengthMm), tankLength * .8);
  const depth = Math.min(mmToMeters(overflowBox.depthMm), tankDepth * .8);
  const height = tankHeight - Math.min(.01, tankHeight / 10);
  const side = overflowBox.placement === 'back-left' ? -1 : 1;
  const x = overflowBox.placement === 'back-center' ? 0 : side * (tankLength - length) / 2;
  return { length, depth, height, x, z: (depth - tankDepth) / 2 };
}
