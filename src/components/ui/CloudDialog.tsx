import { Cloud, CloudUpload, Link, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cloudProjects, cloudSession, hostedStudio, openCloudProject, publishShare, revokeShare, syncToCloud } from '../../storage/cloudRepository';
import type { CloudProject } from '../../storage/cloudRepository';

export function CloudDialog({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [session, setSession] = useState<{ hosted: boolean; signedIn: boolean }>();
  const [projects, setProjects] = useState<CloudProject[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [link, setLink] = useState('');

  useEffect(() => {
    const modal = dialog.current;
    let mounted = true;
    modal?.showModal();
    void cloudSession().then(async (state) => {
      if (!mounted) return;
      setSession(state);
      if (state.signedIn) {
        const rows = await cloudProjects();
        if (mounted) setProjects(rows);
      }
    }).catch((error: unknown) => {
      if (mounted) setProblem(error instanceof Error ? error.message : 'Cloud sync is unavailable.');
    });
    return () => { mounted = false; modal?.close(); };
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setNotice('');
    setProblem('');
    try { await action(); }
    catch (error) { setProblem(error instanceof Error ? error.message : 'The cloud operation failed.'); }
    finally { setBusy(false); }
  }

  return (
    <dialog ref={dialog} className="calibration-dialog cloud-dialog" aria-labelledby="cloud-heading" onCancel={(event) => {
      event.preventDefault();
      if (!busy) close();
    }}>
      <header className="calibration-header">
        <div>
          <h2 id="cloud-heading">Cloud & sharing</h2>
          {session?.hosted && <p>Sync a private project or share a read-only snapshot.</p>}
        </div>
        <button type="button" aria-label="Close cloud panel" disabled={busy} onClick={close}><X size={19} /></button>
      </header>
      <div className="cloud-panel">
        {!session && !problem && <p role="status">Checking cloud connection…</p>}
        {session && !session.hosted && (
          hostedStudio ? (
            <div>
              <p>Cloud sync runs in the hosted studio. Export a project file here and open it there to move an existing layout.</p>
              <a className="cloud-link" href={hostedStudio} target="_blank" rel="noreferrer">Open hosted studio</a>
            </div>
          ) : (
            <p>Layouts and scans are stored in this browser. Use <strong>Export → ReefScape project</strong> to download a copy you can share or open on another device.</p>
          )
        )}
        {session?.hosted && !session.signedIn && (
          <div>
            <p>Sign in to save private cloud copies and create share links.</p>
            <a className="cloud-link" href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in with ChatGPT</a>
          </div>
        )}
        {session?.signedIn && (
          <>
            <section aria-label="Private cloud projects">
              <div className="cloud-section-head"><h3><Cloud size={16} /> Private projects</h3>
                <button type="button" disabled={busy} onClick={() => void run(async () => {
                  await syncToCloud();
                  setProjects(await cloudProjects());
                  setNotice('Project synced to your account.');
                })}><CloudUpload size={16} /> Sync current layout</button>
              </div>
              {projects.length ? (
                <ul className="cloud-projects">
                  {projects.map((project) => (
                    <li key={project.id}>
                      <span>{project.name}<small>{new Date(project.updated).toLocaleString()}</small></span>
                      <button type="button" disabled={busy} aria-label={`Open cloud copy of ${project.name}`}
                        onClick={() => void run(async () => { await openCloudProject(project.id); close(); })}>Open copy</button>
                    </li>
                  ))}
                </ul>
              ) : <p>No synced projects yet.</p>}
            </section>
            <section aria-label="Read-only share link">
              <div className="cloud-section-head">
                <h3><Link size={16} /> Share snapshot</h3>
                <button type="button" disabled={busy} onClick={() => void run(async () => setLink(await publishShare()))}>Create share link</button>
              </div>
              <p>Anyone with the link can explore the visible layout in 3D.</p>
              {link && <div className="cloud-share-url">
                <input aria-label="Read-only share link" readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
                <div>
                  <button type="button" onClick={() => void run(async () => {
                    await navigator.clipboard.writeText(link);
                    setNotice('Share link copied.');
                  })}>Copy link</button>
                  <a href={link} target="_blank" rel="noreferrer">Open viewer</a>
                  <button type="button" disabled={busy} onClick={() => void run(async () => { await revokeShare(link); setLink(''); })}>Revoke link</button>
                </div>
              </div>}
            </section>
          </>
        )}
        {busy && <p role="status">Working…</p>}
        {problem && <p className="field-error" role="alert">{problem}</p>}
        {notice && <p className="cloud-notice" role="status">{notice}</p>}
      </div>
    </dialog>
  );
}
