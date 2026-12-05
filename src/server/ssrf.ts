import dns from 'node:dns/promises';
import net from 'node:net';

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
]);

export function normalizeUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  const protocol = parsed.protocol.toLowerCase();
  let hostname = parsed.hostname.toLowerCase();
  if (hostname.startsWith('www.')) {
    hostname = hostname.slice(4);
  }
  const port =
    (protocol === 'http:' && parsed.port === '80') ||
    (protocol === 'https:' && parsed.port === '443')
      ? ''
      : parsed.port
        ? `:${parsed.port}`
        : '';

  let pathname = parsed.pathname || '/';
  if (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }

  const keptParams: [string, string][] = [];
  parsed.searchParams.forEach((value, key) => {
    if (!TRACKING_PARAMS.has(key.toLowerCase())) {
      keptParams.push([key, value]);
    }
  });
  keptParams.sort(([a], [b]) => a.localeCompare(b));
  const query = new URLSearchParams(keptParams).toString();
  return `${protocol}//${hostname}${port}${pathname}${query ? `?${query}` : ''}`;
}

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      if (net.isIPv4(mapped)) return isPrivateIp(mapped);
    }
    return false;
  }

  return true;
}

export async function validateSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format. Please include https:// or http://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are permitted.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Local and internal network URLs are blocked for security.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error('Private or reserved IP addresses are blocked.');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Hostname could not be resolved.');
  }
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error('URL resolves to a restricted private or metadata IP address.');
    }
  }

  return parsed;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMeta(html: string, attrName: string, attrValue: string): string {
  const regex = new RegExp(
    `<meta[^>]*${attrName}=["']${attrValue}["'][^>]*content=["']([^"']*)["'][^>]*>|<meta[^>]*content=["']([^"']*)["'][^>]*${attrName}=["']${attrValue}["'][^>]*>`,
    'i'
  );
  const match = html.match(regex);
  return decodeHtmlEntities(match?.[1] || match?.[2] || '');
}

export interface FetchedMetadata {
  title: string;
  description: string;
  favicon: string;
  finalUrl: string;
  httpStatus: number;
  redirected: boolean;
  textSnippet: string;
}

export async function safeFetchWebsiteMetadata(
  rawUrl: string,
  timeoutMs = 6000
): Promise<FetchedMetadata> {
  let currentUrl = (await validateSafePublicUrl(rawUrl)).toString();
  let redirected = false;
  let finalResponse: Response | null = null;

  for (let hop = 0; hop < 4; hop++) {
    await validateSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'LinkSpaceAI-MetadataBot/1.0 (+https://linkspace.local)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          finalResponse = response;
          break;
        }
        redirected = true;
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      finalResponse = response;
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  if (!finalResponse) {
    throw new Error('Too many redirects while fetching website.');
  }

  const parsedFinal = new URL(currentUrl);
  const defaultFavicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsedFinal.hostname)}&sz=64`;

  const contentType = finalResponse.headers.get('content-type') || '';
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
    return {
      title: parsedFinal.hostname,
      description: '',
      favicon: defaultFavicon,
      finalUrl: currentUrl,
      httpStatus: finalResponse.status,
      redirected,
      textSnippet: '',
    };
  }

  // Read up to 200KB safely
  const reader = finalResponse.body?.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  const maxBytes = 200 * 1024;
  if (reader) {
    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      totalBytes += value.byteLength;
    }
    try {
      await reader.cancel();
    } catch {
      // ignore cancel errors
    }
  }

  const html = Buffer.concat(chunks).toString('utf8');
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const ogTitle = extractMeta(html, 'property', 'og:title');
  const rawTitle = decodeHtmlEntities(titleMatch?.[1] || '');
  const title = ogTitle || rawTitle || parsedFinal.hostname;

  const description =
    extractMeta(html, 'name', 'description') ||
    extractMeta(html, 'property', 'og:description') ||
    '';

  const iconMatch = html.match(
    /<link[^>]*rel=["'][^"']*icon[^"']*["'][^>]*href=["']([^"']+)["'][^>]*>/i
  );
  let favicon = defaultFavicon;
  if (iconMatch?.[1]) {
    try {
      const resolvedIcon = new URL(iconMatch[1], currentUrl);
      if (resolvedIcon.protocol === 'http:' || resolvedIcon.protocol === 'https:') {
        favicon = resolvedIcon.toString();
      }
    } catch {
      favicon = defaultFavicon;
    }
  }

  const strippedText = decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  ).slice(0, 1200);

  return {
    title,
    description,
    favicon,
    finalUrl: currentUrl,
    httpStatus: finalResponse.status,
    redirected,
    textSnippet: strippedText,
  };
}

export async function safeCheckLinkStatus(
  rawUrl: string,
  timeoutMs = 5500
): Promise<{
  status: 'ok' | 'redirect' | 'error' | 'unreachable';
  httpStatus: number | null;
  redirectUrl: string | null;
}> {
  let currentUrl: string;
  try {
    currentUrl = (await validateSafePublicUrl(rawUrl)).toString();
  } catch {
    return { status: 'unreachable', httpStatus: null, redirectUrl: null };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response = await fetch(currentUrl, {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent': 'LinkSpaceAI-LinkChecker/1.0',
      },
    });

    if (response.status === 405 || response.status === 501) {
      response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'LinkSpaceAI-LinkChecker/1.0',
        },
      });
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      let redirectUrl: string | null = null;
      if (location) {
        try {
          const resolved = new URL(location, currentUrl).toString();
          await validateSafePublicUrl(resolved);
          redirectUrl = resolved;
        } catch {
          redirectUrl = null;
        }
      }
      return {
        status: 'redirect',
        httpStatus: response.status,
        redirectUrl,
      };
    }

    if (response.status >= 200 && response.status < 300) {
      return { status: 'ok', httpStatus: response.status, redirectUrl: null };
    }

    return { status: 'error', httpStatus: response.status, redirectUrl: null };
  } catch {
    return { status: 'unreachable', httpStatus: null, redirectUrl: null };
  } finally {
    clearTimeout(timer);
  }
}
