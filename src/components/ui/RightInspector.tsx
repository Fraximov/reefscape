import { ArrowDownToLine, Copy, Eye, EyeOff, LockKeyhole, LockKeyholeOpen, Move, Printer, Rotate3D, SlidersHorizontal, Trash2 } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { runStudioPhysics } from '../../engine/studioPhysics';
import { selectedRock, useStudioStore } from '../../store/useStudioStore';
import type { PlacedRock } from '../../types/schema';
import { metersToMm, mmToMeters } from '../../utils/units';
import { NumericField } from './NumericField';
import { TankSettings } from './TankSettings';
import { LightingInspector } from './LightingInspector';
import { CoralInspector } from './CoralInspector';

const axes = ['X', 'Y', 'Z'] as const;
const degreesPerRadian = 180 / Math.PI;
const RockSupportDialog = lazy(() => import('./RockSupportDialog'));

function RockTransforms({ rock }: { rock: PlacedRock }) {
  const units = useStudioStore((state) => state.project.units);
  const mode = useStudioStore((state) => state.transformMode);
  const setMode = useStudioStore((state) => state.setTransformMode);
  const setPose = useStudioStore((state) => state.setRockPose);
  const transforming = useStudioStore((state) => Boolean(state.isTransforming || state.physicsRunning || state.buildCount !== null || state.activeStabilityReview()?.preview));
  const disabled = rock.locked || !rock.visible || transforming;

  function update(property: 'position' | 'rotation', axis: number, value: number) {
    const coordinates: PlacedRock['position'] = [...rock[property]];
    coordinates[axis] = value;
    setPose(rock.instanceId, { position: rock.position, rotation: rock.rotation, [property]: coordinates });
  }

  return (
    <>
      <div className="segmented transform-mode" role="group" aria-label="Rock transform tool">
        <button type="button" title="Move (G)" aria-keyshortcuts="G" aria-pressed={mode === 'translate'} disabled={disabled} onClick={() => setMode('translate')}>
          <Move size={15} aria-hidden="true" /> Move
        </button>
        <button type="button" title="Rotate (R)" aria-keyshortcuts="R" aria-pressed={mode === 'rotate'} disabled={disabled} onClick={() => setMode('rotate')}>
          <Rotate3D size={15} aria-hidden="true" /> Rotate
        </button>
      </div>
      <section className="pose-fields" aria-label={mode === 'translate' ? 'Position' : 'Rotation'}>
        {axes.map((axis, index) => mode === 'translate' ? (
          <NumericField
            key={`${rock.instanceId}-p-${axis}-${rock.position[index]}-${units}`}
            label={`${axis} position`}
            value={metersToMm(rock.position[index])}
            units={units}
            disabled={disabled}
            onCommit={(mm) => update('position', index, mmToMeters(mm))}
          />
        ) : (
          <NumericField
            key={`${rock.instanceId}-r-${axis}-${rock.rotation[index]}`}
            label={`${axis} rotation`}
            value={rock.rotation[index] * degreesPerRadian}
            units="°"
            disabled={disabled}
            onCommit={(degrees) => update('rotation', index, degrees / degreesPerRadian)}
          />
        ))}
      </section>
    </>
  );
}

