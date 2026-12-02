/**
 * Editorial annotations layered on top of exported case graphs.
 *
 * A context cut marks the moment a claim moved between platforms without the
 * record that bounds it. It is an editorial juxtaposition, not a structural
 * edge: the link between the two posts comes from the evidence named in
 * `provenance` (typically the Community Note), never from a quote or repost.
 */

/** Plain text, or a marked span: kept (with the id of its match on the other side), dropped, or added. */
export type Segment = string | { t: string; mark: 'kept'; link: string } | { t: string; mark: 'dropped' | 'added' };

export interface ContextCut {
  /** Node holding the original record (e.g. the Telegram post). */
  fromId: string;
  /** Node where the claim reappears without that record (e.g. the first post on X). */
  toId: string;
  /** What the story token says before the cut, after it, and once the Note is written. */
  chips: { before: string; after: string; noted: string };
  /** The record, as the reader sees it in the comparison (translated when needed). */
  record: { sign: string; caption: string; segments: Segment[] };
  /** The claim, in its original language. */
  claim: { sign: string; caption: string; lang: string; segments: Segment[] };
  /** One line per count in the summary row. */
  summary: { kept: string; dropped: string; added: string };
  /** Where the link between the two posts comes from. */
  provenance: string;
}

export interface CaseAnnotation {
  cut?: ContextCut;
  /** Language of the original text, by node id (or 'note'). */
  langs?: Record<string, string>;
  /** English translation shown under the original text, by node id (or 'note'). */
  translations?: Record<string, string>;
}

export const CASE_ANNOTATIONS: Record<string, CaseAnnotation> = {
  'fr-006': {
    cut: {
      fromId: 'tg:mod_russia/59869',
      toId: 'x:2005660173562716404',
      chips: { before: '18 drones · Novgorod', after: '“Attack on Putin’s home”', noted: 'Note: 18 drones reported' },
      record: {
        sign: 'TELEGRAM',
        caption: 'translated',
        segments: [
          'Overnight, air defences intercepted and destroyed 89 ',
          { t: 'Ukrainian', mark: 'kept', link: 'a' },
          ' drones: 49 over Bryansk, ',
          { t: '18', mark: 'dropped' },
          ' over the ',
          { t: 'Novgorod region', mark: 'kept', link: 'b' },
          ', 11 over Adygea, 7 over Krasnodar…',
        ],
      },
      claim: {
        sign: 'X',
        caption: '',
        lang: 'fr',
        segments: [
          { t: 'L’Ukraine', mark: 'kept', link: 'a' },
          ' aurait tenté d’',
          { t: 'ASSASSINER Vladimir Poutine', mark: 'added' },
          ' en visant sa ',
          { t: 'résidence', mark: 'added' },
          ' dans la ',
          { t: 'région de Novgorod', mark: 'kept', link: 'b' },
          '. La Russie va ',
          { t: 'RIPOSTER', mark: 'added' },
          ', annonce son ministre des Affaires étrangères. (média d’État)',
        ],
      },
      summary: {
        kept: 'ideas kept',
        dropped: 'detail dropped: the count, 18 drones',
        added: 'claims not in the ministry report',
      },
      provenance: 'Linked by the Community Note, which cites the Telegram post. Not a repost.',
    },
    langs: { 'tg:mod_russia/59869': 'ru', note: 'fr' },
    translations: {
      'tg:mod_russia/59869':
        'Overnight, from 23:00 on 28 Dec to 07:00 on 29 Dec (Moscow time), air defences intercepted and destroyed 89 Ukrainian fixed-wing drones: 49 over the Bryansk region, 18 over the Novgorod region, 11 over Adygea, 7 over Krasnodar, and one each over the Sea of Azov, Oryol, Rostov and Smolensk.',
      note: 'No evidence has been provided, either by Russia or by independent observers. The Russian defence ministry only reported 18 drones in the region. Residents reported neither an alert nor an explosion.',
    },
  },
};

export const HERO_CASE_ID = 'fr-006';
