import { BoxGeometry, Group, Mesh } from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { expect, it } from 'vitest';
import { disposeModel } from '../src/engine/modelResources';
import { collectSupportSurface, createRockSupport, exportSupportStl } from '../src/engine/rockSupport';

it('fits a closed cradle to the posed underside and exports it flat in millimeters', async () => {
  const rock = new Mesh(new BoxGeometry(.1, .06, .16));
  rock.position.y = .03;
  const posed = new Group();
  posed.add(rock);
  posed.position.set(.12, .037, -.071);
  posed.rotation.y = Math.PI / 2;
  posed.scale.setScalar(1.25);

  const sample = collectSupportSurface(posed);
  const support = createRockSupport(sample, 16, 1);
  expect(support.origin[0]).toBeCloseTo(.12);
  expect(support.origin[1]).toBeCloseTo(-.071);
  expect(support.bounds.max.x - support.bounds.min.x).toBeCloseTo(.22);
  expect(support.bounds.max.z - support.bounds.min.z).toBeCloseTo(.145);
  expect(support.bounds.max.y).toBeCloseTo(.052);

  const points = support.geometry.getAttribute('position');
  const heights = Array.from({ length: points.count }, (_, index) => points.getY(index)).filter((y) => y > 0);
  expect(Math.min(...heights)).toBeCloseTo(.036);
  const index = support.geometry.getIndex()!;
  const edges = new Map<string, { uses: number; winding: number }>();
  for (let face = 0; face < index.count; face += 3) {
    for (let side = 0; side < 3; side++) {
      const a = index.getX(face + side);
      const b = index.getX(face + (side + 1) % 3);
      const ascending = a < b;
      const key = ascending ? `${a}:${b}` : `${b}:${a}`;
      const edge = edges.get(key) ?? { uses: 0, winding: 0 };
      edge.uses++;
      edge.winding += ascending ? 1 : -1;
      edges.set(key, edge);
    }
  }
  expect([...edges.values()].every(({ uses, winding }) => uses === 2 && winding === 0)).toBe(true);

  const bytes = await exportSupportStl(support).arrayBuffer();
  expect(bytes.byteLength).toBe(84 + index.count / 3 * 50);
  const roundTrip = new STLLoader().parse(bytes);
  roundTrip.computeBoundingBox();
  const box = roundTrip.boundingBox!;
  expect(box.min.z).toBeCloseTo(0);
  expect(box.max.z).toBeCloseTo(52);
  expect(box.max.x - box.min.x).toBeCloseTo(220);
  expect(box.max.y - box.min.y).toBeCloseTo(145);

  roundTrip.dispose();
  support.geometry.dispose();
  disposeModel(rock);
});

it('asks for room below a rock that is flush with the glass floor', () => {
  const rock = new Mesh(new BoxGeometry(.1, .06, .16));
  rock.position.y = .03;
  expect(() => createRockSupport(collectSupportSurface(rock), 16, 1)).toThrow('Raise the rock by at least 6 mm');
  disposeModel(rock);
});
