import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { Group } from 'three';
import { Matrix3, Vector3 } from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { useStudioStore } from '../../store/useStudioStore';
import type { PlacedRock } from '../../types/schema';
import { RockGizmo } from './RockGizmo';
import { useRockClearance } from './RockClearance';
import { viewportSession } from '../../engine/viewportSession';
import { CoralMarkers } from './CoralMarkers';

interface RockSceneObjectProps {
  rock: PlacedRock;
  children: ReactNode;
}

export function RockSceneObject({ rock, children }: RockSceneObjectProps) {
  const group = useRef<Group>(null);
  const model = useRef<Group>(null);
  const readOnly = useStudioStore((state) => state.readOnly);
  const reviewPose = useStudioStore((state) => {
    const review = state.activeStabilityReview();
    return review?.preview ? review.result.poses[rock.instanceId] : undefined;
  });
  const showGizmo = useStudioStore((state) => state.selectedRockId === rock.instanceId && state.inspectorTab === 'rocks' &&
    !state.readOnly && state.buildCount === null && !state.physicsRunning && !state.activeStabilityReview()?.preview);
  useRockClearance(rock.instanceId, rock.visible, model);
  useLayoutEffect(() => {
    const object = model.current;
    if (!object) return;
    viewportSession.rocks.set(rock.instanceId, object);
    return () => {
      if (viewportSession.rocks.get(rock.instanceId) === object) viewportSession.rocks.delete(rock.instanceId);
    };
  }, [rock.instanceId, rock.visible]);

  if (!rock.visible) return null;

  function pick(event: ThreeEvent<MouseEvent>) {
    if (event.delta > 3) return;
    event.stopPropagation();
    const studio = useStudioStore.getState();
    const root = group.current;
    if (studio.coralMode && root) {
      const point = root.worldToLocal(event.point.clone());
      const normal = event.face
        ? event.face.normal.clone().applyNormalMatrix(new Matrix3().getNormalMatrix(event.object.matrixWorld))
        : new Vector3(0, 1, 0);
      normal.applyNormalMatrix(new Matrix3().getNormalMatrix(root.matrixWorld.clone().invert()));
      studio.addCoralPin(rock.instanceId, point.toArray(), normal.toArray());
    } else studio.selectRock(rock.instanceId);
  }

  return (
    <group
        ref={group}
        position={reviewPose?.position ?? rock.position}
        rotation={reviewPose?.rotation ?? rock.rotation}
        scale={rock.scale}
    >
      <group ref={model} onClick={readOnly ? undefined : pick}>{children}</group>
      <CoralMarkers rockId={rock.instanceId} />
      {showGizmo && !rock.locked && <RockGizmo instanceId={rock.instanceId} target={group} />}
    </group>
  );
}
