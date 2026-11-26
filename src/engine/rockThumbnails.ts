import {
  AmbientLight,
  Color,
  DirectionalLight,
  Mesh,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import type { BufferGeometry, Material, WebGLRenderer } from 'three';

export function renderRockThumbnails<Id extends string>(
  renderer: WebGLRenderer,
  geometries: ReadonlyMap<Id, BufferGeometry>,
  material: Material | Material[],
  resolution = 192,
) {
  const thumbnails: Partial<Record<Id, string>> = {};
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = resolution;
  const context = canvas.getContext('2d');
  if (!context) return thumbnails;

  const scene = new Scene();
  const camera = new PerspectiveCamera(33, 1, 0.001, 10);
  const view = new Vector3(.55, .39, 1).normalize();
  const key = new DirectionalLight('#fff2df', 2.35);
  const rim = new DirectionalLight('#a9d8dd', 1.25);
  key.position.set(-.7, 1.5, .8);
  rim.position.set(.5, .44, -.8);
  scene.add(new AmbientLight('#e2e5ef', 1.15), key, rim);
  const target = new WebGLRenderTarget(resolution, resolution, { samples: 4, colorSpace: SRGBColorSpace });
  const pixels = new Uint8Array(resolution * resolution * 4);
  const image = context.createImageData(resolution, resolution);
  const previousTarget = renderer.getRenderTarget();
  const previousClear = renderer.getClearColor(new Color());
  const previousAlpha = renderer.getClearAlpha();

  try {
    renderer.setClearColor('#000000', 0);
    for (const [id, geometry] of geometries) {
      // Pixel readback binds the resolved framebuffer, so rebind the multisampled target.
      renderer.setRenderTarget(target);
      const rock = new Mesh(geometry, material);
      const bounds = geometry.boundingBox!;
      const center = bounds.getCenter(new Vector3());
      const radius = bounds.getSize(new Vector3()).length() / 2;
      camera.near = radius / 100;
      camera.far = radius * 10;
      camera.updateProjectionMatrix();
      camera.position.copy(center).addScaledVector(view, radius * 3.25);
      camera.lookAt(center);
      scene.add(rock);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, resolution, resolution, pixels);
      scene.remove(rock);

      const stride = resolution * 4;
      for (let row = 0; row < resolution; row++) {
        const start = row * stride;
        image.data.set(pixels.subarray(start, start + stride), (resolution - 1 - row) * stride);
      }
      context.putImageData(image, 0, 0);
      thumbnails[id] = canvas.toDataURL('image/png');
    }
  } finally {
    renderer.setRenderTarget(previousTarget);
    renderer.setClearColor(previousClear, previousAlpha);
    target.dispose();
  }

  return thumbnails;
}
