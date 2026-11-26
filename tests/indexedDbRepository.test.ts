import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { projectRepository, rockLibraryRepository } from '../src/storage/indexedDbRepository';
import type { StudioLayout } from '../src/storage/repository';
import { useStudioStore } from '../src/store/useStudioStore';
import type { RockAsset } from '../src/types/schema';

const initialProject = useStudioStore.getInitialState().project;

describe('local ReefScape storage', () => {
  it('restores the last project or the separate layout pinned to the current tab', async () => {
    const first: StudioLayout = {
      project: { ...initialProject, id: 'first' },
      wet: false,
      projection: 'orthographic',
      view: 'top',
    };
    const second: StudioLayout = {
      ...first,
      project: { ...initialProject, id: 'second', units: 'in' },
      wet: true,
    };
    await projectRepository.save(first);
    await projectRepository.save(second);

    expect(await projectRepository.load()).toEqual(second);
    expect(await projectRepository.load('first')).toEqual(first);
  });

  it('stores the asset metadata and canonical model together', async () => {
    const asset: RockAsset = {
      id: 'scan-test',
      blobKey: 'model-scan-test',
      name: 'Measured stone',
      source: 'user-upload',
      dimensionsMm: { x: 50, y: 60, z: 75 },
      calibrationScale: 0.01,
      triangleCount: 100,
      createdAt: '2026-11-26T00:00:00.000Z',
    };
    const model = new Blob([new Uint8Array([103, 108, 84, 70, 2, 0, 0, 0])], { type: 'model/gltf-binary' });
    await rockLibraryRepository.save(asset, model);

    expect(await rockLibraryRepository.list()).toContainEqual(asset);
    const saved = await rockLibraryRepository.loadModel(asset.blobKey!);
    expect(saved?.type).toBe('model/gltf-binary');
    expect(await saved?.arrayBuffer()).toEqual(await model.arrayBuffer());
  });
});
