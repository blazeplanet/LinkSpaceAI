import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  addActivity,
  exportAsCsv,
  exportAsNetscapeHtml,
  findDuplicateGroups,
  getDb,
  parseNetscapeBookmarkHtml,
  prepareLibraryForNewUser,
  reconcileRecommendations,
  saveDb,
} from './src/server/store.js';
import {
  clearSessionCookie,
  clientKey,
  consumeAuthAttempt,
  countUsers,
  createSession,
  createUser,
  destroySession,
  findUserByEmail,
  getSessionTokenFromRequest,
  getUserFromRequest,
  isSameOriginRequest,
  markLegacyLibraryClaimed,
  normalizeEmail,
  requireAuth,
  requireUser,
  setSessionCookie,
  validateEmail,
  validateName,
  validatePassword,
  verifyPassword,
  type AuthedRequest,
} from './src/server/auth.js';
import {
  normalizeUrl,
  safeCheckLinkStatus,
  safeFetchWebsiteMetadata,
  validateSafePublicUrl,
} from './src/server/ssrf.js';
import {
  generateFolderRecommendationsWithAI,
  isGeminiConfigured,
  organizeBookmark,
  semanticSearchWithAI,
  summarizeBookmarkWithAI,
} from './src/server/ai.js';
import {
  bookmarkNeedsOrganization,
  buildOrganizationProposal,
  uniqueTags,
} from './src/server/organize.js';
import type {
  Bookmark,
  FolderNode,
  ImportPreviewItem,
  LinkSpaceDatabase,
  OrganizationProposal,
} from './src/types/bookmark.js';

