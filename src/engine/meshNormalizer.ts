import { LoadingManager, Mesh, MeshStandardMaterial } from 'three';
import type { Object3D } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import dracoWrapperUrl from 'three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url';
import dracoDecoderUrl from 'three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url';
import { disposeModel } from './modelResources';
import { normalizeRockGeometry } from './normalizeRockGeometry';
import { trimRockGeometry } from './trimRockGeometry';

export type ScanDraft = ReturnType<typeof normalizeRockGeometry> & { name: string; filename: string; dispose: () => void };
export const triangleWarningThreshold = 120_000;
const modelExtension = /\.(glb|gltf|obj|stl)$/i;

function normalizePath(path: string) {
  try { path = decodeURIComponent(path); } catch { /* An unmatched filename is reported below. */ }
  return path.replaceAll('\\', '/').replace(/^\.\//, '');
}

function localResources(files: File[]) {
  const manager = new LoadingManager();
  const urls = new Map<File, string>();
  let failure: Error | undefined;

  manager.setURLModifier((url) => {
    if (/^(data:|blob:)/i.test(url)) return url;
    const path = normalizePath(url);
    const basename = path.split('/').at(-1);
    const file = files.find((entry) => normalizePath(entry.webkitRelativePath || entry.name) === path)
      ?? files.find((entry) => entry.name === basename);
    if (!file) {
      failure = new Error(`Missing companion file "${basename ?? path}". Select it together with the model.`);
      throw failure;
    }
    let localUrl = urls.get(file);
    if (!localUrl) {
      localUrl = URL.createObjectURL(file);
      urls.set(file, localUrl);
    }
    return localUrl;
  });
  manager.onError = () => { failure ??= new Error('A model texture or companion file could not be read.'); };
  return {
    manager,
    failure: () => failure,
    release: () => { for (const url of urls.values()) URL.revokeObjectURL(url); },
  };
}

async function parseGltf(data: string | ArrayBuffer, manager: LoadingManager, compressed = false) {
  const loader = new GLTFLoader(manager);
  if (!compressed) return (await loader.parseAsync(data, '')).scene;

  const decoderAssets = new LoadingManager();
  decoderAssets.setURLModifier((url) => url.endsWith('.wasm') ? dracoDecoderUrl : dracoWrapperUrl);
  const draco = new DRACOLoader(decoderAssets).setDecoderConfig({ type: 'wasm' });
  loader.setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
  try {
    return (await loader.parseAsync(data, '')).scene;
  } finally {
    draco.dispose();
  }
}

async function parseObj(model: File, companions: File[], manager: LoadingManager) {
  const loader = new OBJLoader(manager);
  const text = await model.text();
  const library = text.match(/^\s*mtllib[ \t]+(.+?)\s*$/im)?.[1];
  const basename = library && normalizePath(library).split('/').at(-1);
  const materialFile = companions.find((file) => file.name === basename)
    ?? companions.find((file) => /\.mtl$/i.test(file.name));
  if (!materialFile) return { root: loader.parse(text), preserveMaterials: false };

  const materials = new MTLLoader(manager).parse(await materialFile.text(), '');
  loader.setMaterials(materials);
  const marker = model.name;
  const resources = new Promise<void>((resolve) => { manager.onLoad = () => resolve(); });
  manager.itemStart(marker);
  let root;
  try {
    root = loader.parse(text);
  } finally {
    manager.itemEnd(marker);
  }
  await resources;
  return { root, preserveMaterials: true };
}

export async function prepareScan(files: File[]): Promise<ScanDraft> {
  const models = files.filter((file) => modelExtension.test(file.name));
  if (!models.length) throw new Error('Choose a GLB, GLTF, OBJ, or STL model.');
  if (models.length > 1) throw new Error('Choose one model at a time, along with any companion files.');
  const [model] = models;
  const extension = model.name.match(modelExtension)![1].toLowerCase();
  const companions = files.filter((file) => file !== model);
  const resources = localResources(companions);
  let root: Object3D | undefined;
  let keep;
  let preserveMaterials = true;
  try {
    if (extension === 'stl') {
      const geometry = new STLLoader().parse(await model.arrayBuffer());
      geometry.computeVertexNormals();
      root = new Mesh(geometry, new MeshStandardMaterial());
      preserveMaterials = false;
    } else if (extension === 'obj') {
      ({ root, preserveMaterials } = await parseObj(model, companions, resources.manager));
    } else {
      const data = extension === 'glb' ? await model.arrayBuffer() : (await model.text()).replace(/^\uFEFF/, '');
      root = await parseGltf(data, resources.manager, true);
    }
    if (resources.failure()) throw resources.failure();

    const normalized = normalizeRockGeometry(root, preserveMaterials);
    keep = normalized.mesh.material;
    return {
      ...normalized,
      name: model.name.replace(modelExtension, '').trim() || 'Imported rock',
      filename: model.name,
      dispose: () => disposeModel(normalized.mesh),
    };
  } catch (error) {
    throw resources.failure() ?? error;
  } finally {
    resources.release();
    if (root) disposeModel(root, keep);
  }
}

export function trimScan(draft: ScanDraft, cut: number): ScanDraft {
  const { geometry, dimensions, triangleCount } = trimRockGeometry(draft.mesh.geometry, cut);
  return {
    ...draft,
    mesh: new Mesh(geometry, draft.mesh.material),
    dimensions,
    triangleCount,
    dispose: () => geometry.dispose(),
  };
}

export async function exportCalibratedScan(draft: ScanDraft, scale: number) {
  const geometry = draft.mesh.geometry.clone();
  geometry.scale(scale, scale, scale);
  const mesh = new Mesh(geometry, draft.mesh.material);
  try {
    const binary = await new GLTFExporter().parseAsync(mesh, { binary: true, onlyVisible: true });
    if (!(binary instanceof ArrayBuffer)) throw new Error('The scan could not be converted to GLB.');
    return new Blob([binary], { type: 'model/gltf-binary' });
  } finally {
    geometry.dispose();
  }
}

export async function openSavedScan(blob: Blob) {
  const resources = localResources([]);
  return parseGltf(await blob.arrayBuffer(), resources.manager);
}
