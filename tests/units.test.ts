import { describe, expect, it } from 'vitest';
import {
  formatLength,
  fromDisplayUnits,
  metersToMm,
  mmToMeters,
  nominalVolumeLiters,
  toDisplayUnits,
} from '../src/utils/units';

describe('tank units', () => {
  it('converts inches to canonical millimeters and round-trips the value', () => {
    const mm = fromDisplayUnits(36, 'in');
    expect(mm).toBeCloseTo(914.4);
    expect(toDisplayUnits(mm, 'in')).toBeCloseTo(36);
    expect(formatLength(900, 'in')).toBe('35.433');
    expect(formatLength(mm, 'mm')).toBe('914.4');
  });

  it('uses meters for geometry and converts internal volume to liters', () => {
    expect(mmToMeters(530)).toBe(0.53);
    expect(metersToMm(0.53)).toBe(530);
    expect(nominalVolumeLiters({ length: 900, width: 500, height: 530 })).toBe(238.5);
  });
});
