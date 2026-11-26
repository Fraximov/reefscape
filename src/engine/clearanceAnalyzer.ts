import { Box3, BoxGeometry, DoubleSide, Matrix4, Mesh, Ray, Vector3 } from 'three';
import type { BufferGeometry, Object3D } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { overflowLayout, waterlineHeight } from '../data/tankGeometry';
import type { TankConfig } from '../types/schema';
import { metersToMm, mmToMeters } from '../utils/units';

export type ClearanceSurface = 'left' | 'right' | 'front' | 'back' | 'overflow' | 'waterline';
export interface ClearanceIssue {
  surface: ClearanceSurface;
  distanceMm: number;
}

const epsilon = 1e-6;
const box = new BoxGeometry(1, 1, 1);
box.computeBoundingBox();
const trees = new WeakMap<BufferGeometry, MeshBVH>();
const options = { indirect: true, setBoundingBox: false };
const containmentDirection = new Vector3(.481, .267, .835).normalize();

function getTree(geometry: BufferGeometry) {
  let tree = trees.get(geometry);
  if (!tree) {
    tree = new MeshBVH(geometry, options);
    trees.set(geometry, tree);
  }
  return tree;
}

export function clearanceZones(tank: TankConfig) {
  const { length, width } = tank.innerDimensionsMm;
  const overflow = overflowLayout(tank);
  let overflowBounds: Box3 | null = null;
  let overflowMatrix: Matrix4 | null = null;
  if (overflow) {
    overflowMatrix = new Matrix4()
      .makeScale(overflow.length, overflow.height, overflow.depth)
      .setPosition(overflow.x, overflow.height / 2, overflow.z);
    overflowBounds = box.boundingBox!.clone().applyMatrix4(overflowMatrix);
  }
  return {
    halfLength: mmToMeters(length) / 2,
    halfWidth: mmToMeters(width) / 2,
    waterline: waterlineHeight(tank),
    margin: mmToMeters(tank.clearanceMarginMm),
    overflowBounds,
    overflowMatrix,
  };
}

type ClearanceZones = ReturnType<typeof clearanceZones>;

function distanceBetweenBounds(a: Box3, b: Box3) {
  const x = Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x);
  const y = Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y);
  const z = Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z);
  return Math.hypot(x, y, z);
}

function glassDistances(bounds: Box3, zone: ClearanceZones): [ClearanceSurface, number][] {
  return [
    ['left', bounds.min.x + zone.halfLength],
    ['right', zone.halfLength - bounds.max.x],
    ['front', zone.halfWidth - bounds.max.z],
    ['back', bounds.min.z + zone.halfWidth],
  ];
}

function overflowDistance(root: Object3D, obstacle: Box3, transform: Matrix4, margin: number, testContainment: boolean) {
  let nearest = Math.max(epsilon, margin);
  let found = false;
  const containingHits: number[] = [];
  const center = obstacle.getCenter(new Vector3());
  const partBounds = new Box3();
  const inverse = new Matrix4();
  const boxInPart = new Matrix4();
  const ray = new Ray();
  root.traverseVisible((node) => {
    if (!(node instanceof Mesh) || nearest === 0) return;
    const geometry = node.geometry as BufferGeometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!geometry.boundingBox) return;
    const near = distanceBetweenBounds(partBounds.copy(geometry.boundingBox).applyMatrix4(node.matrixWorld), obstacle) <= nearest + epsilon;
    if (!near && !testContainment) return;

    // Stored scans bake node transforms and placed rock instances use uniform scale.
    const scale = node.matrixWorld.getMaxScaleOnAxis();
    if (scale <= 0) return;
    inverse.copy(node.matrixWorld).invert();
    boxInPart.multiplyMatrices(inverse, transform);
    const tree = getTree(geometry);
    if (near && tree.intersectsBox(box.boundingBox!, boxInPart)) {
      nearest = 0;
      found = true;
      return;
    }
    if (testContainment) {
      ray.origin.copy(center).applyMatrix4(inverse);
      ray.direction.copy(containmentDirection).transformDirection(inverse);
      for (const hit of tree.raycast(ray, DoubleSide)) {
        if (hit.distance > epsilon / scale) containingHits.push(hit.distance * scale);
      }
    }
    const closest = near && tree.closestPointToGeometry(box, boxInPart, undefined, undefined, 0, nearest / scale);
    if (closest) {
      nearest = Math.min(nearest, closest.distance * scale);
      found = true;
    }
  });

  // A closed scan may fully enclose the overflow without any triangles crossing its faces.
  // Deduplicate seam hits from multi-material primitives before the parity check.
  containingHits.sort((a, b) => a - b);
  const crossings = containingHits.filter((distance, index) => index === 0 || distance - containingHits[index - 1] > epsilon);
  if (crossings.length % 2 === 1) return 0;
  return found ? nearest : Infinity;
}

function issue(surface: ClearanceSurface, distance: number): ClearanceIssue {
  return { surface, distanceMm: Math.round(metersToMm(distance) * 10) / 10 };
}

export function analyzeClearance(root: Object3D, zone: ClearanceZones): ClearanceIssue[] {
  const broad = new Box3().setFromObject(root);
  if (broad.isEmpty()) return [];
  const nearGlass = glassDistances(broad, zone).some(([, distance]) => distance < zone.margin - epsilon);
  const nearWaterline = broad.max.y > zone.waterline + epsilon;
  const nearOverflow = zone.overflowBounds && distanceBetweenBounds(broad, zone.overflowBounds) <= zone.margin + epsilon;

  const findings: ClearanceIssue[] = [];
  if (nearGlass || nearWaterline) {
    // The rotated local AABB is only a broad phase. Transform actual rock vertices for each plane.
    const exact = new Box3().setFromObject(root, true);
    for (const [surface, distance] of glassDistances(exact, zone)) {
      if (distance < zone.margin - epsilon) findings.push(issue(surface, distance));
    }
    if (exact.max.y > zone.waterline + epsilon) findings.push(issue('waterline', zone.waterline - exact.max.y));
  }
  if (nearOverflow && zone.overflowBounds && zone.overflowMatrix) {
    const distance = overflowDistance(root, zone.overflowBounds, zone.overflowMatrix, zone.margin, broad.containsBox(zone.overflowBounds));
    if (distance <= epsilon || distance < zone.margin - epsilon) findings.push(issue('overflow', distance));
  }

  return findings.sort((a, b) => a.distanceMm - b.distanceMm);
}
