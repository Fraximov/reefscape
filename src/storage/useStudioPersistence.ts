import { useEffect, useState } from 'react';
import { firstDemoLayout } from '../data/demoScape';
import { useStudioStore } from '../store/useStudioStore';
import { projectRepository, rockLibraryRepository } from './indexedDbRepository';
import type { StudioLayout } from './repository';

const activeKey = 'reefscape-active-layout';
const legacyKey = 'reefscape-milestone2';

export type SaveStatus = 'loading' | 'saving' | 'saved' | 'read-error' | 'write-error';

function tabValue(key: string) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function rememberLayout(id: string) {
  try {
    sessionStorage.setItem(activeKey, id);
    sessionStorage.removeItem(legacyKey);
  } catch {
    // The IndexedDB layout is still available as the latest project on this origin.
  }
}

async function openStudio() {
  const backup = tabValue(legacyKey);
  const importedRocks = await rockLibraryRepository.list();
  if (backup) {
    const layout = JSON.parse(backup) as StudioLayout;
    if (layout.project.schemaVersion === 1) {
      await projectRepository.save(layout);
      rememberLayout(layout.project.id);
      return { layout, importedRocks };
    }
  }

  const saved = await projectRepository.load(tabValue(activeKey) ?? undefined);
  if (saved) rememberLayout(saved.project.id);
  return { layout: saved, importedRocks };
}

function layoutOf(state: ReturnType<typeof useStudioStore.getState>): StudioLayout {
  return { project: state.project, wet: state.wet, projection: state.projection, view: state.viewRequest.view, overlays: state.overlays };
}

export function useStudioPersistence() {
  const [status, setStatus] = useState<SaveStatus>('loading');

  useEffect(() => {
    let mounted = true;
    let stop = () => {};
    let revision = 0;

    function save(layout: StudioLayout) {
      const request = ++revision;
      setStatus('saving');
      // Queue the write immediately so a refresh does not race a debounce timer.
      void projectRepository.save(layout).then(() => {
        rememberLayout(layout.project.id);
        if (mounted && request === revision) setStatus('saved');
      }, () => {
        if (mounted && request === revision) setStatus('write-error');
      });
    }

    void openStudio().then(({ layout, importedRocks }) => {
      if (!mounted) return;
      const studio = useStudioStore.getState();
      studio.restoreLayout(layout ?? firstDemoLayout(studio.project), importedRocks);

      stop = useStudioStore.subscribe((state, previous) => {
        if (state.project !== previous.project || state.wet !== previous.wet ||
            state.projection !== previous.projection || state.viewRequest.view !== previous.viewRequest.view ||
            state.overlays !== previous.overlays) {
          save(layoutOf(state));
        }
      });

      if (layout) setStatus('saved');
      else save(layoutOf(useStudioStore.getState()));
    }, () => {
      if (mounted) setStatus('read-error');
    });

    return () => {
      mounted = false;
      stop();
    };
  }, []);

  return status;
}
