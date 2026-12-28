import type { Bookmark, FolderNode } from '../types/bookmark.js';
import { findCategoryRootFolder, findNestedSubcategoryFolder } from './folders.js';

export type OrganizationSource = 'ai' | 'fallback';

export interface OrganizationSuggestion {
  category: string;
  subcategory: string;
  tags: string[];
  aiSummary: string;
  suggestedFolderId: string | null;
  suggestedNewFolderName: string | null;
  source: OrganizationSource;
}

export interface OrganizationProposal {
  id: string;
  bookmarkId: string;
  title: string;
  reason: string;
  currentCategory: string;
  currentSubcategory: string;
  currentFolderId: string | null;
  currentTags: string[];
  suggestedCategory: string;
  suggestedSubcategory: string;
  suggestedFolderId: string | null;
  suggestedNewFolderName: string | null;
  suggestedTags: string[];
  suggestedSummary: string;
  source: OrganizationSource;
  status: 'pending' | 'approved' | 'dismissed';
  createdAt: string;
}

interface TopicRule {
  category: string;
  subcategory: string;
  tags: string[];
  keywords: string[];
}

const TOPIC_RULES: TopicRule[] = [
  {
    category: 'Artificial Intelligence',
    subcategory: 'AI Coding Assistants',
    tags: ['ai', 'coding', 'assistant'],
    keywords: ['copilot', 'cursor', 'codegen', 'coding assistant', 'codeium', 'tabnine'],
  },
  {
    category: 'Artificial Intelligence',
    subcategory: 'AI Image Generation',
    tags: ['ai', 'image', 'generation'],
    keywords: ['midjourney', 'stable diffusion', 'dall-e', 'image generation', 'imagen'],
  },
  {
    category: 'Artificial Intelligence',
    subcategory: 'AI Video Generation',
    tags: ['ai', 'video', 'generation'],
    keywords: ['runway', 'sora', 'pika', 'video generation', 'synthesia'],
  },
  {
    category: 'Artificial Intelligence',
    subcategory: 'AI Research',
    tags: ['ai', 'research', 'papers'],
    keywords: ['arxiv', 'paper', 'research', 'benchmark', 'dataset'],
  },
  {
    category: 'Artificial Intelligence',
    subcategory: 'AI Automation',
    tags: ['ai', 'automation'],
    keywords: ['ai agent', 'automation', 'workflow', 'zapier', 'n8n'],
  },
  {
    category: 'Artificial Intelligence',
    subcategory: 'AI Tools',
    tags: ['ai', 'tools'],
    keywords: ['openai', 'gemini', 'claude', 'llm', 'chatgpt', 'anthropic', 'huggingface', 'ai.google'],
  },
  {
    category: 'Technology',
    subcategory: 'Cybersecurity',
    tags: ['security', 'cybersecurity'],
    keywords: ['owasp', 'cve', 'security', 'ssrf', 'xss', 'auth', 'vulnerab', 'privacy'],
  },
  {
    category: 'Technology',
    subcategory: 'Developer Tools',
    tags: ['developer', 'docs', 'reference'],
    keywords: [
      'developer.mozilla',
      'mdn',
      'github.com',
      'github',
      'gitlab',
      'npmjs',
      'docs',
      'sdk',
      'typescript',
      'javascript',
    ],
  },
  {
    category: 'Technology',
    subcategory: 'Networking',
    tags: ['networking', 'infrastructure'],
    keywords: ['cloudflare', 'dns', 'cdn', 'network', 'tcp'],
  },
  {
    category: 'Technology',
    subcategory: 'Operating Systems',
    tags: ['os', 'linux'],
    keywords: ['linux', 'ubuntu', 'windows', 'macos', 'kernel'],
  },
  {
    category: 'Technology',
    subcategory: 'Hardware',
    tags: ['hardware'],
    keywords: ['cpu', 'gpu', 'raspberry', 'arduino', 'hardware'],
  },
  {
    category: 'Technology',
    subcategory: 'Software',
    tags: ['software'],
    keywords: ['software', 'saas app', 'desktop app'],
  },
  {
    category: 'Business',
    subcategory: 'Finance',
    tags: ['finance', 'business'],
    keywords: ['finance', 'invest', 'crypto', 'bank', 'accounting'],
  },
  {
    category: 'Business',
    subcategory: 'Marketing',
    tags: ['marketing', 'business'],
    keywords: ['marketing', 'seo', 'ads', 'newsletter', 'brand'],
  },
  {
    category: 'Business',
    subcategory: 'E-commerce',
    tags: ['ecommerce', 'business'],
    keywords: ['shop', 'store', 'ecommerce', 'e-commerce', 'stripe'],
  },
  {
    category: 'Business',
    subcategory: 'Entrepreneurship',
    tags: ['startup', 'business'],
    keywords: ['startup', 'founder', 'saas', 'pricing', 'atlas'],
  },
  {
    category: 'Business',
    subcategory: 'Productivity',
    tags: ['productivity', 'business'],
    keywords: ['notion', 'productivity', 'calendar', 'todo', 'notes'],
  },
  {
    category: 'Design',
    subcategory: 'Design Systems',
    tags: ['design', 'ui', 'css'],
    keywords: ['tailwind', 'design system', 'figma', 'css', 'ui kit'],
  },
  {
    category: 'Design',
    subcategory: 'Accessibility',
    tags: ['accessibility', 'a11y'],
    keywords: ['wcag', 'accessibility', 'a11y', 'aria', 'contrast'],
  },
];

