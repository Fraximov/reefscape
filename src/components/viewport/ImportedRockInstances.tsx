import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Mesh } from 'three';
import type { Material, Object3D } from 'three';
import { disposeModel } from '../../engine/modelResources';
import { rockLibraryRepository } from '../../storage/indexedDbRepository';
import { useStudioStore } from '../../store/useStudioStore';
import type { PlacedRock } from '../../types/schema';
import { RockSceneObject } from './RockSceneObject';
import { clearanceMaterial } from './RockClearance';

function ImportedRock({ rock, model }: { rock: PlacedRock; model: Object3D }) {
  const instance = useMemo(() => model.clone(true), [model]);
  const flagged = useStudioStore((state) => Boolean(state.clearanceIssues[rock.instanceId]?.length));
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    if (!flagged) return;
    const originals = new Map<Mesh, Material | Material[]>();
    const tints = new Map<Material, Material>();
    function tint(material: Material) {
      let result = tints.get(material);
      if (!result) {
        result = clearanceMaterial(material);
        tints.set(material, result);
      }
      return result;
    }
    instance.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      originals.set(node, node.material);
      node.userData.shareCardMaterial = node.material;
      node.material = Array.isArray(node.material) ? node.material.map(tint) : tint(node.material);
    });
    invalidate();
    return () => {
      for (const [mesh, material] of originals) {
        mesh.material = material;
        delete mesh.userData.shareCardMaterial;
      }
      for (const material of tints.values()) material.dispose();
      invalidate();
    };
  }, [flagged, instance, invalidate]);
  return <RockSceneObject rock={rock}><primitive object={instance} dispose={null} /></RockSceneObject>;
}

export function ImportedRockInstances({
  blobKey,
  rocks,
}: {
  blobKey: string;
  rocks: PlacedRock[];
}) {
  const [model, setModel] = useState<Object3D | null>(null);

  useEffect(() => {
    let mounted = true;
    let loaded: Object3D | undefined;
    void (async () => {
      const blob = useStudioStore.getState().shareModels[blobKey] ?? await rockLibraryRepository.loadModel(blobKey);
      if (!blob) throw new Error('A placed scan is missing from this browser’s storage.');
      const { openSavedScan } = await import('../../engine/meshNormalizer');
      const root = await openSavedScan(blob);
      if (!mounted) {
        disposeModel(root);
        return;
      }
      root.traverse((node) => {
        if (node instanceof Mesh) node.castShadow = node.receiveShadow = true;
      });
      loaded = root;
      setModel(root);
      useStudioStore.getState().reportModelError(blobKey, null);
    })().catch((error: unknown) => {
      if (mounted) useStudioStore.getState().reportModelError(blobKey, error instanceof Error ? error.message : 'A placed scan could not be opened.');
    });

    return () => {
      mounted = false;
      if (loaded) disposeModel(loaded);
      useStudioStore.getState().reportModelError(blobKey, null);
    };
  }, [blobKey]);

  return model ? rocks.map((rock) => <ImportedRock key={rock.instanceId} rock={rock} model={model} />) : null;
}
