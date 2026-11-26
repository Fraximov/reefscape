interface StoredObject {
  key: string;
  httpEtag: string;
  uploaded: Date;
  customMetadata?: Record<string, string>;
}

interface Bucket {
  get(key: string): Promise<(StoredObject & { body: ReadableStream<Uint8Array> }) | null>;
  head(key: string): Promise<StoredObject | null>;
  put(key: string, body: ArrayBuffer, options: { customMetadata?: Record<string, string>; onlyIf?: Headers }): Promise<StoredObject | null>;
  list(options: { prefix: string; limit: number; include: ['customMetadata'] }): Promise<{ objects: StoredObject[] }>;
  delete(key: string): Promise<void>;
}

interface Environment {
  BUCKET: Bucket;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const api = '/api/reefscape';
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const limit = 24 * 1024 * 1024;
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow' };
const json = (data: object, status = 200) => Response.json(data, { status, headers });
const error = (message: string, status: number) => json({ error: message }, status);

class ArchiveError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function readArchive(request: Request) {
  if (Number(request.headers.get('Content-Length')) > limit) throw new ArchiveError('This layout exceeds the 24 MB cloud archive limit.', 413);
  const reader = request.body?.getReader();
  if (!reader) throw new ArchiveError('Choose a layout to save.', 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new ArchiveError('This layout exceeds the 24 MB cloud archive limit.', 413);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let archive;
  try { archive = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new ArchiveError('This request is not a ReefScape project file.', 400); }
  const project = archive?.layout?.project;
  if (archive?.format !== 'reefscape' || archive.version !== 1 || !Array.isArray(archive.scans) ||
      !idPattern.test(project?.id ?? '') || typeof project?.name !== 'string' || !Array.isArray(project.placedRocks)) {
    throw new ArchiveError('This request is not a supported ReefScape project.', 400);
  }
  return { bytes: bytes.buffer, id: project.id as string, name: project.name.slice(0, 120) as string };
}

async function returnObject(bucket: Bucket, key: string) {
  const object = await bucket.get(key);
  if (!object) return error('This layout is unavailable or the link was revoked.', 404);
  return new Response(object.body, { headers: { ...headers, 'Content-Type': 'application/json', ETag: object.httpEtag } });
}

async function handleCloud(request: Request, bucket: Bucket, url: URL) {
  const path = url.pathname.slice(api.length);
  // SECURITY: Trust this header only behind an authentication gateway that strips
  // client-supplied values and injects the authenticated user ID. Replace this
  // lookup with real authentication when self-hosting directly on Cloudflare Workers.
  const owner = request.headers.get('oai-authenticated-user-id');
  const { method } = request;
  if (method === 'GET' && path === '/session') return json({ signedIn: Boolean(owner) });

  const shareId = path.match(/^\/shares\/([^/]+)$/)?.[1];
  if (method === 'GET' && shareId) return idPattern.test(shareId)
    ? returnObject(bucket, `shares/${shareId}`)
    : error('This layout is unavailable or the link was revoked.', 404);

  if (!owner) return error('Sign in to access private cloud projects.', 401);
  if (method !== 'GET' && request.headers.get('Origin') !== url.origin) {
    return error('Cloud changes must come from the ReefScape studio.', 403);
  }

  const prefix = `projects/${encodeURIComponent(owner)}/`;
  if (method === 'GET' && path === '/projects') {
    const { objects } = await bucket.list({ prefix, limit: 1000, include: ['customMetadata'] });
    const projects = objects.sort((a, b) => b.uploaded.getTime() - a.uploaded.getTime()).map((item) => ({
      id: item.key.slice(prefix.length), name: item.customMetadata?.name ?? 'ReefScape layout',
      updated: item.uploaded.toISOString(),
    }));
    return json({ projects });
  }

  const projectId = path.match(/^\/projects\/([^/]+)$/)?.[1];
  if (projectId && idPattern.test(projectId)) {
    const key = prefix + projectId;
    if (method === 'GET') return returnObject(bucket, key);
    if (method === 'PUT') {
      const match = request.headers.get('If-Match');
      const create = request.headers.get('If-None-Match');
      if ((match && !/^"[a-zA-Z0-9]+"$/.test(match)) || (!match && create !== '*')) {
        return error('A cloud revision is required when saving.', 428);
      }
      const archive = await readArchive(request);
      if (archive.id !== projectId) return error('The project ID does not match this layout.', 400);
      const conditions = new Headers(match ? { 'If-Match': match } : { 'If-None-Match': '*' });
      const saved = await bucket.put(key, archive.bytes, { customMetadata: { name: archive.name }, onlyIf: conditions });
      if (!saved) return error('A newer cloud copy exists. Open it before syncing again.', 409);
      return json({ etag: saved.httpEtag }, 200);
    }
  }

  if (method === 'POST' && path === '/shares') {
    const { bytes } = await readArchive(request);
    const token = crypto.randomUUID();
    await bucket.put(`shares/${token}`, bytes, { customMetadata: { owner } });
    return json({ path: `/share/${token}` }, 201);
  }

  if (method === 'DELETE' && shareId && idPattern.test(shareId)) {
    const key = `shares/${shareId}`;
    const object = await bucket.head(key);
    if (!object || object.customMetadata?.owner !== owner) return error('This share link is unavailable.', 404);
    await bucket.delete(key);
    return new Response(null, { status: 204, headers });
  }

  return error('This cloud route is unavailable.', 404);
}

export default {
  async fetch(request: Request, env: Environment) {
    const url = new URL(request.url);
    if (url.pathname === api || url.pathname.startsWith(`${api}/`)) {
      try {
        if (!env.BUCKET) return error('Cloud storage is unavailable.', 503);
        return await handleCloud(request, env.BUCKET, url);
      } catch (problem) {
        if (problem instanceof ArchiveError) return error(problem.message, problem.status);
        return error('Cloud storage could not complete the request. Try again.', 503);
      }
    }

    if (url.pathname.startsWith('/share/')) {
      const response = await env.ASSETS.fetch(new Request(new URL('/', url), request));
      const responseHeaders = new Headers(response.headers);
      responseHeaders.set('X-Robots-Tag', 'noindex, nofollow');
      responseHeaders.set('Referrer-Policy', 'no-referrer');
      return new Response(response.body, { status: response.status, headers: responseHeaders });
    }
    return env.ASSETS.fetch(request);
  },
};
