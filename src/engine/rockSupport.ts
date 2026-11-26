import { Box3, BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type { Object3D } from 'three';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { overflowLayout } from '../data/tankGeometry';
import type { TankConfig } from '../types/schema';
import { mmToMeters, metersToMm } from '../utils/units';

type Point = [number, number, number];
type Footprint = { left: number; right: number; front: number; back: number };

export interface SupportSurface {
  triangles: Float64Array[];
  bounds: Box3;
}

export interface RockSupport {
  geometry: BufferGeometry;
  origin: [number, number];
  bounds: Box3;
}

const minBaseMm = 5;
const edgeMm = 10;
const sampleSpacing = mmToMeters(2.5);
const maxCellsPerAxis = 96;

export function collectSupportSurface(root: Object3D): SupportSurface {
  root.updateWorldMatrix(true, true);
  const triangles: Float64Array[] = [];
  const bounds = new Box3();
  const vertex = new Vector3();
  root.traverseVisible((node) => {
    if (!(node instanceof Mesh)) return;
    const position = node.geometry.getAttribute('position');
    if (!position) return;
    const index = node.geometry.getIndex();
    const { start, count } = node.geometry.drawRange;
    const end = Math.min(index?.count ?? position.count, start + count);
    const size = Math.floor((end - start) / 3) * 3;
    if (size < 3) return;

    const points = new Float64Array(size * 3);
    for (let offset = 0; offset < size; offset++) {
      const at = index ? index.getX(start + offset) : start + offset;
      vertex.fromBufferAttribute(position, at).applyMatrix4(node.matrixWorld);
      if (![vertex.x, vertex.y, vertex.z].every(Number.isFinite)) throw new Error('The rock contains invalid mesh coordinates.');
      vertex.toArray(points, offset * 3);
      bounds.expandByPoint(vertex);
    }
    triangles.push(points);
  });
  if (bounds.isEmpty()) throw new Error('This rock has no triangle mesh to fit a support to.');
  return { triangles, bounds };
}

function clip(vertices: Point[], axis: 0 | 1 | 2, limit: number, side: 1 | -1): Point[] {
  const result: Point[] = [];
  let previous = vertices[vertices.length - 1];
  for (const current of vertices) {
    const a = (previous[axis] - limit) * side;
    const b = (current[axis] - limit) * side;
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) {
      const t = a / (a - b);
      const intersection: Point = [
        previous[0] + (current[0] - previous[0]) * t,
        previous[1] + (current[1] - previous[1]) * t,
        previous[2] + (current[2] - previous[2]) * t,
      ];
      intersection[axis] = limit;
      result.push(intersection);
    }
    if (b >= 0) result.push(current);
    previous = current;
  }
  return result;
}

function footprint(polygon: Point[]): Footprint {
  let left = Infinity;
  let right = -Infinity;
  let front = -Infinity;
  let back = Infinity;
  for (const [x, , z] of polygon) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    back = Math.min(back, z);
    front = Math.max(front, z);
  }
  return { left, right, back, front };
}

