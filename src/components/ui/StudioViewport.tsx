import { Box, BoxSelect, Droplet, DropletOff, Grid3X3, Hand, Layers2, Mouse, Orbit, ScanLine } from 'lucide-react';
import { Component, lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import { useStudioStore } from '../../store/useStudioStore';
import type { CameraView } from '../../store/useStudioStore';
import { ClearanceHud } from './ClearanceHud';
import { PhysicsReview } from './PhysicsReview';
import { BuildOrder } from './BuildOrder';

const TankCanvas = lazy(() => import('../viewport/TankCanvas'));

const overlayButtons = [
  { key: 'clearance', label: 'Clearance', icon: ScanLine, title: 'Toggle clearance warnings and guide' },
  { key: 'growth', label: 'Coral growth', icon: Layers2, title: 'Show two-thirds of the water column above the sand' },
  { key: 'thirds', label: 'Rule of thirds', icon: Grid3X3, title: 'Show the composition grid on the front pane' },
] as const;

export const cameraViews: { view: CameraView; label: string; shortcut: string }[] = [
  { view: 'front', label: 'Front', shortcut: '1' },
  { view: 'top', label: 'Top', shortcut: '2' },
  { view: 'left', label: 'Left', shortcut: '3' },
  { view: 'right', label: 'Right', shortcut: '4' },
  { view: 'isometric', label: 'Isometric', shortcut: '5' },
];

class ViewportBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed
      ? <div className="viewport-message" role="alert">
          <strong>The 3D preview couldn’t start.</strong>
          <p>Try a browser with WebGL enabled. You can still access your layout and project files.</p>
          <button type="button" className="secondary-button" onClick={() => this.setState({ failed: false })}>Retry preview</button>
        </div>
      : this.props.children;
  }
}

export function StudioViewport() {
  const wet = useStudioStore((state) => state.wet);
  const view = useStudioStore((state) => state.viewRequest.view);
  const projection = useStudioStore((state) => state.projection);
  const setWet = useStudioStore((state) => state.setWet);
  const setView = useStudioStore((state) => state.setView);
  const setProjection = useStudioStore((state) => state.setProjection);
  const overlays = useStudioStore((state) => state.overlays);
  const setOverlay = useStudioStore((state) => state.setOverlay);
  const readOnly = useStudioStore((state) => state.readOnly);
  const isOrtho = projection === 'orthographic';

  return (
    <section className="viewport-panel" aria-labelledby="viewport-title">
      <div className="viewport-stage">
        <ViewportBoundary>
          <Suspense fallback={<p className="viewport-message" role="status">Loading 3D viewport…</p>}>
            <TankCanvas />
          </Suspense>
        </ViewportBoundary>

        <div className="viewport-top">
          <h2 id="viewport-title"><Box size={17} aria-hidden="true" /> 3D Viewport</h2>
          <div className="segmented wet-control" role="group" aria-label="Water visibility">
            <button type="button" aria-pressed={!wet} onClick={() => setWet(false)}><DropletOff size={15} aria-hidden="true" />Dry</button>
            <button type="button" aria-pressed={wet} onClick={() => setWet(true)}><Droplet size={15} aria-hidden="true" />Wet</button>
          </div>
        </div>

        <div className="viewport-tools">
          <div className="segmented overlay-tools" role="group" aria-label="Reef overlays">
            {overlayButtons.filter(({ key }) => !readOnly || key !== 'clearance').map(({ key, label, icon: Icon, title }) => (
              <button key={key} type="button" title={title} aria-pressed={overlays[key]} onClick={() => setOverlay(key, !overlays[key])}>
                <Icon size={15} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
          {!readOnly && overlays.clearance && <ClearanceHud />}
        </div>

        <div className="viewport-bottom">
          <div className="segmented camera-control" role="group" aria-label="Camera views">
            {cameraViews.map(({ view: id, label, shortcut }) => (
              <button
                key={id}
                type="button"
                title={`${label} (${shortcut})`}
                aria-pressed={view === id}
                aria-keyshortcuts={shortcut}
                onClick={() => setView(id)}
              >{label}</button>
            ))}
          </div>
          <button
            type="button"
            className="projection-control"
            aria-label="Orthographic projection"
            aria-pressed={isOrtho}
            title={isOrtho ? 'Switch to perspective' : 'Switch to orthographic'}
            onClick={() => setProjection(isOrtho ? 'perspective' : 'orthographic')}
          >
            {isOrtho ? <BoxSelect size={16} aria-hidden="true" /> : <Box size={16} aria-hidden="true" />}
            {isOrtho ? 'Orthographic' : 'Perspective'}
          </button>
        </div>
      </div>
      <div className="viewport-footer" aria-label="Viewport navigation">
        <span className="desktop-hint"><Orbit size={15} aria-hidden="true" />Drag to orbit</span>
        <span className="desktop-hint"><Mouse size={15} aria-hidden="true" />Scroll to zoom</span>
        <span className="desktop-hint"><Hand size={15} aria-hidden="true" />Right-drag to pan</span>
        <span className="touch-hint"><Orbit size={15} aria-hidden="true" />Drag to orbit · Pinch to zoom</span>
      </div>
      <BuildOrder />
      {!readOnly && <PhysicsReview />}
    </section>
  );
}
