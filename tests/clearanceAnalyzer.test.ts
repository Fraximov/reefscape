import { BoxGeometry, Group, Mesh, SphereGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { coralGrowthHeight, waterlineHeight } from '../src/data/tankGeometry';
import { createPresetTank } from '../src/data/tankPresets';
import { analyzeClearance, clearanceZones } from '../src/engine/clearanceAnalyzer';

const tank = createPresetTank('red-sea-reefer-250', 'test-tank')!;
const zones = clearanceZones(tank);

function cube(x: number, y: number, z: number, side = .1) {
  const mesh = new Mesh(new BoxGeometry(side, side, side));
  mesh.position.set(x, y, z);
  return mesh;
}

describe('reef clearance', () => {
  it.each([
    [-.37, 0, 'left'],
    [.37, 0, 'right'],
    [0, .17, 'front'],
    [.29, -.17, 'back'],
  ])('measures the inner glass at x=%s, z=%s', (x, z, surface) => {
    expect(analyzeClearance(cube(x, .065, z), zones)).toContainEqual({ surface, distanceMm: 30 });
  });

  it('uses transformed surface data instead of the rotated bounding box', () => {
    const rock = new Mesh(new SphereGeometry(.1, 32, 32));
    rock.rotation.y = Math.PI / 4;
    rock.position.set(.27, .125, 0);
    expect(analyzeClearance(rock, zones)).toEqual([]);
  });

  it('computes exact diagonal overflow distance and handles intersection', () => {
    expect(analyzeClearance(cube(.17, .08, -.095), zones)).toContainEqual({ surface: 'overflow', distanceMm: 36.4 });
    expect(analyzeClearance(cube(.07, .08, -.18), zones)).toContainEqual({ surface: 'overflow', distanceMm: 0 });
  });

  it('uses the current overflow placement and ignores a disabled box', () => {
    const left = clearanceZones({ ...tank, overflowBox: { ...tank.overflowBox, placement: 'back-left' } });
    const disabled = clearanceZones({ ...tank, overflowBox: { ...tank.overflowBox, enabled: false } });
    const rock = cube(-.365, .07, -.18);
    expect(analyzeClearance(rock, left)).toContainEqual({ surface: 'overflow', distanceMm: 0 });
    expect(analyzeClearance(rock, disabled).some((issue) => issue.surface === 'overflow')).toBe(false);
  });

  it('handles scaled models and detects closed surfaces enclosing the overflow', () => {
    const group = new Group();
    group.scale.setScalar(2);
    group.position.set(.17, .08, -.095);
    group.add(cube(0, 0, 0, .05));
    expect(analyzeClearance(group, zones)).toContainEqual({ surface: 'overflow', distanceMm: 36.4 });
    expect(analyzeClearance(cube(0, .265, -.202, .8), zones)).toContainEqual({ surface: 'overflow', distanceMm: 0 });
  });

  it('detects waterline breaches and measures the coral plane from the sand', () => {
    expect(waterlineHeight(tank)).toBe(.505);
    expect(coralGrowthHeight(tank)).toBeCloseTo(.035 + (.505 - .035) * 2 / 3);
    expect(analyzeClearance(cube(0, .48, 0), zones)).toContainEqual({ surface: 'waterline', distanceMm: -25 });
  });
});
