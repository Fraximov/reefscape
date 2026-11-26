import { Box3, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { PlacedRock, RockAsset, TankConfig } from '../types/schema';
import { mmToMeters, nominalVolumeLiters } from '../utils/units';
import { overflowLayout } from './tankGeometry';

export const gearRecommendations = {
  rock: { label: 'Dry reef rock', url: '' },
  gel: { label: 'Reef-safe cyanoacrylate gel', url: '' },
  mortar: { label: 'Reef mortar', url: '' },
  scraper: { label: 'Magnetic algae scraper', url: '' },
};

export const gearLinkDisclosure = 'Some outbound gear links may be affiliate links that help keep this tool free and open source.';

export function estimateBuild(
  tank: TankConfig,
  rocks: PlacedRock[],
  dimensionsFor: (id: string) => RockAsset['dimensionsMm'] | undefined,
  flagged: string[],
) {
  const waterDepth = Math.max(0, tank.innerDimensionsMm.height - tank.waterlineOffsetMm - tank.sandDepthMm);
  const overflow = overflowLayout(tank);
  const overflowDepth = overflow ? Math.min(mmToMeters(waterDepth), Math.max(0, overflow.height - mmToMeters(tank.sandDepthMm))) : 0;
  const liters = Math.max(0, nominalVolumeLiters({ ...tank.innerDimensionsMm, height: waterDepth })
    - (overflow ? overflow.length * overflow.depth * overflowDepth * 1000 : 0));
  const gallons = liters / 3.785411784;
  const visibleRocks = rocks.filter((rock) => rock.visible);
  const rockBounds = visibleRocks.flatMap((rock) => {
    const dimension = dimensionsFor(rock.assetId);
    if (!dimension) return [];
    const width = mmToMeters(dimension.x);
    const depth = mmToMeters(dimension.z);
    const bounds = new Box3(new Vector3(-width / 2, 0, -depth / 2),
      new Vector3(width / 2, mmToMeters(dimension.y), depth / 2));
    const rotation = new Quaternion().setFromEuler(new Euler(...rock.rotation));
    const transform = new Matrix4().compose(new Vector3(...rock.position), rotation, new Vector3().setScalar(rock.scale));
    return [{ id: rock.instanceId, bounds: bounds.applyMatrix4(transform) }];
  });
  const flaggedIds = new Set(flagged);
  const bondPoints = rockBounds.filter(({ id, bounds }) => flaggedIds.has(id) || (
    bounds.min.y > mmToMeters(tank.sandDepthMm + 8) &&
    rockBounds.some(({ id: otherId, bounds: other }) => otherId !== id &&
      other.min.y < bounds.min.y && Math.abs(bounds.min.y - other.max.y) <= .035 &&
      Math.min(bounds.max.x, other.max.x) - Math.max(bounds.min.x, other.min.x) > 0 &&
      Math.min(bounds.max.z, other.max.z) - Math.max(bounds.min.z, other.min.z) > 0
    )
  )).length;
  return {
    liters,
    gallons,
    rockPounds: [gallons * .7, gallons * 1.1] as const,
    bondPoints,
    placedCount: visibleRocks.length,
    glassMm: tank.glassThicknessMm,
  };
}
