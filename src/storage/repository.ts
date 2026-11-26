import type { CameraView, Projection } from '../store/useStudioStore';
import type { ReefOverlayOptions } from '../data/reefLighting';
import type { ReefProject, RockAsset } from '../types/schema';

export interface StudioLayout {
  project: ReefProject;
  wet: boolean;
  projection: Projection;
  view: CameraView;
  overlays?: ReefOverlayOptions;
}

export interface ProjectRepository {
  load(preferredId?: string): Promise<StudioLayout | undefined>;
  save(layout: StudioLayout): Promise<void>;
  importLayout(layout: StudioLayout, models: SavedRockModel[], replace?: boolean): Promise<void>;
}

export interface SavedRockModel { asset: RockAsset; model: Blob }

export interface RockLibraryRepository {
  list(): Promise<RockAsset[]>;
  loadModel(blobKey: string): Promise<Blob | undefined>;
  save(asset: RockAsset, model: Blob): Promise<void>;
}
