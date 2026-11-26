import { ChevronDown, Ruler } from 'lucide-react';
import { minWaterDepthMm, tankDimensionLimits, tankPresets } from '../../data/tankPresets';
import { useStudioStore } from '../../store/useStudioStore';
import type { DimensionsMm, OverflowBoxConfig } from '../../types/schema';
import { nominalVolumeLiters } from '../../utils/units';
import { NumericField } from './NumericField';

const dimensions = [
  { key: 'length', label: 'Length', axis: 'X' },
  { key: 'width', label: 'Depth', axis: 'Z' },
  { key: 'height', label: 'Height', axis: 'Y' },
] satisfies { key: keyof DimensionsMm; label: string; axis: string }[];

export function TankSettings() {
  const { tank, units } = useStudioStore((state) => state.project);
  const { innerDimensionsMm, sandDepthMm, waterlineOffsetMm, overflowBox } = tank;
  const setUnits = useStudioStore((state) => state.setUnits);
  const selectPreset = useStudioStore((state) => state.selectPreset);
  const setDimension = useStudioStore((state) => state.setDimension);
  const setInterior = useStudioStore((state) => state.setInterior);
  const setOverflow = useStudioStore((state) => state.setOverflow);
  const setClearanceMargin = useStudioStore((state) => state.setClearanceMargin);
  const volume = nominalVolumeLiters(innerDimensionsMm);
  const interiorHeight = innerDimensionsMm.height - minWaterDepthMm;

  return (
    <section aria-label="Tank setup">
      <div className="settings-section preset-section">
        <label htmlFor="tank-preset">Tank preset</label>
        <div className="select-wrap">
          <select id="tank-preset" value={tank.presetId ?? 'custom'} onChange={(event) => selectPreset(event.target.value)}>
            {tankPresets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
            <option value="custom">Custom dimensions</option>
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </div>
      </div>

      <section className="settings-section dimensions-section" aria-labelledby="dimensions">
        <div className="section-title">
          <h3 id="dimensions">Internal dimensions</h3>
          <div className="segmented unit-control" role="group" aria-label="Dimension units">
            {(['mm', 'in'] as const).map((unit) => (
              <button key={unit} type="button" aria-pressed={units === unit} onClick={() => setUnits(unit)}>{unit}</button>
            ))}
          </div>
        </div>
        {dimensions.map(({ key, label, axis }) => (
          <NumericField
            key={`${key}-${units}-${innerDimensionsMm[key]}-${tank.presetId}`}
            label={label}
            axis={axis}
            value={innerDimensionsMm[key]}
            units={units}
            {...tankDimensionLimits}
            onCommit={(valueMm) => setDimension(key, valueMm)}
          />
        ))}
        <div className="volume-summary">
          <span><Ruler size={15} aria-hidden="true" /> Internal volume</span>
          <output aria-label="Internal volume">{volume.toLocaleString('en', { maximumFractionDigits: 1 })} L</output>
        </div>
      </section>

      <section className="settings-section interior-section" aria-labelledby="interior">
        <h3 id="interior">Tank interior</h3>
        <NumericField
          key={`sand-${units}-${sandDepthMm}-${tank.presetId}`}
          label="Sand depth"
          value={sandDepthMm}
          units={units}
          min={0}
          max={interiorHeight - waterlineOffsetMm}
          onCommit={(valueMm) => setInterior('sandDepthMm', valueMm)}
        />
        <NumericField
          key={`waterline-${units}-${waterlineOffsetMm}-${tank.presetId}`}
          label="Waterline offset"
          value={waterlineOffsetMm}
          units={units}
          min={0}
          max={interiorHeight - sandDepthMm}
          onCommit={(valueMm) => setInterior('waterlineOffsetMm', valueMm)}
        />
        <NumericField
          key={`clearance-${units}-${tank.clearanceMarginMm}-${tank.presetId}`}
          label="Clearance margin"
          value={tank.clearanceMarginMm}
          units={units}
          min={0}
          max={1000}
          onCommit={setClearanceMargin}
        />
        <div className="field-row overflow-row">
          <label htmlFor="overflow-box">Overflow box</label>
          <input
            className="toggle"
            id="overflow-box"
            type="checkbox"
            role="switch"
            checked={overflowBox.enabled}
            onChange={(event) => setOverflow({ enabled: event.target.checked })}
          />
        </div>
        {overflowBox.enabled && (
          <div className="select-wrap overflow-select">
            <select
              aria-label="Overflow position"
              value={overflowBox.placement}
              onChange={(event) => setOverflow({ placement: event.target.value as OverflowBoxConfig['placement'] })}
            >
              <option value="back-center">Back center</option>
              <option value="back-left">Back left</option>
              <option value="back-right">Back right</option>
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </div>
        )}
      </section>
    </section>
  );
}
