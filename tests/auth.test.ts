import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { resetAuthStateForTests } from '../src/server/auth.ts';
import { resetLibraryStateForTests } from '../src/server/store.ts';

process.env.NODE_ENV = 'test';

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

async function signUp(email: string, name = 'Test User') {
  return request('/api/auth/signup', {
    method: 'POST',
    body: { name, email, password: 'password123' },
  });
}

before(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'linkspace-auth-'));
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

describe('authentication', () => {
  it('rejects library access when signed out', async () => {
    const workspace = await request('/api/workspace');
    assert.equal(workspace.status, 401);

    const created = await request('/api/bookmarks', {
      method: 'POST',
      body: { url: 'https://example.com' },
    });
    assert.equal(created.status, 401);
  });

  it('creates an account, signs in, and signs out', async () => {
    const signup = await signUp('owner@example.com', 'Owner');
    assert.equal(signup.status, 201);
    assert.equal(signup.body.user.email, 'owner@example.com');
    assert.ok(signup.cookie);

    const me = await request('/api/auth/me', { cookie: signup.cookie });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.name, 'Owner');

    const signout = await request('/api/auth/signout', {
      method: 'POST',
      cookie: signup.cookie,
    });
    assert.equal(signout.status, 200);

    const afterSignOut = await request('/api/workspace', { cookie: signup.cookie });
    assert.equal(afterSignOut.status, 401);

    const badSignIn = await request('/api/auth/signin', {
      method: 'POST',
      body: { email: 'owner@example.com', password: 'wrong-password' },
    });
    assert.equal(badSignIn.status, 401);

    const signin = await request('/api/auth/signin', {
      method: 'POST',
      body: { email: 'owner@example.com', password: 'password123' },
    });
    assert.equal(signin.status, 200);
    assert.ok(signin.cookie);
  });

  it('rejects a short password and duplicate email', async () => {
    const shortPassword = await request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Short', email: 'short@example.com', password: '123' },
    });
    assert.equal(shortPassword.status, 400);

    const duplicate = await signUp('owner@example.com', 'Owner Two');
    assert.equal(duplicate.status, 409);
  });
});

describe('per-user library isolation', () => {
  it('keeps bookmarks private to the signed-in user', async () => {
    const alice = await signUp('alice@example.com', 'Alice');
    const bob = await signUp('bob@example.com', 'Bob');
    assert.equal(alice.status, 201);
    assert.equal(bob.status, 201);

    const created = await request('/api/bookmarks', {
      method: 'POST',
      cookie: alice.cookie,
      body: {
        url: 'https://example.com/alice-only',
        title: 'Alice private bookmark',
        category: 'Technology',
        subcategory: 'Developer Tools',
      },
    });
    assert.equal(created.status, 201);
    const bookmarkId = created.body.id as string;

    const aliceWorkspace = await request('/api/workspace', { cookie: alice.cookie });
    assert.equal(aliceWorkspace.status, 200);
    assert.equal(
      aliceWorkspace.body.bookmarks.some((bookmark: { id: string }) => bookmark.id === bookmarkId),
      true
    );

    const bobWorkspace = await request('/api/workspace', { cookie: bob.cookie });
    assert.equal(bobWorkspace.status, 200);
    assert.equal(
      bobWorkspace.body.bookmarks.some((bookmark: { id: string }) => bookmark.id === bookmarkId),
      false
    );
    assert.equal(
      bobWorkspace.body.bookmarks.some(
        (bookmark: { title: string }) => bookmark.title === 'Alice private bookmark'
      ),
      false
    );

    const bobPatch = await request(`/api/bookmarks/${bookmarkId}`, {
      method: 'PATCH',
      cookie: bob.cookie,
      body: { title: 'Hijacked' },
    });
    assert.equal(bobPatch.status, 404);

    const bobDelete = await request(`/api/bookmarks/${bookmarkId}`, {
      method: 'DELETE',
      cookie: bob.cookie,
    });
    assert.equal(bobDelete.status, 404);

    const aliceStillHasIt = await request('/api/workspace', { cookie: alice.cookie });
    const aliceBookmark = aliceStillHasIt.body.bookmarks.find(
      (bookmark: { id: string }) => bookmark.id === bookmarkId
    );
    assert.equal(aliceBookmark.title, 'Alice private bookmark');
  });

  it('does not let one user change another user folders or export', async () => {
    const aliceSignIn = await request('/api/auth/signin', {
      method: 'POST',
      body: { email: 'alice@example.com', password: 'password123' },
    });
    const bobSignIn = await request('/api/auth/signin', {
      method: 'POST',
      body: { email: 'bob@example.com', password: 'password123' },
    });

    const folder = await request('/api/folders', {
      method: 'POST',
      cookie: aliceSignIn.cookie,
      body: { name: 'Alice Folder', category: 'Technology' },
    });
    assert.equal(folder.status, 201);

    const bobFolders = await request('/api/workspace', { cookie: bobSignIn.cookie });
    assert.equal(
      bobFolders.body.folders.some((item: { id: string }) => item.id === folder.body.id),
      false
    );

    const bobRename = await request(`/api/folders/${folder.body.id}`, {
      method: 'PATCH',
      cookie: bobSignIn.cookie,
      body: { name: 'Stolen Folder' },
    });
    assert.equal(bobRename.status, 404);

    const bobExport = await fetch(`${baseUrl}/api/export/json`, {
      headers: { Cookie: bobSignIn.cookie || '' },
    });
    const exported = await bobExport.json();
    assert.equal(
      exported.bookmarks.some((bookmark: { title: string }) => bookmark.title === 'Alice private bookmark'),
      false
    );
  });
});
