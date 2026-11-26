import { describe, expect, it } from 'vitest';
import worker from '../src/server/cloudWorker';

const origin = 'https://reefscape.example';
const id = '98aadf20-1194-46fd-86ba-96dd37884285';
const project = JSON.stringify({ format: 'reefscape', version: 1, layout: { project: { id, name: 'Cloud test', placedRocks: [] } }, scans: [] });
type Row = { key: string; uploaded: Date; httpEtag: string; customMetadata?: Record<string, string>; bytes: ArrayBuffer };

function fixture() {
  const rows = new Map<string, Row>();
  let revision = 0;
  const env: Parameters<typeof worker.fetch>[1] = {
    ASSETS: { fetch: async () => new Response('viewer app') },
    BUCKET: {
      get: async (key) => {
        const row = rows.get(key);
        return row ? { ...row, body: new Blob([row.bytes]).stream() } : null;
      },
      head: async (key) => rows.get(key) ?? null,
      put: async (key, bytes, { onlyIf, customMetadata }) => {
        const existing = rows.get(key);
        if ((onlyIf?.get('If-None-Match') === '*' && existing) ||
            (onlyIf?.has('If-Match') && existing?.httpEtag !== onlyIf.get('If-Match'))) return null;
        const row = { key, uploaded: new Date(), httpEtag: `"test${++revision}"`, customMetadata, bytes };
        rows.set(key, row);
        return row;
      },
      list: async ({ prefix }) => ({ objects: [...rows.values()].filter((row) => row.key.startsWith(prefix)) }),
      delete: async (key) => { rows.delete(key); },
    },
  };

  function send(path: string, method = 'GET', owner?: string, body?: string, extra?: HeadersInit) {
    const headers = new Headers(extra);
    headers.set('Origin', origin);
    if (owner) headers.set('oai-authenticated-user-id', owner);
    return worker.fetch(new Request(origin + path, { method, headers, body }), env);
  }
  return { send };
}

describe('cloud studio authorization', () => {
  it('isolates signed-in projects and refuses stale cloud writes', async () => {
    const { send } = fixture();
    const route = `/api/reefscape/projects/${id}`;
    expect((await send(route)).status).toBe(401);
    expect((await send(route, 'PUT', 'owner', project, { 'If-None-Match': '*' })).status).toBe(200);
    expect((await send(route, 'GET', 'other')).status).toBe(404);
    expect(await (await send('/api/reefscape/projects', 'GET', 'other')).json()).toEqual({ projects: [] });
    const current = await send(route, 'GET', 'owner');
    expect(await current.text()).toBe(project);
    expect((await send(route, 'PUT', 'owner', project, { 'If-None-Match': '*' })).status).toBe(409);
    expect((await send(route, 'PUT', 'owner', project, { 'If-Match': current.headers.get('ETag')! })).status).toBe(200);
  });

  it('serves an anonymous snapshot and only lets its owner revoke it', async () => {
    const { send } = fixture();
    expect((await send('/api/reefscape/shares', 'POST', undefined, project)).status).toBe(401);
    const share = await send('/api/reefscape/shares', 'POST', 'owner', project);
    const { path } = await share.json() as { path: string };
    const route = '/api/reefscape/shares/' + path.split('/').at(-1);
    expect(await (await send(route)).text()).toBe(project);
    expect((await send(route, 'DELETE', 'other')).status).toBe(404);
    expect((await send(route, 'DELETE', 'owner')).status).toBe(204);
    expect((await send(route)).status).toBe(404);
    expect(await (await send(path)).text()).toBe('viewer app');
  });
});
