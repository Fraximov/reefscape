import { Box3, Mesh } from 'three';
import { expect, it } from 'vitest';
import { demoRocks } from '../src/data/demoScape';
import { estimateBuild } from '../src/data/gearRecommendations';
import { getStarterRock } from '../src/data/starterRocks';
import { createPresetTank, defaultTankPresetId } from '../src/data/tankPresets';
import { analyzeClearance, clearanceZones } from '../src/engine/clearanceAnalyzer';
import { createStarterRockGeometry, createStarterRockMaterial } from '../src/engine/proceduralRocks';

const tank = createPresetTank(defaultTankPresetId, 'launch-test')!;

it('starts with a deterministic demo whose actual meshes rest on sand and clear the glass', () => {
  const material = createStarterRockMaterial();
  const rocks = demoRocks(tank);
  expect(rocks).toEqual(demoRocks(tank));
  const zones = clearanceZones(tank);
  for (const rock of rocks) {
    const asset = getStarterRock(rock.assetId)!;
    const mesh = new Mesh(createStarterRockGeometry(asset.id, material), material);
    mesh.position.fromArray(rock.position);
    mesh.rotation.set(...rock.rotation);
    expect(new Box3().setFromObject(mesh, true).min.y).toBeCloseTo(.035);
    expect(analyzeClearance(mesh, zones)).toEqual([]);
    mesh.geometry.dispose();
  }
  material.dispose();
});

it('uses the current display volume, glass and unique visible bond candidates', () => {
  const [base, shelf, hidden] = demoRocks(tank);
  const rocks = [
    base, { ...shelf, position: [base.position[0], .195, base.position[2]] as [number, number, number] },
    { ...hidden, visible: false },
  ];
  const estimate = estimateBuild(tank, rocks, (id) => getStarterRock(id)?.dimensionsMm, [shelf.instanceId, hidden.instanceId]);
  expect(estimate.liters).toBeCloseTo(203.9095);
  expect(estimate.gallons).toBeCloseTo(53.87, 1);
  expect(estimate.rockPounds[0]).toBeCloseTo(37.7, 1);
  expect(estimate.placedCount).toBe(2);
  expect(estimate.bondPoints).toBe(1);
  expect(estimate.glassMm).toBe(10);
});
