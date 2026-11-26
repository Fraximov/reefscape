import { Line } from '@react-three/drei';
import { useMemo } from 'react';
import { DoubleSide } from 'three';
import { coralGrowthHeight, overflowLayout } from '../../data/tankGeometry';
import { useStudioStore } from '../../store/useStudioStore';
import type { TankConfig } from '../../types/schema';
import { mmToMeters } from '../../utils/units';
import type { TankSize } from './CameraController';

type Point = [number, number, number];
const noRaycast = () => undefined;

function rectangle(x: number, y: number, z: number): Point[] {
  return [[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z], [-x, y, -z]];
}

function overflowPerimeter(tank: TankConfig, size: TankSize, margin: number, y: number) {
  const box = overflowLayout(tank);
  if (!box) return null;
  const points: Point[] = [];
  const corners = [
    [box.x + box.length / 2, box.z + box.depth / 2],
    [box.x - box.length / 2, box.z + box.depth / 2],
    [box.x - box.length / 2, box.z - box.depth / 2],
    [box.x + box.length / 2, box.z - box.depth / 2],
  ];
  corners.forEach(([x, z], corner) => {
    for (let step = 0; step <= 6; step++) {
      const angle = (corner + step / 6) * Math.PI / 2;
      const px = Math.max(-size.length / 2, Math.min(size.length / 2, x + margin * Math.cos(angle)));
      const pz = Math.max(-size.width / 2, Math.min(size.width / 2, z + margin * Math.sin(angle)));
      points.push([px, y, pz]);
    }
  });
  points.push(points[0]);
  return points;
}

export function ReefOverlays({ tank, size }: { tank: TankConfig; size: TankSize }) {
  const options = useStudioStore((state) => state.overlays);
  const { length, width, height } = size;
  const margin = mmToMeters(tank.clearanceMarginMm);
  const floor = mmToMeters(tank.sandDepthMm);
  const y = floor + Math.min(.009, height * .03);
  const growth = coralGrowthHeight(tank);
  const halfX = length / 2;
  const halfZ = width / 2;

  const footprint = useMemo(() => {
    const insetX = halfX - margin;
    const insetZ = halfZ - margin;
    return insetX > 0 && insetZ > 0 ? rectangle(insetX, y, insetZ) : null;
  }, [halfX, halfZ, margin, y]);
  const obstruction = useMemo(() => overflowPerimeter(tank, size, margin, y), [tank, size, margin, y]);
  const growthOutline = useMemo(() => rectangle(halfX, growth, halfZ), [halfX, halfZ, growth]);
  const thirds = useMemo<Point[]>(() => {
    const z = halfZ + .001;
    return [
      [-halfX / 3, 0, z], [-halfX / 3, height, z],
      [halfX / 3, 0, z], [halfX / 3, height, z],
      [-halfX, height / 3, z], [halfX, height / 3, z],
      [-halfX, height * 2 / 3, z], [halfX, height * 2 / 3, z],
    ];
  }, [halfX, halfZ, height]);
  const dash = Math.min(.026, Math.max(.008, length * .027));

  return (
    <>
      {options.clearance && margin > 0 && footprint && (
        <Line points={footprint} color="#88ead8" lineWidth={1.45} opacity={.56} transparent dashed dashSize={dash} gapSize={dash * .66} depthWrite={false} raycast={noRaycast} />
      )}
      {options.clearance && margin > 0 && obstruction && (
        <Line points={obstruction} color="#edbe82" lineWidth={1.5} opacity={.67} transparent dashed dashSize={dash} gapSize={dash * .66} depthWrite={false} raycast={noRaycast} />
      )}
      {options.growth && (
        <>
          <mesh position={[0, growth, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
            <planeGeometry args={[length, width]} />
            <meshBasicMaterial color="#8beec3" side={DoubleSide} transparent opacity={.12} depthWrite={false} />
          </mesh>
          <Line points={growthOutline} color="#a8f5ce" lineWidth={1.4} opacity={.62} transparent depthWrite={false} raycast={noRaycast} />
        </>
      )}
      {options.thirds && (
        <Line points={thirds} segments color="#b9d6ec" lineWidth={1.3} opacity={.52} transparent depthWrite={false} raycast={noRaycast} />
      )}
    </>
  );
}
