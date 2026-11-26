import type { LightFixture, TankConfig } from '../types/schema';
import { metersToMm, mmToMeters } from '../utils/units';

export const lightLimits = {
  height: { min: 50, max: 500 },
  beam: { min: 45, max: 120 },
  spectrum: { min: 10_000, max: 20_000 },
  intensity: { min: 0, max: 3 },
};

const cap = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function createReefLight(tank: TankConfig, number = 1): LightFixture {
  const { length, width, height } = tank.innerDimensionsMm;
  return {
    id: `reef-led-${number}`,
    name: `Reef LED ${number}`,
    position: [mmToMeters(length * (number === 1 ? -.21 : .23)), mmToMeters(height + 190), mmToMeters(width * .14)],
    intensity: number === 1 ? 1.6 : 1.2,
    beamAngleDeg: 85,
    kelvin: 10_000,
    enabled: true,
  };
}

export function reefLights(tank: TankConfig, lights: LightFixture[]) {
  return lights.length ? lights : [createReefLight(tank)];
}

export type LightPatch = Partial<Omit<LightFixture, 'id' | 'name'>>;

export function updateReefLight(light: LightFixture, changes: LightPatch, tank: TankConfig): LightFixture {
  const { length, width, height } = tank.innerDimensionsMm;
  const [x, y, z] = changes.position ?? light.position;
  return {
    ...light,
    position: [
      mmToMeters(cap(metersToMm(x), -length / 2, length / 2)),
      mmToMeters(cap(metersToMm(y), height + lightLimits.height.min, height + lightLimits.height.max)),
      mmToMeters(cap(metersToMm(z), -width / 2, width / 2)),
    ],
    intensity: cap(changes.intensity ?? light.intensity, lightLimits.intensity.min, lightLimits.intensity.max),
    beamAngleDeg: cap(changes.beamAngleDeg ?? light.beamAngleDeg, lightLimits.beam.min, lightLimits.beam.max),
    kelvin: cap(changes.kelvin ?? light.kelvin, lightLimits.spectrum.min, lightLimits.spectrum.max),
    enabled: changes.enabled ?? light.enabled,
  };
}

export interface ReefOverlayOptions {
  clearance: boolean;
  growth: boolean;
  thirds: boolean;
}

export const defaultOverlays: ReefOverlayOptions = { clearance: true, growth: false, thirds: false };
