import { BufferGeometry, Material, Texture } from 'three';
import type { Mesh, Object3D } from 'three';

function texturesOf(material: Material) {
  return Object.values(material).filter((value): value is Texture => value instanceof Texture);
}

export function disposeModel(root: Object3D, keep: Material[] = []) {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const keptTextures = new Set(keep.flatMap(texturesOf));
  const discardedTextures = new Set<Texture>();

  root.traverse((node) => {
    const { geometry, material } = node as Mesh;
    if (geometry instanceof BufferGeometry) geometries.add(geometry);
    if (Array.isArray(material)) material.forEach((item) => materials.add(item));
    else if (material instanceof Material) materials.add(material);
  });

  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    if (keep.includes(material)) continue;
    texturesOf(material).forEach((texture) => discardedTextures.add(texture));
    material.dispose();
  }
  const keptImages = new Set([...keptTextures].map((texture) => texture.image));
  const images = new Set<ImageBitmap>();
  for (const texture of discardedTextures) {
    if (keptTextures.has(texture)) continue;
    const image: unknown = texture.image;
    if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap && !keptImages.has(image)) {
      images.add(image);
    }
    texture.dispose();
  }
  for (const image of images) image.close();
}
