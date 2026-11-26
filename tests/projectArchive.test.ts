import { describe, expect, it, vi } from 'vitest';
import { createProjectArchive, readProjectArchive } from '../src/engine/projectArchive';
import type { StudioLayout } from '../src/storage/repository';
import { useStudioStore } from '../src/store/useStudioStore';
import type { RockAsset } from '../src/types/schema';

const project = useStudioStore.getInitialState().project;
const asset: RockAsset = {
  id: 'scan', blobKey: 'blob', name: 'Measured rock', source: 'user-upload',
  dimensionsMm: { x: 200, y: 160, z: 170 }, calibrationScale: .01, triangleCount: 250,
  createdAt: '2026-11-26T00:00:00Z',
};
const layout: StudioLayout = {
  project: {
    ...project,
    placedRocks: [{ instanceId: 'rock', assetId: 'scan', name: 'Measured rock', position: [.1, .035, 0], rotation: [0, .2, 0], scale: 1, locked: true, visible: false, buildStep: 1 }],
  },
  wet: false, projection: 'orthographic', view: 'top',
  overlays: { clearance: true, growth: false, thirds: true },
};
const data = new ArrayBuffer(24);
const view = new DataView(data);
[0x46546c67, 2, data.byteLength, 4, 0x4e4f534a, 0x20207d7b].forEach((value, index) => view.setUint32(index * 4, value, true));
const model = new Blob([data], { type: 'model/gltf-binary' });
const library = { list: vi.fn(), save: vi.fn(), loadModel: vi.fn().mockResolvedValue(model) };

describe('portable ReefScape projects', () => {
  it('round-trips poses, settings, and embedded scans under independent IDs', async () => {
    const file = await createProjectArchive(layout, [asset], library);
    const restored = await readProjectArchive(file);
    expect(restored.layout.project.id).not.toBe(project.id);
    expect(restored.layout.project.placedRocks[0]).toEqual({ ...layout.project.placedRocks[0], assetId: restored.models[0].asset.id });
    expect(restored.layout.overlays).toEqual(layout.overlays);
    expect(restored.layout.projection).toBe('orthographic');
    expect(restored.layout.project.lights).toHaveLength(1);
    expect(await restored.models[0].model.arrayBuffer()).toEqual(data);
    expect(restored.models[0].asset.blobKey).not.toBe(asset.blobKey);
  });

  it('rejects a file missing a referenced scan or an unsupported schema', async () => {
    await expect(readProjectArchive(new Blob([JSON.stringify({ format: 'reefscape', version: 1, layout, scans: [] })]))).rejects.toThrow('missing an embedded scan');
    await expect(readProjectArchive(new Blob([JSON.stringify({ format: 'reefscape', version: 2 })]))).rejects.toThrow('supported .reefscape.json');
  });
});
