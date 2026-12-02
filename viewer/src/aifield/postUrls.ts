import { useEffect, useState } from 'react';
import { assetUrl } from '../assetUrl';

/** Post id → original URL, read once from the case exports (the AI atlas does not carry URLs). */
let cache: Promise<Map<string, string>> | null = null;

function loadPostUrls(): Promise<Map<string, string>> {
  cache ??= fetch(assetUrl('/exports/index.json'))
    .then((r) => (r.ok ? (r.json() as Promise<string[]>) : []))
    .then((files) =>
      Promise.all(
        files.map((f) =>
          fetch(assetUrl(`/exports/${f}`))
            .then((r) => r.json())
            .then((g: { nodes: { data?: { id: string; url?: string | null }; id?: string; url?: string | null }[] }) =>
              g.nodes.map((n) => n.data ?? n).filter((d): d is { id: string; url: string } => Boolean(d.id && d.url))
            )
            .catch(() => [])
        )
      )
    )
    .then((lists) => new Map(lists.flat().map((d) => [d.id, d.url])))
    .catch(() => new Map());
  return cache;
}

export function usePostUrls(): Map<string, string> {
  const [urls, setUrls] = useState<Map<string, string>>(() => new Map());
  useEffect(() => {
    let live = true;
    loadPostUrls().then((m) => live && setUrls(m));
    return () => {
      live = false;
    };
  }, []);
  return urls;
}

/**
 * The link to show for a post, or null. Aliased accounts (under 10k followers)
 * never get one: following it would reveal the real handle.
 */
export function postUrlFor(id: string, author: string, urls: Map<string, string>): string | null {
  if (author.startsWith('Compte ')) return null;
  const known = urls.get(id);
  if (known && /^https?:\/\//.test(known)) return known;
  if (id.startsWith('x:')) return `https://x.com/i/web/status/${id.slice(2)}`;
  return null;
}
