import { createProjectArchive, readProjectArchive } from '../engine/projectArchive';
import { useStudioStore } from '../store/useStudioStore';
import { projectRepository, rockLibraryRepository } from './indexedDbRepository';
import type { StudioLayout } from './repository';

const prefix = '/api/reefscape';
export const hostedStudio = import.meta.env.VITE_HOSTED_STUDIO_URL ?? '';

export interface CloudProject { id: string; name: string; updated: string }

async function request(path: string, init?: RequestInit) {
  const response = await fetch(prefix + path, { ...init, credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) {
    const details = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(details.error ?? 'The cloud operation could not be completed.');
  }
  return response;
}

export async function cloudSession() {
  const response = await fetch('/api/reefscape/session', { credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    return { hosted: false, signedIn: false };
  }
  const value = await response.json() as { signedIn: boolean };
  return { hosted: true, signedIn: value.signedIn };
}

export async function cloudProjects() {
  const response = await request('/projects');
  return ((await response.json()) as { projects: CloudProject[] }).projects;
}

function snapshot(): StudioLayout {
  const { project, wet, projection, viewRequest, overlays } = useStudioStore.getState();
  return { project, wet, projection, view: viewRequest.view, overlays };
}

function revisionKey(id: string) { return `reefscape-cloud-revision-${id}`; }
function remember(id: string, etag: string | null) {
  if (etag) localStorage.setItem(revisionKey(id), etag);
}

export async function syncToCloud() {
  const layout = snapshot();
  const { id } = layout.project;
  const etag = localStorage.getItem(revisionKey(id));
  const body = await createProjectArchive(layout, useStudioStore.getState().importedRocks, rockLibraryRepository);
  const response = await request(`/projects/${id}`, {
    method: 'PUT',
    headers: etag ? { 'If-Match': etag } : { 'If-None-Match': '*' },
    body,
  });
  remember(id, ((await response.json()) as { etag: string }).etag);
}

export async function openCloudProject(id: string) {
  const response = await request(`/projects/${id}`);
  const { layout, models } = await readProjectArchive(await response.blob(), { preserveIds: true });
  if (layout.project.id !== id) throw new Error('This cloud file does not match the selected project.');
  await projectRepository.save(snapshot());
  await projectRepository.importLayout(layout, models, true);
  const ids = new Set(models.map(({ asset }) => asset.id));
  const studio = useStudioStore.getState();
  studio.restoreLayout(layout, [...studio.importedRocks.filter((asset) => !ids.has(asset.id)), ...models.map((item) => item.asset)]);
  remember(id, response.headers.get('ETag'));
}

export async function publishShare() {
  const layout = snapshot();
  const placedRocks = layout.project.placedRocks.filter((rock) => rock.visible);
  const visible = new Set(placedRocks.map((rock) => rock.instanceId));
  const coralPins = layout.project.coralPins?.filter((pin) => visible.has(pin.rockId));
  const body = await createProjectArchive({ ...layout, project: { ...layout.project, placedRocks, coralPins } },
    useStudioStore.getState().importedRocks, rockLibraryRepository);
  const response = await request('/shares', { method: 'POST', body });
  const { path } = await response.json() as { path: string };
  return new URL(path, location.origin).toString();
}

export async function revokeShare(link: string) {
  const token = new URL(link).pathname.split('/').at(-1);
  await request(`/shares/${token}`, { method: 'DELETE' });
}

export async function readSharedLayout(token: string, signal?: AbortSignal) {
  const response = await request(`/shares/${encodeURIComponent(token)}`, { signal });
  return readProjectArchive(await response.blob());
}
