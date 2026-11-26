import { beforeEach, describe, expect, it } from 'vitest';
import { useStudioStore } from '../src/store/useStudioStore';

const studio = useStudioStore.getState;
const history = useStudioStore.temporal.getState;

beforeEach(() => {
  useStudioStore.setState(useStudioStore.getInitialState(), true);
  history().clear();
});

describe('tank studio', () => {
  it('loads presets and preserves the physical size when display units change', () => {
    studio().selectPreset('40-breeder');
    const { tank } = studio().project;
    expect(tank.innerDimensionsMm).toEqual({ length: 914, width: 457, height: 406 });
    expect(tank.overflowBox.enabled).toBe(false);
    studio().setUnits('in');
    expect(studio().project.units).toBe('in');
    expect(studio().project.tank).toBe(tank);
  });

  it('preserves a valid interior when a custom tank shrinks', () => {
    studio().setInterior('sandDepthMm', 200);
    studio().setDimension('height', 100);
    studio().setDimension('length', 100);
    const { tank } = studio().project;
    expect(tank.presetId).toBeUndefined();
    expect(tank.sandDepthMm).toBe(65);
    expect(tank.overflowBox.lengthMm).toBe(80);

    studio().setDimension('height', 0);
    studio().setInterior('waterlineOffsetMm', Infinity);
    expect(studio().project.tank).toBe(tank);
  });

  it('undoes and redoes tank edits independently of the current viewport', () => {
    studio().setDimension('length', 1100);
    studio().setWet(false);
    studio().setProjection('orthographic');
    studio().setView('top');

    expect(history().pastStates).toHaveLength(1);
    history().undo();
    expect(studio().project.tank.innerDimensionsMm.length).toBe(900);
    expect(studio().wet).toBe(false);
    expect(studio().projection).toBe('orthographic');
    expect(studio().viewRequest.view).toBe('top');
    history().redo();
    expect(studio().project.tank.innerDimensionsMm.length).toBe(1100);
  });
});

describe('rock editing', () => {
  it('handles a completed pose as one edit and protects locked rocks from transforms', () => {
    studio().addStarterRock('reef-arch');
    const initial = studio().project.placedRocks[0];
    const id = initial.instanceId;
    expect(studio().selectedRockId).toBe(id);
    studio().setTransforming(true);
    studio().setRockPose(id, { position: [.1, .04, -.05], rotation: [0, .4, 0] });
    studio().setTransforming(false);
    expect(history().pastStates).toHaveLength(2);
    history().undo();
    expect(studio().project.placedRocks[0]).toBe(initial);
    history().redo();
    expect(studio().project.placedRocks[0].position[0]).toBe(.1);

    studio().setRockFlags(id, { locked: true });
    studio().setRockPose(id, { position: [.2, .04, 0], rotation: [0, 0, 0] });
    expect(studio().project.placedRocks[0].position[0]).toBe(.1);
    expect(history().pastStates).toHaveLength(3);
  });

  it('duplicates a placed rock independently and undoes a deletion', () => {
    studio().addStarterRock('base-boulder');
    const original = studio().project.placedRocks[0];
    studio().duplicateRock(original.instanceId);
    const duplicate = studio().project.placedRocks[1];
    expect(duplicate.assetId).toBe(original.assetId);
    expect(duplicate.position).not.toEqual(original.position);
    expect(duplicate.instanceId).not.toBe(original.instanceId);

    studio().setRockFlags(duplicate.instanceId, { visible: false });
    studio().removeRock(duplicate.instanceId);
    expect(studio().project.placedRocks).toHaveLength(1);
    history().undo();
    expect(studio().project.placedRocks[1].visible).toBe(false);
  });
});

describe('reef lighting', () => {
  it('previews a slider drag and commits it as a single editable change', () => {
    studio().setLight('reef-led-1', { kelvin: 12_000 }, true);
    studio().setLight('reef-led-1', { kelvin: 20_000 }, true);
    expect(studio().lightPreview?.kelvin).toBe(20_000);
    expect(history().pastStates).toHaveLength(0);
    studio().finishLightPreview(true);
    expect(studio().lightPreview).toBeNull();
    expect(studio().project.lights[0].kelvin).toBe(20_000);
    expect(history().pastStates).toHaveLength(1);
    history().undo();
    expect(studio().project.lights).toEqual([]);
  });

  it('keeps the fixture at the same height above the rim when the tank height changes', () => {
    studio().setLight('reef-led-1', { position: [.1, .8, 0] });
    studio().setDimension('height', 650);
    expect(studio().project.lights[0].position[1]).toBeCloseTo(.92);
  });
});

