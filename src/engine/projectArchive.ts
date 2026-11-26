import { defaultOverlays, reefLights } from '../data/reefLighting';
import { getStarterRock } from '../data/starterRocks';
import { isCoralZone } from '../data/coralZones';
import type { SavedRockModel, StudioLayout } from '../storage/repository';
import type { RockLibraryRepository } from '../storage/repository';
import type { ReefProject, RockAsset } from '../types/schema';

const format = 'reefscape';
const version = 1;
const views = new Set(['front', 'top', 'left', 'right', 'isometric']);

async function encodeModel(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 16384) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 16384)));
  }
  return btoa(chunks.join(''));
}

export async function createProjectArchive(layout: StudioLayout, assets: RockAsset[], library: RockLibraryRepository) {
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const used = new Set(layout.project.placedRocks.map((rock) => rock.assetId));
  const scans = [];
  for (const id of used) {
    if (getStarterRock(id)) continue;
    const asset = byId.get(id);
    if (!asset?.blobKey) throw new Error('A placed scan is missing from your local rock library.');
    const blob = await library.loadModel(asset.blobKey);
    if (!blob) throw new Error(`The model for “${asset.name}” is missing from browser storage.`);
    scans.push({ asset, glb: await encodeModel(blob) });
  }
  const { project } = layout;
  const portableLayout = { ...layout, project: { ...project, lights: reefLights(project.tank, project.lights) } };
  return new Blob([JSON.stringify({ format, version, layout: portableLayout, scans })], { type: 'application/json' });
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('The project file contains invalid data.');
  return value as Record<string, unknown>;
}

function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('The project file contains an invalid list.');
  return value;
}

function name(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function inRange(value: unknown, min: number, max = Infinity): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function vector(value: unknown) {
  return Array.isArray(value) && value.length === 3 && value.every((item) => inRange(item, -Infinity));
}

function dimensions(value: Record<string, unknown>, keys: string[], min: number, max = Infinity) {
  return keys.every((key) => inRange(value[key], min, max));
}

function validateLayout(value: unknown): StudioLayout {
  const layout = record(value);
  const project = record(layout.project);
  const tank = record(project.tank);
  const inner = record(tank.innerDimensionsMm);
  const overflow = record(tank.overflowBox);
  if (
    typeof layout.wet !== 'boolean' || !views.has(String(layout.view)) ||
    (layout.projection !== 'perspective' && layout.projection !== 'orthographic') ||
    project.schemaVersion !== 1 || !name(project.name) ||
    (project.units !== 'mm' && project.units !== 'in') ||
    !name(tank.name) || !name(tank.id) || (tank.presetId !== undefined && !name(tank.presetId)) ||
    !dimensions(inner, ['length', 'width', 'height'], 100, 5000) ||
    !inRange(tank.glassThicknessMm, 0, 100) || !inRange(tank.clearanceMarginMm, 0, 1000) ||
    !inRange(tank.waterlineOffsetMm, 0, Number(inner.height)) || !inRange(tank.sandDepthMm, 0, Number(inner.height)) ||
    tank.sandDepthMm + tank.waterlineOffsetMm > Number(inner.height) - 10 + 1e-8 ||
    !dimensions(overflow, ['lengthMm', 'depthMm'], 1, 5000) ||
    typeof overflow.enabled !== 'boolean' || !['back-left', 'back-center', 'back-right'].includes(String(overflow.placement))
  ) throw new Error('The project contains invalid tank or viewport settings.');

  const ids = new Set<string>();
  for (const item of list(project.placedRocks)) {
    const rock = record(item);
    if (!name(rock.instanceId) || ids.has(rock.instanceId) || !name(rock.assetId) || !name(rock.name) ||
        !vector(rock.position) || !vector(rock.rotation) || !inRange(rock.scale, Number.MIN_VALUE) ||
        typeof rock.locked !== 'boolean' || typeof rock.visible !== 'boolean' || !inRange(rock.buildStep, 0)) {
      throw new Error('The project contains an invalid rock placement.');
    }
    ids.add(rock.instanceId);
  }
  const pinIds = new Set<string>();
  if (project.coralPins !== undefined) {
    for (const item of list(project.coralPins)) {
      const pin = record(item);
      if (!name(pin.id) || pinIds.has(pin.id) || !name(pin.rockId) || !ids.has(pin.rockId) ||
          !isCoralZone(pin.zone) || !vector(pin.position) || !vector(pin.normal) ||
          !inRange(pin.growthRadius, .005, .5)) throw new Error('The project contains an invalid coral pin.');
      pinIds.add(pin.id);
    }
  }

  const lights = list(project.lights);
  const lightIds = new Set<string>();
  if (lights.length > 2) throw new Error('The project file has more than two reef lights.');
  for (const item of lights) {
    const light = record(item);
    if (!name(light.id) || lightIds.has(light.id) || !name(light.name) || !vector(light.position) ||
        !inRange(light.intensity, 0, 3) || !inRange(light.beamAngleDeg, 45, 120) ||
        !inRange(light.kelvin, 10_000, 20_000) || typeof light.enabled !== 'boolean') {
      throw new Error('The project contains an invalid light fixture.');
    }
    lightIds.add(light.id);
  }

  const overlays = layout.overlays === undefined ? defaultOverlays : record(layout.overlays);
  if (typeof overlays.clearance !== 'boolean' || typeof overlays.growth !== 'boolean' || typeof overlays.thirds !== 'boolean') {
    throw new Error('The project contains invalid overlay preferences.');
  }

  return {
    project: project as unknown as ReefProject,
    wet: layout.wet,
    view: layout.view as StudioLayout['view'],
    projection: layout.projection,
    overlays: { clearance: overlays.clearance, growth: overlays.growth, thirds: overlays.thirds },
  };
}

function decodeGlb(data: string) {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    const ascii = atob(data);
    bytes = new Uint8Array(ascii.length);
    for (let index = 0; index < ascii.length; index++) bytes[index] = ascii.charCodeAt(index);
  } catch {
    throw new Error('An embedded scan could not be decoded.');
  }
  const header = new DataView(bytes.buffer);
  if (bytes.length < 20 || header.getUint32(0, true) !== 0x46546c67 ||
      header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== bytes.length) {
    throw new Error('An embedded scan is not a valid GLB.');
  }
  return new Blob([bytes], { type: 'model/gltf-binary' });
}

