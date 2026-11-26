import { Lightbulb, Plus, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { lightLimits, reefLights } from '../../data/reefLighting';
import type { LightPatch } from '../../data/reefLighting';
import { useStudioStore } from '../../store/useStudioStore';
import { formatLength, metersToMm, mmToMeters } from '../../utils/units';

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  modifier?: string;
  onEdit: (value: number, preview: boolean) => void;
}

function Slider({ label, value, min, max, step, display, modifier, onEdit }: SliderProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef(false);

  useEffect(() => {
    const control = input.current;
    const commit = () => {
      if (!pending.current) return;
      pending.current = false;
      useStudioStore.getState().finishLightPreview(true);
    };
    // Native change fires when the range interaction finishes. Input events update the live preview.
    control?.addEventListener('change', commit);
    control?.addEventListener('blur', commit);
    return () => {
      control?.removeEventListener('change', commit);
      control?.removeEventListener('blur', commit);
      if (pending.current) useStudioStore.getState().finishLightPreview(false);
    };
  }, []);

  return (
    <div className="light-slider">
      <div>
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{display}</output>
      </div>
      <input
        id={id}
        ref={input}
        type="range"
        className={modifier}
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        onInput={(event) => {
          pending.current = true;
          onEdit(event.currentTarget.valueAsNumber, true);
        }}
        onChange={() => {}}
      />
    </div>
  );
}

export function LightingInspector() {
  const { tank, units, lights } = useStudioStore((state) => state.project);
  const draft = useStudioStore((state) => state.lightPreview);
  const setLight = useStudioStore((state) => state.setLight);
  const add = useStudioStore((state) => state.addLight);
  const remove = useStudioStore((state) => state.removeLight);
  const [selected, setSelected] = useState('reef-led-1');
  const fixtures = reefLights(tank, lights);
  const chosen = fixtures.find((light) => light.id === selected) ?? fixtures[0];
  const light = draft?.id === chosen.id ? draft : chosen;
  const { length, width, height } = tank.innerDimensionsMm;

  const format = (millimeters: number) => `${formatLength(millimeters, units)} ${units}`;
  const edit = (setter: (value: number) => LightPatch) =>
    (value: number, preview: boolean) => setLight(light.id, setter(value), preview);
  const x = metersToMm(light.position[0]);
  const y = metersToMm(light.position[1]) - height;
  const z = metersToMm(light.position[2]);

  return (
    <section className="settings-section light-settings" aria-label="Reef lighting">
      <div className="light-title">
        <h3><Lightbulb size={16} aria-hidden="true" /> Reef lighting</h3>
        {fixtures.length < 2 && (
          <button type="button" onClick={add} className="light-add"><Plus size={15} aria-hidden="true" /> Add light</button>
        )}
      </div>
      {fixtures.length > 1 && (
        <div className="segmented light-fixtures" role="group" aria-label="Light fixtures">
          {fixtures.map((fixture) => (
            <button key={fixture.id} type="button" aria-pressed={light.id === fixture.id} onClick={() => setSelected(fixture.id)}>
              {fixture.name}
            </button>
          ))}
        </div>
      )}
      <div className="field-row light-enabled">
        <label htmlFor="light-enabled">LED enabled</label>
        <input
          className="toggle"
          id="light-enabled"
          type="checkbox"
          role="switch"
          checked={light.enabled}
          onChange={(event) => setLight(light.id, { enabled: event.target.checked })}
        />
      </div>
      <div className="light-adjustments" key={light.id}>
        <Slider label="X position" value={x} min={-length / 2} max={length / 2} step={1} display={format(x)}
          onEdit={edit((value) => ({ position: [mmToMeters(value), light.position[1], light.position[2]] }))} />
        <Slider label="Z position" value={z} min={-width / 2} max={width / 2} step={1} display={format(z)}
          onEdit={edit((value) => ({ position: [light.position[0], light.position[1], mmToMeters(value)] }))} />
        <Slider label="Height above rim" value={y} {...lightLimits.height} step={1} display={format(y)}
          onEdit={edit((value) => ({ position: [light.position[0], mmToMeters(height + value), light.position[2]] }))} />
        <Slider label="Beam angle" value={light.beamAngleDeg} {...lightLimits.beam} step={1} display={`${light.beamAngleDeg}°`}
          onEdit={edit((value) => ({ beamAngleDeg: value }))} />
        <Slider label="Intensity" value={light.intensity} {...lightLimits.intensity} step={.05} display={light.intensity.toFixed(2)}
          onEdit={edit((value) => ({ intensity: value }))} />
        <div>
          <Slider label="Spectrum" value={light.kelvin} {...lightLimits.spectrum} step={100}
            display={`${light.kelvin.toLocaleString('en')} K`} modifier="spectrum-slider" onEdit={edit((value) => ({ kelvin: value }))} />
          <div className="spectrum-labels" aria-hidden="true"><span>Daylight</span><span>Actinic blue</span></div>
        </div>
      </div>
      {fixtures.length > 1 && (
        <button type="button" className="light-remove" onClick={() => remove(light.id)}>
          <Trash2 size={15} aria-hidden="true" /> Remove selected light
        </button>
      )}
    </section>
  );
}