export function normalizeTag(tag: string): string {
  return tag
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9+#.\- ]+/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 32);
}

export function uniqueTags(tags: string[], limit = 6): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const tag = normalizeTag(String(raw));
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    result.push(tag);
    if (result.length >= limit) break;
  }
  return result;
}

export function reuseExistingLabel(value: string, existing: string[]): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  const match = existing.find((item) => item.toLowerCase() === trimmed.toLowerCase());
  return match || trimmed;
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function haystack(parts: Array<string | undefined | null>): string {
  return parts
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function fallbackSummary(input: {
  title: string;
  url: string;
  description: string;
}): string {
  const description = input.description.trim();
  if (description) {
    const sentence = description.split(/(?<=[.!?])\s+/)[0]?.trim() || description;
    return sentence.slice(0, 280);
  }
  const host = hostnameOf(input.url);
  const title = input.title.trim() || host || 'Saved website';
  return host
    ? `${title} is a saved website from ${host}. Open it to review the page and add notes.`
    : `${title} is a saved website. Open it to review the page and add notes.`;
}

export function matchExistingFolder(
  folders: FolderNode[],
  category: string,
  subcategory: string
): FolderNode | null {
  const nested = findNestedSubcategoryFolder(folders, category, subcategory);
  if (nested) return nested;

  const sub = subcategory.trim().toLowerCase();
  const cat = category.trim().toLowerCase();
  if (sub) {
    const bySubName = folders.find((folder) => folder.name.toLowerCase() === sub);
    if (bySubName) return bySubName;
    // Keep the subcategory specific: do not file it into the broader category folder.
    return null;
  }
  if (cat) {
    const categoryRoot = findCategoryRootFolder(folders, category);
    if (categoryRoot) return categoryRoot;
    const byCatName = folders.find(
      (folder) => folder.name.toLowerCase() === cat && folder.parentId === null
    );
    if (byCatName) return byCatName;
    const byCategoryRoot = folders.find(
      (folder) => (folder.category || '').toLowerCase() === cat && folder.parentId === null
    );
    if (byCategoryRoot) return byCategoryRoot;
  }
  return null;
}

export function heuristicOrganize(input: {
  url: string;
  title: string;
  description: string;
  textSnippet?: string;
  folders: FolderNode[];
  existingCategories: string[];
}): OrganizationSuggestion {
  const host = hostnameOf(input.url);
  const titleText = haystack([input.title, host, input.url]);
  const bodyText = haystack([input.description, input.textSnippet]);

  let best: TopicRule | null = null;
  let bestScore = 0;
  for (const rule of TOPIC_RULES) {
    const score = rule.keywords.reduce((sum, keyword) => {
      if (titleText.includes(keyword) || host.includes(keyword)) return sum + 4;
      if (bodyText.includes(keyword)) return sum + 1;
      return sum;
    }, 0);
    if (score > bestScore) {
      best = rule;
      bestScore = score;
    }
  }

  const category = reuseExistingLabel(
    best?.category || 'Uncategorized',
    input.existingCategories
  );
  const subcategory = best?.subcategory || '';
  const tags = uniqueTags(best?.tags || []);
  const matchedFolder = matchExistingFolder(input.folders, category, subcategory);

  return {
    category,
    subcategory,
    tags,
    aiSummary: fallbackSummary(input),
    suggestedFolderId: matchedFolder?.id ?? null,
    suggestedNewFolderName:
      !matchedFolder && subcategory && category !== 'Uncategorized' ? subcategory : null,
    source: 'fallback',
  };
}

export function sanitizeOrganizationSuggestion(
  raw: Partial<OrganizationSuggestion> | null | undefined,
  context: {
    url: string;
    title: string;
    description: string;
    folders: FolderNode[];
    existingCategories: string[];
    source: OrganizationSource;
  }
): OrganizationSuggestion {
  const fallback = heuristicOrganize(context);
  const category = reuseExistingLabel(
    (raw?.category || fallback.category || 'Uncategorized').trim(),
    context.existingCategories
  );
  const subcategory = (raw?.subcategory || fallback.subcategory || '').trim();
  const tags = uniqueTags(
    Array.isArray(raw?.tags) && raw!.tags!.length > 0 ? raw!.tags! : fallback.tags
  );
  const validFolderIds = new Set(context.folders.map((folder) => folder.id));
  let suggestedFolderId =
    raw?.suggestedFolderId && validFolderIds.has(raw.suggestedFolderId)
      ? raw.suggestedFolderId
      : null;
  if (!suggestedFolderId) {
    suggestedFolderId = matchExistingFolder(context.folders, category, subcategory)?.id ?? null;
  }
  const suggestedNewFolderName =
    !suggestedFolderId && (raw?.suggestedNewFolderName || fallback.suggestedNewFolderName)
      ? String(raw?.suggestedNewFolderName || fallback.suggestedNewFolderName).trim()
      : null;

  return {
    category: category || 'Uncategorized',
    subcategory,
    tags,
    aiSummary: (raw?.aiSummary || '').trim() || fallback.aiSummary,
    suggestedFolderId,
    suggestedNewFolderName: suggestedNewFolderName || null,
    source: context.source,
  };
}

function sameTags(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].map((tag) => tag.toLowerCase()).sort();
  const right = [...b].map((tag) => tag.toLowerCase()).sort();
  return left.every((tag, index) => tag === right[index]);
}

