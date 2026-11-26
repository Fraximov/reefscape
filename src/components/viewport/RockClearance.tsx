import { useFrame } from '@react-three/fiber';
import { createContext, useContext, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { Color, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import type { Group, Material, Matrix4 } from 'three';
import { analyzeClearance } from '../../engine/clearanceAnalyzer';
import type { clearanceZones } from '../../engine/clearanceAnalyzer';
import { useStudioStore } from '../../store/useStudioStore';

type Zones = ReturnType<typeof clearanceZones>;
export const ClearanceContext = createContext<Zones | null>(null);
const warningColor = new Color('#ff4f48');

export function clearanceMaterial(source: Material) {
  const material = source.clone();
  if (material instanceof MeshStandardMaterial) {
    material.emissive.lerp(warningColor, .86);
    material.emissiveIntensity = Math.max(material.emissiveIntensity, .45);
  } else if (material instanceof MeshBasicMaterial) {
    material.color.lerp(warningColor, .4);
  }
  return material;
}

export function useRockClearance(id: string, visible: boolean, body: RefObject<Group | null>) {
  const zones = useContext(ClearanceContext);
  const last = useRef<{ zones: Zones; transform: Matrix4 } | null>(null);

  useEffect(() => () => {
    last.current = null;
    useStudioStore.getState().reportClearance(id, []);
  }, [id, visible]);

  useFrame(() => {
    const root = body.current;
    if (!visible || !zones || !root) return;
    root.updateWorldMatrix(true, false);
    if (last.current?.zones === zones && last.current.transform.equals(root.matrixWorld)) return;
    last.current = { zones, transform: root.matrixWorld.clone() };
    const issues = analyzeClearance(root, zones);
    useStudioStore.getState().reportClearance(id, issues);
  });
}
