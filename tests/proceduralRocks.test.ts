import { Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { starterRocks } from '../src/data/starterRocks';
import { createStarterRockGeometry, createStarterRockMaterial } from '../src/engine/proceduralRocks';

describe('starter rock geometry', () => {
  it('normalizes all six meshes in meters around a centered, grounded pivot', () => {
    const material = createStarterRockMaterial();
    for (const { id, dimensionsMm } of Object.values(starterRocks)) {
      const geometry = createStarterRockGeometry(id, material);
      const bounds = geometry.boundingBox!;
      const size = bounds.getSize(new Vector3());
      const center = bounds.getCenter(new Vector3());
      expect(geometry.attributes.position.count).toBeGreaterThan(300);
      expect([size.x, size.y, size.z].map((value) => Math.round(value * 1000))).toEqual(
        [dimensionsMm.x, dimensionsMm.y, dimensionsMm.z],
      );
      expect(bounds.min.y).toBeCloseTo(0, 6);
      expect(center.x).toBeCloseTo(0, 6);
      expect(center.z).toBeCloseTo(0, 6);
      geometry.dispose();
    }
    material.dispose();
  });

  it('recreates the same arch geometry and leaves a swim-through at its center', () => {
    const material = createStarterRockMaterial();
    const arch = createStarterRockGeometry('reef-arch', material);
    const replay = createStarterRockGeometry('reef-arch', material);
    expect(arch.attributes.position.array).toEqual(replay.attributes.position.array);
    const mesh = new Mesh(arch, material);
    const tunnel = new Raycaster(new Vector3(0, .045, 1), new Vector3(0, 0, -1));
    const bridge = new Raycaster(new Vector3(0, .15, 1), new Vector3(0, 0, -1));
    expect(tunnel.intersectObject(mesh)).toHaveLength(0);
    expect(bridge.intersectObject(mesh).length).toBeGreaterThan(0);
    arch.dispose();
    replay.dispose();
    material.dispose();
  });
});
