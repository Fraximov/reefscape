import type { DimensionsMm, UnitSystem } from '../types/schema';

export const MM_PER_INCH = 25.4;
export const mmToMeters = (mm: number) => mm / 1000;
export const metersToMm = (meters: number) => meters * 1000;
export const mmToInches = (mm: number) => mm / MM_PER_INCH;
export const inchesToMm = (inches: number) => inches * MM_PER_INCH;

export function toDisplayUnits(mm: number, units: UnitSystem) {
  return units === 'in' ? mmToInches(mm) : mm;
}

export function fromDisplayUnits(value: number, units: UnitSystem) {
  return units === 'in' ? inchesToMm(value) : value;
}

export function formatLength(mm: number, units: UnitSystem) {
  return Number(toDisplayUnits(mm, units).toFixed(units === 'in' ? 3 : 2)).toString();
}

export function nominalVolumeLiters({ length, width, height }: DimensionsMm) {
  return length * width * height / 1_000_000;
}