function loadLocalEnvFile(): void {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const eq = trimmed.indexOf('=');
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadLocalEnvFile();

const PORT = Number(process.env.PORT) || 3000;

const BOOKMARK_PATCH_FIELDS = [
  'title',
  'url',
  'favicon',
  'description',
  'aiSummary',
  'category',
  'subcategory',
  'folderId',
  'tags',
  'isFavorite',
  'status',
  'httpStatus',
  'redirectUrl',
  'lastCheckedAt',
  'notes',
] as const;

export async function createApp() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.use((req, res, next) => {
    if (req.path.startsWith('/api/') && req.method !== 'GET' && req.method !== 'HEAD') {
      if (!isSameOriginRequest(req)) {
        return res.status(403).json({ error: 'Cross-site request blocked.' });
      }
    }
    next();
  });

  app.post('/api/auth/signup', async (req, res) => {
    const { email, password, name } = req.body as {
      email?: string;
      password?: string;
      name?: string;
    };
    if (!consumeAuthAttempt(`signup:${clientKey(req)}`)) {
      return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    }
    if (!email || !password || !name) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    const normalizedEmail = normalizeEmail(email);
    if (!validateEmail(normalizedEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    const nameError = validateName(name);
    if (nameError) return res.status(400).json({ error: nameError });
    const passwordError = validatePassword(password);
    if (passwordError) return res.status(400).json({ error: passwordError });

    try {
      const isFirstUser = (await countUsers()) === 0;
      const user = await createUser({ email: normalizedEmail, password, name });
      const library = await prepareLibraryForNewUser(user.id, isFirstUser);
      const publicUser = library.claimedLegacy
        ? (await markLegacyLibraryClaimed(user.id)) || user
        : user;
      const token = await createSession(user.id);
      setSessionCookie(res, token);
      return res.status(201).json({
        user: publicUser,
        claimedLegacyLibrary: library.claimedLegacy,
        claimedBookmarkCount: library.claimedLegacy ? library.bookmarkCount : 0,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create account.';
      const status = message.includes('already exists') ? 409 : 500;
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/auth/signin', async (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!consumeAuthAttempt(`signin:${clientKey(req)}`)) {
      return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    }
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await findUserByEmail(email);
    const passwordOk = user ? await verifyPassword(password, user.passwordHash) : false;
    if (!user || !passwordOk) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }

    const token = await createSession(user.id);
    setSessionCookie(res, token);
    return res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.createdAt,
        claimedLegacyLibrary: Boolean(user.claimedLegacyLibrary),
      },
    });
  });

  app.post('/api/auth/signout', async (req, res) => {
    await destroySession(getSessionTokenFromRequest(req));
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', async (req, res) => {
    const user = await getUserFromRequest(req);
    if (!user) {
      return res.status(401).json({ error: 'Please sign in to continue.' });
    }
    res.json({ user });
  });

  // Health & service status (for /api-status route)
  app.get('/api/health', async (req, res) => {
    const user = await getUserFromRequest(req);
    const db = user ? await getDb(user.id) : null;
    res.json({
      ok: true,
      service: 'LinkSpace AI',
      geminiConfigured: isGeminiConfigured(),
      signedIn: Boolean(user),
      bookmarkCount: db?.bookmarks.length ?? 0,
      folderCount: db?.folders.length ?? 0,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', requireAuth);

  // Load full workspace state
  app.get('/api/workspace', async (req: AuthedRequest, res) => {
    const user = requireUser(req);
    const db = await getDb(user.id);
    if (reconcileRecommendations(db)) {
      await saveDb(user.id, db);
    }
    const duplicates = findDuplicateGroups(db.bookmarks);
    res.json({
      ...db,
      duplicatesCount: duplicates.length,
      geminiConfigured: isGeminiConfigured(),
      claimedLegacyLibrary: user.claimedLegacyLibrary,
    });
  });

  // Preview URL metadata + optional AI classification before saving
  app.post('/api/bookmarks/preview', async (req, res) => {
    const { url, runAi = true } = req.body as { url?: string; runAi?: boolean };
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'Please provide a valid website URL.' });
    }

    try {
      await validateSafePublicUrl(url);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid or unsafe URL.',
      });
    }

    const db = await getDb(requireUser(req as AuthedRequest).id);
    let normalized = url.trim();
    try {
      normalized = normalizeUrl(url);
    } catch {
      return res.status(400).json({ error: 'Unable to parse URL.' });
    }

    const existingDuplicate = db.bookmarks.find((b) => b.normalizedUrl === normalized) || null;

    let metadata = {
      title: new URL(url).hostname,
      description: '',
      favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(url).hostname)}&sz=64`,
      finalUrl: url.trim(),
      httpStatus: 200,
      redirected: false,
      textSnippet: '',
    };
    let metadataWarning: string | null = null;

    try {
      metadata = await safeFetchWebsiteMetadata(url, db.settings.linkCheckTimeoutMs);
    } catch (err) {
      metadataWarning =
        err instanceof Error
          ? `Could not fetch live page metadata (${err.message}). You can still edit details manually.`
          : 'Could not fetch live page metadata.';
    }

    let aiSuggestion: Awaited<ReturnType<typeof organizeBookmark>>['suggestion'] | null = null;
    let aiWarning: string | null = null;

    if (runAi) {
      const existingCategories = Array.from(
        new Set(db.bookmarks.map((b) => b.category).filter(Boolean))
      );
      const organized = await organizeBookmark({
        url: metadata.finalUrl,
        title: metadata.title,
        description: metadata.description,
        textSnippet: metadata.textSnippet,
        folders: db.folders,
        existingCategories,
      });
      aiSuggestion = organized.suggestion;
      aiWarning = organized.warning;
    }

    res.json({
      url: url.trim(),
      normalizedUrl: normalized,
      title: metadata.title,
      description: metadata.description,
      favicon: metadata.favicon,
      httpStatus: metadata.httpStatus,
      existingDuplicateId: existingDuplicate?.id ?? null,
      existingDuplicateTitle: existingDuplicate?.title ?? null,
      aiSuggestion,
      metadataWarning,
      aiWarning,
    });
  });

  // Create bookmark
  app.post('/api/bookmarks', async (req, res) => {
    const body = req.body as Partial<Bookmark> & { newFolderName?: string };
    if (!body.url || typeof body.url !== 'string') {
      return res.status(400).json({ error: 'URL is required.' });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = await validateSafePublicUrl(body.url);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unsafe or invalid URL.',
      });
    }

    const db = await getDb(requireUser(req as AuthedRequest).id);
    let folderId = body.folderId ?? null;

    if (body.newFolderName && body.newFolderName.trim()) {
      const existing = db.folders.find(
        (f) => f.name.toLowerCase() === body.newFolderName!.trim().toLowerCase()
      );
      if (existing) {
        folderId = existing.id;
      } else {
        const newFolder: FolderNode = {
          id: `fld-${crypto.randomUUID().slice(0, 8)}`,
          name: body.newFolderName.trim(),
          parentId: null,
          category: body.category?.trim() || 'General',
          createdAt: new Date().toISOString(),
        };
        db.folders.push(newFolder);
        folderId = newFolder.id;
      }
    }

    const now = new Date().toISOString();
    const bookmark: Bookmark = {
      id: `bm-${crypto.randomUUID().slice(0, 8)}`,
      title: (body.title || parsedUrl.hostname).trim(),
      url: parsedUrl.toString(),
      normalizedUrl: normalizeUrl(parsedUrl.toString()),
      favicon:
        body.favicon ||
        `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsedUrl.hostname)}&sz=64`,
      description: (body.description || '').trim(),
      aiSummary: (body.aiSummary || '').trim(),
      category: (body.category || 'Uncategorized').trim(),
      subcategory: (body.subcategory || '').trim(),
      folderId,
      tags: Array.isArray(body.tags) ? uniqueTags(body.tags.map((t) => String(t))) : [],
      isFavorite: Boolean(body.isFavorite),
      status: body.status || 'unchecked',
      httpStatus: body.httpStatus ?? null,
      redirectUrl: null,
      lastCheckedAt: body.status && body.status !== 'unchecked' ? now : null,
      notes: (body.notes || '').trim(),
      visitCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    db.bookmarks.unshift(bookmark);
    addActivity(db, 'Saved bookmark', bookmark.title);
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.status(201).json(bookmark);
  });

  // Update bookmark
  app.patch('/api/bookmarks/:id', async (req, res) => {
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const index = db.bookmarks.findIndex((b) => b.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Bookmark not found.' });
    }

    const existing = db.bookmarks[index];
    const rawUpdates = req.body as Partial<Bookmark>;
    const updates: Partial<Bookmark> = {};
    for (const field of BOOKMARK_PATCH_FIELDS) {
      if (rawUpdates[field] !== undefined) {
        (updates as Record<string, unknown>)[field] = rawUpdates[field];
      }
    }

    let nextUrl = existing.url;
    let nextNormalized = existing.normalizedUrl;
    if (updates.url && updates.url !== existing.url) {
      try {
        const validated = await validateSafePublicUrl(updates.url);
        nextUrl = validated.toString();
        nextNormalized = normalizeUrl(nextUrl);
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid URL.',
        });
      }
    }

    const updated: Bookmark = {
      ...existing,
      ...updates,
      id: existing.id,
      url: nextUrl,
      normalizedUrl: nextNormalized,
      tags: Array.isArray(updates.tags) ? uniqueTags(updates.tags.map((t) => String(t))) : existing.tags,
      updatedAt: new Date().toISOString(),
    };

    db.bookmarks[index] = updated;
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json(updated);
  });

  // Track visit count
  app.post('/api/bookmarks/:id/visit', async (req, res) => {
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const bm = db.bookmarks.find((b) => b.id === req.params.id);
    if (!bm) return res.status(404).json({ error: 'Bookmark not found.' });
    bm.visitCount += 1;
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json({ visitCount: bm.visitCount });
  });

  // Delete bookmark
  app.delete('/api/bookmarks/:id', async (req, res) => {
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const target = db.bookmarks.find((b) => b.id === req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'Bookmark not found.' });
    }
    db.bookmarks = db.bookmarks.filter((b) => b.id !== req.params.id);
    addActivity(db, 'Deleted bookmark', target.title);
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json({ ok: true });
  });

  // Bulk operations
  app.post('/api/bookmarks/bulk', async (req, res) => {
    const { action, bookmarkIds, folderId, tag } = req.body as {
      action: 'delete' | 'move_folder' | 'add_tag' | 'favorite' | 'unfavorite';
      bookmarkIds: string[];
      folderId?: string | null;
      tag?: string;
    };
    if (!Array.isArray(bookmarkIds) || bookmarkIds.length === 0) {
      return res.status(400).json({ error: 'No bookmarks selected.' });
    }
    const idSet = new Set(bookmarkIds);
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const now = new Date().toISOString();

    if (action === 'delete') {
      db.bookmarks = db.bookmarks.filter((b) => !idSet.has(b.id));
      addActivity(db, 'Bulk delete', `Removed ${bookmarkIds.length} bookmarks`);
    } else if (action === 'move_folder') {
      db.bookmarks.forEach((b) => {
        if (idSet.has(b.id)) {
          b.folderId = folderId ?? null;
          b.updatedAt = now;
        }
      });
      addActivity(db, 'Moved bookmarks', `Moved ${bookmarkIds.length} bookmarks`);
    } else if (action === 'add_tag' && tag?.trim()) {
      const normalizedTag = tag.trim().toLowerCase();
      db.bookmarks.forEach((b) => {
        if (idSet.has(b.id) && !b.tags.includes(normalizedTag)) {
          b.tags.push(normalizedTag);
          b.updatedAt = now;
        }
      });
    } else if (action === 'favorite' || action === 'unfavorite') {
      db.bookmarks.forEach((b) => {
        if (idSet.has(b.id)) {
          b.isFavorite = action === 'favorite';
          b.updatedAt = now;
        }
      });
    }

    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json({ ok: true, bookmarks: db.bookmarks });
  });

  // Regenerate AI summary for a bookmark
  app.post('/api/bookmarks/:id/summarize', async (req, res) => {
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const bm = db.bookmarks.find((b) => b.id === req.params.id);
    if (!bm) return res.status(404).json({ error: 'Bookmark not found.' });

    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Add GEMINI_API_KEY on the server to generate a new AI summary.',
      });
    }

    try {
      const summary = await summarizeBookmarkWithAI(bm);
      bm.aiSummary = summary;
      bm.updatedAt = new Date().toISOString();
      addActivity(db, 'Regenerated AI summary', bm.title);
      await saveDb(requireUser(req as AuthedRequest).id, db);
      res.json(bm);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to generate AI summary.',
      });
    }
  });

  // AI semantic search
  app.post('/api/ai/search', async (req, res) => {
    const { query } = req.body as { query?: string };
    if (!query || !query.trim()) {
      return res.status(400).json({ error: 'Search query is required.' });
    }
    const db = await getDb(requireUser(req as AuthedRequest).id);
    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Using local keyword search instead.',
      });
    }

    try {
      const result = await semanticSearchWithAI(query.trim(), db.bookmarks);
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Semantic search failed.',
      });
    }
  });

  // Generate fresh AI smart folder recommendations
  app.post('/api/ai/recommendations', async (req, res) => {
    const db = await getDb(requireUser(req as AuthedRequest).id);
    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Local organization suggestions are still available.',
      });
    }

    try {
      const generated = await generateFolderRecommendationsWithAI(db.bookmarks, db.folders);
      const now = new Date().toISOString();
      const newRecs = generated.map((g) => ({
        id: `rec-${crypto.randomUUID().slice(0, 8)}`,
        ...g,
        status: 'pending' as const,
        createdAt: now,
      }));
      // Keep approved/dismissed history + replace pending
      db.recommendations = [
        ...newRecs,
        ...db.recommendations.filter((r) => r.status !== 'pending'),
      ].slice(0, 20);
      addActivity(db, 'AI Discovery scan', `Generated ${newRecs.length} organization recommendations`);
      await saveDb(requireUser(req as AuthedRequest).id, db);
      res.json(db.recommendations);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to generate recommendations.',
      });
    }
  });

  // Approve or dismiss recommendation
  app.post('/api/recommendations/:id/:decision', async (req, res) => {
    const { id, decision } = req.params;
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const rec = db.recommendations.find((r) => r.id === id);
    if (!rec) return res.status(404).json({ error: 'Recommendation not found.' });

    if (decision === 'dismiss') {
      rec.status = 'dismissed';
      await saveDb(requireUser(req as AuthedRequest).id, db);
      return res.json({ ok: true, db });
    }

    if (decision === 'approve') {
      let targetFolderId = rec.targetFolderId;
      if (!targetFolderId && rec.suggestedFolderName) {
        const existing = db.folders.find(
          (f) => f.name.toLowerCase() === rec.suggestedFolderName.toLowerCase()
        );
        if (existing) {
          targetFolderId = existing.id;
        } else {
          const created: FolderNode = {
            id: `fld-${crypto.randomUUID().slice(0, 8)}`,
            name: rec.suggestedFolderName,
            parentId: null,
            category: rec.suggestedCategory || 'General',
            createdAt: new Date().toISOString(),
          };
          db.folders.push(created);
          targetFolderId = created.id;
        }
      }

      const idSet = new Set(rec.bookmarkIds);
      const now = new Date().toISOString();
      db.bookmarks.forEach((b) => {
        if (idSet.has(b.id)) {
          if (targetFolderId) b.folderId = targetFolderId;
          if (rec.suggestedCategory) b.category = rec.suggestedCategory;
          if (rec.suggestedSubcategory) b.subcategory = rec.suggestedSubcategory;
          b.updatedAt = now;
        }
      });

      rec.status = 'approved';
      addActivity(db, 'Approved AI organization', rec.title);
      await saveDb(requireUser(req as AuthedRequest).id, db);
      return res.json({ ok: true, db });
    }

    return res.status(400).json({ error: 'Invalid decision.' });
  });

  // Review-before-apply organization scan for saved bookmarks
  app.post('/api/ai/organize', async (req, res) => {
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const existingCategories = Array.from(
      new Set(db.bookmarks.map((b) => b.category).filter(Boolean))
    );
    const candidates = db.bookmarks.filter(bookmarkNeedsOrganization).slice(0, 20);
    const proposals: OrganizationProposal[] = [];
    let usedFallback = !isGeminiConfigured();
    let warning: string | null = usedFallback
      ? 'Gemini is not configured, so these suggestions come from local organization rules.'
      : null;

    for (const bookmark of candidates) {
      const organized = await organizeBookmark({
        url: bookmark.url,
        title: bookmark.title,
        description: bookmark.description,
        textSnippet: bookmark.aiSummary || bookmark.description,
        folders: db.folders,
        existingCategories,
      });
      if (organized.suggestion.source === 'fallback') usedFallback = true;
      if (organized.warning && !warning) warning = organized.warning;

      const proposal = buildOrganizationProposal({
        bookmark,
        suggestion: organized.suggestion,
        folders: db.folders,
      });
      if (proposal) {
        proposals.push({
          ...proposal,
          id: `org-${crypto.randomUUID().slice(0, 8)}`,
        });
      }
    }

    db.organizationProposals = [
      ...proposals,
      ...db.organizationProposals.filter((item) => item.status !== 'pending'),
    ].slice(0, 40);
    addActivity(
      db,
      'Organization scan',
      `Prepared ${proposals.length} bookmark organization suggestion${proposals.length === 1 ? '' : 's'}`
    );
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json({
      proposals: db.organizationProposals,
      scannedCount: candidates.length,
      usedFallback,
      warning,
    });
  });

  app.post('/api/ai/organize/:id/:decision', async (req, res) => {
    const { id, decision } = req.params;
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const proposal = db.organizationProposals.find((item) => item.id === id);
    if (!proposal) return res.status(404).json({ error: 'Organization suggestion not found.' });

    if (decision === 'dismiss') {
      proposal.status = 'dismissed';
      await saveDb(requireUser(req as AuthedRequest).id, db);
      return res.json({ ok: true, db });
    }

    if (decision !== 'approve') {
      return res.status(400).json({ error: 'Invalid decision.' });
    }

    const bookmark = db.bookmarks.find((item) => item.id === proposal.bookmarkId);
    if (!bookmark) {
      proposal.status = 'dismissed';
      await saveDb(requireUser(req as AuthedRequest).id, db);
      return res.status(404).json({ error: 'Bookmark not found.' });
    }

    let folderId = proposal.suggestedFolderId;
    if (!folderId && proposal.suggestedNewFolderName) {
      const existing = db.folders.find(
        (folder) => folder.name.toLowerCase() === proposal.suggestedNewFolderName!.toLowerCase()
      );
      if (existing) {
        folderId = existing.id;
      } else {
        const created: FolderNode = {
          id: `fld-${crypto.randomUUID().slice(0, 8)}`,
          name: proposal.suggestedNewFolderName,
          parentId: null,
          category: proposal.suggestedCategory || 'General',
          createdAt: new Date().toISOString(),
        };
        db.folders.push(created);
        folderId = created.id;
      }
    }

    bookmark.category = proposal.suggestedCategory || bookmark.category;
    bookmark.subcategory = proposal.suggestedSubcategory || bookmark.subcategory;
    bookmark.tags = uniqueTags(proposal.suggestedTags);
    if (proposal.suggestedSummary) bookmark.aiSummary = proposal.suggestedSummary;
    if (folderId) bookmark.folderId = folderId;
    bookmark.updatedAt = new Date().toISOString();
    proposal.status = 'approved';
    db.recommendations.forEach((rec) => {
      if (rec.status !== 'pending') return;
      const related = rec.bookmarkIds.includes(bookmark.id);
      const alreadyFiled = rec.targetFolderId && bookmark.folderId === rec.targetFolderId;
      if (related && alreadyFiled) rec.status = 'dismissed';
    });
    addActivity(db, 'Approved bookmark organization', bookmark.title);
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json({ ok: true, db });
  });

  // Folders CRUD
  app.post('/api/folders', async (req, res) => {
    const { name, parentId = null, category = null } = req.body as {
      name?: string;
      parentId?: string | null;
      category?: string | null;
    };
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Folder name is required.' });
    }
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const folder: FolderNode = {
      id: `fld-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      parentId,
      category: category?.trim() || null,
      createdAt: new Date().toISOString(),
    };
    db.folders.push(folder);
    addActivity(db, 'Created folder', folder.name);
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.status(201).json(folder);
  });

  app.patch('/api/folders/:id', async (req, res) => {
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const folder = db.folders.find((f) => f.id === req.params.id);
    if (!folder) return res.status(404).json({ error: 'Folder not found.' });

    const { name, parentId, category } = req.body as {
      name?: string;
      parentId?: string | null;
      category?: string | null;
    };

    if (name !== undefined && name.trim()) folder.name = name.trim();
    if (parentId !== undefined && parentId !== folder.id) {
      // Prevent cycle: ensure parentId is not a descendant of folder.id
      let cursor: string | null = parentId;
      let cycle = false;
      while (cursor) {
        if (cursor === folder.id) {
          cycle = true;
          break;
        }
        const parent = db.folders.find((f) => f.id === cursor);
        cursor = parent ? parent.parentId : null;
      }
      if (cycle) {
        return res.status(400).json({ error: 'Cannot move a folder inside its own subfolder.' });
      }
      folder.parentId = parentId;
    }
    if (category !== undefined) folder.category = category;

    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json(folder);
  });

  app.delete('/api/folders/:id', async (req, res) => {
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const folder = db.folders.find((f) => f.id === req.params.id);
    if (!folder) return res.status(404).json({ error: 'Folder not found.' });

    // Reassign child folders & bookmarks to deleted folder's parentId (never delete bookmarks!)
    db.folders.forEach((f) => {
      if (f.parentId === folder.id) f.parentId = folder.parentId;
    });
    db.bookmarks.forEach((b) => {
      if (b.folderId === folder.id) b.folderId = folder.parentId;
    });
    db.folders = db.folders.filter((f) => f.id !== folder.id);
    addActivity(db, 'Removed folder', `${folder.name} (bookmarks preserved)`);
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json({ ok: true });
  });

  // Merge two folders
  app.post('/api/folders/merge', async (req, res) => {
    const { sourceFolderId, targetFolderId } = req.body as {
      sourceFolderId?: string;
      targetFolderId?: string;
    };
    if (!sourceFolderId || !targetFolderId || sourceFolderId === targetFolderId) {
      return res.status(400).json({ error: 'Select two distinct folders to merge.' });
    }
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const source = db.folders.find((f) => f.id === sourceFolderId);
    const target = db.folders.find((f) => f.id === targetFolderId);
    if (!source || !target) return res.status(404).json({ error: 'Folder not found.' });

    db.bookmarks.forEach((b) => {
      if (b.folderId === source.id) b.folderId = target.id;
    });
    db.folders.forEach((f) => {
      if (f.parentId === source.id) f.parentId = target.id;
    });
    db.folders = db.folders.filter((f) => f.id !== source.id);
    addActivity(db, 'Merged folders', `${source.name} into ${target.name}`);
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json({ ok: true });
  });

  // Broken-link health check
  app.post('/api/check-links', async (req, res) => {
    const { bookmarkIds } = req.body as { bookmarkIds?: string[] };
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const targets =
      Array.isArray(bookmarkIds) && bookmarkIds.length > 0
        ? db.bookmarks.filter((b) => bookmarkIds.includes(b.id))
        : db.bookmarks;

    const limitedTargets = targets.slice(0, 25);
    const now = new Date().toISOString();

    await Promise.all(
      limitedTargets.map(async (bm) => {
        const result = await safeCheckLinkStatus(bm.url, db.settings.linkCheckTimeoutMs);
        bm.status = result.status;
        bm.httpStatus = result.httpStatus;
        bm.redirectUrl = result.redirectUrl;
        bm.lastCheckedAt = now;
      })
    );

    addActivity(db, 'Link health check', `Checked ${limitedTargets.length} bookmark URLs`);
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json({ checkedCount: limitedTargets.length, bookmarks: db.bookmarks });
  });

  // Duplicate detection & merging
  app.get('/api/duplicates', async (req, res) => {
    const db = await getDb(requireUser(req as AuthedRequest).id);
    res.json(findDuplicateGroups(db.bookmarks));
  });

  app.post('/api/duplicates/merge', async (req, res) => {
    const { primaryId, duplicateIds } = req.body as {
      primaryId?: string;
      duplicateIds?: string[];
    };
    if (!primaryId || !Array.isArray(duplicateIds) || duplicateIds.length === 0) {
      return res.status(400).json({ error: 'Primary bookmark and duplicates are required.' });
    }
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const primary = db.bookmarks.find((b) => b.id === primaryId);
    if (!primary) return res.status(404).json({ error: 'Primary bookmark not found.' });

    const mergeSet = new Set(duplicateIds.filter((id) => id !== primaryId));
    const mergedTags = new Set(primary.tags);
    const notesParts = primary.notes ? [primary.notes] : [];

    for (const bm of db.bookmarks) {
      if (mergeSet.has(bm.id)) {
        bm.tags.forEach((t) => mergedTags.add(t));
        if (!primary.description && bm.description) primary.description = bm.description;
        if (!primary.aiSummary && bm.aiSummary) primary.aiSummary = bm.aiSummary;
        if (!primary.folderId && bm.folderId) primary.folderId = bm.folderId;
        if (bm.isFavorite) primary.isFavorite = true;
        if (bm.notes && bm.notes !== primary.notes) notesParts.push(bm.notes);
      }
    }

    primary.tags = Array.from(mergedTags);
    primary.notes = notesParts.join('\n').trim();
    primary.updatedAt = new Date().toISOString();

    db.bookmarks = db.bookmarks.filter((b) => !mergeSet.has(b.id));
    addActivity(db, 'Merged duplicates', `Merged ${mergeSet.size + 1} records into ${primary.title}`);
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json({ ok: true, primary });
  });

  // Browser HTML bookmark import preview & commit
  app.post('/api/import/html/preview', async (req, res) => {
    const { html } = req.body as { html?: string };
    if (!html || typeof html !== 'string') {
      return res.status(400).json({ error: 'HTML bookmark export content is required.' });
    }
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const items = parseNetscapeBookmarkHtml(html, db.bookmarks);
    res.json({
      totalFound: items.length,
      duplicatesFound: items.filter((i) => i.isDuplicate).length,
      items,
    });
  });

  app.post('/api/import/html/commit', async (req, res) => {
    const { items, skipDuplicates = true } = req.body as {
      items?: ImportPreviewItem[];
      skipDuplicates?: boolean;
    };
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'No bookmarks selected for import.' });
    }

    const db = await getDb(requireUser(req as AuthedRequest).id);
    let importedCount = 0;

    const ensureFolderPath = (segments: string[]): string | null => {
      let parentId: string | null = null;
      for (const seg of segments) {
        const clean = seg.trim();
        if (!clean || clean.toLowerCase() === 'bookmarks bar' || clean.toLowerCase() === 'bookmarks menu') {
          continue;
        }
        const existing = db.folders.find(
          (f) => f.parentId === parentId && f.name.toLowerCase() === clean.toLowerCase()
        );
        if (existing) {
          parentId = existing.id;
        } else {
          const created: FolderNode = {
            id: `fld-${crypto.randomUUID().slice(0, 8)}`,
            name: clean,
            parentId,
            category: 'Imported',
            createdAt: new Date().toISOString(),
          };
          db.folders.push(created);
          parentId = created.id;
        }
      }
      return parentId;
    };

    for (const item of items) {
      if (skipDuplicates && item.isDuplicate) continue;
      try {
        await validateSafePublicUrl(item.url);
      } catch {
        continue;
      }

      const folderId = ensureFolderPath(item.folderPath || []);
      const host = new URL(item.url).hostname;
      const now = new Date().toISOString();
      db.bookmarks.unshift({
        id: `bm-${crypto.randomUUID().slice(0, 8)}`,
        title: item.title || host,
        url: item.url,
        normalizedUrl: item.normalizedUrl,
        favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`,
        description: '',
        aiSummary: '',
        category: item.folderPath?.[0] || 'Imported',
        subcategory: item.folderPath?.[1] || '',
        folderId,
        tags: item.tags || [],
        isFavorite: false,
        status: 'unchecked',
        httpStatus: null,
        redirectUrl: null,
        lastCheckedAt: null,
        notes: '',
        visitCount: 0,
        createdAt: item.createdAt || now,
        updatedAt: now,
      });
      importedCount += 1;
    }

    addActivity(db, 'Browser import', `Imported ${importedCount} bookmarks with folder structure`);
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json({ importedCount });
  });

  // Export endpoints (JSON, HTML, CSV)
  app.get('/api/export/:format', async (req, res) => {
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const { format } = req.params;

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename="linkspace-backup.json"');
      return res.send(JSON.stringify(db, null, 2));
    }
    if (format === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="linkspace-bookmarks.html"');
      return res.send(exportAsNetscapeHtml(db));
    }
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="linkspace-bookmarks.csv"');
      return res.send(exportAsCsv(db.bookmarks, db.folders));
    }

    return res.status(400).json({ error: 'Unsupported export format.' });
  });

  // Backup restore (validated merge or confirmed replace)
  app.post('/api/backup/restore', async (req, res) => {
    const { backup, mode = 'merge' } = req.body as {
      backup?: Partial<LinkSpaceDatabase>;
      mode?: 'merge' | 'replace';
    };

    if (
      !backup ||
      !Array.isArray(backup.bookmarks) ||
      !Array.isArray(backup.folders)
    ) {
      return res.status(400).json({
        error: 'Invalid backup file. Must contain bookmarks and folders arrays.',
      });
    }

    const db = await getDb(requireUser(req as AuthedRequest).id);
    if (mode === 'replace') {
      db.bookmarks = backup.bookmarks;
      db.folders = backup.folders;
      if (Array.isArray(backup.recommendations)) {
        db.recommendations = backup.recommendations;
      }
      if (backup.settings) {
        db.settings = { ...db.settings, ...backup.settings };
      }
      if (Array.isArray(backup.organizationProposals)) {
        db.organizationProposals = backup.organizationProposals;
      }
      addActivity(
        db,
        'Restored full backup',
        `Replaced library with ${backup.bookmarks.length} bookmarks`
      );
    } else {
      const existingFolderIds = new Set(db.folders.map((f) => f.id));
      for (const f of backup.folders) {
        if (f.id && f.name && !existingFolderIds.has(f.id)) {
          db.folders.push(f);
        }
      }
      const existingUrls = new Set(db.bookmarks.map((b) => b.normalizedUrl));
      let added = 0;
      for (const b of backup.bookmarks) {
        if (b.url && !existingUrls.has(b.normalizedUrl)) {
          db.bookmarks.push(b);
          existingUrls.add(b.normalizedUrl);
          added += 1;
        }
      }
      addActivity(db, 'Merged backup', `Added ${added} non-duplicate bookmarks from backup`);
    }

    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json({ ok: true });
  });

  // User settings
  app.patch('/api/settings', async (req, res) => {
    const db = await getDb(requireUser(req as AuthedRequest).id);
    const body = req.body as Record<string, unknown>;
    if (body.theme === 'light' || body.theme === 'dark') db.settings.theme = body.theme;
    if (body.defaultView === 'grid' || body.defaultView === 'list') {
      db.settings.defaultView = body.defaultView;
    }
    if (typeof body.autoAnalyzeOnAdd === 'boolean') {
      db.settings.autoAnalyzeOnAdd = body.autoAnalyzeOnAdd;
    }
    if (typeof body.linkCheckTimeoutMs === 'number' && body.linkCheckTimeoutMs >= 1000) {
      db.settings.linkCheckTimeoutMs = Math.min(body.linkCheckTimeoutMs, 20000);
    }
    await saveDb(requireUser(req as AuthedRequest).id, db);
    res.json(db.settings);
  });

  // Vite dev middleware vs static production serving
  if (process.env.NODE_ENV === 'test') {
    return app;
  }

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

async function startServer() {
  const app = await createApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LinkSpace AI server running on http://0.0.0.0:${PORT}`);
    if (!isGeminiConfigured()) {
      console.log('Gemini is not configured. Bookmark organization will use local fallback rules.');
    }
  });
}

const launchedDirectly = Boolean(
  process.argv[1] && path.basename(process.argv[1]).startsWith('server')
);
if (launchedDirectly) {
  startServer();
}
