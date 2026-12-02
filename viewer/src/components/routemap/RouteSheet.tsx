import type { Segment } from '../../caseAnnotations';
import { avatarLabel, formatGap, type RouteModel, type Stop } from '../../routemap/buildRoute';
import { fmtStopTime } from './format';
import { assetUrl } from '../../assetUrl';

/** The stops a reader can step through: the route, with the context cut as its own stop. */
export function routeKeys(model: RouteModel): string[] {
  const keys: string[] = [];
  for (const s of model.stops) {
    keys.push(s.id);
    if (model.annotation.cut && s.id === model.annotation.cut.fromId) keys.push('cut');
  }
  return keys;
}

export function keyName(model: RouteModel, key: string): string {
  if (key === 'cut') return 'Context cut';
  return model.stops.find((s) => s.id === key)?.name ?? key;
}

const LANE_SIGN: Record<Stop['kind'], string> = { telegram: 'TELEGRAM', x: 'X', press: 'PRESS', note: 'NOTE', shown: 'NOTE' };

function RouteStrip({ model, current }: { model: RouteModel; current: string }) {
  const keys = routeKeys(model);
  const i = keys.indexOf(current);
  const prev = keys[i - 1];
  const next = keys[i + 1];
  const dotClass = (k: string) => {
    const s = model.stops.find((st) => st.id === k);
    return k === 'cut' ? 'cut' : s?.kind === 'note' || s?.kind === 'shown' ? 'note' : s && !s.onRoute ? 'off' : '';
  };
  return (
    <div className="rm-route">
      <button className="rm-rt" data-go={prev ?? ''} disabled={!prev}>
        <small>← Previous stop</small>
        <span>{prev ? keyName(model, prev) : 'Start of the line'}</span>
      </button>
      <div className="rm-rt-line">
        {keys.map((k) => (
          <button
            key={k}
            className={`rm-dot ${dotClass(k)} ${k === current ? 'on' : ''}`}
            data-go={k}
            aria-label={keyName(model, k)}
            aria-current={k === current ? 'step' : undefined}
            title={keyName(model, k)}
          />
        ))}
      </div>
      <button className="rm-rt next" data-go={next ?? ''} disabled={!next}>
        <small>Next stop →</small>
        <span>{next ? keyName(model, next) : 'End of the line'}</span>
      </button>
    </div>
  );
}

function Metrics({ items }: { items: [number | string, string][] }) {
  if (items.length === 0) return null;
  return (
    <div className="rm-metrics">
      {items.map(([v, l]) => (
        <div key={l}>
          <b data-to={typeof v === 'number' ? v : undefined}>{typeof v === 'number' ? v.toLocaleString('en-US') : v}</b>
          <span>{l}</span>
        </div>
      ))}
    </div>
  );
}

function Top({ sign, tone, time }: { sign: string; tone?: string; time: string }) {
  return (
    <div className="rm-sh-top">
      <span className={`rm-sign ${tone ?? ''}`}>{sign}</span>
      <span className="rm-sh-time">{time}</span>
      <button className="rm-x" aria-label="Close" data-close>
        ✕
      </button>
    </div>
  );
}

const ROLE: Record<string, string> = {
  patient_zero_x: 'First post on X in this case',
  seed: 'The post that carries the Community Note',
  origin: 'Source cited in the case',
  bridge: 'Links the story to a source',
  amplifier: 'Spread the story',
};

