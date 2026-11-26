import { MapPin, Trash2 } from 'lucide-react';
import { coralZones } from '../../data/coralZones';
import type { CoralZone } from '../../data/coralZones';
import { useStudioStore } from '../../store/useStudioStore';
import { metersToMm, mmToMeters } from '../../utils/units';
import { NumericField } from './NumericField';

const zoneKeys = Object.keys(coralZones) as CoralZone[];

export function CoralInspector() {
  const project = useStudioStore((state) => state.project);
  const mode = useStudioStore((state) => state.coralMode);
  const selected = useStudioStore((state) => state.selectedPinId);
  const growth = useStudioStore((state) => state.showCoralGrowth);
  const busy = useStudioStore((state) => Boolean(state.isTransforming || state.physicsRunning || state.activeStabilityReview()?.preview));
  const setMode = useStudioStore((state) => state.setCoralMode);
  const choose = useStudioStore((state) => state.selectCoral);
  const toggleGrowth = useStudioStore((state) => state.setShowCoralGrowth);
  const resize = useStudioStore((state) => state.resizeCoralPin);
  const remove = useStudioStore((state) => state.removeCoralPin);
  const pins = project.coralPins ?? [];
  const editable = pins.find((pin) => pin.id === selected);
  const hasRock = project.placedRocks.some((rock) => rock.visible);

  return (
    <section className="settings-section coral-settings" aria-label="Coral placement">
      <h3><MapPin size={16} aria-hidden="true" /> Coral placement</h3>
      <p className="coral-hint">{mode ? 'Click a rock surface to place this pin.' :
        hasRock ? 'Choose a zone to place a coral pin.' : 'Place a rock before adding a coral pin.'}</p>
      <div className="coral-zones" role="group" aria-label="Coral zones">
        {zoneKeys.map((key) => (
          <button key={key} type="button" aria-pressed={mode === key} disabled={busy || !hasRock}
            onClick={() => setMode(mode === key ? null : key)}>
            <span className="coral-color" style={{ background: coralZones[key].color }} /> {coralZones[key].name}
          </button>
        ))}
      </div>
      <div className="field-row">
        <label htmlFor="show-coral-growth">Growth spheres</label>
        <input id="show-coral-growth" className="toggle" type="checkbox" role="switch" checked={growth}
          onChange={(event) => toggleGrowth(event.currentTarget.checked)} />
      </div>
      {pins.length > 0 && (
        <ul className="coral-pin-list" aria-label="Placed coral pins">
          {pins.map((pin, index) => {
            const rock = project.placedRocks.find((item) => item.instanceId === pin.rockId);
            return <li key={pin.id}>
              <button type="button" aria-pressed={pin.id === selected}
                aria-label={`Select coral pin ${index + 1}, ${coralZones[pin.zone].name}`} onClick={() => choose(pin.id)}>
                <span className="coral-color" style={{ background: coralZones[pin.zone].color }} />
                <span>{coralZones[pin.zone].name}<small>{rock?.name}</small></span>
              </button>
            </li>;
          })}
        </ul>
      )}
      {editable && (
        <div className="coral-pin-edit">
          <NumericField key={`${editable.id}-${editable.growthRadius}-${project.units}`}
            label="Growth radius" value={metersToMm(editable.growthRadius)} units={project.units}
            min={5} max={500} disabled={busy} onCommit={(value) => resize(editable.id, mmToMeters(value))} />
          <button type="button" className="light-remove" disabled={busy} onClick={() => remove(editable.id)}>
            <Trash2 size={15} aria-hidden="true" /> Remove pin
          </button>
        </div>
      )}
    </section>
  );
}
