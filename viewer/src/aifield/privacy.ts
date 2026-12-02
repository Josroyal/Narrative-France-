import type { AiAtlasData, AiExtendedPlatform, AiPostLite, AiSignalItem } from './types';
import { assetUrl } from '../assetUrl';

const ALIAS_RE = /^Compte\s+(?:X|Telegram|Instagram|Facebook|TikTok)\s+#\d+$/i;

function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@/, '').toLowerCase();
}

function isExistingAlias(author: string): boolean {
  return ALIAS_RE.test(author.trim()) || /^Compte\s+#\d+$/i.test(author.trim());
}

/**
 * Loads the set of public X handles (>= 10,000 followers) from /exports/ecosystem.json
 * so non-public accounts under 10k followers are pseudonymised before rendering.
 */
export async function fetchPublicXHandles(): Promise<Set<string>> {
  const out = new Set<string>();
  try {
    const res = await fetch(assetUrl('/exports/ecosystem.json'));
    if (!res.ok) return out;
    const eco = (await res.json()) as {
      nodes?: Array<{
        kind?: string;
        public?: boolean;
        label?: string | null;
        followers?: number | null;
      }>;
    };
    for (const node of eco.nodes ?? []) {
      if (
        node.kind === 'x' &&
        node.public === true &&
        typeof node.label === 'string' &&
        node.label.trim().length > 0 &&
        (node.followers == null || node.followers >= 10_000)
      ) {
        out.add(normalizeHandle(node.label));
      }
    }
  } catch {
    // Graceful fallback: an empty allowlist treats all non-alias X handles defensively
  }
  return out;
}

/**
 * Enforces PRODUCT.md pseudonymisation rules across loaded atlas posts and signals:
 * - Preserves public X handles (>= 10k followers) and existing "Compte X #N" aliases.
 * - Replaces any X handle outside `publicHandles` with a deterministic per-case "Compte X #N" alias.
 * - Scrubs non-public @mentions inside post text so no private citizen handles render.
 */
export function sanitizeAtlasForPrivacy(
  atlas: AiAtlasData,
  publicHandles: Set<string>
): AiAtlasData {
  const maxAliasByCase = new Map<string, number>();
  const aliasByCaseAndHandle = new Map<string, Map<string, string>>();

  const ensureCaseMap = (caseId: string) => {
    let m = aliasByCaseAndHandle.get(caseId);
    if (!m) {
      m = new Map<string, string>();
      aliasByCaseAndHandle.set(caseId, m);
    }
    return m;
  };

  const noteAliasNum = (caseId: string, text: string) => {
    const matches = text.matchAll(/Compte\s+X\s+#(\d+)/gi);
    let curMax = maxAliasByCase.get(caseId) ?? 0;
    for (const match of matches) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > curMax) curMax = n;
    }
    maxAliasByCase.set(caseId, curMax);
  };

  for (const post of atlas.posts) {
    noteAliasNum(post.caseId, post.author);
    noteAliasNum(post.caseId, post.text);
  }
  for (const sig of atlas.signals) {
    noteAliasNum(sig.caseId, sig.sourceAuthor);
    noteAliasNum(sig.caseId, sig.targetAuthor);
  }

  const getOrAssignAlias = (caseId: string, rawAuthor: string): string => {
    const trimmed = rawAuthor.trim();
    if (!trimmed) return 'Compte X #1';
    if (isExistingAlias(trimmed)) return trimmed;
    const norm = normalizeHandle(trimmed);
    if (publicHandles.has(norm)) return trimmed;
    const map = ensureCaseMap(caseId);
    const existing = map.get(norm);
    if (existing) return existing;
    const nextNum = (maxAliasByCase.get(caseId) ?? 0) + 1;
    maxAliasByCase.set(caseId, nextNum);
    const assigned = `Compte X #${nextNum}`;
    map.set(norm, assigned);
    return assigned;
  };

  const posts: AiPostLite[] = atlas.posts.map((post) => {
    const author =
      post.platform === 'x' ? getOrAssignAlias(post.caseId, post.author) : post.author;
    return { ...post, author };
  });

  const postMap = new Map<string, AiPostLite>();
  const scrubbedPosts: AiPostLite[] = posts.map((post) => {
    const caseMap = ensureCaseMap(post.caseId);
    const cleanText = post.text.replace(
      /@(Compte\s+X\s+#\d+|[A-Za-z0-9_]{2,30})\b/g,
      (full, inner: string) => {
        if (/^Compte\s+X\s+#\d+$/i.test(inner)) return full;
        const norm = inner.toLowerCase();
        if (publicHandles.has(norm)) return full;
        const alias = caseMap.get(norm);
        return alias ? `[${alias}]` : '[compte]';
      }
    );
    const cleanPost = cleanText === post.text ? post : { ...post, text: cleanText };
    postMap.set(cleanPost.id, cleanPost);
    return cleanPost;
  });

  const signals: AiSignalItem[] = atlas.signals.map((sig) => {
    const srcPost = postMap.get(sig.sourceId);
    const tgtPost = postMap.get(sig.targetId);
    const sourceAuthor = srcPost
      ? srcPost.author
      : sig.sourcePlatform === 'x'
        ? getOrAssignAlias(sig.caseId, sig.sourceAuthor)
        : sig.sourceAuthor;
    const targetAuthor = tgtPost
      ? tgtPost.author
      : sig.targetPlatform === 'x'
        ? getOrAssignAlias(sig.caseId, sig.targetAuthor)
        : sig.targetAuthor;
    if (sourceAuthor === sig.sourceAuthor && targetAuthor === sig.targetAuthor) {
      return sig;
    }
    return { ...sig, sourceAuthor, targetAuthor };
  });

  return { ...atlas, posts: scrubbedPosts, signals };
}

/**
 * Masks any @handle entered in live submission inputs into a safe alias while
 * keeping named media domains, channels, or existing "Compte ..." aliases intact.
 */
export function sanitizeSubmittedAuthor(author: string, platform: AiExtendedPlatform): string {
  const trimmed = author.trim();
  if (!trimmed) {
    if (platform === 'web') return 'Press source';
    return `Compte ${platform.toUpperCase()} #Live`;
  }
  if (isExistingAlias(trimmed)) return trimmed;
  if (trimmed.startsWith('@')) {
    return `Compte ${platform.toUpperCase()} #Live`;
  }
  return trimmed;
}

/**
 * Validates that a user-supplied source URL is well-formed http(s) before
 * publishing or rendering it as a clickable external link.
 */
export function isValidHttpUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