export function bookmarkNeedsOrganization(bookmark: Bookmark): boolean {
  const category = (bookmark.category || '').trim();
  return (
    !category ||
    category === 'Uncategorized' ||
    !bookmark.folderId ||
    bookmark.tags.length === 0 ||
    !(bookmark.aiSummary || '').trim()
  );
}

export function buildOrganizationProposal(params: {
  bookmark: Bookmark;
  suggestion: OrganizationSuggestion;
  folders: FolderNode[];
}): OrganizationProposal | null {
  const { bookmark, suggestion } = params;
  const categoryChanged =
    suggestion.category &&
    suggestion.category !== 'Uncategorized' &&
    suggestion.category !== bookmark.category;
  const subcategoryChanged =
    Boolean(suggestion.subcategory) && suggestion.subcategory !== bookmark.subcategory;
  const folderChanged =
    (suggestion.suggestedFolderId && suggestion.suggestedFolderId !== bookmark.folderId) ||
    Boolean(suggestion.suggestedNewFolderName && !bookmark.folderId);
  const tagsChanged =
    suggestion.tags.length > 0 &&
    (bookmark.tags.length === 0 || !sameTags(bookmark.tags, suggestion.tags));
  const summaryChanged =
    Boolean(suggestion.aiSummary) && !(bookmark.aiSummary || '').trim();

  if (!categoryChanged && !subcategoryChanged && !folderChanged && !tagsChanged && !summaryChanged) {
    return null;
  }

  const folderName =
    (suggestion.suggestedFolderId &&
      params.folders.find((folder) => folder.id === suggestion.suggestedFolderId)?.name) ||
    suggestion.suggestedNewFolderName ||
    'a matching folder';

  const reasons: string[] = [];
  if (categoryChanged || subcategoryChanged) {
    reasons.push(`classify it as ${suggestion.category}${suggestion.subcategory ? ` / ${suggestion.subcategory}` : ''}`);
  }
  if (folderChanged) reasons.push(`place it in ${folderName}`);
  if (tagsChanged) reasons.push(`add tags ${suggestion.tags.map((tag) => `#${tag}`).join(', ')}`);
  if (summaryChanged) reasons.push('save a short summary');

  return {
    id: '',
    bookmarkId: bookmark.id,
    title: bookmark.title,
    reason: `Suggested to ${reasons.join('; ')}. Review before applying.`,
    currentCategory: bookmark.category,
    currentSubcategory: bookmark.subcategory,
    currentFolderId: bookmark.folderId,
    currentTags: bookmark.tags,
    suggestedCategory: suggestion.category,
    suggestedSubcategory: suggestion.subcategory,
    suggestedFolderId: suggestion.suggestedFolderId,
    suggestedNewFolderName: suggestion.suggestedNewFolderName,
    suggestedTags: uniqueTags([...bookmark.tags, ...suggestion.tags]),
    suggestedSummary: (bookmark.aiSummary || '').trim() || suggestion.aiSummary,
    source: suggestion.source,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
}
