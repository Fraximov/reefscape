import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

export const maximumTrimPercent = 30;

export function trimRockGeometry(source: BufferGeometry, cut: number) {
  const position = source.getAttribute('position');
  const sourceIndex = source.getIndex();
  const count = sourceIndex?.count ?? position.count;
  const groups = source.groups.length ? source.groups : [{ start: 0, count, materialIndex: 0 }];
  const attributes = Object.entries(source.attributes)
    .filter(([name]) => name === 'position' || /^(color|uv[123]?)$/.test(name))
    .map(([name, input]) => ({ name, input, data: [] as number[] }));
  const indices: number[] = [];
  const newGroups: { start: number; count: number; material: number }[] = [];
  const remapped = new Int32Array(position.count).fill(-1);
  const intersections = new Map<number, Map<number, number>>();
  let vertexCount = 0;

  function writeVertex(a: number, b = a, fraction = 0) {
    for (const { name, input, data } of attributes) {
      for (let channel = 0; channel < input.itemSize; channel++) {
        const value = input.getComponent(a, channel);
        data.push(a === b ? value : name === 'position' && channel === 1
          ? cut : value + (input.getComponent(b, channel) - value) * fraction);
      }
    }
    return vertexCount++;
  }

  function originalIndex(index: number) {
    if (remapped[index] < 0) remapped[index] = writeVertex(index);
    return remapped[index];
  }

  function intersectionIndex(a: number, b: number) {
    const low = Math.min(a, b);
    const high = Math.max(a, b);
    let neighbors = intersections.get(low);
    if (!neighbors) intersections.set(low, neighbors = new Map());
    let index = neighbors.get(high);
    if (index === undefined) {
      const y = position.getY(a);
      index = writeVertex(a, b, (cut - y) / (position.getY(b) - y));
      neighbors.set(high, index);
    }
    return index;
  }

  for (const { start, count: groupCount, materialIndex } of groups) {
    const from = indices.length;
    const end = Math.min(start + groupCount, count, source.drawRange.start + source.drawRange.count);
    for (let offset = Math.max(start, source.drawRange.start); offset + 2 < end; offset += 3) {
      const triangle = [0, 1, 2].map((delta) => sourceIndex?.getX(offset + delta) ?? offset + delta);
      const polygon: number[] = [];
      let previous = triangle[2];
      for (const current of triangle) {
        const a = position.getY(previous) - cut;
        const b = position.getY(current) - cut;
        if ((a < 0 && b > 0) || (a > 0 && b < 0)) polygon.push(intersectionIndex(previous, current));
        if (b >= 0) polygon.push(originalIndex(current));
        previous = current;
      }
      for (let i = 2; i < polygon.length; i++) indices.push(polygon[0], polygon[i - 1], polygon[i]);
    }
    if (indices.length > from) newGroups.push({ start: from, count: indices.length - from, material: materialIndex ?? 0 });
  }

  if (indices.length === 0) throw new Error('The cut removes the entire scan. Reduce the trim amount.');
  const geometry = new BufferGeometry();
  for (const { name, input, data } of attributes) {
    geometry.setAttribute(name, new Float32BufferAttribute(data, input.itemSize));
  }
  geometry.setIndex(indices);
  for (const group of newGroups) geometry.addGroup(group.start, group.count, group.material);
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const center = bounds.getCenter(new Vector3());
  const { x, y, z } = bounds.getSize(new Vector3());
  geometry.translate(-center.x, -bounds.min.y, -center.z);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return { geometry, dimensions: { x, y, z }, triangleCount: indices.length / 3 };
}
