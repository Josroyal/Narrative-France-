import { useT } from '../../i18n/i18n';
import { useState } from 'react';
import { Translated } from './Translated';

/**
 * A taste of Vigie Switchboard on the landing page, drawn in the game's 8-bit desk style:
 * two real posts, four stamps. Stamping records a relationship between the posts, never a verdict,
 * and every stamp is only one vote.
 */
type Stamp = 'same' | 'twisted' | 'calls' | 'unrelated';

const STAMPS: { key: Stamp; label: string; mark: string; tone: string }[] = [
  { key: 'same', label: 'Same story', mark: 'SAME STORY', tone: 'ink' },
  { key: 'twisted', label: 'Twisted', mark: 'TWISTED!', tone: 'red' },
  { key: 'calls', label: 'Calls it out', mark: 'CALLS IT OUT', tone: 'green' },
  { key: 'unrelated', label: 'Unrelated', mark: 'UNRELATED', tone: 'grey' },
];

export function StampDesk() {
  const tx = useT();
  const [stamp, setStamp] = useState<Stamp | null>(null);
  const [n, setN] = useState(0);
  const s = STAMPS.find((x) => x.key === stamp);
  const tap = stamp === 'twisted' ? 'sd-tapped' : '';

  return (
    <div className={`sd ${stamp ? 'stamped' : ''}`} aria-label={tx('Try a Switchboard stamp')}>
      <p className="sd-q">{tx('What happened between these two posts?')}</p>
      <div className="sd-slips">
        <div className="sd-slip">
          <span className="sd-tag">{tx('POST 1 · TELEGRAM')}</span>
          <p>
            <Translated from="ru" english="89 drones intercepted overnight, 18 of them over the Novgorod region." french="89 drones interceptés dans la nuit, dont 18 au-dessus de la région de Novgorod.">
              …перехвачены 89 украинских БПЛА: 18 – над Новгородской областью…
            </Translated>
          </p>
        </div>
        <span className="sd-arrow" aria-hidden="true" />
        <div className="sd-slip">
          <span className="sd-tag">{tx('POST 2 · X')}</span>
          <p>
            <Translated
              from="fr"
              delay={900}
              english={
                <>
                  Ukraine allegedly tried to <span className={tap}>ASSASSINATE</span> Vladimir Putin by targeting his <span className={tap}>residence</span>…
                </>
              }
            >
              L’Ukraine aurait tenté d’<span className={tap}>ASSASSINER</span> Vladimir Poutine en visant sa <span className={tap}>résidence</span>…
            </Translated>
          </p>
          {s && (
            <span key={n} className={`sd-mark ${s.tone}`} aria-live="polite">
              {tx(s.mark)}
            </span>
          )}
        </div>
      </div>
      <div className="sd-stamps" role="group" aria-label={tx('Stamps')}>
        {STAMPS.map((x) => (
          <button
            key={x.key}
            className={`sd-btn ${x.tone} ${stamp === x.key ? 'on' : ''}`}
            onClick={() => {
              setStamp(x.key);
              setN((v) => v + 1);
            }}
          >
            {tx(x.label)}
          </button>
        ))}
      </div>
      <p className="sd-foot" aria-live="polite">
        {tx(stamp === 'twisted'
          ? 'In the game you then tap the words that changed. Your stamp is one vote: a link only counts once enough separate groups agree.'
          : stamp
          ? 'Your stamp is one vote: a link only counts once enough separate groups agree. Nobody is told they were right or wrong about the truth.'
          : 'Pick a stamp. There is no true or false here, only what happened between the posts.')}
      </p>
    </div>
  );
}
