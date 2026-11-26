import { ChevronDown, ClipboardList, Cloud, Download, FileDown, FolderOpen, Github, Heart, ImageDown, MessageSquare, RotateCcw, Trash2 } from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';
import { projectRepository, rockLibraryRepository } from '../../storage/indexedDbRepository';
import { useStudioStore } from '../../store/useStudioStore';
import type { ReefProject } from '../../types/schema';
import { CloudDialog } from './CloudDialog';
import { createProjectArchive, readProjectArchive } from '../../engine/projectArchive';
import { downloadFile } from '../../utils/downloadFile';
import type { SaveStatus } from '../../storage/useStudioPersistence';
import { donateUrl, feedbackUrl, githubRepoUrl } from '../../config/links';

const BuildChecklistDrawer = lazy(() => import('./BuildChecklistDrawer'));

export function StudioActions({ saveStatus }: { saveStatus: SaveStatus }) {
  const project = useStudioStore((store) => store.project);
  const physicsBusy = useStudioStore((store) => Boolean(store.physicsRunning || store.isTransforming));
  const previewing = useStudioStore((store) => Boolean(store.activeStabilityReview()?.preview));
  const building = useStudioStore((store) => store.buildCount !== null);
  const resetTank = useStudioStore((store) => store.resetTank);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState('');
  const [resetNotice, setResetNotice] = useState<{ project: ReefProject; text: string }>();
  const [cloudOpen, setCloudOpen] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const busy = useRef(false);

  async function perform(action: () => Promise<void>) {
    if (busy.current || physicsBusy) return;
    busy.current = true;
    if (menu.current) menu.current.open = false;
    setProblem('');
    setWorking(true);
    try { await action(); }
    catch (error) { setProblem(error instanceof Error ? error.message : 'The file operation could not be completed.'); }
    finally {
      busy.current = false;
      setWorking(false);
    }
  }

  function download(kind: 'png' | 'project') {
    void perform(async () => {
      const snapshot = useStudioStore.getState();
      const label = snapshot.project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'reefscape';
      if (kind === 'png') {
        const { makeShareCard } = await import('../../engine/shareCardExporter');
        const current = useStudioStore.getState();
        if (snapshot.project !== current.project || current.buildCount !== null || current.activeStabilityReview()?.preview) {
          throw new Error('Show the edited layout before exporting the share card.');
        }
        downloadFile(await makeShareCard(snapshot.project), `${label}-share-card.png`);
      } else {
        const layout = {
          project: snapshot.project, wet: snapshot.wet, projection: snapshot.projection,
          view: snapshot.viewRequest.view, overlays: snapshot.overlays,
        };
        downloadFile(await createProjectArchive(layout, snapshot.importedRocks, rockLibraryRepository), `${label}.reefscape.json`);
      }
    });
  }

  function importProject(selected: File) {
    void perform(async () => {
      const { layout, models } = await readProjectArchive(selected);
      if (models.length) {
        const { openSavedScan } = await import('../../engine/meshNormalizer');
        const { disposeModel } = await import('../../engine/modelResources');
        for (const { model } of models) {
          const root = await openSavedScan(model);
          disposeModel(root);
        }
      }
      const previous = useStudioStore.getState().project;
      await projectRepository.save({
        project: previous, wet: useStudioStore.getState().wet,
        projection: useStudioStore.getState().projection, view: useStudioStore.getState().viewRequest.view,
        overlays: useStudioStore.getState().overlays,
      });
      await projectRepository.importLayout(layout, models);
      const store = useStudioStore.getState();
      store.restoreLayout(layout, [...store.importedRocks, ...models.map((item) => item.asset)]);
    });
  }

  function openProjectPicker() {
    if (menu.current) menu.current.open = false;
    file.current?.click();
  }

  function replaceScape(mode: 'demo' | 'clear') {
    if (busy.current || physicsBusy) return;
    if (saveStatus !== 'saved' && !window.confirm('Your latest changes may still be unsaved. Replace this layout?')) return;
    setProblem('');
    resetTank(mode);
    setResetNotice({ project: useStudioStore.getState().project, text: mode === 'demo' ? 'Demo loaded.' : 'Tank cleared.' });
  }

  return (
    <div className="studio-actions">
      <div className="studio-action-buttons">
        <button type="button" className="reset-tank" disabled={physicsBusy || working}
          title="Load the demo with the default tank and lighting. You can undo this."
          onClick={() => replaceScape('demo')}>
          <RotateCcw size={16} aria-hidden="true" /> Load demo
        </button>
        <button type="button" className="reset-tank" disabled={physicsBusy || working || project.placedRocks.length === 0}
          title="Remove all rocks and coral pins. You can undo this."
          onClick={() => replaceScape('clear')}>
          <Trash2 size={16} aria-hidden="true" /> Clear tank
        </button>
        <details ref={menu} className="export-menu">
          <summary aria-label="Export and project files">
            <Download size={17} aria-hidden="true" /> {working ? 'Working…' : 'Export'} <ChevronDown size={15} aria-hidden="true" />
          </summary>
          <div className="export-options">
            <button type="button" disabled={physicsBusy || working || previewing || building} title={previewing || building ? 'Show the full edited layout to export the share card' : undefined} onClick={() => download('png')}><ImageDown size={16} aria-hidden="true" /> PNG share card</button>
            <button type="button" disabled={physicsBusy || working} onClick={() => download('project')}><FileDown size={16} aria-hidden="true" /> ReefScape project</button>
            <button type="button" disabled={physicsBusy || working} onClick={openProjectPicker}><FolderOpen size={16} aria-hidden="true" /> Open project file</button>
          </div>
        </details>
        <button className="cloud-action" type="button" disabled={physicsBusy || working} onClick={() => setCloudOpen(true)}>
          <Cloud size={16} aria-hidden="true" /> Cloud
        </button>
        <button className="checklist-action" type="button" onClick={() => setChecklistOpen(true)}>
          <ClipboardList size={16} aria-hidden="true" /> Build checklist
        </button>
        <input ref={file} hidden type="file" accept=".reefscape.json,.json,application/json" aria-label="ReefScape project file"
          onChange={(event) => {
            const selected = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (selected) importProject(selected);
          }} />
      </div>
      {(githubRepoUrl || feedbackUrl || donateUrl) && <nav className="community-links" aria-label="ReefScape community">
        {githubRepoUrl && <a href={githubRepoUrl} target="_blank" rel="noreferrer"><Github size={15} aria-hidden="true" /> GitHub</a>}
        {feedbackUrl && <a href={feedbackUrl} target="_blank" rel="noreferrer"><MessageSquare size={15} aria-hidden="true" /> Feedback / Roadmap</a>}
        {donateUrl && <a href={donateUrl} target="_blank" rel="noreferrer"><Heart size={15} aria-hidden="true" /> Support ReefScape</a>}
      </nav>}
      {problem && <p className="field-error studio-action-error" role="alert">{problem}</p>}
      {project === resetNotice?.project && !problem && <p className="studio-action-note" role="status">{resetNotice.text} Use Undo to restore the layout.</p>}
      {cloudOpen && <CloudDialog close={() => setCloudOpen(false)} />}
      {checklistOpen && <Suspense fallback={<p role="status">Opening the build checklist…</p>}>
        <BuildChecklistDrawer close={() => setChecklistOpen(false)} />
      </Suspense>}
    </div>
  );
}
