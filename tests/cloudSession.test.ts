import { afterEach, expect, it, vi } from 'vitest';
import { cloudSession } from '../src/storage/cloudRepository';

afterEach(() => vi.unstubAllGlobals());

it.each([404, 200])('uses local mode when the session endpoint returns HTML with status %i', async (status) => {
  const fetchSession = vi.fn().mockResolvedValue(new Response('<!doctype html>', {
    status,
    headers: { 'Content-Type': 'text/html' },
  }));
  vi.stubGlobal('fetch', fetchSession);

  await expect(cloudSession()).resolves.toEqual({ hosted: false, signedIn: false });
  expect(fetchSession).toHaveBeenCalledWith('/api/reefscape/session', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
});

it.each([false, true])('recognizes a cloud Worker session with signedIn set to %s', async (signedIn) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ signedIn })));

  await expect(cloudSession()).resolves.toEqual({ hosted: true, signedIn });
});
