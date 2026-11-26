import { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { MathUtils, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { useStudioStore } from '../../store/useStudioStore';
import type { CameraView } from '../../store/useStudioStore';

export interface TankSize {
  length: number;
  width: number;
  height: number;
  glass: number;
}

export const directions: Record<CameraView, [number, number, number]> = {
  front: [0, 0, 1],
  top: [0, 1, 0.00001],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  isometric: [1.04, 0.82, 1.42],
};

export const fieldOfView = 37;
const halfFovTangent = Math.tan(MathUtils.degToRad(fieldOfView / 2));

export function getFraming({ length, width, height, glass }: TankSize, direction: Vector3, aspect: number) {
  const horizontal = new Vector3(0, 1, 0).cross(direction).normalize();
  const vertical = direction.clone().cross(horizontal);
  const padding = 1.4;
  let distance = 0;
  let halfHeight = 0;

  for (const x of [-length / 2 - glass, length / 2 + glass]) {
    for (const y of [-height / 2 - glass, height / 2]) {
      for (const z of [-width / 2 - glass, width / 2 + glass]) {
        const corner = new Vector3(x, y, z);
        const extent = Math.max(Math.abs(corner.dot(vertical)), Math.abs(corner.dot(horizontal)) / aspect);
        halfHeight = Math.max(halfHeight, extent * padding);
        distance = Math.max(distance, extent * padding / halfFovTangent + corner.dot(direction));
      }
    }
  }

  return { distance, halfHeight };
}

export function CameraController({ tankSize }: { tankSize: TankSize }) {
  const request = useStudioStore((state) => state.viewRequest);
  const projection = useStudioStore((state) => state.projection);
  const { width, height } = useThree((state) => state.size);
  const set = useThree((state) => state.set);
  const invalidate = useThree((state) => state.invalidate);

  const [perspective] = useState(() => new PerspectiveCamera(fieldOfView, 1, 0.005, 100));
  const [orthographic] = useState(() => new OrthographicCamera(-1, 1, 1, -1, 0.005, 100));
  const camera = projection === 'perspective' ? perspective : orthographic;
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const previous = useRef<{
    request: typeof request;
    tankSize: TankSize;
    width: number;
    height: number;
    camera: typeof camera;
    target: Vector3;
  } | null>(null);

  useLayoutEffect(() => useStudioStore.subscribe((state, previous) => {
    const controls = controlsRef.current;
    if (controls && state.isTransforming !== previous.isTransforming) {
      controls.enabled = !state.isTransforming;
    }
  }), []);

  useLayoutEffect(() => {
    const controls = controlsRef.current;
    if (!controls || width <= 0 || height <= 0) return;

    const last = previous.current;
    const aspect = width / height;
    const switchedView = !last || last.request !== request;
    const resizedTank = !last || last.tankSize !== tankSize;
    const resizedViewport = !last || last.width !== width || last.height !== height;
    const activeTarget = last?.camera === camera ? controls.target : last?.target;
    const direction = last && activeTarget && !switchedView
      ? last.camera.position.clone().sub(activeTarget).normalize()
      : new Vector3(...directions[request.view]).normalize();
    const target = switchedView || resizedTank || !activeTarget
      ? new Vector3(0, tankSize.height / 2, 0)
      : activeTarget.clone();
    const { distance, halfHeight } = getFraming(tankSize, direction, aspect);

    const size = Math.max(tankSize.length, tankSize.width, tankSize.height);
    const refit = switchedView || resizedTank || resizedViewport;
    const previousDistance = last && activeTarget ? last.camera.position.distanceTo(activeTarget) : distance;
    const previousHalfHeight = last?.camera instanceof OrthographicCamera
      ? last.camera.top / last.camera.zoom
      : previousDistance * halfFovTangent;

    perspective.aspect = aspect;
    perspective.updateProjectionMatrix();
    orthographic.left = -halfHeight * aspect;
    orthographic.right = halfHeight * aspect;
    orthographic.top = halfHeight;
    orthographic.bottom = -halfHeight;
    orthographic.zoom = refit ? 1 : halfHeight / previousHalfHeight;
    orthographic.updateProjectionMatrix();

    controls.minDistance = size * 0.12;
    controls.maxDistance = Math.max(size * 12, distance * 2);
    controls.minZoom = 0.08;
    controls.maxZoom = 16;
    if (switchedView) {
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = true;
    }
    controls.target.copy(target);

    if (refit || last?.camera !== camera) {
      const cameraDistance = refit || camera instanceof OrthographicCamera
        ? distance
        : previousHalfHeight / halfFovTangent;

      camera.position.copy(target).addScaledVector(direction, cameraDistance);
    }

    controls.update();
    set({ camera });
    previous.current = { request, tankSize, width, height, camera, target: controls.target };
    invalidate();
  }, [camera, height, invalidate, orthographic, perspective, request, set, tankSize, width]);

  return <OrbitControls ref={controlsRef} camera={camera} enableDamping dampingFactor={0.12} />;
}
