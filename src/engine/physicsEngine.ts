import RAPIER from '@dimforge/rapier3d-compat';
import type { RigidBody } from '@dimforge/rapier3d-compat';
import { Box3, Euler, MathUtils, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import type { Object3D } from 'three';
import { overflowLayout } from '../data/tankGeometry';
import type { PlacedRock, TankConfig } from '../types/schema';
import { metersToMm, mmToMeters } from '../utils/units';

export type RockPose = Pick<PlacedRock, 'position' | 'rotation'>;
export type PhysicsMode = 'drop' | 'stability';
export interface StabilityFlag { id: string; movementMm: number; rotationDeg: number }
export interface PhysicsResult { poses: Record<string, RockPose>; flags: StabilityFlag[] }

export const movementLimitMm = 15;
export const rotationLimitDeg = 8;
const stepSeconds = 1 / 60;
export const colliderVertexLimit = 3_000;
let initialization: Promise<void> | undefined;

export function sampleColliderVertices(points: Float32Array) {
  const count = points.length / 3;
  if (count <= colliderVertexLimit) return points;
  const extrema = [0, 0, 0, 0, 0, 0];
  for (let vertex = 1; vertex < count; vertex++) {
    for (let axis = 0; axis < 3; axis++) {
      const value = points[vertex * 3 + axis];
      if (value < points[extrema[axis] * 3 + axis]) extrema[axis] = vertex;
      if (value > points[extrema[axis + 3] * 3 + axis]) extrema[axis + 3] = vertex;
    }
  }
  const wanted = new Set(extrema);
  const stride = (count - 1) / (colliderVertexLimit - 6);
  for (let sample = 0; wanted.size < colliderVertexLimit; sample++) {
    // After the uniform pass, fill any slots taken by shared extrema.
    wanted.add(sample < colliderVertexLimit - 6 ? Math.floor(sample * stride) : sample - (colliderVertexLimit - 6));
  }
  const result = new Float32Array(wanted.size * 3);
  let offset = 0;
  for (const index of wanted) {
    result[offset++] = points[index * 3];
    result[offset++] = points[index * 3 + 1];
    result[offset++] = points[index * 3 + 2];
  }
  return result;
}

export function colliderVertices(root: Object3D) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const matrix = new Matrix4();
  const point = new Vector3();
  const parts: Float32Array[] = [];
  let length = 0;
  root.traverseVisible((node) => {
    if (!(node instanceof Mesh)) return;
    const positions = node.geometry.getAttribute('position');
    if (!positions) return;
    matrix.multiplyMatrices(inverse, node.matrixWorld);
    const vertices = new Float32Array(positions.count * 3);
    for (let index = 0; index < positions.count; index++) {
      point.set(positions.getX(index), positions.getY(index), positions.getZ(index)).applyMatrix4(matrix);
      point.toArray(vertices, index * 3);
    }
    parts.push(vertices);
    length += vertices.length;
  });
  const result = new Float32Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return sampleColliderVertices(result);
}

function addTankColliders(world: RAPIER.World, tank: TankConfig) {
  const { length, width, height } = tank.innerDimensionsMm;
  const x = mmToMeters(length) / 2;
  const z = mmToMeters(width) / 2;
  const y = mmToMeters(height);
  const sand = mmToMeters(tank.sandDepthMm);
  const thickness = Math.max(.015, mmToMeters(tank.glassThicknessMm));
  function fixed(hx: number, hy: number, hz: number, px: number, py: number, pz: number) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(px, py, pz).setFriction(.82));
  }

  fixed(x + thickness, thickness, z + thickness, 0, sand - thickness, 0);
  for (const side of [-1, 1]) {
    fixed(thickness / 2, y / 2, z + thickness, side * (x + thickness / 2), y / 2, 0);
    fixed(x + thickness, y / 2, thickness / 2, 0, y / 2, side * (z + thickness / 2));
  }
  const overflow = overflowLayout(tank);
  if (overflow) fixed(overflow.length / 2, overflow.height / 2, overflow.depth / 2, overflow.x, overflow.height / 2, overflow.z);
}

interface MovingRock {
  rock: PlacedRock;
  body: RigidBody;
  originalPosition: Vector3;
  originalRotation: Quaternion;
  movementMm: number;
  rotationDeg: number;
}

