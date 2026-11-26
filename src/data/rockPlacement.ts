import type { PlacedRock, RockAsset, TankConfig } from '../types/schema';
import { mmToMeters } from '../utils/units';
import { overflowLayout } from './tankGeometry';

const gap = 0.012;

export function findRockPosition(
  dimensions: RockAsset['dimensionsMm'],
  tank: TankConfig,
  rocks: PlacedRock[],
  dimensionsFor: (id: string) => RockAsset['dimensionsMm'] | undefined,
  source?: PlacedRock,
): PlacedRock['position'] {
  const { innerDimensionsMm } = tank;
  const length = mmToMeters(innerDimensionsMm.length);
  const depth = mmToMeters(innerDimensionsMm.width);
  const floor = mmToMeters(tank.sandDepthMm);
  const scale = source?.scale ?? 1;
  const halfX = mmToMeters(dimensions.x) * scale / 2;
  const halfZ = mmToMeters(dimensions.z) * scale / 2;
  const limitX = Math.max(0, length / 2 - halfX - gap);
  const limitZ = Math.max(0, depth / 2 - halfZ - gap);
  const anchorX = source ? source.position[0] + 0.055 : 0;
  const anchorZ = source ? source.position[2] + 0.035 : 0;
  const preferredY = Math.max(floor, source?.position[1] ?? floor);

  const obstacles = rocks.flatMap((rock) => {
    const size = dimensionsFor(rock.assetId);
    if (!rock.visible || !size) return [];
    const { x, y, z } = size;
    const [cx, base, cz] = rock.position;
    const cosine = Math.abs(Math.cos(rock.rotation[1]));
    const sine = Math.abs(Math.sin(rock.rotation[1]));
    return [{
      x: cx,
      z: cz,
      base,
      top: base + mmToMeters(y) * rock.scale,
      halfX: mmToMeters(x * cosine + z * sine) * rock.scale / 2,
      halfZ: mmToMeters(x * sine + z * cosine) * rock.scale / 2,
    }];
  });

  const overflow = overflowLayout(tank);
  if (overflow) {
    obstacles.push({
      x: overflow.x,
      z: overflow.z,
      base: 0,
      top: overflow.height,
      halfX: overflow.length / 2,
      halfZ: overflow.depth / 2,
    });
  }

  let best: PlacedRock['position'] = [0, preferredY, 0];
  let bestScore = Infinity;
  const rockHeight = mmToMeters(dimensions.y) * scale;
  const ceiling = mmToMeters(innerDimensionsMm.height);
  for (let iz = 0; iz <= 12; iz++) {
    for (let ix = 0; ix <= 18; ix++) {
      const x = limitX * (ix / 9 - 1);
      const z = limitZ * (iz / 6 - 1);
      let y = preferredY;
      for (const obstacle of obstacles) {
        if (obstacle.base >= preferredY + rockHeight ||
            Math.abs(x - obstacle.x) >= halfX + obstacle.halfX + gap ||
            Math.abs(z - obstacle.z) >= halfZ + obstacle.halfZ + gap) continue;
        y = Math.max(y, obstacle.top + gap);
      }
      const heightPenalty = y + rockHeight > ceiling ? 50 : 0;
      const score = (x - anchorX) ** 2 + (z - anchorZ) ** 2 + (y - preferredY) * 3 + heightPenalty;
      if (score < bestScore) {
        bestScore = score;
        best = [x, Math.min(y, Math.max(preferredY, ceiling - rockHeight)), z];
      }
    }
  }

  return best;
}
