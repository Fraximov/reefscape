import { temporal } from 'zundo';
import { create } from 'zustand';
import { findRockPosition } from '../data/rockPlacement';
import { moveInBuildOrder } from '../data/buildOrder';
import { demoRocks } from '../data/demoScape';
import { coralZones } from '../data/coralZones';
import type { CoralZone } from '../data/coralZones';
import { createReefLight, defaultOverlays, reefLights, updateReefLight } from '../data/reefLighting';
import type { LightPatch, ReefOverlayOptions } from '../data/reefLighting';
import { getStarterRock } from '../data/starterRocks';
import type { ClearanceIssue } from '../engine/clearanceAnalyzer';
import type { PhysicsMode, PhysicsResult, RockPose } from '../engine/physicsEngine';
import type { StarterRockId } from '../data/starterRocks';
import type { StudioLayout } from '../storage/repository';
import {
  createPresetTank,
  defaultTankPresetId,
  minWaterDepthMm,
  resizeTank,
  tankDimensionLimits,
} from '../data/tankPresets';
import type { CoralPin, DimensionsMm, LightFixture, OverflowBoxConfig, PlacedRock, ReefProject, RockAsset, TankConfig, UnitSystem } from '../types/schema';
import { mmToMeters } from '../utils/units';

export type CameraView = 'front' | 'top' | 'left' | 'right' | 'isometric';
export type Projection = 'perspective' | 'orthographic';
export type TransformMode = 'translate' | 'rotate';
type RockFlags = Pick<PlacedRock, 'visible' | 'locked'>;
type RockThumbnails = Partial<Record<StarterRockId, string>>;

interface StudioState {
  project: ReefProject;
  wet: boolean;
  viewRequest: { view: CameraView };
  projection: Projection;
  selectedRockId: string | null;
  inspectorTab: 'tank' | 'rocks' | 'lighting' | 'corals';
  readOnly: boolean;
  buildCount: number | null;
  coralMode: CoralZone | null;
  selectedPinId: string | null;
  showCoralGrowth: boolean;
  shareModels: Record<string, Blob>;
  setBuildCount: (count: number | null) => void;
  moveBuildStep: (id: string, direction: -1 | 1) => void;
  setCoralMode: (zone: CoralZone | null) => void;
  selectCoral: (id: string) => void;
  setShowCoralGrowth: (visible: boolean) => void;
  addCoralPin: (rockId: string, position: CoralPin['position'], normal: CoralPin['normal']) => void;
  resizeCoralPin: (id: string, radius: number) => void;
  removeCoralPin: (id: string) => void;
  transformMode: TransformMode;
  isTransforming: boolean;
  rockThumbnails: RockThumbnails;
  importedRocks: RockAsset[];
  modelErrors: Record<string, string>;
  overlays: ReefOverlayOptions;
  clearanceIssues: Record<string, ClearanceIssue[]>;
  lightPreview: LightFixture | null;
  physicsRunning: PhysicsMode | null;
  physicsNotice: { mode: PhysicsMode; text: string; error: boolean } | null;
  stabilityReview: { project: ReefProject; result: PhysicsResult; preview: boolean } | null;
  activeStabilityReview: () => StudioState['stabilityReview'];
  setStabilityPreview: (visible: boolean) => void;
  commitRockPoses: (poses: Record<string, RockPose>) => void;
  finishStabilityReview: (keep: boolean) => void;
  resetTank: (mode?: 'demo' | 'clear') => void;
  setUnits: (units: UnitSystem) => void;
  selectPreset: (presetId: string) => void;
  setDimension: (dimension: keyof DimensionsMm, valueMm: number) => void;
  setInterior: (property: 'sandDepthMm' | 'waterlineOffsetMm', valueMm: number) => void;
  setOverflow: (changes: Partial<Pick<OverflowBoxConfig, 'enabled' | 'placement'>>) => void;
  setClearanceMargin: (millimeters: number) => void;
  setOverlay: (overlay: keyof ReefOverlayOptions, visible: boolean) => void;
  reportClearance: (instanceId: string, issues: ClearanceIssue[]) => void;
  addLight: () => void;
  removeLight: (id: string) => void;
  setLight: (id: string, patch: LightPatch, preview?: boolean) => void;
  finishLightPreview: (commit: boolean) => void;
  setWet: (wet: boolean) => void;
  setView: (view: CameraView) => void;
  setProjection: (projection: Projection) => void;
  addStarterRock: (id: StarterRockId) => void;
  addImportedRock: (id: string) => void;
  registerImportedRock: (asset: RockAsset) => void;
  reportModelError: (blobKey: string, message: string | null) => void;
  restoreLayout: (layout: StudioLayout | undefined, importedRocks: RockAsset[]) => void;
  selectRock: (id: string | null) => void;
  duplicateRock: (id: string) => void;
  removeRock: (id: string) => void;
  setRockPose: (id: string, pose: RockPose) => void;
  setRockFlags: (id: string, flags: Partial<RockFlags>) => void;
  setTransformMode: (mode: TransformMode) => void;
  setTransforming: (active: boolean) => void;
  setInspectorTab: (inspectorTab: StudioState['inspectorTab']) => void;
  setRockThumbnails: (thumbnails: RockThumbnails) => void;
}