function domain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function StationBody({ model, stop }: { model: RouteModel; stop: Stop }) {
  const a = model.annotation;
  const routeIdx = model.route.findIndex((s) => s.id === stop.id);
  const prev = routeIdx > 0 ? model.route[routeIdx - 1] : undefined;
  const seed = model.stops.find((s) => s.noted);

  if (stop.kind === 'note' || stop.kind === 'shown') {
    const isNote = stop.kind === 'note';
    const items: [number | string, string][] = isNote
      ? [
          [model.noteSources.length, model.noteSources.length === 1 ? 'source cited' : 'sources cited'],
          ...(seed ? [[formatGap(stop.timeMs - seed.timeMs), 'after the noted post'] as [string, string]] : []),
        ]
      : [
          ...(seed ? [[formatGap(stop.timeMs - seed.timeMs), 'after the noted post'] as [string, string]] : []),
          ...(model.route[0] ? [[formatGap(stop.timeMs - model.route[0].timeMs), `after ${model.route[0].name}`] as [string, string]] : []),
        ];
    return (
      <>
        <Top sign="NOTE" tone="note" time={fmtStopTime(stop)} />
        <div className="rm-sh-body">
          <div>
            <div className="rm-sh-who">
              <span className="rm-av note">{isNote ? 'CN' : '✓'}</span>
              <div>
                <h2 id="rm-sheet-title">{isNote ? 'Community Note' : 'Note shown to readers'}</h2>
                <div className="rm-sh-sub">
                  {isNote ? `Written under ${seed?.name ?? 'the noted post'}` : 'Rated helpful by contributors who usually disagree'}
                </div>
              </div>
            </div>
            {isNote ? (
              <>
                <p className="rm-sh-text" lang={a.langs?.note ?? 'fr'}>
                  {model.noteText}
                </p>
                {a.translations?.note && (
                  <p className="rm-sh-trans">
                    <b>Translation</b>
                    {a.translations.note}
                  </p>
                )}
              </>
            ) : (
              <p className="rm-sh-text">The Note now appears under the noted post for everyone who sees it.</p>
            )}
          </div>
        </div>
        <Metrics items={items} />
        {isNote && model.noteSources.length > 0 && (
          <div className="rm-sh-link">
            Sources:{' '}
            {model.noteSources.map((u, i) => (
              <span key={u}>
                {i > 0 && ' · '}
                <a href={u} target="_blank" rel="noreferrer">
                  {domain(u)} ↗
                </a>
              </span>
            ))}
          </div>
        )}
      </>
    );
  }

  const n = stop.node!;
  const text = (n.text || n.title).trim();
  const m = n.metrics;
  const items: [number | string, string][] = [];
  if (m.views) items.push([m.views, 'views']);
  if (m.likes) items.push([m.likes, 'likes']);
  if (m.retweets) items.push([m.retweets, 'reposts']);
  if (m.replies && stop.kind !== 'press') items.push([m.replies, 'replies']);
  if (prev) items.push([formatGap(stop.timeMs - prev.timeMs), `after ${prev.name}`]);
  const sub = [
    stop.kind === 'press' ? 'Press' : stop.kind === 'telegram' ? 'Telegram channel' : 'Post on X',
    ROLE[n.role],
    n.author.startsWith('Compte ') ? 'alias, under 10k followers' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <Top sign={LANE_SIGN[stop.kind]} time={fmtStopTime(stop)} />
      <div className={`rm-sh-body ${n.image ? 'img' : ''}`}>
        {n.image && <img src={assetUrl(n.image)} alt="" />}
        <div>
          <div className="rm-sh-who">
            <span className={`rm-av ${stop.noted || stop.kind === 'telegram' ? 'dark' : ''}`}>{avatarLabel(n.author)}</span>
            <div>
              <h2 id="rm-sheet-title">{stop.name}</h2>
              <div className="rm-sh-sub">{sub}</div>
            </div>
          </div>
          <p className="rm-sh-text" lang={a.langs?.[n.id] ?? 'fr'}>
            {text.length > 700 ? `${text.slice(0, 700)}…` : text}
          </p>
          {a.translations?.[n.id] && (
            <p className="rm-sh-trans">
              <b>Translation</b>
              {a.translations[n.id]}
            </p>
          )}
        </div>
      </div>
      <Metrics items={items} />
      {n.url && !n.author.startsWith('Compte ') && (
        <div className="rm-sh-link">
          Original:{' '}
          <a href={n.url} target="_blank" rel="noreferrer">
            {n.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)} ↗
          </a>
        </div>
      )}
    </>
  );
}

function Segments({ segs }: { segs: Segment[] }) {
  return (
    <>
      {segs.map((s, i) =>
        typeof s === 'string' ? (
          <span key={i}>{s}</span>
        ) : (
          <span key={i} className={`rm-${s.mark}`} data-link={s.mark === 'kept' ? s.link : undefined}>
            {s.t}
          </span>
        )
      )}
    </>
  );
}

