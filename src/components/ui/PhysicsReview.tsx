import { Activity, ChevronDown } from 'lucide-react';
import { runStudioPhysics } from '../../engine/studioPhysics';
import { useStudioStore } from '../../store/useStudioStore';
import { formatLength } from '../../utils/units';

export function PhysicsReview() {
  const running = useStudioStore((state) => state.physicsRunning);
  const review = useStudioStore((state) => state.activeStabilityReview());
  const notice = useStudioStore((state) => state.physicsNotice);
  const editing = useStudioStore((state) => state.isTransforming);
  const building = useStudioStore((state) => state.buildCount !== null);
  const eligible = useStudioStore((state) => state.project.placedRocks.some((rock) => rock.visible && !rock.locked));
  const finish = useStudioStore((state) => state.finishStabilityReview);
  const setPreview = useStudioStore((state) => state.setStabilityPreview);
  const select = useStudioStore((state) => state.selectRock);
  const flagged = review?.result.flags.length ?? 0;

  return (
    <section className="stability-panel" aria-label="Stability suggestions">
      <div className="stability-header">
        <h3><Activity size={16} aria-hidden="true" /> Stability suggestions</h3>
        <button
          className="stability-test"
          type="button"
          disabled={Boolean(running || editing || building || review?.preview) || !eligible}
          title={building ? 'Show all rocks to test the layout' : eligible ? 'Run a three-second gravity check' : 'Place an unlocked rock to test the layout'}
          onClick={() => void runStudioPhysics('stability')}
        >{running === 'stability' ? 'Checking…' : 'Test stability'}</button>
      </div>
      {notice?.mode === 'stability' && <p className="field-error" role="alert">{notice.text}</p>}
      {review && (
        <details className="stability-results" onToggle={(event) => {
          if (!event.currentTarget.open && review.preview) setPreview(false);
        }}>
          <summary>
            <span role="status">
              {flagged > 0 ? `${flagged} ${flagged === 1 ? 'rock may' : 'rocks may'} need support` : 'No significant movement'}
            </span>
            <ChevronDown size={15} aria-hidden="true" />
          </summary>
          {flagged > 0 ? (
            <>
              <p>Consider additional support or mortar where rocks shifted in the test.</p>
              <ul className="stability-list">
                {review.result.flags.map((flag) => {
                  const rock = review.project.placedRocks.find((item) => item.instanceId === flag.id);
                  if (!rock) return null;
                  const { units } = review.project;
                  const movement = formatLength(Math.round(flag.movementMm * 10) / 10, units);
                  return (
                    <li key={flag.id}>
                      <button type="button" onClick={() => select(flag.id)}>
                        <strong>{rock.name}</strong>
                        <span>{movement} {units} shifted · {flag.rotationDeg.toFixed(1)}° rotated</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : <p>No rock exceeded 15 mm of movement or 8° of rotation.</p>}
          <div className="physics-choice">
            <button type="button" disabled={editing} aria-pressed={review.preview} onClick={() => setPreview(!review.preview)}>
              {review.preview ? 'Show edited poses' : 'Preview settled poses'}
            </button>
            <button type="button" disabled={editing} onClick={() => finish(true)}>Apply settled poses</button>
            <button type="button" disabled={editing} onClick={() => finish(false)}>Dismiss</button>
          </div>
        </details>
      )}
    </section>
  );
}
