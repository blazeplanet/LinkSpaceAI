import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  Bookmark,
  DuplicateGroup,
  FolderNode,
  ImportPreviewItem,
  LinkSpaceDatabase,
  SmartRecommendation,
  UserSettings,
} from '../types/bookmark.js';
import { normalizeUrl } from './ssrf.js';

function dataDir(): string {
  return path.resolve(process.env.LINKSPACE_DATA_DIR || path.join(process.cwd(), '.data'));
}

function librariesDir(): string {
  return path.join(dataDir(), 'libraries');
}

function libraryFile(userId: string): string {
  if (!/^usr-[a-zA-Z0-9-]+$/.test(userId)) {
    throw new Error('Invalid user id.');
  }
  return path.join(librariesDir(), `${userId}.json`);
}

function legacyLibraryFile(): string {
  return path.join(dataDir(), 'linkspace-db.json');
}

function claimedLegacyFile(): string {
  return path.join(dataDir(), 'legacy', 'linkspace-db.claimed.json');
}

function claimRecordFile(): string {
  return path.join(dataDir(), 'legacy-claim.json');
}

function createSeedDatabase(): LinkSpaceDatabase {
  const now = new Date();
  const daysAgo = (days: number) =>
    new Date(now.getTime() - days * 86400_000).toISOString();

  const folders: FolderNode[] = [
    { id: 'fld-tech', name: 'Technology', parentId: null, category: 'Technology', createdAt: daysAgo(30) },
    { id: 'fld-dev', name: 'Developer Tools', parentId: 'fld-tech', category: 'Technology', createdAt: daysAgo(29) },
    { id: 'fld-sec', name: 'Cybersecurity', parentId: 'fld-tech', category: 'Technology', createdAt: daysAgo(28) },
    { id: 'fld-ai', name: 'Artificial Intelligence', parentId: null, category: 'Artificial Intelligence', createdAt: daysAgo(27) },
    { id: 'fld-ai-tools', name: 'AI Coding Assistants', parentId: 'fld-ai', category: 'Artificial Intelligence', createdAt: daysAgo(26) },
    { id: 'fld-ai-res', name: 'AI Research', parentId: 'fld-ai', category: 'Artificial Intelligence', createdAt: daysAgo(25) },
    { id: 'fld-biz', name: 'Business & Strategy', parentId: null, category: 'Business', createdAt: daysAgo(22) },
    { id: 'fld-design', name: 'Design Systems', parentId: null, category: 'Design', createdAt: daysAgo(20) },
  ];

  const bookmarks: Bookmark[] = [
    {
      id: 'bm-mdn',
      title: 'MDN Web Docs',
      url: 'https://developer.mozilla.org/en-US/',
      normalizedUrl: 'https://developer.mozilla.org/en-US',
      favicon: 'https://www.google.com/s2/favicons?domain=developer.mozilla.org&sz=64',
      description: 'Comprehensive documentation for HTML, CSS, JavaScript, and Web APIs.',
      aiSummary:
        'Authoritative developer documentation covering modern browser APIs, CSS layout specifications, and JavaScript standards. Essential reference for frontend engineering and web accessibility.',
      category: 'Technology',
      subcategory: 'Developer Tools',
      folderId: 'fld-dev',
      tags: ['web-standards', 'javascript', 'css', 'reference'],
      isFavorite: true,
      status: 'ok',
      httpStatus: 200,
      redirectUrl: null,
      lastCheckedAt: daysAgo(1),
      notes: 'Primary reference for CSS grid and Fetch API details.',
      visitCount: 24,
      createdAt: daysAgo(18),
      updatedAt: daysAgo(1),
    },
    {
      id: 'bm-owasp',
      title: 'OWASP Top Ten Web Security Risks',
      url: 'https://owasp.org/www-project-top-ten/',
      normalizedUrl: 'https://owasp.org/www-project-top-ten',
      favicon: 'https://www.google.com/s2/favicons?domain=owasp.org&sz=64',
      description: 'Standard awareness document for developers and web application security.',
      aiSummary:
        'Outlines the ten most critical security risks facing modern web applications, including broken access control, injection, and SSRF mitigation guidelines.',
      category: 'Technology',
      subcategory: 'Cybersecurity',
      folderId: 'fld-sec',
      tags: ['security', 'owasp', 'ssrf', 'appsec'],
      isFavorite: true,
      status: 'ok',
      httpStatus: 200,
      redirectUrl: null,
      lastCheckedAt: daysAgo(2),
      notes: 'Review SSRF checklist before launching public URL fetchers.',
      visitCount: 15,
      createdAt: daysAgo(14),
      updatedAt: daysAgo(2),
    },
    {
      id: 'bm-arxiv-cs',
      title: 'arXiv Artificial Intelligence Papers',
      url: 'https://arxiv.org/list/cs.AI/recent',
      normalizedUrl: 'https://arxiv.org/list/cs.ai/recent',
      favicon: 'https://www.google.com/s2/favicons?domain=arxiv.org&sz=64',
      description: 'Daily preprints and research papers in artificial intelligence.',
      aiSummary:
        'Open-access archive of recent machine learning, reasoning, and agentic systems preprints. Useful for tracking state-of-the-art model architectures and benchmarks.',
      category: 'Artificial Intelligence',
      subcategory: 'AI Research',
      folderId: 'fld-ai-res',
      tags: ['research', 'papers', 'ml', 'preprints'],
      isFavorite: false,
      status: 'ok',
      httpStatus: 200,
      redirectUrl: null,
      lastCheckedAt: daysAgo(3),
      notes: '',
      visitCount: 19,
      createdAt: daysAgo(12),
      updatedAt: daysAgo(3),
    },
    {
      id: 'bm-tailwind',
      title: 'Tailwind CSS Documentation',
      url: 'https://tailwindcss.com/docs',
      normalizedUrl: 'https://tailwindcss.com/docs',
      favicon: 'https://www.google.com/s2/favicons?domain=tailwindcss.com&sz=64',
      description: 'Utility-first CSS framework for rapidly building custom user interfaces.',
      aiSummary:
        'Official guide for Tailwind CSS v4 utilities, CSS-first theming, responsive design tokens, and dark-mode variant patterns.',
      category: 'Design',
      subcategory: 'Design Systems',
      folderId: 'fld-design',
      tags: ['css', 'design-system', 'ui', 'tailwind'],
      isFavorite: true,
      status: 'ok',
      httpStatus: 200,
      redirectUrl: null,
      lastCheckedAt: daysAgo(1),
      notes: '',
      visitCount: 31,
      createdAt: daysAgo(10),
      updatedAt: daysAgo(1),
    },
    {
      id: 'bm-stripe-atlas',
      title: 'Stripe Atlas Startup Guides',
      url: 'https://stripe.com/guides',
      normalizedUrl: 'https://stripe.com/guides',
      favicon: 'https://www.google.com/s2/favicons?domain=stripe.com&sz=64',
      description: 'Practical guides on internet business formation, pricing, and SaaS metrics.',
      aiSummary:
        'Curated collection of operational playbooks covering SaaS pricing strategy, subscription billing architecture, and company scaling.',
      category: 'Business',
      subcategory: 'Entrepreneurship',
      folderId: 'fld-biz',
      tags: ['saas', 'pricing', 'startup', 'finance'],
      isFavorite: false,
      status: 'ok',
      httpStatus: 200,
      redirectUrl: null,
      lastCheckedAt: daysAgo(5),
      notes: '',
      visitCount: 7,
      createdAt: daysAgo(9),
      updatedAt: daysAgo(5),
    },
    {
      id: 'bm-aistudio',
      title: 'Google AI for Developers',
      url: 'https://ai.google.dev/',
      normalizedUrl: 'https://ai.google.dev',
      favicon: 'https://www.google.com/s2/favicons?domain=ai.google.dev&sz=64',
      description: 'Build with Gemini models using the official Google GenAI SDK and APIs.',
      aiSummary:
        'Developer hub for Gemini multimodal APIs, structured JSON outputs, embeddings, and SDK quickstarts in TypeScript and Python.',
      category: 'Artificial Intelligence',
      subcategory: 'AI Coding Assistants',
      folderId: 'fld-ai-tools',
      tags: ['gemini', 'sdk', 'api', 'ai-tools'],
      isFavorite: true,
      status: 'ok',
      httpStatus: 200,
      redirectUrl: null,
      lastCheckedAt: daysAgo(1),
      notes: '',
      visitCount: 28,
      createdAt: daysAgo(4),
      updatedAt: daysAgo(1),
    },
    {
      id: 'bm-wcag',
      title: 'Web Content Accessibility Guidelines (WCAG) Overview',
      url: 'https://www.w3.org/WAI/standards-guidelines/wcag/',
      normalizedUrl: 'https://w3.org/WAI/standards-guidelines/wcag',
      favicon: 'https://www.google.com/s2/favicons?domain=w3.org&sz=64',
      description: 'W3C accessibility standards for contrast, keyboard navigation, and screen readers.',
      aiSummary:
        'International standard defining AA and AAA contrast ratios, keyboard focus semantics, and accessible ARIA patterns for inclusive web applications.',
      category: 'Design',
      subcategory: 'Accessibility',
      folderId: null,
      tags: ['accessibility', 'wcag', 'a11y', 'contrast'],
      isFavorite: false,
      status: 'unchecked',
      httpStatus: null,
      redirectUrl: null,
      lastCheckedAt: null,
      notes: 'Saved quickly without assigning a folder yet.',
      visitCount: 4,
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
    },
    {
      id: 'bm-cloudflare-docs',
      title: 'Cloudflare Security & Networking Docs',
      url: 'https://developers.cloudflare.com/',
      normalizedUrl: 'https://developers.cloudflare.com',
      favicon: 'https://www.google.com/s2/favicons?domain=developers.cloudflare.com&sz=64',
      description: 'Edge networking, DNS, zero-trust security, and distributed compute docs.',
      aiSummary:
        'Technical documentation for DNS resolution, TLS security, DDoS protection, and edge application deployment patterns.',
      category: 'Technology',
      subcategory: 'Networking',
      folderId: 'fld-tech',
      tags: ['networking', 'dns', 'edge', 'security'],
      isFavorite: false,
      status: 'ok',
      httpStatus: 200,
      redirectUrl: null,
      lastCheckedAt: daysAgo(3),
      notes: '',
      visitCount: 11,
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1),
    },
  ];

  const recommendations: SmartRecommendation[] = [
    {
      id: 'rec-wcag-design',
      type: 'move_folder',
      title: 'Move WCAG Accessibility Overview into Design Systems',
      reason:
        'This uncategorized bookmark covers contrast ratios and UI accessibility, matching your Design Systems folder.',
      bookmarkIds: ['bm-wcag'],
      targetFolderId: 'fld-design',
      suggestedFolderName: 'Design Systems',
      suggestedCategory: 'Design',
      suggestedSubcategory: 'Accessibility',
      status: 'pending',
      createdAt: daysAgo(1),
    },
  ];

  return {
    bookmarks,
    folders,
    recommendations,
    organizationProposals: [],
    settings: {
      theme: 'dark',
      defaultView: 'grid',
      autoAnalyzeOnAdd: true,
      linkCheckTimeoutMs: 5500,
    },
    activity: [
      {
        id: 'act-1',
        action: 'Workspace initialized',
        detail: 'Loaded starter digital library across 4 categories and 8 nested folders.',
        createdAt: daysAgo(1),
      },
    ],
  };
}

