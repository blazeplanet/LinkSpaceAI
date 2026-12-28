import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  claimedLegacyLibrary: boolean;
}

interface StoredUser extends PublicUser {
  passwordHash: string;
}

interface StoredSession {
  id: string;
  userId: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
}

interface UsersFile {
  users: StoredUser[];
}

interface SessionsFile {
  sessions: StoredSession[];
}

export interface AuthedRequest extends Request {
  user?: PublicUser;
}

const COOKIE_NAME = 'linkspace_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const MAX_AUTH_ATTEMPTS = process.env.NODE_ENV === 'test' ? 200 : 8;
const AUTH_WINDOW_MS = 15 * 60 * 1000;

const attemptLog = new Map<string, number[]>();

function dataDir(): string {
  return path.resolve(process.env.LINKSPACE_DATA_DIR || path.join(process.cwd(), '.data'));
}

function usersFile(): string {
  return path.join(dataDir(), 'users.json');
}

function sessionsFile(): string {
  return path.join(dataDir(), 'sessions.json');
}

function secretFile(): string {
  return path.join(dataDir(), 'session-secret');
}

let cachedSecret: string | null = null;
let usersCache: StoredUser[] | null = null;
let sessionsCache: StoredSession[] | null = null;
let writeChain: Promise<void> = Promise.resolve();

function enqueueWrite(task: () => Promise<void>): Promise<void> {
  const next = writeChain.then(task, task);
  writeChain = next.catch(() => undefined);
  return next;
}

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(dataDir(), { recursive: true });
}

async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile(filePath: string, value: unknown): Promise<void> {
  await ensureDataDir();
  const tempPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(value, null, 2), { encoding: 'utf8', mode: 0o600 });
  await fs.rename(tempPath, filePath);
}

export function resetAuthStateForTests(): void {
  cachedSecret = null;
  usersCache = null;
  sessionsCache = null;
  attemptLog.clear();
  writeChain = Promise.resolve();
}

export async function getSessionSecret(): Promise<string> {
  if (cachedSecret) return cachedSecret;
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) {
    cachedSecret = fromEnv;
    return cachedSecret;
  }

  try {
    const existing = (await fs.readFile(secretFile(), 'utf8')).trim();
    if (existing) {
      cachedSecret = existing;
      return cachedSecret;
    }
  } catch {
    // Generate a local secret on first run. It stays in the gitignored .data folder.
  }

  const generated = crypto.randomBytes(32).toString('hex');
  await ensureDataDir();
  await fs.writeFile(secretFile(), generated, { encoding: 'utf8', mode: 0o600 });
  cachedSecret = generated;
  return cachedSecret;
}

function hashToken(token: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(token).digest('hex');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

async function scryptHash(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, derived) => {
        if (err) reject(err);
        else resolve(derived as Buffer);
      }
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await scryptHash(password, salt);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4], 'hex');
  const expected = Buffer.from(parts[5], 'hex');
  if (!n || !r || !p || salt.length === 0 || expected.length === 0) return false;

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, expected.length, { N: n, r, p }, (err, key) => {
      if (err) reject(err);
      else resolve(key as Buffer);
    });
  });
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (password.length > 200) return 'Password is too long.';
  return null;
}

export function validateName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 1) return 'Please enter your name.';
  if (trimmed.length > 80) return 'Name is too long.';
  return null;
}

function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
    claimedLegacyLibrary: Boolean(user.claimedLegacyLibrary),
  };
}

async function loadUsers(): Promise<StoredUser[]> {
  if (usersCache) return usersCache;
  const file = await readJsonFile<UsersFile>(usersFile(), { users: [] });
  usersCache = Array.isArray(file.users) ? file.users : [];
  return usersCache;
}

async function saveUsers(users: StoredUser[]): Promise<void> {
  usersCache = users;
  await enqueueWrite(() => writeJsonFile(usersFile(), { users }));
}

async function loadSessions(): Promise<StoredSession[]> {
  if (sessionsCache) return sessionsCache;
  const file = await readJsonFile<SessionsFile>(sessionsFile(), { sessions: [] });
  const now = Date.now();
  sessionsCache = (Array.isArray(file.sessions) ? file.sessions : []).filter(
    (session) => new Date(session.expiresAt).getTime() > now
  );
  return sessionsCache;
}