export async function readProjectArchive(file: Blob, options: { preserveIds?: boolean } = {}) {
  let payload: unknown;
  try { payload = JSON.parse(await file.text()); }
  catch { throw new Error('This file could not be read as a ReefScape project.'); }
  const envelope = record(payload);
  if (envelope.format !== format || envelope.version !== version) {
    throw new Error('Choose a supported .reefscape.json project file.');
  }

  const layout = validateLayout(envelope.layout);
  const scans = new Map<string, SavedRockModel>();
  const requiredScans = new Set(layout.project.placedRocks.map((rock) => rock.assetId).filter((id) => !getStarterRock(id)));
  for (const item of list(envelope.scans)) {
    const scan = record(item);
    const raw = record(scan.asset);
    const bounds = record(raw.dimensionsMm);
    if (!name(raw.id) || !requiredScans.has(raw.id) || scans.has(raw.id) || !name(raw.name) ||
        (raw.source !== 'user-upload' && raw.source !== 'ios-companion') ||
        !dimensions(bounds, ['x', 'y', 'z'], 0) || !inRange(raw.calibrationScale, Number.MIN_VALUE) ||
        !inRange(raw.triangleCount, 1) || typeof scan.glb !== 'string') {
      throw new Error('The project contains an invalid scan entry.');
    }
    const key = options.preserveIds ? raw.id : crypto.randomUUID();
    const model = decodeGlb(scan.glb);
    const asset: RockAsset = {
      id: key, blobKey: key, name: raw.name, source: raw.source,
      dimensionsMm: { x: Number(bounds.x), y: Number(bounds.y), z: Number(bounds.z) },
      calibrationScale: raw.calibrationScale, triangleCount: raw.triangleCount,
      createdAt: name(raw.createdAt) ? raw.createdAt : new Date().toISOString(),
      thumbnailDataUrl: typeof raw.thumbnailDataUrl === 'string' && raw.thumbnailDataUrl.startsWith('data:image/png;base64,')
        ? raw.thumbnailDataUrl : undefined,
    };
    scans.set(raw.id, { asset, model });
  }

  if ([...requiredScans].some((id) => !scans.has(id))) throw new Error('The project is missing an embedded scan.');

  return {
    layout: {
      ...layout,
      project: {
        ...layout.project,
        id: options.preserveIds ? layout.project.id : crypto.randomUUID(),
        tank: options.preserveIds ? layout.project.tank : { ...layout.project.tank, id: crypto.randomUUID() },
        updatedAt: options.preserveIds ? layout.project.updatedAt : new Date().toISOString(),
        placedRocks: layout.project.placedRocks.map((rock) => ({
          ...rock, assetId: scans.get(rock.assetId)?.asset.id ?? rock.assetId,
        })),
      },
    },
    models: [...scans.values()],
  };
}
