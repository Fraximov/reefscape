import type { RockAsset } from '../types/schema';
import { inchesToMm, mmToMeters } from '../utils/units';

export type ScanDimensions = RockAsset['dimensionsMm'];
export type ScanAxis = 'longest' | keyof ScanDimensions;
export type MeasurementUnit = 'mm' | 'cm' | 'in';

export function calibrateScan(dimensions: ScanDimensions, axis: ScanAxis, length: string, units: MeasurementUnit) {
  const entry = length.trim().replace(',', '.');
  const value = /^(?:\d+\.?\d*|\.\d+)$/.test(entry) ? Number(entry) : NaN;
  const millimeters = units === 'in' ? inchesToMm(value) : units === 'cm' ? value * 10 : value;
  const extent = axis === 'longest' ? Math.max(dimensions.x, dimensions.y, dimensions.z) : dimensions[axis];
  const scale = mmToMeters(millimeters) / extent;
  if (!Number.isFinite(scale) || scale <= 0) return;

  const dimensionsMm = {
    x: dimensions.x * millimeters / extent,
    y: dimensions.y * millimeters / extent,
    z: dimensions.z * millimeters / extent,
  };
  if (!Object.values(dimensionsMm).every(Number.isFinite)) return;
  return { scale, dimensionsMm };
}
