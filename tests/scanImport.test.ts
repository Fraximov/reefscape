import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { prepareScan } from '../src/engine/meshNormalizer';
import { normalizeRockGeometry } from '../src/engine/normalizeRockGeometry';
import { calibrateScan } from '../src/engine/scanCalibration';

describe('scan calibration', () => {
  it('sets the measured axis exactly and scales the other axes proportionally', () => {
    expect(calibrateScan({ x: 4, y: 3, z: 2 }, 'longest', '26', 'cm')).toEqual({
      scale: 0.065,
      dimensionsMm: { x: 260, y: 195, z: 130 },
    });
    const inches = calibrateScan({ x: 4, y: 3, z: 2 }, 'z', '2,5', 'in');
    expect(inches?.dimensionsMm.z).toBeCloseTo(63.5);
    expect(inches?.dimensionsMm.x).toBeCloseTo(127);
    expect(calibrateScan({ x: 4, y: 3, z: 0 }, 'z', '10', 'mm')).toBeUndefined();
    expect(calibrateScan({ x: 4, y: 3, z: 2 }, 'longest', '-10', 'mm')).toBeUndefined();
  });

  it('merges transformed parts with their materials and a center-bottom pivot', () => {
    const first = new Mesh(new BoxGeometry(2, 2, 2), new MeshStandardMaterial({ color: '#bba495' }));
    const second = new Mesh(new BoxGeometry(2, 2, 2), new MeshStandardMaterial({ color: '#996644' }));
    second.position.set(3, 1, 0);
    const rock = normalizeRockGeometry(new Group().add(first, second), true);

    expect(rock.triangleCount).toBe(24);
    expect(rock.dimensions).toEqual({ x: 5, y: 3, z: 2 });
    expect(rock.mesh.geometry.groups).toEqual([
      { start: 0, count: 36, materialIndex: 0 },
      { start: 36, count: 36, materialIndex: 1 },
    ]);
    expect(rock.mesh.material).toEqual([first.material, second.material]);
    expect(rock.mesh.geometry.boundingBox?.getCenter(new Vector3()).toArray()).toEqual([0, 1.5, 0]);
    expect(rock.mesh.geometry.boundingBox?.min.y).toBe(0);
    rock.mesh.geometry.dispose();
    first.geometry.dispose();
    second.geometry.dispose();
    first.material.dispose();
    second.material.dispose();
  });

  it('normalizes a hand-authored OBJ and rejects files without triangle geometry', async () => {
    const wavefront = new File(['v -4 8 2\nv 0 8 2\nv -3 11 0\nf 1 2 3\n'], 'Example.OBJ');
    const draft = await prepareScan([wavefront]);
    expect(draft.name).toBe('Example');
    expect(draft.triangleCount).toBe(1);
    expect(draft.dimensions).toEqual({ x: 4, y: 3, z: 2 });
    expect(draft.mesh.geometry.boundingBox?.min.y).toBe(0);
    draft.dispose();
    await expect(prepareScan([new File(['# no mesh'], 'Empty.obj')])).rejects.toThrow('no triangle mesh');
  });
});