describe('studio cleanup and suggestions', () => {
  it('resets all tank edits in one undo step and retains the imported rock library', () => {
    studio().selectPreset('40-breeder');
    studio().setInterior('sandDepthMm', 80);
    studio().setLight('reef-led-1', { kelvin: 20_000 });
    studio().addStarterRock('reef-arch');
    studio().setRockFlags(studio().project.placedRocks[0].instanceId, { visible: false, locked: true });
    studio().registerImportedRock({
      id: 'imported', name: 'Scan', source: 'user-upload', blobKey: 'scan.glb',
      dimensionsMm: { x: 50, y: 50, z: 50 }, calibrationScale: 1, triangleCount: 10, createdAt: '',
    });
    studio().addImportedRock('imported');
    studio().setOverlay('clearance', false);
    const edited = studio().project;
    const steps = history().pastStates.length;

    studio().resetTank();

    expect(studio().project).toMatchObject({ id: edited.id, tank: { presetId: 'red-sea-reefer-250', sandDepthMm: 35 } });
    expect(studio().project.lights).toEqual([]);
    expect(studio().project.placedRocks).toEqual([]);
    expect(studio().importedRocks.map((rock) => rock.id)).toEqual(['imported']);
    expect(studio().overlays.clearance).toBe(false);
    expect(history().pastStates).toHaveLength(steps + 1);
    history().undo();
    expect(studio().project).toBe(edited);
  });

  it('clears existing warnings and ignores incoming ones when clearance is off', () => {
    const issues = [{ surface: 'front' as const, distanceMm: 20 }];
    studio().reportClearance('rock', issues);
    expect(studio().clearanceIssues.rock).toEqual(issues);
    studio().setOverlay('clearance', false);
    expect(studio().clearanceIssues).toEqual({});
    studio().reportClearance('rock', issues);
    expect(studio().clearanceIssues).toEqual({});
    studio().setOverlay('clearance', true);
    studio().reportClearance('rock', issues);
    expect(studio().clearanceIssues.rock).toEqual(issues);
  });

  it('keeps suggestions separate from edits and drops stale suggestions on layout changes', () => {
    studio().addStarterRock('base-boulder');
    const project = studio().project;
    const id = project.placedRocks[0].instanceId;
    const result = {
      flags: [{ id, movementMm: 90, rotationDeg: 5 }],
      poses: { [id]: { position: [0, .16, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] } },
    };
    const steps = history().pastStates.length;
    useStudioStore.setState({ stabilityReview: { project, result, preview: false } });
    studio().setStabilityPreview(true);
    expect(studio().activeStabilityReview()?.preview).toBe(true);
    expect(studio().project).toBe(project);
    expect(history().pastStates).toHaveLength(steps);
    studio().setRockFlags(id, { locked: true });
    expect(studio().activeStabilityReview()).toBeNull();
    history().undo();
    expect(studio().activeStabilityReview()).toBeNull();
    expect(studio().project).toBe(project);
  });
});

describe('build order and coral pins', () => {
  it('reorders build steps and saves a local-surface pin on its rock', () => {
    studio().addStarterRock('base-boulder');
    studio().addStarterRock('reef-arch');
    const [base, arch] = studio().project.placedRocks;
    studio().moveBuildStep(arch.instanceId, -1);
    expect(studio().project.placedRocks.map((rock) => rock.buildStep)).toEqual([2, 1]);
    studio().setCoralMode('sps');
    studio().addCoralPin(arch.instanceId, [0, .12, 0], [0, 1, 0]);
    expect(studio().project.coralPins?.[0]).toMatchObject({ rockId: arch.instanceId, zone: 'sps', position: [0, .12, 0] });
    studio().removeRock(arch.instanceId);
    expect(studio().project.coralPins).toEqual([]);
    expect(studio().project.placedRocks[0].instanceId).toBe(base.instanceId);
    history().undo();
    expect(studio().project.coralPins).toHaveLength(1);
  });
});