function CutBody({ model }: { model: RouteModel }) {
  const cut = model.annotation.cut!;
  const from = model.stops.find((s) => s.id === cut.fromId);
  const to = model.stops.find((s) => s.id === cut.toId);
  const count = (side: Segment[], mark: string) => side.filter((s) => typeof s !== 'string' && s.mark === mark).length;
  const kept = count(cut.record.segments, 'kept');
  const dropped = count(cut.record.segments, 'dropped');
  const added = count(cut.claim.segments, 'added');
  const fmtHM = (s?: Stop) => (s ? fmtStopTime(s).split(' ').pop() : '');
  return (
    <>
      <div className="rm-sh-top">
        <span className="rm-sign cut">✂ CONTEXT CUT</span>
        <span className="rm-sh-time">
          Telegram → X · {from && to ? formatGap(to.timeMs - from.timeMs) : ''} apart
        </span>
        <button className="rm-x" aria-label="Close" data-close>
          ✕
        </button>
      </div>
      <div className="rm-tv">
        <div className="rm-tv-col">
          <h3>
            <span className="rm-sign">{cut.record.sign}</span>
            {from?.name} · {fmtHM(from)} {cut.record.caption && <small>{cut.record.caption}</small>}
          </h3>
          <p>
            <Segments segs={cut.record.segments} />
          </p>
        </div>
        <div />
        <div className="rm-tv-col">
          <h3>
            <span className="rm-sign">{cut.claim.sign}</span>
            {to?.name} · {fmtHM(to)}
          </h3>
          <p lang={cut.claim.lang}>
            <Segments segs={cut.claim.segments} />
          </p>
        </div>
        <svg className="rm-tv-links" aria-hidden="true" />
      </div>
      <div className="rm-tv-sum">
        <span>
          <i className="rm-sw kept" />
          <b>{kept}</b>
          {cut.summary.kept}
        </span>
        <span>
          <i className="rm-sw dropped" />
          <b>{dropped}</b>
          {cut.summary.dropped}
        </span>
        <span>
          <i className="rm-sw added" />
          <b>{added}</b>
          {cut.summary.added}
        </span>
      </div>
      <div className="rm-tv-foot">
        <span id="rm-sheet-title">{cut.provenance}</span>
      </div>
    </>
  );
}

function SpreadBody({ model, stopId }: { model: RouteModel; stopId: string }) {
  const sp = model.spreads.find((s) => s.stopId === stopId)!;
  const stop = model.stops.find((s) => s.id === stopId)!;
  return (
    <>
      <Top sign="REACTIONS" tone="spread" time={`to ${stop.name}`} />
      <h2 id="rm-sheet-title" className="rm-sr-only">
        {sp.total} reactions to {stop.name}
      </h2>
      <Metrics
        items={[
          [sp.total, 'reactions'],
          [sp.quotes, sp.quotes === 1 ? 'quote' : 'quotes'],
          [sp.replies, sp.replies === 1 ? 'reply' : 'replies'],
          [sp.shares, sp.shares === 1 ? 'share' : 'shares'],
        ]}
      />
      <div className="rm-replies">
        {sp.posts.map((p, i) => (
          <div className="rm-rp" key={i}>
            <span className="rm-av">{avatarLabel(p.author)}</span>
            <div className="rm-bub" lang="fr">
              {p.text.length > 220 ? `${p.text.slice(0, 220)}…` : p.text}
              <small>
                {p.author.startsWith('Compte ') ? p.author : `@${p.author}`} · {p.kind}
              </small>
            </div>
          </div>
        ))}
      </div>
      <div className="rm-sh-link rm-pad">
        Showing {sp.posts.length} of {sp.total}. Accounts under 10k followers are shown as aliases.
      </div>
    </>
  );
}

export function SheetContent({ model, sheetKey }: { model: RouteModel; sheetKey: string }) {
  if (sheetKey.startsWith('spread:')) return <SpreadBody model={model} stopId={sheetKey.slice(7)} />;
  if (sheetKey === 'cut') {
    return (
      <>
        <CutBody model={model} />
        <RouteStrip model={model} current="cut" />
      </>
    );
  }
  const stop = model.stops.find((s) => s.id === sheetKey);
  if (!stop) return null;
  return (
    <>
      <StationBody model={model} stop={stop} />
      <RouteStrip model={model} current={sheetKey} />
    </>
  );
}
