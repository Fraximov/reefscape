import { HardDrive, Redo2, Undo2, Waves } from 'lucide-react';
import { useEffect } from 'react';
import { useStore } from 'zustand';
import { LeftRockLibrary } from './components/ui/LeftRockLibrary';
import { RightInspector } from './components/ui/RightInspector';
import { StudioActions } from './components/ui/StudioActions';
import { cameraViews, StudioViewport } from './components/ui/StudioViewport';
import { useStudioPersistence } from './storage/useStudioPersistence';
import { selectedRock, useStudioStore } from './store/useStudioStore';
import { runStudioPhysics } from './engine/studioPhysics';
import { EditorPanel } from './components/ui/EditorPanel';
import { PhoneEditingHint, QuickStart } from './components/ui/QuickStart';

const history = useStudioStore.temporal;

function HistoryControls() {
  const canUndo = useStore(history, (state) => state.pastStates.length > 0);
  const canRedo = useStore(history, (state) => state.futureStates.length > 0);
  const transforming = useStudioStore((state) => Boolean(state.isTransforming || state.physicsRunning));

  return (
    <div className="history-controls" role="group" aria-label="Editing history">
      <button type="button" disabled={!canUndo || transforming} title="Undo (Ctrl/⌘+Z)" onClick={() => history.getState().undo()}>
        <Undo2 size={17} aria-hidden="true" /> Undo
      </button>
      <button type="button" disabled={!canRedo || transforming} title="Redo (Ctrl/⌘+Shift+Z)" onClick={() => history.getState().redo()}>
        <Redo2 size={17} aria-hidden="true" /> Redo
      </button>
    </div>
  );
}

export default function App() {
  const saveStatus = useStudioPersistence();
  const statusText = {
    loading: 'Opening layout…',
    saving: 'Saving…',
    saved: 'Saved locally',
    'read-error': 'Local storage unavailable',
    'write-error': 'Layout could not be saved',
  }[saveStatus];

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || document.querySelector('dialog[open]')) return;
      const target = event.target;
      if (target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))) return;

      const studio = useStudioStore.getState();
      if (studio.isTransforming || studio.physicsRunning) return;
      const previewing = studio.activeStabilityReview()?.preview;
      if (previewing && event.key === 'Escape') {
        studio.setStabilityPreview(false);
        return;
      }
      const rock = selectedRock(studio);
      const key = event.key.toLowerCase();
      if (key === 'escape' && studio.coralMode) {
        studio.setCoralMode(null);
        return;
      }
      const command = (event.ctrlKey || event.metaKey) && !event.altKey;
      if (command && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) history.getState().redo();
        else history.getState().undo();
      } else if (command && !event.shiftKey && key === 'd' && rock && !previewing) {
        event.preventDefault();
        studio.duplicateRock(rock.instanceId);
      } else if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
        const view = cameraViews.find(({ shortcut }) => shortcut === key);
        if (view) studio.setView(view.view);
        if (!rock || previewing) return;
        if (key === 'd' && !rock.locked && rock.visible) {
          event.preventDefault();
          void runStudioPhysics('drop');
        }
        if (key === 'g' || key === 'r') studio.setTransformMode(key === 'g' ? 'translate' : 'rotate');
        if (key === 'l') studio.setRockFlags(rock.instanceId, { locked: !rock.locked });
        if (key === 'escape') studio.selectRock(null);
        if (key === 'delete' || key === 'backspace') {
          event.preventDefault();
          studio.removeRock(rock.instanceId);
        }
      }
    }
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand"><span className="brand-icon"><Waves size={23} strokeWidth={1.9} aria-hidden="true" /></span> ReefScape</div>
          <div className="header-actions">
            <span className="save-status" role="status" data-error={saveStatus.endsWith('-error') || undefined}>
              <HardDrive size={15} aria-hidden="true" /> {statusText}
            </span>
            <a className="guide-link" href={`${import.meta.env.BASE_URL}guide.html`}>Guide</a>
            <HistoryControls />
          </div>
        </div>
      </header>
      {saveStatus !== 'loading' && <PhoneEditingHint />}
      <main className="studio">
        <div className="studio-title">
          <div>
            <h1>Tank studio</h1>
            <p>Build your reef rockscape to scale.</p>
          </div>
          {saveStatus !== 'loading' && <StudioActions saveStatus={saveStatus} />}
        </div>
        {saveStatus !== 'loading' && (
          <div className="studio-layout">
            <StudioViewport />
            <EditorPanel label="Rock library" area="library" below={<QuickStart />}><LeftRockLibrary /></EditorPanel>
            <EditorPanel label="Studio inspector" area="inspector"><RightInspector /></EditorPanel>
          </div>
        )}
      </main>
    </>
  );
}
