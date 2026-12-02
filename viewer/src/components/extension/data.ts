import { buildRoute, formatGap } from '../../routemap/buildRoute';
import type { CaseGraph } from '../../types';
import type { AiAtlasData } from '../../aifield/types';
import { fetchPublicXHandles, sanitizeAtlasForPrivacy } from '../../aifield/privacy';
import { assetUrl } from '../../assetUrl';

/* Every figure the extension story shows is read from the case export and Vigie's link atlas at load.
   Only the extension itself, the Instagram post and the reminder are invented, and say so on screen. */

export interface ExtData {
  caseNum: string;
  title: string;
  journey: string;
  noteAfter: string;
  route: string[];
  stories: number;
  post: { author: string; text: string; image: string | null; likes: number; views: number; spans: string[]; sourceAuthor: string };
  article: { domain: string; title: string; image: string | null; repeats: number; changed: number; authors: string[] };
  pair: { source: string; sourceAuthor: string; post: string; postAuthor: string };
}

const LANE_NAME: Record<string, string> = { telegram: 'Telegram', x: 'X', press: 'Press', note: 'Community Note' };

function need<T>(v: T | null | undefined, what: string): T {
  if (v == null) throw new Error(`extension story: missing ${what}`);
  return v;
}

export async function loadExtData(caseId = 'fr-006'): Promise<ExtData> {
  const [graph, rawAtlas, publicHandles] = await Promise.all([
    fetch(assetUrl(`/exports/${caseId}.graph.json`)).then((r) => r.json() as Promise<CaseGraph>),
    fetch(assetUrl('/ai/ai_atlas.json')).then((r) => r.json() as Promise<AiAtlasData>),
    fetchPublicXHandles(),
  ]);
  // accounts under 10k followers are shown under their alias, as everywhere else in the app
  const atlas = sanitizeAtlasForPrivacy(rawAtlas, publicHandles);
  const model = buildRoute(graph);
  const route = [...new Set(model.route.map((s) => LANE_NAME[s.lane] ?? s.lane))];

  const caseMeta = atlas.cases.find((c) => c.id === caseId);
  const posts = new Map(atlas.posts.map((p) => [p.id, p]));
  const signals = atlas.signals.filter((s) => s.caseId === caseId);
  // the post on X that twisted the Telegram source: the strongest wording change in this story
  const twist = need(
    signals.filter((s) => s.relation === 'TWISTED_IT' && s.sourcePlatform === 'telegram').sort((a, b) => b.impactScore - a.impactScore)[0],
    'twisted post'
  );
  const tp = need(posts.get(twist.targetId), 'twisted post text');
  // the press article other posts repeated
  const articles = atlas.posts.filter((p) => p.caseId === caseId && p.platform === 'web');
  const art = need(
    articles.sort((a, b) => signals.filter((s) => s.sourceId === b.id).length - signals.filter((s) => s.sourceId === a.id).length)[0],
    'article'
  );
  const fromArt = signals.filter((s) => s.sourceId === art.id);
  const artTwist = fromArt.find((s) => s.relation === 'TWISTED_IT');
  const artTwistPost = artTwist ? posts.get(artTwist.targetId) : undefined;

  return {
    caseNum: caseId.replace('fr-', ''),
    title: model.title,
    journey: model.journeyMs != null ? formatGap(model.journeyMs) : '—',
    // same figure as the map and cases: hours from the post on X to the Community Note
    noteAfter: caseMeta?.noteDelayHours != null ? formatGap(caseMeta.noteDelayHours * 3_600_000) : '—',
    route,
    stories: atlas.cases.length,
    post: {
      author: twist.targetAuthor,
      text: tp.text.replace(/\s+/g, ' ').trim(),
      image: tp.image,
      likes: tp.likes,
      views: tp.views,
      spans: twist.twistedSpans,
      sourceAuthor: twist.sourceAuthor,
    },
    article: {
      domain: art.author.replace(/^www\./, ''),
      title: art.text.split('\n')[0].trim(),
      image: art.image,
      repeats: fromArt.length,
      changed: fromArt.filter((s) => s.relation === 'TWISTED_IT').length,
      authors: [...new Set(fromArt.map((s) => s.targetAuthor))].slice(0, 4),
    },
    pair: {
      source: art.text.split('\n')[0].trim(),
      sourceAuthor: art.author.replace(/^www\./, ''),
      post: (artTwistPost?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 170),
      postAuthor: artTwist?.targetAuthor ?? '',
    },
  };
}
