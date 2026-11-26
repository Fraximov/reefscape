import { useMemo, useState } from 'react';
import { Object3D } from 'three';
import { reefLights } from '../../data/reefLighting';
import { useStudioStore } from '../../store/useStudioStore';
import type { LightFixture, TankConfig } from '../../types/schema';
import { kelvinToColor } from '../../utils/kelvinToColor';
import type { TankSize } from './CameraController';

function ReefSpot({ fixture, size, showFixture }: { fixture: LightFixture; size: TankSize; showFixture: boolean }) {
  const [target] = useState(() => new Object3D());
  const [x, y, z] = fixture.position;
  const color = useMemo(() => kelvinToColor(fixture.kelvin), [fixture.kelvin]);
  const intensity = fixture.enabled ? fixture.intensity * y * y * 2.4 : 0;
  const extent = Math.max(size.length, size.width, size.height);
  const diameter = Math.min(.155, Math.max(.038, extent * .12));

  return (
    <>
      <primitive object={target} position={[x, 0, z]} />
      {intensity > 0 && (
        <spotLight
          target={target}
          position={[x, y, z]}
          color={color}
          intensity={intensity}
          distance={Math.max(y + extent * 1.5, .25)}
          angle={fixture.beamAngleDeg * Math.PI / 360}
          penumbra={.44}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-near={.005}
          shadow-normalBias={extent * .002}
          shadow-bias={-.00012}
          shadow-radius={2.5}
        />
      )}
      {showFixture && (
        <group position={[x, y, z]} userData={{ hideOnShareCard: true }}>
          <mesh>
            <cylinderGeometry args={[diameter * .5, diameter * .5, diameter * .13, 24]} />
            <meshStandardMaterial color="#213440" roughness={.45} metalness={.35} />
          </mesh>
          <mesh position={[0, -diameter * .072, 0]}>
            <cylinderGeometry args={[diameter * .41, diameter * .41, diameter * .035, 24]} />
            <meshBasicMaterial color={fixture.enabled ? color : '#415257'} />
          </mesh>
        </group>
      )}
    </>
  );
}

export function ReefLights({ tank, size }: { tank: TankConfig; size: TankSize }) {
  const fixtures = useStudioStore((state) => state.project.lights);
  const draft = useStudioStore((state) => state.lightPreview);
  const showFixtures = useStudioStore((state) => state.inspectorTab === 'lighting');
  const lights = useMemo(() => reefLights(tank, fixtures), [tank, fixtures]);

  return (
    <>
      <hemisphereLight color="#e5f5ff" groundColor="#a69884" intensity={.95} />
      <directionalLight position={[3, 2, -3]} color="#a3cbd5" intensity={.3} />
      {lights.map((light) => <ReefSpot key={light.id} fixture={draft?.id === light.id ? draft : light} size={size} showFixture={showFixtures} />)}
    </>
  );
}