function createRockBody(world: RAPIER.World, rock: PlacedRock, root: Object3D, vertices: Float32Array, dynamic: boolean, floor: number) {
  const [x, y, z] = rock.position;
  const orientation = new Quaternion().setFromEuler(new Euler(...rock.rotation));
  const bounds = new Box3().setFromObject(root, true);
  const lift = dynamic ? Math.max(0, floor - bounds.min.y) : 0;
  const descriptor = dynamic
    ? RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setLinearDamping(.38).setAngularDamping(1.5)
    : RAPIER.RigidBodyDesc.fixed();
  const body = world.createRigidBody(descriptor.setTranslation(x, y + lift, z).setRotation(orientation));
  const points = rock.scale === 1 ? vertices : vertices.map((coordinate) => coordinate * rock.scale);
  const hull = RAPIER.ColliderDesc.convexHull(points);
  if (!hull) throw new Error(`“${rock.name}” needs a 3D mesh with volume for the gravity test.`);
  world.createCollider(hull.setFriction(.77).setRestitution(0), body);
  return { body, originalPosition: new Vector3(x, y, z), originalRotation: orientation, movementMm: 0, rotationDeg: 0, rock };
}

function recordMovement(bodies: MovingRock[], position: Vector3, rotation: Quaternion) {
  for (const body of bodies) {
    position.copy(body.body.translation());
    rotation.copy(body.body.rotation()).normalize();
    body.movementMm = Math.max(body.movementMm, metersToMm(position.distanceTo(body.originalPosition)));
    body.rotationDeg = Math.max(body.rotationDeg, MathUtils.radToDeg(rotation.angleTo(body.originalRotation)));
  }
}

export async function simulateRocks(
  tank: TankConfig,
  rocks: PlacedRock[],
  objects: ReadonlyMap<string, Object3D>,
  mode: PhysicsMode,
  selectedId?: string,
): Promise<PhysicsResult> {
  initialization ??= RAPIER.init().catch((error: unknown) => {
    initialization = undefined;
    throw error;
  });
  await initialization;

  const visible = rocks.filter((rock) => rock.visible);
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  try {
    world.timestep = stepSeconds;
    world.numSolverIterations = 10;
    addTankColliders(world, tank);
    const floor = mmToMeters(tank.sandDepthMm);
    const moving: MovingRock[] = [];
    const geometry = new Map<string, Float32Array>();
    for (const rock of visible) {
      const root = objects.get(rock.instanceId);
      if (!root) throw new Error(`Wait for “${rock.name}” to load before testing gravity.`);
      let points = geometry.get(rock.assetId);
      if (!points) {
        points = colliderVertices(root);
        geometry.set(rock.assetId, points);
      }
      const dynamic = !rock.locked && (mode === 'stability' || rock.instanceId === selectedId);
      const body = createRockBody(world, rock, root, points, dynamic, floor);
      if (dynamic) moving.push(body);
    }
    if (!moving.length) throw new Error('Select a visible, unlocked rock or unlock rocks before testing gravity.');

    const position = new Vector3();
    const rotation = new Quaternion();
    const angles = new Euler();
    const steps = mode === 'drop' ? 120 : 180;
    for (let step = 0; step < steps; step++) {
      world.step();
      if (mode === 'stability') recordMovement(moving, position, rotation);
      if (mode === 'drop' && step >= 20 && moving[0].body.isSleeping()) break;
      if (step % 20 === 19) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    if (mode === 'drop') {
      const body = moving[0].body;
      const end = body.translation();
      const speed = position.copy(body.linvel()).length();
      const spin = position.copy(body.angvel()).length();
      const { length, width } = tank.innerDimensionsMm;
      if (end.y < floor - .02 || Math.abs(end.x) > mmToMeters(length) / 2 ||
          Math.abs(end.z) > mmToMeters(width) / 2 || speed > .035 || spin > .2) {
        throw new Error('The rock did not settle inside the tank. Try moving it over a clear spot or a support rock.');
      }
    }

    const poses: Record<string, RockPose> = {};
    const flags: StabilityFlag[] = [];
    for (const item of moving) {
      position.copy(item.body.translation());
      angles.setFromQuaternion(rotation.copy(item.body.rotation()).normalize());
      poses[item.rock.instanceId] = { position: position.toArray(), rotation: [angles.x, angles.y, angles.z] };
      if (item.movementMm > movementLimitMm || item.rotationDeg > rotationLimitDeg) {
        flags.push({ id: item.rock.instanceId, movementMm: item.movementMm, rotationDeg: item.rotationDeg });
      }
    }
    flags.sort((a, b) => b.movementMm - a.movementMm);
    return { poses, flags };
  } finally {
    world.free();
  }
}
