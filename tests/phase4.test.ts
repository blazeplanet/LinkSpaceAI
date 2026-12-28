import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { resetAuthStateForTests } from '../src/server/auth.ts';
import { resetLibraryStateForTests } from '../src/server/store.ts';

process.env.NODE_ENV = 'test';
delete process.env.GEMINI_API_KEY;

interface JsonResult {
  status: number;
  body: any;
  cookie: string | null;
}

let baseUrl = '';
let server: http.Server;
let dataDir = '';

function cookieFrom(response: Response): string | null {
  const cookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  const session = cookies.find((value) => value.startsWith('linkspace_session='));
  return session ? session.split(';')[0] : null;
}

async function request(
  pathname: string,
  options: { method?: string; body?: unknown; cookie?: string | null } = {}
): Promise<JsonResult> {
  const response = await fetch(`${baseUrl}${pathname}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.cookie ? { Cookie: options.cookie } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body, cookie: cookieFrom(response) };
}

before(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'linkspace-phase4-'));
  process.env.LINKSPACE_DATA_DIR = dataDir;
  resetAuthStateForTests();
  resetLibraryStateForTests();

  const { createApp } = await import('../server.ts');
  const app = await createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Unable to start test server.');
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
  await fs.rm(dataDir, { recursive: true, force: true });
});

describe('phase 4 nested organization and search', () => {
  it('nests a new subcategory folder and keeps search private to the signed-in user', async () => {
    const alice = await request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Alice', email: 'alice-phase4@example.com', password: 'password123' },
    });
    const bob = await request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Bob', email: 'bob-phase4@example.com', password: 'password123' },
    });
    assert.equal(alice.status, 201);
    assert.equal(bob.status, 201);

    const created = await request('/api/bookmarks', {
      method: 'POST',
      cookie: alice.cookie,
      body: {
        url: 'https://example.com/hardware-notes',
        title: 'Sample hardware notes',
        description: 'Synthetic notes about CPUs and GPUs.',
        category: 'Technology',
        subcategory: 'Hardware',
        newFolderName: 'Hardware',
        tags: ['hardware'],
      },
    });
    assert.equal(created.status, 201);

    const aliceWorkspace = await request('/api/workspace', { cookie: alice.cookie });
    const hardware = aliceWorkspace.body.folders.find(
      (folder: { name: string }) => folder.name === 'Hardware'
    );
    const technology = aliceWorkspace.body.folders.find(
      (folder: { name: string; parentId: string | null }) =>
        folder.name === 'Technology' && folder.parentId === null
    );
    assert.ok(hardware);
    assert.ok(technology);
    assert.equal(hardware.parentId, technology.id);
    assert.equal(created.body.folderId, hardware.id);

    const search = await request('/api/ai/search', {
      method: 'POST',
      cookie: alice.cookie,
      body: { query: 'Find websites about computer hardware' },
    });
    assert.equal(search.status, 200);
    assert.equal(search.body.source, 'local');
    assert.equal(search.body.bookmarkIds.includes(created.body.id), true);

    const bobSearch = await request('/api/ai/search', {
      method: 'POST',
      cookie: bob.cookie,
      body: { query: 'Find websites about computer hardware' },
    });
    assert.equal(bobSearch.status, 200);
    assert.equal(bobSearch.body.bookmarkIds.includes(created.body.id), false);

    const recommendations = await request('/api/ai/recommendations', {
      method: 'POST',
      cookie: alice.cookie,
    });
    assert.equal(recommendations.status, 200);
    assert.equal(Array.isArray(recommendations.body), true);
  });
});