export const selectedRock = (state: StudioState) =>
  state.project.placedRocks.find((rock) => rock.instanceId === state.selectedRockId);

function createProject(): ReefProject {
  const tank = createPresetTank(defaultTankPresetId, crypto.randomUUID());
  if (!tank) throw new Error('Missing the default tank preset');

  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: 'Untitled reef',
    units: 'mm',
    tank,
    lights: [],
    placedRocks: [],
    updatedAt: new Date().toISOString(),
  };
}

export const useStudioStore = create<StudioState>()(
  temporal(
    (set, get) => {
      const updatedProject = (changes: Partial<ReefProject>) =>
        ({ ...get().project, ...changes, updatedAt: new Date().toISOString() });
      const updateTank = (tank: TankConfig) => {
        const { tank: previous, lights } = get().project;
        const heightChange = mmToMeters(tank.innerDimensionsMm.height - previous.innerDimensionsMm.height);
        const adjusted = tank.innerDimensionsMm === previous.innerDimensionsMm ? lights : lights.map((light) =>
          updateReefLight(light, {
            position: [light.position[0], light.position[1] + heightChange, light.position[2]],
          }, tank));
        set({ project: updatedProject({ tank, lights: adjusted }), lightPreview: null });
      };
      const saveLight = (light: LightFixture) => {
        const { tank, lights } = get().project;
        const fixtures = reefLights(tank, lights);
        const previous = fixtures.find((item) => item.id === light.id);
        if (!previous) return;
        const same = previous.position.every((value, index) => value === light.position[index]) &&
          previous.intensity === light.intensity && previous.beamAngleDeg === light.beamAngleDeg &&
          previous.kelvin === light.kelvin && previous.enabled === light.enabled;
        if (same) set({ lightPreview: null });
        else set({
          project: updatedProject({ lights: fixtures.map((item) => item.id === light.id ? light : item) }),
          lightPreview: null,
        });
      };
      const updateRock = (id: string, edit: (rock: PlacedRock) => PlacedRock) => {
        const { placedRocks } = get().project;
        const rock = placedRocks.find((item) => item.instanceId === id);
        if (!rock) return;
        const next = edit(rock);
        if (next !== rock) {
          set({ project: updatedProject({ placedRocks: placedRocks.map((item) => item === rock ? next : item) }) });
        }
      };
      const findAsset = (id: string) => getStarterRock(id) ?? get().importedRocks.find((asset) => asset.id === id);
      const insertRock = (assetId: string, source?: PlacedRock) => {
        const { tank, placedRocks } = get().project;
        const asset = findAsset(assetId);
        if (!asset || get().isTransforming) return;
        const rock: PlacedRock = {
          instanceId: crypto.randomUUID(),
          assetId,
          name: source?.name ?? asset.name,
          position: findRockPosition(asset.dimensionsMm, tank, placedRocks, (id) => findAsset(id)?.dimensionsMm, source),
          rotation: source ? [...source.rotation] : [0, 0, 0],
          scale: source?.scale ?? 1,
          locked: false,
          visible: true,
          buildStep: placedRocks.reduce((step, placed) => Math.max(step, placed.buildStep), 0) + 1,
        };
        set({
          project: updatedProject({ placedRocks: [...placedRocks, rock] }),
          selectedRockId: rock.instanceId,
          inspectorTab: 'rocks',
        });
      };

      return {
        project: createProject(),
        wet: true,
        viewRequest: { view: 'isometric' },
        projection: 'perspective',
        selectedRockId: null,
        inspectorTab: 'tank',
        readOnly: false,
        buildCount: null,
        coralMode: null,
        selectedPinId: null,
        showCoralGrowth: false,
        shareModels: {},
        setBuildCount: (buildCount) => {
          const { isTransforming, physicsRunning, activeStabilityReview } = get();
          if (isTransforming || physicsRunning || activeStabilityReview()?.preview) return;
          set({ buildCount, coralMode: null });
        },
        moveBuildStep: (id, direction) => {
          const { project, readOnly, isTransforming, physicsRunning } = get();
          if (readOnly || isTransforming || physicsRunning) return;
          const placedRocks = moveInBuildOrder(project.placedRocks, id, direction);
          if (placedRocks !== project.placedRocks) set({ project: updatedProject({ placedRocks }) });
        },
        setCoralMode: (coralMode) => {
          const state = get();
          if (state.readOnly || state.isTransforming || state.physicsRunning || state.activeStabilityReview()?.preview) return;
          set({ coralMode, inspectorTab: 'corals', buildCount: null });
        },
        selectCoral: (selectedPinId) => {
          if (!get().readOnly) set({ selectedPinId, coralMode: null, inspectorTab: 'corals' });
        },
        setShowCoralGrowth: (showCoralGrowth) => set({ showCoralGrowth }),
        addCoralPin: (rockId, position, normal) => {
          const { coralMode, project, readOnly, isTransforming, physicsRunning } = get();
          if (!coralMode || readOnly || isTransforming || physicsRunning || !project.placedRocks.some((rock) => rock.instanceId === rockId && rock.visible)) return;
          const pin = { id: crypto.randomUUID(), rockId, zone: coralMode, position, normal, growthRadius: coralZones[coralMode].radius };
          set({ project: updatedProject({ coralPins: [...(project.coralPins ?? []), pin] }), selectedPinId: pin.id, coralMode: null });
        },
        resizeCoralPin: (id, growthRadius) => {
          const { project, readOnly } = get();
          if (readOnly || !Number.isFinite(growthRadius) || growthRadius < .005 || growthRadius > .5) return;
          const coralPins = project.coralPins ?? [];
          if (!coralPins.some((pin) => pin.id === id && pin.growthRadius !== growthRadius)) return;
          set({ project: updatedProject({ coralPins: coralPins.map((pin) => pin.id === id ? { ...pin, growthRadius } : pin) }) });
        },
        removeCoralPin: (id) => {
          const { project, readOnly } = get();
          const coralPins = project.coralPins ?? [];
          if (readOnly || !coralPins.some((pin) => pin.id === id)) return;
          set({ project: updatedProject({ coralPins: coralPins.filter((pin) => pin.id !== id) }), selectedPinId: null });
        },
        transformMode: 'translate',
        isTransforming: false,
        rockThumbnails: {},
        importedRocks: [],
        modelErrors: {},
        overlays: defaultOverlays,
        clearanceIssues: {},
        lightPreview: null,
        physicsRunning: null,
        physicsNotice: null,
        stabilityReview: null,
        activeStabilityReview: () => {
          const { project, stabilityReview } = get();
          return stabilityReview?.project === project ? stabilityReview : null;
        },
        setStabilityPreview: (visible) => {
          const { activeStabilityReview, isTransforming, physicsRunning } = get();
          const review = activeStabilityReview();
          if (review && !isTransforming && !physicsRunning && visible !== review.preview) {
            set({ stabilityReview: { ...review, preview: visible } });
          }
        },
        commitRockPoses: (poses) => {
          const { placedRocks } = get().project;
          let changed = false;
          const rocks = placedRocks.map((rock) => {
            const pose = poses[rock.instanceId];
            if (!pose || !rock.visible || rock.locked || ![...pose.position, ...pose.rotation].every(Number.isFinite)) return rock;
            if (rock.position.every((value, i) => Math.abs(value - pose.position[i]) < 1e-6) &&
                rock.rotation.every((value, i) => Math.abs(value - pose.rotation[i]) < 1e-6)) return rock;
            changed = true;
            return { ...rock, ...pose };
          });
          if (changed) set({ project: updatedProject({ placedRocks: rocks }), stabilityReview: null });
        },
        finishStabilityReview: (keep) => {
          const review = get().activeStabilityReview();
          if (get().isTransforming) return;
          if (keep && review) get().commitRockPoses(review.result.poses);
          set({ stabilityReview: null });
        },
        resetTank: (mode) => {
          const { project, isTransforming, physicsRunning, readOnly } = get();
          if (isTransforming || physicsRunning || readOnly) return;
          const tank = mode === 'clear' ? project.tank : createPresetTank(defaultTankPresetId, project.tank.id);
          if (!tank) return;
          set({
            project: updatedProject({
              tank,
              placedRocks: mode === 'demo' ? demoRocks(tank) : [],
              lights: mode === 'clear' ? project.lights : [],
              coralPins: [],
            }),
            buildCount: null,
            coralMode: null,
            selectedPinId: null,
            selectedRockId: null,
            inspectorTab: mode === 'demo' ? 'rocks' : 'tank',
            clearanceIssues: {},
            lightPreview: null,
            physicsNotice: null,
            stabilityReview: null,
          });
        },
        setUnits: (units) => set(({ project }) => project.units === units
          ? {}
          : { project: { ...project, units, updatedAt: new Date().toISOString() } }),
        selectPreset: (presetId) => {
          const { tank } = get().project;
          if (presetId === (tank.presetId ?? 'custom')) return;

          if (presetId === 'custom') {
            updateTank({ ...tank, presetId: undefined, name: 'Custom tank' });
            return;
          }

          const preset = createPresetTank(presetId, tank.id);
          if (preset) updateTank(preset);
        },
        setDimension: (dimension, valueMm) => {
          const { tank } = get().project;
          if (!Number.isFinite(valueMm) ||
              valueMm < tankDimensionLimits.min ||
              valueMm > tankDimensionLimits.max ||
              tank.innerDimensionsMm[dimension] === valueMm) return;

          updateTank(resizeTank(tank, { ...tank.innerDimensionsMm, [dimension]: valueMm }));
        },
        setInterior: (property, valueMm) => {
          const { tank } = get().project;
          const other = property === 'sandDepthMm' ? tank.waterlineOffsetMm : tank.sandDepthMm;
          const upper = tank.innerDimensionsMm.height - other - minWaterDepthMm;
          if (!Number.isFinite(valueMm) || valueMm < 0 || valueMm > upper || tank[property] === valueMm) return;

          updateTank({ ...tank, [property]: valueMm });
        },
        setOverflow: (changes) => {
          const { tank } = get().project;
          const overflow = { ...tank.overflowBox, ...changes };
          if (overflow.enabled === tank.overflowBox.enabled && overflow.placement === tank.overflowBox.placement) return;

          updateTank({ ...tank, overflowBox: overflow });
        },
        setClearanceMargin: (millimeters) => {
          const { tank } = get().project;
          if (Number.isFinite(millimeters) && millimeters >= 0 && millimeters <= 1000 && millimeters !== tank.clearanceMarginMm) {
            updateTank({ ...tank, clearanceMarginMm: millimeters });
          }
        },
        setOverlay: (overlay, visible) => {
          const { overlays, clearanceIssues } = get();
          if (overlays[overlay] === visible) return;
          set({
            overlays: { ...overlays, [overlay]: visible },
            clearanceIssues: overlay === 'clearance' && !visible ? {} : clearanceIssues,
          });
        },
        reportClearance: (instanceId, issues) => {
          const { clearanceIssues, overlays } = get();
          if (!overlays.clearance && issues.length) return;
          const existing = clearanceIssues[instanceId] ?? [];
          if (existing.length === issues.length && existing.every((issue, index) =>
            issue.surface === issues[index].surface && issue.distanceMm === issues[index].distanceMm)) return;
          const next = { ...clearanceIssues };
          if (issues.length) next[instanceId] = issues;
          else delete next[instanceId];
          set({ clearanceIssues: next });
        },
        addLight: () => {
          const { tank, lights } = get().project;
          const fixtures = reefLights(tank, lights);
          if (fixtures.length >= 2) return;
          const slot = fixtures.some((light) => light.id === 'reef-led-1') ? 2 : 1;
          set({ project: updatedProject({ lights: [...fixtures, createReefLight(tank, slot)] }), lightPreview: null });
        },
        removeLight: (id) => {
          const { lights } = get().project;
          if (lights.length < 2 || !lights.some((light) => light.id === id)) return;
          set({ project: updatedProject({ lights: lights.filter((light) => light.id !== id) }), lightPreview: null });
        },
        setLight: (id, patch, preview) => {
          const { project: { tank, lights }, lightPreview } = get();
          const previous = lightPreview?.id === id ? lightPreview : reefLights(tank, lights).find((fixture) => fixture.id === id);
          if (!previous || ![...Object.values(patch).filter((value) => typeof value === 'number'), ...(patch.position ?? [])].every(Number.isFinite)) return;
          const light = updateReefLight(previous, patch, tank);
          if (preview) set({ lightPreview: light });
          else saveLight(light);
        },
        finishLightPreview: (commit) => {
          const { lightPreview } = get();
          if (!lightPreview) return;
          if (commit) saveLight(lightPreview);
          else set({ lightPreview: null });
        },
        setWet: (wet) => set({ wet }),
        setView: (view) => { if (!get().isTransforming) set({ viewRequest: { view } }); },
        setProjection: (projection) => { if (!get().isTransforming) set({ projection }); },
        addStarterRock: (id) => insertRock(id),
        addImportedRock: (id) => insertRock(id),
        registerImportedRock: (asset) => set(({ importedRocks }) => ({ importedRocks: [...importedRocks, asset] })),
        reportModelError: (blobKey, message) => {
          const { modelErrors } = get();
          if (message) set({ modelErrors: { ...modelErrors, [blobKey]: message } });
          else if (modelErrors[blobKey]) {
            const next = { ...modelErrors };
            delete next[blobKey];
            set({ modelErrors: next });
          }
        },
        restoreLayout: (layout, importedRocks) => {
          set(layout ? {
            project: layout.project,
            wet: layout.wet,
            projection: layout.projection,
            viewRequest: { view: layout.view },
            overlays: layout.overlays ?? defaultOverlays,
            lightPreview: null,
            clearanceIssues: {},
            stabilityReview: null,
            physicsNotice: null,
            buildCount: null,
            coralMode: null,
            selectedPinId: null,
            selectedRockId: null,
            inspectorTab: layout.project.placedRocks.length ? 'rocks' : 'tank',
            importedRocks,
          } : { importedRocks });
          useStudioStore.temporal.getState().clear();
        },
        selectRock: (id) => {
          if (get().isTransforming || (id && !get().project.placedRocks.some((rock) => rock.instanceId === id))) return;
          set({ selectedRockId: id, inspectorTab: id ? 'rocks' : get().inspectorTab });
        },
        duplicateRock: (id) => {
          const source = get().project.placedRocks.find((rock) => rock.instanceId === id);
          if (source) insertRock(source.assetId, source);
        },
        removeRock: (id) => {
          if (get().isTransforming) return;
          const { placedRocks } = get().project;
          const remaining = placedRocks.filter((rock) => rock.instanceId !== id);
          if (remaining.length !== placedRocks.length) {
            const coralPins = get().project.coralPins?.filter((pin) => pin.rockId !== id);
            set({ project: updatedProject({ placedRocks: remaining, coralPins }) });
          }
        },
        setRockPose: (id, pose) => {
          if (![...pose.position, ...pose.rotation].every(Number.isFinite)) return;
          updateRock(id, (rock) => {
            if (rock.locked || !rock.visible) return rock;
            const unchanged = rock.position.every((value, index) => Math.abs(value - pose.position[index]) < 1e-9) &&
              rock.rotation.every((value, index) => Math.abs(value - pose.rotation[index]) < 1e-9);
            return unchanged ? rock : { ...rock, ...pose };
          });
        },
        setRockFlags: (id, flags) => {
          if (get().isTransforming) return;
          updateRock(id, (rock) => {
            const updated = { ...rock, ...flags };
            return updated.visible === rock.visible && updated.locked === rock.locked ? rock : updated;
          });
        },
        setTransformMode: (transformMode) => { if (!get().isTransforming) set({ transformMode }); },
        setTransforming: (isTransforming) => set({ isTransforming }),
        setInspectorTab: (inspectorTab) => set(inspectorTab === 'corals' ? { inspectorTab } : { inspectorTab, coralMode: null }),
        setRockThumbnails: (rockThumbnails) => set({ rockThumbnails }),
      };
    },
    {
      partialize: ({ project }) => ({ project }),
      equality: (past, present) => past.project === present.project,
      limit: 60,
    },
  ),
);

useStudioStore.subscribe((state, previous) => {
  if (state.project !== previous.project && state.stabilityReview && !state.activeStabilityReview()) {
    useStudioStore.setState({ stabilityReview: null });
  }
});
