import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import type { BufferGeometry } from 'three';
import { getStarterRock, starterRocks } from '../../data/starterRocks';
import type { StarterRockId } from '../../data/starterRocks';
import { createStarterRockGeometry, createStarterRockMaterial } from '../../engine/proceduralRocks';
import { clearanceZones } from '../../engine/clearanceAnalyzer';
import { visibleBuildOrder } from '../../data/buildOrder';
import { renderRockThumbnails } from '../../engine/rockThumbnails';
import { useStudioStore } from '../../store/useStudioStore';
import { RockSceneObject } from './RockSceneObject';
import { ImportedRockInstances } from './ImportedRockInstances';
import { ClearanceContext, clearanceMaterial } from './RockClearance';

export function RockScene() {
  const rocks = useStudioStore((state) => state.project.placedRocks);
  const step = useStudioStore((state) => state.buildCount);
  const shown = useMemo(() => step === null ? rocks : visibleBuildOrder(rocks).slice(0, step), [rocks, step]);
  const assets = useStudioStore((state) => state.importedRocks);
  const tank = useStudioStore((state) => state.project.tank);
  const clearance = useStudioStore((state) => !state.readOnly && state.overlays.clearance);
  const zones = useMemo(() => clearance ? clearanceZones(tank) : null, [clearance, tank]);
  const renderer = useThree((state) => state.gl);
  const [{ geometries, material, selected, warning }] = useState(() => {
    const material = createStarterRockMaterial();
    const selected = material.clone();
    selected.emissive.set('#50b7a0');
    selected.emissiveIntensity = .17;

    const geometries = new Map<StarterRockId, BufferGeometry>();
    for (const starter of Object.values(starterRocks)) {
      geometries.set(starter.id, createStarterRockGeometry(starter.id, material));
    }
    return { geometries, material, selected, warning: clearanceMaterial(material) };
  });

  useEffect(() => {
    const studio = useStudioStore.getState();
    if (Object.keys(studio.rockThumbnails).length === 0) {
      studio.setRockThumbnails(renderRockThumbnails(renderer, geometries, material));
    }
    return () => {
      for (const geometry of geometries.values()) geometry.dispose();
      material.dispose();
      selected.dispose();
      warning.dispose();
    };
  }, [geometries, material, renderer, selected, warning]);

  return (
    <ClearanceContext.Provider value={zones}>
      {shown.map((rock) => {
        const asset = getStarterRock(rock.assetId);
        const geometry = asset && geometries.get(asset.id);
        if (!geometry) return null;
        return (
          <RockSceneObject key={rock.instanceId} rock={rock}>
            <StarterSurface id={rock.instanceId} geometry={geometry} material={material} selected={selected} warning={warning} />
          </RockSceneObject>
        );
      })}
      {assets.map((asset) => {
        const instances = shown.filter((rock) => rock.assetId === asset.id && rock.visible);
        return asset.blobKey && instances.length > 0
          ? <ImportedRockInstances key={asset.blobKey} blobKey={asset.blobKey} rocks={instances} />
          : null;
      })}
    </ClearanceContext.Provider>
  );
}

function StarterSurface({ id, geometry, material, selected, warning }: {
  id: string;
  geometry: BufferGeometry;
  material: ReturnType<typeof createStarterRockMaterial>;
  selected: ReturnType<typeof createStarterRockMaterial>;
  warning: ReturnType<typeof clearanceMaterial>;
}) {
  const isSelected = useStudioStore((state) => state.selectedRockId === id);
  const flagged = useStudioStore((state) => Boolean(state.clearanceIssues[id]?.length));
  return <mesh geometry={geometry} material={flagged ? warning : isSelected ? selected : material} userData={{ shareCardMaterial: material }} dispose={null} castShadow receiveShadow />;
}
