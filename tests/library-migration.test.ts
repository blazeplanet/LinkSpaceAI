import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { resetAuthStateForTests } from '../src/server/auth.ts';
import { resetLibraryStateForTests } from '../src/server/store.ts';

process.env.NODE_ENV = 'test';

let baseUrl = '';
let server: http.Server;
let dataDir = '';

before(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'linkspace-legacy-'));
  process.env.LINKSPACE_DATA_DIR = dataDir;
  resetAuthStateForTests();
  resetLibraryStateForTests();

  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(
    path.join(dataDir, 'linkspace-db.json'),
    JSON.stringify(
      {
        bookmarks: [
          {
            id: 'bm-legacy',
            title: 'Legacy Shared Bookmark',
            url: 'https://example.com/legacy',
            normalizedUrl: 'https://example.com/legacy',
            favicon: '',
            description: '',
            aiSummary: '',
            category: 'Technology',
            subcategory: 'Developer Tools',
            folderId: null,
            tags: ['legacy'],
            isFavorite: false,
            status: 'unchecked',
            httpStatus: null,
            redirectUrl: null,
            lastCheckedAt: null,
            notes: '',
            visitCount: 0,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        folders: [],
        recommendations: [],
        organizationProposals: [],
        settings: {
          theme: 'dark',
          defaultView: 'grid',
          autoAnalyzeOnAdd: true,
          linkCheckTimeoutMs: 5500,
        },
        activity: [],
      },
      null,
      2
    ),
    'utf8'
  );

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

describe('legacy shared library migration', () => {
  it('gives the previous shared library to the first account and keeps a backup copy', async () => {
    const signup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'First Owner',
        email: 'first@example.com',
        password: 'password123',
      }),
    });
    const signupBody = await signup.json();
    assert.equal(signup.status, 201);
    assert.equal(signupBody.claimedLegacyLibrary, true);
    assert.equal(signupBody.claimedBookmarkCount, 1);

    const cookieHeader =
      typeof signup.headers.getSetCookie === 'function'
        ? signup.headers.getSetCookie().find((value) => value.startsWith('linkspace_session='))
        : null;
    assert.ok(cookieHeader);

    const workspace = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Cookie: cookieHeader!.split(';')[0] },
    });
    const library = await workspace.json();
    assert.equal(workspace.status, 200);
    assert.equal(library.bookmarks[0].title, 'Legacy Shared Bookmark');

    const archived = await fs.readFile(path.join(dataDir, 'legacy', 'linkspace-db.claimed.json'), 'utf8');
    assert.match(archived, /Legacy Shared Bookmark/);

    const second = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Second User',
        email: 'second@example.com',
        password: 'password123',
      }),
    });
    const secondBody = await second.json();
    assert.equal(second.status, 201);
    assert.equal(secondBody.claimedLegacyLibrary, false);

    const secondCookie =
      typeof second.headers.getSetCookie === 'function'
        ? second.headers.getSetCookie().find((value) => value.startsWith('linkspace_session='))
        : null;
    const secondWorkspace = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Cookie: secondCookie!.split(';')[0] },
    });
    const secondLibrary = await secondWorkspace.json();
    assert.equal(
      secondLibrary.bookmarks.some((bookmark: { title: string }) => bookmark.title === 'Legacy Shared Bookmark'),
      false
    );
  });
});