async function saveSessions(sessions: StoredSession[]): Promise<void> {
  sessionsCache = sessions;
  await enqueueWrite(() => writeJsonFile(sessionsFile(), { sessions }));
}

export async function findUserByEmail(email: string): Promise<StoredUser | null> {
  const users = await loadUsers();
  const normalized = normalizeEmail(email);
  return users.find((user) => user.email === normalized) ?? null;
}

export async function findUserById(id: string): Promise<PublicUser | null> {
  const users = await loadUsers();
  const user = users.find((item) => item.id === id);
  return user ? toPublicUser(user) : null;
}

export async function countUsers(): Promise<number> {
  return (await loadUsers()).length;
}

export async function createUser(input: {
  email: string;
  password: string;
  name: string;
}): Promise<PublicUser> {
  const email = normalizeEmail(input.email);
  const users = await loadUsers();
  if (users.some((user) => user.email === email)) {
    throw new Error('An account with that email already exists.');
  }

  const stored: StoredUser = {
    id: `usr-${crypto.randomUUID()}`,
    email,
    name: input.name.trim(),
    passwordHash: await hashPassword(input.password),
    createdAt: new Date().toISOString(),
    claimedLegacyLibrary: false,
  };
  users.push(stored);
  await saveUsers(users);
  return toPublicUser(stored);
}

export async function markLegacyLibraryClaimed(userId: string): Promise<PublicUser | null> {
  const users = await loadUsers();
  const user = users.find((item) => item.id === userId);
  if (!user) return null;
  user.claimedLegacyLibrary = true;
  await saveUsers(users);
  return toPublicUser(user);
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    cookies[key] = decodeURIComponent(value);
  }
  return cookies;
}

function cookieSecureFlag(): string {
  return process.env.NODE_ENV === 'production' ? '; Secure' : '';
}

export function setSessionCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(
      SESSION_TTL_MS / 1000
    )}${cookieSecureFlag()}`
  );
}

export function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${cookieSecureFlag()}`
  );
}

export async function createSession(userId: string): Promise<string> {
  const secret = await getSessionSecret();
  const token = crypto.randomBytes(32).toString('hex');
  const sessions = await loadSessions();
  sessions.push({
    id: `ses-${crypto.randomUUID()}`,
    userId,
    tokenHash: hashToken(token, secret),
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
  });
  await saveSessions(sessions);
  return token;
}

export async function destroySession(token: string | undefined): Promise<void> {
  if (!token) return;
  const secret = await getSessionSecret();
  const tokenHash = hashToken(token, secret);
  const sessions = await loadSessions();
  await saveSessions(sessions.filter((session) => session.tokenHash !== tokenHash));
}

export async function destroyUserSessions(userId: string): Promise<void> {
  const sessions = await loadSessions();
  await saveSessions(sessions.filter((session) => session.userId !== userId));
}

export async function getUserFromRequest(req: Request): Promise<PublicUser | null> {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE_NAME];
  if (!token) return null;

  const secret = await getSessionSecret();
  const tokenHash = hashToken(token, secret);
  const sessions = await loadSessions();
  const session = sessions.find((item) => timingSafeEqualHex(item.tokenHash, tokenHash));
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    await saveSessions(sessions.filter((item) => item.id !== session.id));
    return null;
  }
  return findUserById(session.userId);
}

export function getSessionTokenFromRequest(req: Request): string | undefined {
  return parseCookies(req.headers.cookie)[COOKIE_NAME];
}

export function clientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

export function consumeAuthAttempt(key: string): boolean {
  const now = Date.now();
  const recent = (attemptLog.get(key) || []).filter((stamp) => now - stamp < AUTH_WINDOW_MS);
  if (recent.length >= MAX_AUTH_ATTEMPTS) {
    attemptLog.set(key, recent);
    return false;
  }
  recent.push(now);
  attemptLog.set(key, recent);
  return true;
}

export function isSameOriginRequest(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    return originHost === req.headers.host;
  } catch {
    return false;
  }
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD' && !isSameOriginRequest(req)) {
      res.status(403).json({ error: 'Cross-site request blocked.' });
      return;
    }
    const user = await getUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireUser(req: AuthedRequest): PublicUser {
  if (!req.user) {
    throw new Error('Authenticated user is missing from the request.');
  }
  return req.user;
}
