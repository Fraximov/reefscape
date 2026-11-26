import { Grid } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import { PCFShadowMap } from 'three';
import { useStudioStore } from '../../store/useStudioStore';
import { mmToMeters } from '../../utils/units';
import { CameraController } from './CameraController';
import { RockScene } from './RockScene';
import { ReefLights } from './ReefLights';
import { ReefOverlays } from './ReefOverlays';
import { TankAssembly } from './TankAssembly';
import { viewportSession } from '../../engine/viewportSession';

function CaptureScene() {
  const { gl, scene } = useThree();
  useLayoutEffect(() => {
    viewportSession.renderer = gl;
    viewportSession.scene = scene;
    return () => {
      if (viewportSession.renderer === gl) {
        viewportSession.renderer = null;
        viewportSession.scene = null;
      }
    };
  }, [gl, scene]);
  return null;
}

export default function TankCanvas() {
  const tank = useStudioStore((state) => state.project.tank);
  const wet = useStudioStore((state) => state.wet);
  const { innerDimensionsMm: { length, width, height }, glassThicknessMm } = tank;
  const size = useMemo(() => ({
    length: mmToMeters(length),
    width: mmToMeters(width),
    height: mmToMeters(height),
    glass: mmToMeters(glassThicknessMm),
  }), [length, width, height, glassThicknessMm]);
  const gridScale = Math.max(size.length, size.width, size.height);
  const gridCell = gridScale > 2 ? 0.25 : gridScale < 0.25 ? 0.025 : 0.1;

  return (
    <Canvas
      className="tank-canvas"
      dpr={[1, 1.75]}
      frameloop="demand"
      shadows={{ type: PCFShadowMap }}
      gl={{ alpha: true, antialias: true }}
      onPointerMissed={(event) => {
        if (event.button === 0 && !useStudioStore.getState().readOnly && useStudioStore.getState().selectedRockId) {
          useStudioStore.getState().selectRock(null);
        }
      }}
      fallback={<div className="viewport-message" role="status">
        <strong>The 3D preview needs WebGL.</strong>
        <p>Try opening ReefScape in a browser with graphics acceleration enabled.</p>
      </div>}
    >
      <ReefLights tank={tank} size={size} />
      <Grid
        userData={{ hideOnShareCard: true }}
        position={[0, -size.glass - 0.002, 0]}
        args={[gridScale * 5, gridScale * 5]}
        cellSize={gridCell}
        cellThickness={0.55}
        cellColor="#35494e"
        sectionSize={gridCell * 5}
        sectionThickness={0.85}
        sectionColor="#3e5a60"
        fadeDistance={gridScale * 3.6}
        fadeStrength={1.6}
      />
      <TankAssembly tank={tank} size={size} wet={wet} />
      <group userData={{ hideOnShareCard: true }}><ReefOverlays tank={tank} size={size} /></group>
      <RockScene />
      <CameraController tankSize={size} />
      <CaptureScene />
    </Canvas>
  );
}
