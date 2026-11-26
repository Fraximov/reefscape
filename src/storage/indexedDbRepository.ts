import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';
import type { RockAsset } from '../types/schema';
import type { ProjectRepository, RockLibraryRepository, StudioLayout } from './repository';

interface ReefDatabase extends DBSchema {
  layouts: { key: string; value: StudioLayout };
  settings: { key: 'activeLayout'; value: string };
  rockAssets: { key: string; value: RockAsset };
  rockModels: { key: string; value: Blob };
}

let connection: Promise<IDBPDatabase<ReefDatabase>> | undefined;

function database() {
  connection ??= openDB<ReefDatabase>('reefscape-studio', 1, {
    upgrade(db) {
      db.createObjectStore('layouts');
      db.createObjectStore('settings');
      db.createObjectStore('rockAssets');
      db.createObjectStore('rockModels');
    },
    blocking(_currentVersion, _nextVersion, event) {
      (event.target as IDBDatabase).close();
      connection = undefined;
    },
    terminated() {
      connection = undefined;
    },
  }).catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export const projectRepository: ProjectRepository = {
  async load(preferredId) {
    const db = await database();
    const tx = db.transaction(['layouts', 'settings']);
    const layouts = tx.objectStore('layouts');
    const preferred = preferredId ? await layouts.get(preferredId) : undefined;
    const activeId = preferred ? undefined : await tx.objectStore('settings').get('activeLayout');
    const layout = preferred ?? (activeId ? await layouts.get(activeId) : undefined);
    await tx.done;
    if (layout && layout.project.schemaVersion !== 1) {
      throw new Error('This layout requires a newer version of ReefScape.');
    }
    return layout;
  },
  async save(layout) {
    const db = await database();
    const tx = db.transaction(['layouts', 'settings'], 'readwrite');
    await Promise.all([
      tx.objectStore('layouts').put(layout, layout.project.id),
      tx.objectStore('settings').put(layout.project.id, 'activeLayout'),
      tx.done,
    ]);
  },
  async importLayout(layout, models, replace = false) {
    const db = await database();
    const tx = db.transaction(['layouts', 'settings', 'rockAssets', 'rockModels'], 'readwrite');
    await Promise.all([
      tx.objectStore('layouts')[replace ? 'put' : 'add'](layout, layout.project.id),
      tx.objectStore('settings').put(layout.project.id, 'activeLayout'),
      ...models.flatMap(({ asset, model }) => [
        tx.objectStore('rockAssets')[replace ? 'put' : 'add'](asset, asset.id),
        tx.objectStore('rockModels')[replace ? 'put' : 'add'](model, asset.blobKey!),
      ]),
      tx.done,
    ]);
  },
};

export const rockLibraryRepository: RockLibraryRepository = {
  async list() {
    const assets = await (await database()).getAll('rockAssets');
    return assets.sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  },
  async loadModel(blobKey) {
    return (await database()).get('rockModels', blobKey);
  },
  async save(asset, model) {
    if (!asset.blobKey) throw new Error('Imported rocks require a saved model.');
    const db = await database();
    const tx = db.transaction(['rockAssets', 'rockModels'], 'readwrite');
    await Promise.all([
      tx.objectStore('rockAssets').put(asset, asset.id),
      tx.objectStore('rockModels').put(model, asset.blobKey),
      tx.done,
    ]);
  },
};