export function createRockSupport(surface: SupportSurface, seatDepthMm: number, fitMm: number): RockSupport {
  if (!Number.isFinite(seatDepthMm) || seatDepthMm <= 0 || !Number.isFinite(fitMm) || fitMm < 0) {
    throw new Error('Enter a positive seat depth and a valid fit allowance.');
  }
  const minBase = mmToMeters(minBaseMm);
  const fit = mmToMeters(fitMm);
  const lowest = surface.bounds.min.y;
  if (lowest < minBase + fit - 1e-9) {
    const liftMm = Math.ceil(metersToMm(minBase + fit - lowest) * 10) / 10;
    throw new Error(`Raise the rock by at least ${liftMm} mm to make room for the base and fit allowance.`);
  }
  const rim = lowest + mmToMeters(seatDepthMm);
  const band: { polygon: Point[]; area: Footprint }[] = [];
  const edge = mmToMeters(edgeMm);
  let left = Infinity;
  let right = -Infinity;
  let back = Infinity;
  let front = -Infinity;
  for (const positions of surface.triangles) {
    for (let offset = 0; offset < positions.length; offset += 9) {
      if (Math.min(positions[offset + 1], positions[offset + 4], positions[offset + 7]) > rim) continue;
      const polygon = clip([
        [positions[offset], positions[offset + 1], positions[offset + 2]],
        [positions[offset + 3], positions[offset + 4], positions[offset + 5]],
        [positions[offset + 6], positions[offset + 7], positions[offset + 8]],
      ], 1, rim, -1);
      const area = footprint(polygon);
      left = Math.min(left, area.left);
      right = Math.max(right, area.right);
      back = Math.min(back, area.back);
      front = Math.max(front, area.front);
      band.push({ polygon, area });
    }
  }
  if (!band.length || right - left < 1e-6 || front - back < 1e-6) {
    throw new Error('The underside is too narrow to form a seat. Try a deeper seat or adjust the rock’s angle.');
  }

  left -= edge;
  right += edge;
  back -= edge;
  front += edge;
  const nx = Math.min(maxCellsPerAxis, Math.ceil((right - left) / sampleSpacing));
  const nz = Math.min(maxCellsPerAxis, Math.ceil((front - back) / sampleSpacing));
  const dx = (right - left) / nx;
  const dz = (front - back) / nz;
  const cells = new Float64Array(nx * nz).fill(rim);

  // Clip each projected triangle against the cells it crosses. Taking the lowest
  // point in each cell also catches contours that fall between the grid vertices.
  for (const { polygon, area } of band) {
    const firstX = Math.max(0, Math.floor((area.left - left) / dx));
    const lastX = Math.min(nx - 1, Math.floor((area.right - left) / dx));
    const firstZ = Math.max(0, Math.floor((area.back - back) / dz));
    const lastZ = Math.min(nz - 1, Math.floor((area.front - back) / dz));
    for (let x = firstX; x <= lastX; x++) {
      const startX = left + x * dx;
      const strip = clip(clip(polygon, 0, startX, 1), 0, startX + dx, -1);
      for (let z = firstZ; z <= lastZ; z++) {
        const startZ = back + z * dz;
        const patch = clip(clip(strip, 2, startZ, 1), 2, startZ + dz, -1);
        const cell = z * nx + x;
        for (const vertex of patch) cells[cell] = Math.min(cells[cell], vertex[1]);
      }
    }
  }

  const origin: [number, number] = [(left + right) / 2, (back + front) / 2];
  const points: number[] = [];
  const indices: number[] = [];
  const at = (x: number, z: number) => z * (nx + 1) + x;
  const perimeter: number[] = [];
  let maxY = 0;
  for (let z = 0; z <= nz; z++) {
    for (let x = 0; x <= nx; x++) {
      let height = rim;
      for (let j = Math.max(0, z - 1); j <= Math.min(z, nz - 1); j++) {
        for (let i = Math.max(0, x - 1); i <= Math.min(x, nx - 1); i++) {
          height = Math.min(height, cells[j * nx + i]);
        }
      }
      height = Math.max(minBase, height - fit);
      maxY = Math.max(maxY, height);
      const corner = (x === 0 || x === nx) && (z === 0 || z === nz);
      const gx = corner ? x + (x === 0 ? .4 : -.4) : x;
      const gz = corner ? z + (z === 0 ? .4 : -.4) : z;
      points.push(left + gx * dx - origin[0], height, back + gz * dz - origin[1]);
      if (x < nx && z < nz) {
        const a = at(x, z);
        const b = at(x + 1, z);
        const c = at(x, z + 1);
        const d = at(x + 1, z + 1);
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  for (let x = 0; x < nx; x++) perimeter.push(at(x, 0));
  for (let z = 0; z < nz; z++) perimeter.push(at(nx, z));
  for (let x = nx; x > 0; x--) perimeter.push(at(x, nz));
  for (let z = nz; z > 0; z--) perimeter.push(at(0, z));
  const bottomCenter = points.length / 3;
  points.push(0, 0, 0);
  const firstBottom = points.length / 3;
  for (const index of perimeter) points.push(points[index * 3], 0, points[index * 3 + 2]);
  for (let i = 0; i < perimeter.length; i++) {
    const next = (i + 1) % perimeter.length;
    const a = perimeter[i];
    const b = perimeter[next];
    const lowerA = firstBottom + i;
    const lowerB = firstBottom + next;
    indices.push(a, b, lowerA, b, lowerB, lowerA, bottomCenter, lowerA, lowerB);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return {
    geometry,
    origin,
    bounds: new Box3(new Vector3(left, 0, back), new Vector3(right, maxY, front)),
  };
}

export function supportConflicts(support: RockSupport, tank: TankConfig, nearby: { name: string; bounds: Box3 }[]) {
  const { length, width, height } = tank.innerDimensionsMm;
  const interior = new Box3(
    new Vector3(-mmToMeters(length) / 2, 0, -mmToMeters(width) / 2),
    new Vector3(mmToMeters(length) / 2, mmToMeters(height), mmToMeters(width) / 2),
  );
  const conflicts: string[] = [];
  if (!interior.containsBox(support.bounds)) conflicts.push('the tank glass');
  const overflow = overflowLayout(tank);
  if (overflow && support.bounds.intersectsBox(new Box3(
    new Vector3(overflow.x - overflow.length / 2, 0, overflow.z - overflow.depth / 2),
    new Vector3(overflow.x + overflow.length / 2, overflow.height, overflow.z + overflow.depth / 2),
  ))) conflicts.push('the overflow box');
  for (const { name, bounds } of nearby) {
    if (support.bounds.intersectsBox(bounds)) conflicts.push(name);
  }
  return [...new Set(conflicts)];
}

export function exportSupportStl(support: RockSupport) {
  const material = new MeshBasicMaterial();
  const mesh = new Mesh(support.geometry, material);
  // STL has no units. Write millimeter coordinates with Z up for the print bed.
  mesh.scale.setScalar(1000);
  mesh.rotation.x = Math.PI / 2;
  mesh.updateMatrixWorld(true);
  try {
    const binary = new STLExporter().parse(mesh, { binary: true });
    return new Blob([binary.buffer as ArrayBuffer], { type: 'model/stl' });
  } finally {
    material.dispose();
  }
}
