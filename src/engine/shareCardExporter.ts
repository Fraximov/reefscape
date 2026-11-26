import {
  Color, Mesh, OrthographicCamera, PerspectiveCamera, SRGBColorSpace, Vector3, WebGLRenderTarget,
} from 'three';
import type { Material, Object3D } from 'three';
import { directions, fieldOfView, getFraming } from '../components/viewport/CameraController';
import { reefLights } from '../data/reefLighting';
import type { ReefProject } from '../types/schema';
import { formatLength, mmToMeters, nominalVolumeLiters } from '../utils/units';
import { viewportSession } from './viewportSession';

const cardWidth = 1920;
const cardHeight = 1376;
const width = 900;
const height = 544;
const padding = 42;
const columns = [padding, cardWidth - padding - width];
const rows = [158, 752];
const background = '#12232b';

function title(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, weight = 500) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillText(text, x, y);
}

export async function makeShareCard(project: ReefProject): Promise<Blob> {
  const { renderer, scene } = viewportSession;
  if (!renderer || !scene) throw new Error('Wait for the 3D viewport to load before exporting a share card.');
  if (project.placedRocks.some((rock) => rock.visible && !viewportSession.rocks.has(rock.instanceId))) {
    throw new Error('Wait for all placed scans to load before exporting.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = cardWidth;
  canvas.height = cardHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The browser could not create a PNG canvas.');

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, cardWidth, cardHeight);
  title(ctx, 'ReefScape', padding, 65, 55, '#e7f5f1', 700);
  title(ctx, 'Rate My Scape', padding + 2, 109, 29, '#9de4d0', 560);
  ctx.textAlign = 'right';
  title(ctx, project.tank.name, cardWidth - padding, 77, 34, '#c3d6da', 550);
  ctx.textAlign = 'left';

  const target = new WebGLRenderTarget(width, height, { colorSpace: SRGBColorSpace, samples: 4 });
  const pixels = new Uint8Array(width * height * 4);
  const image = ctx.createImageData(width, height);
  const previousTarget = renderer.getRenderTarget();
  const previousFace = renderer.getActiveCubeFace();
  const previousMip = renderer.getActiveMipmapLevel();
  const previousClear = renderer.getClearColor(new Color());
  const previousAlpha = renderer.getClearAlpha();
  const hidden: Object3D[] = [];
  const materials = new Map<Mesh, Material | Material[]>();
  const { length, width: depth, height: tankHeight } = project.tank.innerDimensionsMm;
  const size = { length: mmToMeters(length), width: mmToMeters(depth), height: mmToMeters(tankHeight), glass: mmToMeters(project.tank.glassThicknessMm) };
  const aspect = width / height;
  const subject = new Vector3(0, size.height / 2, 0);
  const views = [
    { view: 'front', label: 'Front', x: columns[0], y: rows[0] },
    { view: 'top', label: 'Top', x: columns[1], y: rows[0] },
    { view: 'isometric', label: '3/4 perspective', x: columns[0], y: rows[1] },
  ] as const;

  try {
    scene.traverse((node) => {
      if (node.userData.hideOnShareCard && node.visible) {
        hidden.push(node);
        node.visible = false;
      }
      if (node instanceof Mesh && node.userData.shareCardMaterial && node.material !== node.userData.shareCardMaterial) {
        materials.set(node, node.material);
        node.material = node.userData.shareCardMaterial;
      }
    });
    renderer.setClearColor('#243e48', 1);
    for (const { view, label, x, y } of views) {
      const direction = new Vector3(...directions[view]).normalize();
      const { distance, halfHeight } = getFraming(size, direction, aspect);
      const camera = view === 'isometric'
        ? new PerspectiveCamera(fieldOfView, aspect, .005, 100)
        : new OrthographicCamera(-halfHeight * aspect, halfHeight * aspect, halfHeight, -halfHeight, .005, 100);
      camera.position.copy(subject).addScaledVector(direction, distance);
      camera.lookAt(subject);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
      const stride = width * 4;
      for (let row = 0; row < height; row++) {
        image.data.set(pixels.subarray(row * stride, (row + 1) * stride), (height - row - 1) * stride);
      }
      ctx.putImageData(image, x, y);
      ctx.fillStyle = '#16303b';
      ctx.fillRect(x + 22, y + 21, label.length > 6 ? 242 : 113, 50);
      title(ctx, label, x + 39, y + 55, 27, '#def1ed', 640);
    }
  } finally {
    for (const node of hidden) node.visible = true;
    for (const [node, material] of materials) node.material = material;
    renderer.setRenderTarget(previousTarget, previousFace, previousMip);
    renderer.setClearColor(previousClear, previousAlpha);
    target.dispose();
  }

  const x = columns[1];
  const y = rows[1];
  ctx.fillStyle = '#1b333e';
  ctx.fillRect(x, y, width, height);
  title(ctx, 'Tank dimensions', x + 46, y + 83, 36, '#e5f3ef', 650);
  const dims = [length, depth, tankHeight].map((value) => formatLength(value, project.units));
  title(ctx, `${dims.join(' × ')} ${project.units}`, x + 46, y + 148, 50, '#a3ead7', 650);
  title(ctx, 'Length × depth × height', x + 48, y + 198, 29, '#b9cccf');
  ctx.fillStyle = '#4b6771';
  ctx.fillRect(x + 46, y + 247, width - 92, 2);

  const visible = project.placedRocks.filter((rock) => rock.visible);
  const volume = nominalVolumeLiters(project.tank.innerDimensionsMm).toLocaleString('en', { maximumFractionDigits: 1 });
  const lights = reefLights(project.tank, project.lights).filter((light) => light.enabled && light.intensity > 0).length;
  const stats = [[String(visible.length), 'Visible rocks'], [`${volume} L`, 'Internal volume'], [String(lights), 'Active reef LEDs']];
  stats.forEach(([value, label], index) => {
    const left = x + 48 + index * 270;
    title(ctx, value, left, y + 342, 46, '#e5f3ef', 680);
    title(ctx, label, left, y + 399, 26, '#b9cccf');
  });

  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => blob ? resolve(blob) : reject(new Error('The browser could not encode the share card.')), 'image/png',
  ));
}
