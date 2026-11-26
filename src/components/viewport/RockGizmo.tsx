import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { Group } from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { useStudioStore } from '../../store/useStudioStore';

export function RockGizmo({ instanceId, target }: { instanceId: string; target: RefObject<Group | null> }) {
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const mode = useStudioStore((state) => state.transformMode);
  const active = useRef<TransformControls | null>(null);

  useEffect(() => {
    const rock = target.current;
    if (!rock) return;
    const gizmo = new TransformControls(camera, canvas);
    gizmo.setMode(useStudioStore.getState().transformMode);
    gizmo.setSize(.72);
    gizmo.attach(rock);
    const helper = gizmo.getHelper();
    helper.userData.hideOnShareCard = true;
    scene.add(helper);
    active.current = gizmo;

    let consumeClick = false;
    function startDrag() {
      consumeClick = true;
      useStudioStore.getState().setTransforming(true);
    }
    function endDrag() {
      if (!rock) return;
      const studio = useStudioStore.getState();
      studio.setRockPose(instanceId, {
        position: [rock.position.x, rock.position.y, rock.position.z],
        rotation: [rock.rotation.x, rock.rotation.y, rock.rotation.z],
      });
      studio.setTransforming(false);
    }
    function resetClick() { consumeClick = false; }
    function skipClick(event: MouseEvent) {
      if (consumeClick) event.stopPropagation();
      consumeClick = false;
    }
    function cancelDrag() {
      if (!gizmo.dragging) return;
      gizmo.reset();
      gizmo.pointerUp(null);
      gizmo.disconnect();
      gizmo.connect(canvas);
    }
    const redraw = () => invalidate();
    gizmo.addEventListener('change', redraw);
    gizmo.addEventListener('mouseDown', startDrag);
    gizmo.addEventListener('mouseUp', endDrag);
    canvas.addEventListener('pointerdown', resetClick, true);
    canvas.addEventListener('click', skipClick, true);
    canvas.addEventListener('pointercancel', cancelDrag);
    canvas.addEventListener('lostpointercapture', cancelDrag);
    invalidate();

    return () => {
      if (gizmo.dragging) {
        gizmo.reset();
        useStudioStore.getState().setTransforming(false);
      }
      canvas.removeEventListener('pointerdown', resetClick, true);
      canvas.removeEventListener('click', skipClick, true);
      canvas.removeEventListener('pointercancel', cancelDrag);
      canvas.removeEventListener('lostpointercapture', cancelDrag);
      gizmo.removeEventListener('change', redraw);
      gizmo.removeEventListener('mouseDown', startDrag);
      gizmo.removeEventListener('mouseUp', endDrag);
      scene.remove(helper);
      gizmo.detach();
      gizmo.dispose();
      active.current = null;
      invalidate();
    };
  }, [camera, canvas, instanceId, invalidate, scene, target]);

  useEffect(() => {
    active.current?.setMode(mode);
    invalidate();
  }, [mode, invalidate]);

  return null;
}
