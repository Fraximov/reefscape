import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ListOrdered } from 'lucide-react';
import { useMemo } from 'react';
import { visibleBuildOrder } from '../../data/buildOrder';
import { useStudioStore } from '../../store/useStudioStore';

export function BuildOrder() {
  const rocks = useStudioStore((state) => state.project.placedRocks);
  const count = useStudioStore((state) => state.buildCount);
  const readOnly = useStudioStore((state) => state.readOnly);
  const busy = useStudioStore((state) => Boolean(state.isTransforming || state.physicsRunning || state.activeStabilityReview()?.preview));
  const setCount = useStudioStore((state) => state.setBuildCount);
  const move = useStudioStore((state) => state.moveBuildStep);
  const ordered = useMemo(() => visibleBuildOrder(rocks), [rocks]);
  const step = Math.min(count ?? ordered.length, ordered.length);
  const rock = ordered[step - 1];

  if (ordered.length === 0 && count === null) return null;
  return (
    <section className="build-panel" aria-label="Build order">
      <div className="stability-header">
        <h3><ListOrdered size={16} aria-hidden="true" /> Build order</h3>
        <button className="stability-test" type="button" aria-pressed={count !== null} disabled={busy}
          onClick={() => setCount(count === null ? 1 : null)}>
          {count === null ? 'Step through build' : 'Show all rocks'}
        </button>
      </div>
      {count !== null && (
        <div className="build-controls">
          <div className="build-scrub">
            <button type="button" className="stability-test" aria-label="Previous step" disabled={step < 1 || busy}
              onClick={() => setCount(step - 1)}><ArrowLeft size={15} /></button>
            <input type="range" aria-label="Build step" min={0} max={ordered.length} value={step} disabled={busy || ordered.length === 0}
              aria-valuetext={rock ? `Step ${step} of ${ordered.length}, ${rock.name}` : 'Empty tank'}
              onChange={(event) => setCount(event.currentTarget.valueAsNumber)} />
            <button type="button" className="stability-test" aria-label="Next step" disabled={step >= ordered.length || busy}
              onClick={() => setCount(step + 1)}><ArrowRight size={15} /></button>
          </div>
          <p aria-live="polite">{rock ? `Step ${step} of ${ordered.length} · ${rock.name}` : 'Empty tank'}</p>
          {!readOnly && (
            <ol className="build-list">
              {ordered.map((item, index) => (
                <li key={item.instanceId} data-current={index === step - 1 || undefined}>
                  <span>{index + 1}. {item.name}</span>
                  <button type="button" aria-label={`Move ${item.name} earlier`} disabled={index === 0 || busy}
                    onClick={() => move(item.instanceId, -1)}><ArrowUp size={14} /></button>
                  <button type="button" aria-label={`Move ${item.name} later`} disabled={index === ordered.length - 1 || busy}
                    onClick={() => move(item.instanceId, 1)}><ArrowDown size={14} /></button>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
