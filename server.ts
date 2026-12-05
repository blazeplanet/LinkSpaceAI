import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import {
  addActivity,
  exportAsCsv,
  exportAsNetscapeHtml,
  findDuplicateGroups,
  getDb,
  parseNetscapeBookmarkHtml,
  saveDb,
} from './src/server/store.js';
import {
  normalizeUrl,
  safeCheckLinkStatus,
  safeFetchWebsiteMetadata,
  validateSafePublicUrl,
} from './src/server/ssrf.js';
import {
  analyzeBookmarkWithAI,
  generateFolderRecommendationsWithAI,
  isGeminiConfigured,
  semanticSearchWithAI,
  summarizeBookmarkWithAI,
} from './src/server/ai.js';
import type { Bookmark, FolderNode, ImportPreviewItem, LinkSpaceDatabase } from './src/types/bookmark.js';

const PORT = 3000;

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Health & service status (for /api-status route)
  app.get('/api/health', async (_req, res) => {
    const db = await getDb();
    res.json({
      ok: true,
      service: 'LinkSpace AI',
      geminiConfigured: isGeminiConfigured(),
      bookmarkCount: db.bookmarks.length,
      folderCount: db.folders.length,
      timestamp: new Date().toISOString(),
    });
  });

  // Load full workspace state
  app.get('/api/workspace', async (_req, res) => {
    const db = await getDb();
    const duplicates = findDuplicateGroups(db.bookmarks);
    res.json({
      ...db,
      duplicatesCount: duplicates.length,
      geminiConfigured: isGeminiConfigured(),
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

    const db = await getDb();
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

    let aiSuggestion: {
      category: string;
      subcategory: string;
      tags: string[];
      aiSummary: string;
      suggestedFolderId: string | null;
      suggestedNewFolderName: string | null;
    } | null = null;
    let aiWarning: string | null = null;

    if (runAi) {
      if (!isGeminiConfigured()) {
        aiWarning =
          'Gemini API key is not set in Secrets. Enter details manually or configure GEMINI_API_KEY.';
      } else {
        try {
          const existingCategories = Array.from(
            new Set(db.bookmarks.map((b) => b.category).filter(Boolean))
          );
          aiSuggestion = await analyzeBookmarkWithAI({
            url: metadata.finalUrl,
            title: metadata.title,
            description: metadata.description,
            textSnippet: metadata.textSnippet,
            folders: db.folders,
            existingCategories,
          });
        } catch (err) {
          aiWarning =
            err instanceof Error
              ? `AI analysis unavailable (${err.message}). You can save with manual details.`
              : 'AI analysis unavailable.';
        }
      }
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

    const db = await getDb();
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
      tags: Array.isArray(body.tags)
        ? body.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
        : [],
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
    await saveDb(db);
    res.status(201).json(bookmark);
  });

  // Update bookmark
  app.patch('/api/bookmarks/:id', async (req, res) => {
    const db = await getDb();
    const index = db.bookmarks.findIndex((b) => b.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Bookmark not found.' });
    }

    const existing = db.bookmarks[index];
    const updates = req.body as Partial<Bookmark>;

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
      tags: Array.isArray(updates.tags)
        ? updates.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
        : existing.tags,
      updatedAt: new Date().toISOString(),
    };

    db.bookmarks[index] = updated;
    await saveDb(db);
    res.json(updated);
  });

  // Track visit count
  app.post('/api/bookmarks/:id/visit', async (req, res) => {
    const db = await getDb();
    const bm = db.bookmarks.find((b) => b.id === req.params.id);
    if (!bm) return res.status(404).json({ error: 'Bookmark not found.' });
    bm.visitCount += 1;
    await saveDb(db);
    res.json({ visitCount: bm.visitCount });
  });

  // Delete bookmark
  app.delete('/api/bookmarks/:id', async (req, res) => {
    const db = await getDb();
    const target = db.bookmarks.find((b) => b.id === req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'Bookmark not found.' });
    }
    db.bookmarks = db.bookmarks.filter((b) => b.id !== req.params.id);
    addActivity(db, 'Deleted bookmark', target.title);
    await saveDb(db);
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
    const db = await getDb();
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

    await saveDb(db);
    res.json({ ok: true, bookmarks: db.bookmarks });
  });

  // Regenerate AI summary for a bookmark
  app.post('/api/bookmarks/:id/summarize', async (req, res) => {
    const db = await getDb();
    const bm = db.bookmarks.find((b) => b.id === req.params.id);
    if (!bm) return res.status(404).json({ error: 'Bookmark not found.' });

    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error: 'Gemini API key is not configured in Secrets. AI summary cannot be generated right now.',
      });
    }

    try {
      const summary = await summarizeBookmarkWithAI(bm);
      bm.aiSummary = summary;
      bm.updatedAt = new Date().toISOString();
      addActivity(db, 'Regenerated AI summary', bm.title);
      await saveDb(db);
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
    const db = await getDb();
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
  app.post('/api/ai/recommendations', async (_req, res) => {
    const db = await getDb();
    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error: 'Gemini API key is not configured in Secrets.',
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
      await saveDb(db);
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
    const db = await getDb();
    const rec = db.recommendations.find((r) => r.id === id);
    if (!rec) return res.status(404).json({ error: 'Recommendation not found.' });

    if (decision === 'dismiss') {
      rec.status = 'dismissed';
      await saveDb(db);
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
      await saveDb(db);
      return res.json({ ok: true, db });
    }

    return res.status(400).json({ error: 'Invalid decision.' });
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
    const db = await getDb();
    const folder: FolderNode = {
      id: `fld-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      parentId,
      category: category?.trim() || null,
      createdAt: new Date().toISOString(),
    };
    db.folders.push(folder);
    addActivity(db, 'Created folder', folder.name);
    await saveDb(db);
    res.status(201).json(folder);
  });

  app.patch('/api/folders/:id', async (req, res) => {
    const db = await getDb();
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

    await saveDb(db);
    res.json(folder);
  });

  app.delete('/api/folders/:id', async (req, res) => {
    const db = await getDb();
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
    await saveDb(db);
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
    const db = await getDb();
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
    await saveDb(db);
    res.json({ ok: true });
  });

  // Broken-link health check
  app.post('/api/check-links', async (req, res) => {
    const { bookmarkIds } = req.body as { bookmarkIds?: string[] };
    const db = await getDb();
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
    await saveDb(db);
    res.json({ checkedCount: limitedTargets.length, bookmarks: db.bookmarks });
  });

  // Duplicate detection & merging
  app.get('/api/duplicates', async (_req, res) => {
    const db = await getDb();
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
    const db = await getDb();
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
    await saveDb(db);
    res.json({ ok: true, primary });
  });

  // Browser HTML bookmark import preview & commit
  app.post('/api/import/html/preview', async (req, res) => {
    const { html } = req.body as { html?: string };
    if (!html || typeof html !== 'string') {
      return res.status(400).json({ error: 'HTML bookmark export content is required.' });
    }
    const db = await getDb();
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

    const db = await getDb();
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
    await saveDb(db);
    res.json({ importedCount });
  });

  // Export endpoints (JSON, HTML, CSV)
  app.get('/api/export/:format', async (req, res) => {
    const db = await getDb();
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

    const db = await getDb();
    if (mode === 'replace') {
      db.bookmarks = backup.bookmarks;
      db.folders = backup.folders;
      if (Array.isArray(backup.recommendations)) {
        db.recommendations = backup.recommendations;
      }
      if (backup.settings) {
        db.settings = { ...db.settings, ...backup.settings };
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

    await saveDb(db);
    res.json({ ok: true });
  });

  // User settings
  app.patch('/api/settings', async (req, res) => {
    const db = await getDb();
    db.settings = { ...db.settings, ...req.body };
    await saveDb(db);
    res.json(db.settings);
  });

  // Vite dev middleware vs static production serving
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LinkSpace AI server running on http://0.0.0.0:${PORT}`);
  });
}

createApp();
