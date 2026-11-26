import { selectedRock, useStudioStore } from '../store/useStudioStore';
import type { PhysicsMode } from './physicsEngine';
import { viewportSession } from './viewportSession';

export async function runStudioPhysics(mode: PhysicsMode) {
  const state = useStudioStore.getState();
  if (state.readOnly || state.buildCount !== null || state.physicsRunning || state.isTransforming || state.activeStabilityReview()?.preview) return;
  const rock = selectedRock(state);
  if (mode === 'drop' && (!rock?.visible || rock.locked)) return;
  if (!state.project.placedRocks.some((item) => item.visible && !item.locked)) return;

  useStudioStore.setState({ physicsRunning: mode, physicsNotice: null, stabilityReview: null });
  try {
    const { simulateRocks } = await import('./physicsEngine');
    const result = await simulateRocks(state.project.tank, state.project.placedRocks, viewportSession.rocks, mode, rock?.instanceId);
    if (useStudioStore.getState().project !== state.project) {
      throw new Error('The layout changed during the test. Run it again to check the current placement.');
    }
    if (mode === 'drop') {
      state.commitRockPoses(result.poses);
      useStudioStore.setState({ physicsNotice: { mode, text: `${rock!.name} settled.`, error: false } });
    } else {
      useStudioStore.setState({ stabilityReview: { project: state.project, result, preview: false } });
    }
  } catch (error) {
    useStudioStore.setState({
      physicsNotice: { mode, text: error instanceof Error ? error.message : 'Gravity simulation could not start.', error: true },
    });
  } finally {
    useStudioStore.setState({ physicsRunning: null });
  }
}
