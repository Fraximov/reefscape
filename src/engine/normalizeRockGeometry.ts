import {
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import type { Material, Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type RockMaterial = MeshStandardMaterial | MeshBasicMaterial;
type GeometryGroup = { start: number; count: number; materialIndex: number };

function rockMaterial(material: Material | undefined, hasColors: boolean, preserve: boolean): RockMaterial {
  if (preserve && (material instanceof MeshStandardMaterial || material instanceof MeshBasicMaterial)) {
    return material;
  }
  if (preserve && material instanceof MeshPhongMaterial) {
    return new MeshStandardMaterial({
      color: material.color,
      map: material.map,
      normalMap: material.normalMap,
      normalScale: material.normalScale,
      emissive: material.emissive,
      emissiveMap: material.emissiveMap,
      opacity: material.opacity,
      transparent: material.transparent,
      side: material.side,
      roughness: .9,
      vertexColors: hasColors,
    });
  }
  return new MeshStandardMaterial({ color: hasColors ? '#ffffff' : '#c0af97', roughness: .94, vertexColors: hasColors });
}

function floatAttribute(geometry: BufferGeometry, name: string, size: number) {
  const existing = geometry.getAttribute(name);
  const count = geometry.attributes.position.count;
  if (existing instanceof BufferAttribute && existing.array instanceof Float32Array &&
      existing.itemSize === size && !existing.normalized) return existing;

  const array = new Float32Array(count * size);
  if (name === 'color') array.fill(1);
  if (existing) {
    for (let index = 0; index < count; index++) {
      for (let component = 0; component < Math.min(size, existing.itemSize); component++) {
        array[index * size + component] = existing.getComponent(index, component);
      }
    }
  }
  return new Float32BufferAttribute(array, size);
}

export function normalizeRockGeometry(root: Object3D, preserveMaterials: boolean) {
  const parts: BufferGeometry[] = [];
  const materials: RockMaterial[] = [];
  const groups: GeometryGroup[] = [];
  const mappedMaterials = new Map<Material | undefined, Map<boolean, number>>();
  let indexOffset = 0;
  let mesh: Mesh<BufferGeometry, RockMaterial[]> | undefined;

  function materialIndex(source: Material | undefined, hasColors: boolean) {
    let variants = mappedMaterials.get(source);
    if (!variants) {
      variants = new Map();
      mappedMaterials.set(source, variants);
    }
    let index = variants.get(hasColors);
    if (index === undefined) {
      index = materials.push(rockMaterial(source, hasColors, preserveMaterials)) - 1;
      variants.set(hasColors, index);
    }
    return index;
  }

  try {
    root.updateMatrixWorld(true);
    root.traverseVisible((node) => {
      if (!(node instanceof Mesh) || !node.geometry.hasAttribute('position')) return;
      const geometry = (node.geometry as BufferGeometry).clone();
      parts.push(geometry);
      const hasColors = geometry.hasAttribute('color');
      geometry.setAttribute('position', floatAttribute(geometry, 'position', 3));
      if (geometry.hasAttribute('normal')) {
        geometry.setAttribute('normal', floatAttribute(geometry, 'normal', 3));
      }
      // Scans are static surfaces. Keep the attributes needed for shading and textures.
      geometry.morphAttributes = {};
      for (const name of Object.keys(geometry.attributes)) {
        if (!/^(position|normal|color|uv[123]?)$/.test(name)) geometry.deleteAttribute(name);
      }
      geometry.applyMatrix4(node.matrixWorld);
      if (!geometry.attributes.position.array.every((value) => Number.isFinite(value))) {
        throw new Error('The model contains invalid vertex positions.');
      }

      const inputIndex = geometry.getIndex();
      const count = inputIndex?.count ?? geometry.attributes.position.count;
      const ranges = Array.isArray(node.material) && geometry.groups.length
        ? geometry.groups
        : [{ start: 0, count, materialIndex: 0 }];
      const mirrored = node.matrixWorld.determinant() < 0;
      const indices = new Uint32Array(count);
      let written = 0;
      for (const range of ranges) {
        const start = Math.max(0, range.start, geometry.drawRange.start);
        const end = Math.min(count, range.start + range.count, geometry.drawRange.start + geometry.drawRange.count);
        const source = Array.isArray(node.material) ? node.material[range.materialIndex ?? 0] : node.material;
        const from = written;
        for (let vertex = start; vertex + 2 < end; vertex += 3) {
          indices[written++] = inputIndex?.getX(vertex) ?? vertex;
          indices[written++] = inputIndex?.getX(vertex + (mirrored ? 2 : 1)) ?? vertex + (mirrored ? 2 : 1);
          indices[written++] = inputIndex?.getX(vertex + (mirrored ? 1 : 2)) ?? vertex + (mirrored ? 1 : 2);
        }
        if (written > from) groups.push({
          start: indexOffset + from,
          count: written - from,
          materialIndex: materialIndex(source, hasColors),
        });
      }

      geometry.setIndex(new BufferAttribute(indices.subarray(0, written), 1));
      if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals();
      indexOffset += written;
    });

    if (!indexOffset) throw new Error('This file contains no triangle mesh.');
    const attributes = new Map([['position', 3], ['normal', 3]]);
    for (const name of ['color', 'uv', 'uv1', 'uv2', 'uv3']) {
      const size = parts.reduce((max, part) => Math.max(max, part.getAttribute(name)?.itemSize ?? 0), 0);
      if (size) attributes.set(name, size);
    }
    for (const part of parts) {
      for (const [name, size] of attributes) part.setAttribute(name, floatAttribute(part, name, size));
    }

    const merged = mergeGeometries(parts);
    if (!merged) throw new Error('The model contains incompatible geometry.');
    mesh = new Mesh(merged, materials);
    for (const group of groups) merged.addGroup(group.start, group.count, group.materialIndex);
    merged.computeBoundingBox();
    const bounds = merged.boundingBox!;
    const center = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    if (![size.x, size.y, size.z].every(Number.isFinite) || Math.max(size.x, size.y, size.z) <= 0) {
      throw new Error('The model has no measurable dimensions.');
    }
    merged.translate(-center.x, -bounds.min.y, -center.z);
    merged.computeBoundingSphere();

    return {
      mesh,
      dimensions: { x: size.x, y: size.y, z: size.z },
      triangleCount: indexOffset / 3,
    };
  } catch (error) {
    mesh?.geometry.dispose();
    const original = new Set<Material>();
    root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) original.add(material);
    });
    for (const material of materials) if (!original.has(material)) material.dispose();
    throw error;
  } finally {
    for (const part of parts) part.dispose();
  }
}
