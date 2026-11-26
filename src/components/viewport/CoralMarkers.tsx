import { useMemo } from 'react';
import { Quaternion, Vector3 } from 'three';
import { coralZones } from '../../data/coralZones';
import { useStudioStore } from '../../store/useStudioStore';
import type { CoralPin } from '../../types/schema';

const up = new Vector3(0, 1, 0);
const noRaycast = () => undefined;
const emptyPins: CoralPin[] = [];

function Marker({ pin }: { pin: CoralPin }) {
  const selected = useStudioStore((state) => state.selectedPinId === pin.id);
  const growth = useStudioStore((state) => state.showCoralGrowth);
  const readOnly = useStudioStore((state) => state.readOnly);
  const select = useStudioStore((state) => state.selectCoral);
  const { color } = coralZones[pin.zone];
  const orientation = useMemo(() => new Quaternion().setFromUnitVectors(up, new Vector3(...pin.normal).normalize()), [pin.normal]);
  return (
    <group position={pin.position} quaternion={orientation}>
      <mesh position={[0, .011, 0]} raycast={noRaycast}>
        <cylinderGeometry args={[.0018, .0018, .022, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={[0, .023, 0]} onClick={readOnly ? undefined : (event) => {
        if (event.delta <= 3) {
          event.stopPropagation();
          select(pin.id);
        }
      }}>
        <sphereGeometry args={[selected ? .009 : .007, 14, 10]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {growth && (
        <mesh position={[0, .004, 0]} raycast={noRaycast} userData={{ hideOnShareCard: true }}>
          <sphereGeometry args={[pin.growthRadius, 22, 15]} />
          <meshBasicMaterial color={color} transparent opacity={.16} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

export function CoralMarkers({ rockId }: { rockId: string }) {
  const pins = useStudioStore((state) => state.project.coralPins ?? emptyPins);
  return pins.filter((pin) => pin.rockId === rockId).map((pin) => <Marker key={pin.id} pin={pin} />);
}