function RockActions({ rock }: { rock: PlacedRock }) {
  const [supportOpen, setSupportOpen] = useState(false);
  const duplicate = useStudioStore((state) => state.duplicateRock);
  const remove = useStudioStore((state) => state.removeRock);
  const setFlags = useStudioStore((state) => state.setRockFlags);
  const transforming = useStudioStore((state) => Boolean(state.isTransforming || state.physicsRunning || state.buildCount !== null || state.activeStabilityReview()?.preview));
  const dropping = useStudioStore((state) => state.physicsRunning === 'drop');
  const notice = useStudioStore((state) => state.physicsNotice?.mode === 'drop' ? state.physicsNotice : null);
  const LockIcon = rock.locked ? LockKeyholeOpen : LockKeyhole;
  const EyeIcon = rock.visible ? EyeOff : Eye;

  return (
    <div className="rock-actions" role="group" aria-label="Selected rock actions">
      <button type="button" className="drop-rock" title="Drop to settle (D)" aria-keyshortcuts="D" disabled={transforming || rock.locked || !rock.visible}
        onClick={() => void runStudioPhysics('drop')}>
        <ArrowDownToLine size={16} aria-hidden="true" /> {dropping ? 'Settling…' : 'Drop to settle'}
      </button>
      {notice && (
        <p className="rock-physics-notice" data-error={notice.error || undefined} role={notice.error ? 'alert' : 'status'}>
          {notice.text}
        </p>
      )}
      <button type="button" className="print-rock-support" disabled={transforming || !rock.visible}
        onClick={() => setSupportOpen(true)}>
        <Printer size={15} aria-hidden="true" /> Print support
      </button>
      {supportOpen && (
        <Suspense fallback={<p className="rock-physics-notice" role="status">Opening support preview…</p>}>
          <RockSupportDialog rock={rock} close={() => setSupportOpen(false)} />
        </Suspense>
      )}
      <button type="button" disabled={transforming} onClick={() => duplicate(rock.instanceId)}>
        <Copy size={15} aria-hidden="true" /> Duplicate
      </button>
      <button type="button" disabled={transforming} onClick={() => setFlags(rock.instanceId, { locked: !rock.locked })}>
        <LockIcon size={15} aria-hidden="true" /> {rock.locked ? 'Unlock' : 'Lock'}
      </button>
      <button type="button" disabled={transforming} onClick={() => setFlags(rock.instanceId, { visible: !rock.visible })}>
        <EyeIcon size={15} aria-hidden="true" /> {rock.visible ? 'Hide' : 'Show'}
      </button>
      <button type="button" className="delete-rock" disabled={transforming} onClick={() => remove(rock.instanceId)}>
        <Trash2 size={15} aria-hidden="true" /> Delete
      </button>
    </div>
  );
}

function PlacedRocks() {
  const rocks = useStudioStore((state) => state.project.placedRocks);
  const rock = useStudioStore(selectedRock);
  const select = useStudioStore((state) => state.selectRock);
  const transforming = useStudioStore((state) => state.isTransforming);
  const review = useStudioStore((state) => state.activeStabilityReview());

  return (
    <>
      {rock && (
        <section className="settings-section selected-rock" aria-labelledby="selected-rock">
          <h3 id="selected-rock">{rock.name}</h3>
          <RockTransforms rock={review?.preview ? { ...rock, ...review.result.poses[rock.instanceId] } : rock} />
          <RockActions key={rock.instanceId} rock={rock} />
        </section>
      )}
      <section className="settings-section placed-rocks" aria-labelledby="placed-rocks">
        <h3 id="placed-rocks">In the tank <span>{rocks.length}</span></h3>
        {rocks.length === 0 ? <p>Add a rock from the starter library.</p> : (
          <ul>
            {rocks.map((item) => (
              <li key={item.instanceId}>
                <button
                  type="button"
                  aria-label={`Select ${item.name}, rock ${item.buildStep}${item.locked ? ', locked' : ''}${item.visible ? '' : ', hidden'}`}
                  aria-pressed={item === rock}
                  disabled={transforming}
                  onClick={() => select(item.instanceId)}
                >
                  <span>{item.name}</span>
                  <span className="rock-list-status" aria-hidden="true">
                    {item.locked && <LockKeyhole size={14} />}
                    {!item.visible && <EyeOff size={14} />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export function RightInspector() {
  const tab = useStudioStore((state) => state.inspectorTab);
  const setTab = useStudioStore((state) => state.setInspectorTab);
  const transforming = useStudioStore((state) => state.isTransforming);
  const physicsBusy = useStudioStore((state) => Boolean(state.physicsRunning));

  return (
    <aside className="settings inspector" aria-label="Studio inspector">
      <div className="settings-title inspector-title">
        <SlidersHorizontal size={17} aria-hidden="true" />
        <div className="segmented inspector-tabs" role="group" aria-label="Inspector panels">
          <button type="button" aria-label="Tank setup" aria-pressed={tab === 'tank'} disabled={transforming} onClick={() => setTab('tank')}>Tank</button>
          <button type="button" aria-label="Placed rocks" aria-pressed={tab === 'rocks'} disabled={transforming} onClick={() => setTab('rocks')}>Rocks</button>
          <button type="button" aria-pressed={tab === 'lighting'} disabled={transforming} onClick={() => setTab('lighting')}>Lighting</button>
          <button type="button" aria-pressed={tab === 'corals'} disabled={transforming} onClick={() => setTab('corals')}>Corals</button>
        </div>
      </div>
      {tab === 'tank' && <fieldset disabled={physicsBusy}><TankSettings /></fieldset>}
      {tab === 'rocks' && <PlacedRocks />}
      {tab === 'lighting' && <fieldset disabled={physicsBusy}><LightingInspector /></fieldset>}
      {tab === 'corals' && <CoralInspector />}
    </aside>
  );
}
