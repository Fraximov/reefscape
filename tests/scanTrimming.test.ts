import { BufferGeometry, Float32BufferAttribute } from 'three';
import { expect, it } from 'vitest';
import { trimRockGeometry } from '../src/engine/trimRockGeometry';
import { calibrateScan } from '../src/engine/scanCalibration';
import { colliderVertexLimit, sampleColliderVertices } from '../src/engine/physicsEngine';

it('clips crossing triangles, preserves UVs and material groups, and recalibrates the remaining mesh', () => {
  const source = new BufferGeometry();
  source.setAttribute('position', new Float32BufferAttribute([
    -10, 0, -10, 10, 0, -10, 10, 0, 10,
    1, 0, 1, 5, 4, 1, 5, 4, 5,
  ], 3));
  source.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1], 2));
  source.setIndex([0, 1, 2, 3, 4, 5]);
  source.addGroup(0, 3, 0);
  source.addGroup(3, 3, 1);

  const { geometry, dimensions, triangleCount } = trimRockGeometry(source, 1);
  expect(triangleCount).toBe(2);
  expect(geometry.groups).toEqual([{ start: 0, count: 6, materialIndex: 1 }]);
  expect(geometry.boundingBox?.min.toArray()).toEqual([-1.5, 0, -2]);
  expect(dimensions).toEqual({ x: 3, y: 3, z: 4 });
  expect(geometry.getAttribute('uv').getX(0)).toBeCloseTo(.25);
  expect(geometry.getAttribute('normal').count).toBe(4);
  expect(source.getIndex()?.count).toBe(6);
  expect(calibrateScan(dimensions, 'longest', '20', 'cm')?.dimensionsMm).toEqual({ x: 150, y: 150, z: 200 });
  expect(calibrateScan(dimensions, 'y', '2', 'in')?.dimensionsMm.y).toBeCloseTo(50.8);

  geometry.dispose();
  source.dispose();
});

it('caps dense convex-hull input while preserving its six extremal points', () => {
  const points = new Float32Array(150_000 * 3);
  points[37 * 3] = -10;
  points[38 * 3] = 10;
  points[39 * 3 + 1] = -20;
  points[40 * 3 + 1] = 20;
  points[41 * 3 + 2] = -30;
  points[42 * 3 + 2] = 30;
  const sampled = sampleColliderVertices(points);
  expect(sampled.length).toBe(colliderVertexLimit * 3);
  expect([...sampled.slice(0, 18)]).toEqual([-10, 0, 0, 0, -20, 0, 0, 0, -30, 10, 0, 0, 0, 20, 0, 0, 0, 30]);
});