const libraryCache = new Map<string, LinkSpaceDatabase>();

export function resetLibraryStateForTests(): void {
  libraryCache.clear();
}

export function createEmptyDatabase(): LinkSpaceDatabase {
  return {
    bookmarks: [],
    folders: [],
    recommendations: [],
    organizationProposals: [],
    settings: {
      theme: 'dark',
      defaultView: 'grid',
      autoAnalyzeOnAdd: true,
      linkCheckTimeoutMs: 5500,
    },
    activity: [
      {
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        action: 'Library created',
        detail: 'Your personal LinkSpace library is ready.',
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

async function readLegacyLibrary(): Promise<LinkSpaceDatabase | null> {
  try {
    const raw = await fs.readFile(legacyLibraryFile(), 'utf8');
    return normalizeDatabase(JSON.parse(raw) as LinkSpaceDatabase);
  } catch {
    return null;
  }
}

async function readClaimRecord(): Promise<{ claimedByUserId: string; claimedAt: string } | null> {
  try {
    const raw = await fs.readFile(claimRecordFile(), 'utf8');
    const parsed = JSON.parse(raw) as { claimedByUserId?: string; claimedAt?: string };
    if (!parsed.claimedByUserId || !parsed.claimedAt) return null;
    return { claimedByUserId: parsed.claimedByUserId, claimedAt: parsed.claimedAt };
  } catch {
    return null;
  }
}

export async function prepareLibraryForNewUser(
  userId: string,
  isFirstUser: boolean
): Promise<{ claimedLegacy: boolean; bookmarkCount: number }> {
  const existingClaim = await readClaimRecord();
  const legacy = existingClaim ? null : await readLegacyLibrary();

  if (legacy) {
    addActivity(
      legacy,
      'Library claimed',
      'The previous shared library was moved into this account so no bookmarks were lost.'
    );
    await saveDb(userId, legacy);
    await fs.mkdir(path.join(dataDir(), 'legacy'), { recursive: true });
    try {
      await fs.rename(legacyLibraryFile(), claimedLegacyFile());
    } catch {
      await fs.writeFile(claimedLegacyFile(), JSON.stringify(legacy, null, 2), 'utf8');
    }
    await fs.writeFile(
      claimRecordFile(),
      JSON.stringify(
        {
          claimedByUserId: userId,
          claimedAt: new Date().toISOString(),
          bookmarkCount: legacy.bookmarks.length,
        },
        null,
        2
      ),
      'utf8'
    );
    return { claimedLegacy: true, bookmarkCount: legacy.bookmarks.length };
  }

  const db = isFirstUser ? createSeedDatabase() : createEmptyDatabase();
  await saveDb(userId, db);
  return { claimedLegacy: false, bookmarkCount: db.bookmarks.length };
}

function normalizeDatabase(db: LinkSpaceDatabase): LinkSpaceDatabase {
  return {
    ...db,
    bookmarks: Array.isArray(db.bookmarks) ? db.bookmarks : [],
    folders: Array.isArray(db.folders) ? db.folders : [],
    recommendations: Array.isArray(db.recommendations) ? db.recommendations : [],
    organizationProposals: Array.isArray(db.organizationProposals)
      ? db.organizationProposals
      : [],
    activity: Array.isArray(db.activity) ? db.activity : [],
    settings: {
      theme: db.settings?.theme === 'light' ? 'light' : 'dark',
      defaultView: db.settings?.defaultView === 'list' ? 'list' : 'grid',
      autoAnalyzeOnAdd: db.settings?.autoAnalyzeOnAdd !== false,
      linkCheckTimeoutMs: db.settings?.linkCheckTimeoutMs || 5500,
    },
  };
}

export async function getDb(userId: string): Promise<LinkSpaceDatabase> {
  const cached = libraryCache.get(userId);
  if (cached) return cached;
  try {
    const raw = await fs.readFile(libraryFile(userId), 'utf8');
    const db = normalizeDatabase(JSON.parse(raw) as LinkSpaceDatabase);
    libraryCache.set(userId, db);
    return db;
  } catch {
    const db = createEmptyDatabase();
    await saveDb(userId, db);
    return db;
  }
}

export async function saveDb(userId: string, db: LinkSpaceDatabase): Promise<void> {
  libraryCache.set(userId, db);
  try {
    await fs.mkdir(librariesDir(), { recursive: true });
    const target = libraryFile(userId);
    const tempPath = `${target}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tempPath, JSON.stringify(db, null, 2), 'utf8');
    await fs.rename(tempPath, target);
  } catch {
    // Ephemeral fallback: keep in-memory cache if filesystem is read-only
  }
}

export function reconcileRecommendations(db: LinkSpaceDatabase): boolean {
  let changed = false;
  for (const rec of db.recommendations) {
    if (rec.status !== 'pending' || !rec.targetFolderId) continue;
    const related = rec.bookmarkIds
      .map((id) => db.bookmarks.find((bookmark) => bookmark.id === id))
      .filter((bookmark): bookmark is NonNullable<typeof bookmark> => Boolean(bookmark));
    if (
      related.length > 0 &&
      related.every((bookmark) => bookmark.folderId === rec.targetFolderId)
    ) {
      rec.status = 'dismissed';
      changed = true;
    }
  }
  return changed;
}

export function addActivity(db: LinkSpaceDatabase, action: string, detail: string): void {
  db.activity.unshift({
    id: `act-${crypto.randomUUID().slice(0, 8)}`,
    action,
    detail,
    createdAt: new Date().toISOString(),
  });
  if (db.activity.length > 40) {
    db.activity = db.activity.slice(0, 40);
  }
}

export function findDuplicateGroups(bookmarks: Bookmark[]): DuplicateGroup[] {
  const map = new Map<string, Bookmark[]>();
  for (const bm of bookmarks) {
    let key = bm.normalizedUrl;
    try {
      key = normalizeUrl(bm.url);
    } catch {
      key = bm.normalizedUrl || bm.url;
    }
    const group = map.get(key) || [];
    group.push(bm);
    map.set(key, group);
  }
  const groups: DuplicateGroup[] = [];
  for (const [normalizedUrl, items] of map.entries()) {
    if (items.length > 1) {
      groups.push({ normalizedUrl, bookmarks: items });
    }
  }
  return groups;
}

export function parseNetscapeBookmarkHtml(
  html: string,
  existingBookmarks: Bookmark[]
): ImportPreviewItem[] {
  const existingMap = new Map<string, string>();
  for (const b of existingBookmarks) {
    existingMap.set(b.normalizedUrl, b.id);
  }

  const results: ImportPreviewItem[] = [];
  const folderStack: string[] = [];

  // Tokenize <DL>, </DL>, <H3>...</H3>, and <A ...>...</A> in document order
  const tokenRegex =
    /(<dl\b[^>]*>|<\/dl>|<h3\b[^>]*>[\s\S]*?<\/h3>|<a\b[^>]*>[\s\S]*?<\/a>)/gi;
  let pendingFolderName: string | null = null;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(html)) !== null) {
    const token = match[1];
    const lower = token.toLowerCase();

    if (lower.startsWith('<dl')) {
      if (pendingFolderName) {
        folderStack.push(pendingFolderName);
        pendingFolderName = null;
      }
    } else if (lower.startsWith('</dl')) {
      if (folderStack.length > 0) {
        folderStack.pop();
      }
      pendingFolderName = null;
    } else if (lower.startsWith('<h3')) {
      const text = token.replace(/<[^>]+>/g, '').trim();
      pendingFolderName = text || 'Imported Folder';
    } else if (lower.startsWith('<a')) {
      const hrefMatch = token.match(/href=["']([^"']+)["']/i);
      const tagsMatch = token.match(/tags=["']([^"']*)["']/i);
      const addDateMatch = token.match(/add_date=["']?(\d+)["']?/i);
      const title = token.replace(/<[^>]+>/g, '').trim();

      if (hrefMatch?.[1]) {
        const rawUrl = hrefMatch[1].trim();
        if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
          let normalized = rawUrl;
          try {
            normalized = normalizeUrl(rawUrl);
          } catch {
            continue;
          }
          const existingId = existingMap.get(normalized) ?? null;
          const tags = tagsMatch?.[1]
            ? tagsMatch[1]
                .split(',')
                .map((t) => t.trim().toLowerCase())
                .filter(Boolean)
            : [];
          const addDateSec = addDateMatch?.[1] ? Number(addDateMatch[1]) : 0;
          const createdAt =
            addDateSec > 0
              ? new Date(addDateSec * 1000).toISOString()
              : new Date().toISOString();

          results.push({
            tempId: `imp-${crypto.randomUUID().slice(0, 8)}`,
            title: title || new URL(rawUrl).hostname,
            url: rawUrl,
            normalizedUrl: normalized,
            folderPath: [...folderStack],
            tags,
            isDuplicate: Boolean(existingId),
            existingBookmarkId: existingId,
            createdAt,
          });
        }
      }
    }
  }

  return results;
}

export function exportAsNetscapeHtml(db: LinkSpaceDatabase): string {
  const folderById = new Map(db.folders.map((f) => [f.id, f]));
  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const lines: string[] = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<!-- This is an automatically generated file by LinkSpace AI. -->',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>LinkSpace AI Bookmarks</TITLE>',
    '<H1>LinkSpace AI Bookmarks</H1>',
    '<DL><p>',
  ];

  const renderFolder = (parentId: string | null, indent: string) => {
    const childFolders = db.folders.filter((f) => f.parentId === parentId);
    for (const fld of childFolders) {
      lines.push(`${indent}<DT><H3>${escapeHtml(fld.name)}</H3>`);
      lines.push(`${indent}<DL><p>`);
      renderFolder(fld.id, `${indent}    `);
      lines.push(`${indent}</DL><p>`);
    }

    const folderBookmarks = db.bookmarks.filter((b) =>
      parentId === null
        ? !b.folderId || !folderById.has(b.folderId)
        : b.folderId === parentId
    );
    for (const bm of folderBookmarks) {
      const addDate = Math.floor(new Date(bm.createdAt).getTime() / 1000);
      const tagsAttr = bm.tags.length > 0 ? ` TAGS="${escapeHtml(bm.tags.join(','))}"` : '';
      lines.push(
        `${indent}<DT><A HREF="${escapeHtml(bm.url)}" ADD_DATE="${addDate}"${tagsAttr}>${escapeHtml(bm.title)}</A>`
      );
      if (bm.aiSummary || bm.description) {
        lines.push(`${indent}<DD>${escapeHtml(bm.aiSummary || bm.description)}`);
      }
    }
  };

  renderFolder(null, '    ');
  lines.push('</DL><p>');
  return lines.join('\n');
}

export function exportAsCsv(bookmarks: Bookmark[], folders: FolderNode[]): string {
  const folderNames = new Map(folders.map((f) => [f.id, f.name]));
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const headers = [
    'Title',
    'URL',
    'Category',
    'Subcategory',
    'Folder',
    'Tags',
    'Favorite',
    'Status',
    'AI Summary',
    'Notes',
    'Created At',
  ];
  const rows = bookmarks.map((b) => [
    esc(b.title),
    esc(b.url),
    esc(b.category),
    esc(b.subcategory),
    esc(b.folderId ? folderNames.get(b.folderId) || '' : ''),
    esc(b.tags.join('; ')),
    esc(b.isFavorite ? 'Yes' : 'No'),
    esc(b.status),
    esc(b.aiSummary),
    esc(b.notes),
    esc(b.createdAt),
  ]);
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}
