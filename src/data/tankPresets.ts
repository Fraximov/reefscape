import type { DimensionsMm, TankConfig } from '../types/schema';

interface TankPreset {
  id: string;
  name: string;
  dimensions: readonly [length: number, width: number, height: number];
  glassThicknessMm: number;
  overflow?: readonly [lengthMm: number, depthMm: number];
}

export const tankPresets: readonly TankPreset[] = [
  { id: 'fluval-evo-13-5', name: 'Fluval Evo 13.5', dimensions: [520, 290, 380], glassThicknessMm: 5 },
  { id: 'waterbox-cube-20', name: 'Waterbox Cube 20', dimensions: [450, 450, 400], glassThicknessMm: 6 },
  { id: 'im-nuvo-40', name: 'Innovative Marine Nuvo 40', dimensions: [610, 510, 480], glassThicknessMm: 8 },
  { id: 'red-sea-reefer-250', name: 'Red Sea Reefer 250', dimensions: [900, 500, 530], glassThicknessMm: 10, overflow: [170, 95] },
  { id: 'red-sea-reefer-350', name: 'Red Sea Reefer 350', dimensions: [1200, 500, 530], glassThicknessMm: 12, overflow: [180, 100] },
  { id: '40-breeder', name: 'Standard 40 Breeder', dimensions: [914, 457, 406], glassThicknessMm: 6 },
  { id: '75-gallon', name: 'Standard 75 Gallon', dimensions: [1219, 457, 533], glassThicknessMm: 8 },
];

export const defaultTankPresetId = 'red-sea-reefer-250';
export const tankDimensionLimits = { min: 100, max: 5000 };
export const minWaterDepthMm = 10;

export function createPresetTank(presetId: string, id: string): TankConfig | undefined {
  const preset = tankPresets.find((entry) => entry.id === presetId);
  if (!preset) return;

  const [length, width, height] = preset.dimensions;
  const [lengthMm, depthMm] = preset.overflow ?? [150, 85];

  return {
    id,
    name: preset.name,
    presetId: preset.id,
    innerDimensionsMm: { length, width, height },
    glassThicknessMm: preset.glassThicknessMm,
    waterlineOffsetMm: 25,
    sandDepthMm: 35,
    clearanceMarginMm: 65,
    overflowBox: { enabled: Boolean(preset.overflow), placement: 'back-center', lengthMm, depthMm },
  };
}

export function resizeTank(tank: TankConfig, innerDimensionsMm: DimensionsMm): TankConfig {
  const { length, width, height } = innerDimensionsMm;
  const waterlineOffsetMm = Math.min(tank.waterlineOffsetMm, height - minWaterDepthMm);

  return {
    ...tank,
    name: 'Custom tank',
    presetId: undefined,
    innerDimensionsMm,
    waterlineOffsetMm,
    sandDepthMm: Math.min(tank.sandDepthMm, height - waterlineOffsetMm - minWaterDepthMm),
    overflowBox: {
      ...tank.overflowBox,
      lengthMm: Math.min(tank.overflowBox.lengthMm, length * 0.8),
      depthMm: Math.min(tank.overflowBox.depthMm, width * 0.8),
    },
  };
}
