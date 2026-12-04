/* French version of the deck.
   The English lives in index.html; this file swaps it in when the deck runs in French.
   Each entry: [selector, mode, value]
     mode 'h'      → the element's innerHTML
     mode 't'      → the element's first text node only (keeps icons and inner tags)
     mode '@attr'  → an attribute
   An array value goes to the matching elements in order.
   Use a plain space before ? ! : ; » and after «: index.html turns it into a non-breaking one. */

export const FR = [
  /* 1 · hook */
  ['#hookQ', '@data-text', 'Combien de temps faut-il pour prouver qu’une info est fausse ?'],
  ['#hookQ2', 'h', '…et combien de personnes l’ont déjà vue d’ici là ?'],

  /* 2 · problem */
  ['#probH1', 'h', 'La moitié des vues en 80 minutes.'],
  ['#probH2', 'h', '<em>Le fact-check : des heures, des jours.</em>'],
  ['#probMeters .meter span', 'h', ['depuis le post', 'vues']],

  /* 3 · step back */
  ['#oldQ small', 't', 'La course qu’on perd à chaque fois'],
  ['#oldQ p', 'h', 'Comment prouver plus vite que c’est faux ?'],
  ['#newQ small', 't', 'La question qu’on se pose à la place'],
  ['#newQ p', 'h', 'Comment chacun peut-il vérifier une histoire lui-même, dès la première minute ?'],

  /* 4 · idea */
  ['#s-idea .title', 'h', '<span class="l1">Les rumeurs ? Rarement inventées.</span><br><em class="l2">Souvent déformées.</em>'],
  ['#ideaReal .who small', 'h', 'un vrai article · 9 nov.'],
  ['#ideaReal .row p', 'h', '<mark class="kept">Trump</mark> soutient <mark class="kept">Jensen Huang</mark> après que le PDG de Nvidia a reconnu sa <mark class="kept">liaison</mark>.'],
  ['#s-idea .hop text', 'h', '2 jours plus tard'],
  ['#ideaFake .who > div', 't', 'un post viral'],
  ['#ideaFake .who small', 'h', 'une capture d’écran, partagée partout'],
  ['#ideaFake .shotimg img', '@alt', 'La fausse capture d’un tweet de Trump'],
  ['#ideaFake .meta span', 't', [' vues', 'aucune source']],
  ['#ideaPin1', 't', 'D’où ça part ?'],
  ['#ideaPin2', 't', 'Qu’est-ce qui a changé ?'],
  ['#s-idea .keys span', 't', ['tiré du vrai article', 'ajouté en route']],
  ['#ideaB .lockup .sign', 'h', 'Voilà ce qu’on a construit'],
  ['#ideaB .lockup .aka', 'h', 'ou tout simplement <b>Narro</b>'],
  ['#ideaB .lockup .not', 'h', 'Pas un verdict. <b>Une carte de ce qui a changé</b>, vérifiée par des humains.'],
  ['#s-idea .ring small', 'h', 'par histoire'],
  ['#journey .lb', 'h', [
    'La source<small>d’où tout part</small>',
    'Relayée<small>sur les plateformes</small>',
    'Déformée<small>ce qui a changé</small>',
    'Trajet vérifié<small>des citoyens confirment chaque lien</small>',
  ]],
  ['#journey .tag', 't', ['un vrai article · 9 nov.', 'partagé, cité', '+ une fausse citation', '✓ validé par 128 citoyens']],

  /* 5 · demo (the video stays in English) */
  ['#s-demo .beat .lbl', 'h', 'Sur mon fil'],
  ['#cue', 't', 'suivant'],
  ['#s-demo .legend span', 't', ['Fidèle', 'Omission', 'Exagération', 'Ajout', '87 % = degré de certitude']],
  ['#s-demo .missing', 'h', 'Vidéo de démo'],
  ['#s-demo .xpost > .who small', 'h', '@viraldaily · 12 nov.'],
  ['#s-demo .xpost .shot .who small', 'h', 'capture d’écran'],
  ['#s-demo .xpost .stats span', 't', [' vues', ' republications', ' j’aime']],
  ['#s-demo .xpost .stats b', 'h', ['24,9\u00a0M', '182\u00a0k', '1,1\u00a0M']],
  ['#s-demo .xpost .ctx', 'h', 'Aucun contexte'],
  ['#s-demo .wtf .say', 'h', 'Attends… WTF ?'],
  ['#together .tg-ai small', 'h', 'L’IA'],
  ['#together .tg-you small', 'h', 'Vous'],
  ['#together .tg-h', 'h', 'IA <b>+</b> humains, ensemble.'],

  /* 6 · Nono */
  ['#s-nono .j1 h4', 'h', 'L’IA'],
  ['#s-nono .j1 > p', 'h', 'Lit les posts et les sources, et propose les premiers liens.'],
  ['#s-nono .j2 h4', 'h', 'Le gardien'],
  ['#s-nono .j2 > p', 'h', 'Une fausse foule ne compte que pour une voix. Un lien doit être validé par des groupes différents.'],
  ['#s-nono .j3 h4', 'h', 'Avec vous'],
  ['#s-nono .j3 > p', 'h', 'Une extension de navigateur, là où vous scrollez.'],

  /* 7 · extension */
  ['#extBrowser .addr', 'h', 'votre fil'],
  ['#extPost > .who small', 'h', '@viraldaily · 12 nov.'],
  ['#extChip', 't', 'Narro la connaît'],
  ['#extPost .shot .who small', 'h', 'capture d’écran'],
  ['#extPost .stats span', 't', [' vues', ' republications']],
  ['#extPost .stats b', 'h', ['24,9\u00a0M', '182\u00a0k']],
  ['#extChip2', 't', 'Nouveau pour Nono'],
  ['#extPost2 .shot p', 't', 'Vous n’allez pas croire ce que ce ministre vient de dire 😳'],
  ['#extPost2 .stats span', 't', [' vues', 'aucune source']],
  ['#extPost2 .stats b', 'h', '1,2\u00a0M'],
  ['#pKnown h5', 't', 'Nono connaît celle-ci'],
  ['#pKnown .row small', 'h', ['D’où ça part', 'Ce qui a changé']],
  ['#pKnown .src b', 'h', 'businessinsider.com · 9 nov.'],
  ['#pKnown .src div > span', 'h', '« Trump soutient Jensen Huang après que le PDG de Nvidia a reconnu sa liaison »'],
  ['#pKnown .diff .k', 't', 'Gardé : Trump, Jensen, la liaison'],
  ['#pKnown .diff .a', 't', 'Ajouté : un tweet que Trump n’a jamais posté'],
  ['#pKnown .mini text', 'h', ['SOURCE', 'PARTAGÉ', 'DÉFORMÉ', 'NOTE']],
  ['#pKnown .ok', 't', '✓ Trajet vérifié · 128 citoyens'],
  ['#pKnown .open', 'h', 'Voir le trajet complet sur Narro →'],
  ['#pNew h5', 't', 'Jamais vue'],
  ['#pNew .newq', 'h', 'Je ne sais pas encore d’où vient cette vidéo.'],
  ['#sendBtn', 't', 'Envoyer à Nono'],
  ['#extKnow', 'h', 'Je connais celle-ci !'],
  ['#extFlyer', 'h', 'Vous n’allez pas croire ce que ce ministre vient de dire 😳<br><span style="color:var(--mute)">1,2 M de vues · aucune source</span>'],
  ['#extFlow h3', 'h', 'Jamais vue ?<br><span style="color:var(--bleu)">Les citoyens vérifient.</span>'],
  ['#naroCard small', 'h', '<b>Narro</b> · nouvelle histoire à vérifier'],
  ['#naroCard > p:not(.sec)', 'h', '« Ce que ce ministre vient de dire »'],
  ['#naroCard .sec', 'h', '90 secondes chacun'],

  /* 8 · scale */
  ['#s-scale .q .h2', 'h', 'Comment suivre le rythme ?'],
  ['#s-scale .q .cap', 'h', 'Des milliers de nouvelles histoires, chaque jour'],
  ['#scaleVs .no s', 'h', 'des milliers de fact-checkeurs'],
  ['#scaleVs .yes b', 'h', 'plus de citoyens, 90 s chacun'],

  /* 9 · what's next */
  ['#s-next .head .sign', 'h', 'La suite pour Narro'],
  ['#s-next .head .h2', 'h', 'Ce qui arrive bientôt.'],
  ['#s-next .tile > b', 'h', ['Plus de sources', 'Plus de types de sources', 'Plus de formats']],
  ['#s-next .kind span', 'h', ['Journaux', 'Sites officiels', 'Télé', 'Radio et podcasts']],
  ['#s-next .media .lbl', 'h', ['Vidéo', 'Audio', 'Images']],

  /* 10 · 2027 */
  ['#closeA .when .lead', 'h', 'La France élit son président dans'],
  ['#closeA .count small', 'h', 'mois'],
  ['#closeA .until', 'h', 'premier tour : avril 2027'],
  ['#closeA .ro2 span', 'h', '<b>Roumanie, 2024 :</b> une présidentielle annulée après une campagne massive sur les réseaux sociaux.'],
  ['#flip .mo b', 'h', ['Avril', 'Mars', 'Févr.', 'Janv.', 'Déc.']],
  ['#flip .mo small', 'h', ['Premier tour', 'Aujourd’hui']],
  ['#closeTwist', 'h', 'Qui verra <em>la déformation<svg class="sq" viewBox="0 0 600 56" preserveAspectRatio="none" fill="none"><path id="closeSq" d="M6 30 C 60 2, 110 54, 165 28 S 270 2, 325 28 S 430 54, 485 28 S 565 6, 594 26" stroke="#D7261E" stroke-width="9" stroke-linecap="round"/></svg></em> à&nbsp;temps ?'],
  ['#closeCould b', 'h', 'Des millions.'],
  ['#closeHelp', 'h', 'Aidez-nous à y arriver<br><b>avant le premier tour.</b>'],

  /* 11 · merci */
  ['#s-thanks .who', 't', 'Équipe MX7'],
  ['#s-thanks .team img', '@alt', 'L’équipe MX7 au hackathon'],

  /* appendix */
  ['#a-0 .head .sign', 'h', 'Annexe'],
  ['#a-0 .head .h3', 'h', 'Sous le capot.'],
  ['#a-0 .index button', 'h', [
    'A1 · Les données<small>d’où elles viennent, comment on les lit</small>',
    'A2 · L’IA<small>comment Nono relie deux posts</small>',
    'A3 · Sa fiabilité<small>les tests, et ses points faibles</small>',
    'A4 · Les citoyens<small>comment ils participent</small>',
    'A5 · Nono garde<small>comment les votes restent honnêtes</small>',
    'A6 · Construction et vie privée<small>architecture et garde-fous</small>',
  ]],
  ['#a-0 .foot', 'h', 'Banque de questions : docs/pitch/2026-12-04-qa-bank.md'],

  ['#a-1 .head .sign', 'h', 'A1 · Les données'],
  ['#a-1 .head .h3', 'h', 'Que des sources publiques, remontées dans les deux sens.'],
  ['#a-1 .card', 'h', [
    '<small>Départ</small><h5>Un post signalé</h5><p>On part de posts qui ont reçu une Note de la communauté sur X (données ouvertes). La foule a déjà levé la main.</p><p style="margin-top:18px"><code>s1 notes TSV → candidates</code></p>',
    '<small>En amont</small><h5>Jusqu’à l’origine</h5><p>Ce qu’il citait ou à quoi il répondait, les articles qu’il cite (lecture de page : trafilatura), les chaînes Telegram publiques d’où il vient (<code>t.me/s/</code>).</p><p><code>s2 hydrate · s3 backward · s4 sources · s6 telegram</code></p>',
    '<small>En aval</small><h5>Jusqu’aux partages</h5><p>Citations, partages de l’article, réponses. La même image retrouvée grâce à une empreinte visuelle de 64 bits (dHash).</p><p><code>s5 forward · s7 edges · s9 export</code></p>',
  ]],
  ['#a-1 .foot', 'h', 'Aujourd’hui : 15 histoires · 1 080 posts · X, Telegram et le web · mis en cache, débit limité (5 à 10 s entre deux requêtes, plafond fixe par histoire). Ensuite : TikTok, Instagram, YouTube et la presse via les API officielles et l’accès chercheurs de l’article 40 du DSA.'],

  ['#a-2 .head .sign', 'h', 'A2 · L’IA'],
  ['#a-2 .head .h3', 'h', 'Trois étapes, sur Albert, l’IA de l’État.'],
  ['#a-2 .card', 'h', [
    '<small>1 · Empreinte</small><h5>Chaque post réduit à son sens</h5><p>Un modèle d’embeddings multilingue transforme chaque post et chaque article en vecteur : la même histoire se retrouve d’une langue à l’autre.</p><p><code>bge-m3 · /v1/embeddings</code></p>',
    '<small>2 · Score</small><h5>À quel point est-elle sûre ?</h5><p>Proximité de sens + un reranker + l’écart de temps → une seule confiance, calibrée sur des histoires qu’elle n’a jamais vues (leave-one-story-out).</p><p><code>bge-reranker-v2-m3 · LOCO-CV</code></p>',
    '<small>3 · Lecture</small><h5>Qu’est-ce qui a changé ?</h5><p>Un modèle de langue qualifie le lien : fidèle, omission, exagération, ajout, et pointe les mots exacts qui ont changé. Jamais vrai / faux.</p><p><code>Albert medium + large · /v1/chat</code></p>',
  ]],
  ['#a-2 .body > div:last-child .cap', 'h', ['Au-dessus de 80 % · proposé', '45–80 % · aux citoyens', 'En dessous de 45 % · écarté']],
  ['#a-2 .body > div:last-child .lead', 'h', ['<b>18</b> liens sur 300', '<b>204</b> liens sur 300', '<b>78</b> liens sur 300']],
  ['#a-2 .foot', 'h', 'Fournisseur : API Albert (Etalab / DINUM), modèles open-weight. Les comptes de moins de 10 000 abonnés sont pseudonymisés avant tout appel. Les appels sont mis en cache et reproductibles.'],

  ['#a-3 .head .sign', 'h', 'A3 · Sa fiabilité'],
  ['#a-3 .head .h3', 'h', 'Meilleure que la référence, et honnête sur le doute.'],
  ['#a-3 .body > .cols > .card:first-child', 'h', '<small>Trouver le bon lien · ROC-AUC (plus c’est haut, mieux c’est)</small><table class="tbl" style="margin-top:10px"><tr><th>Modèle</th><th>Toutes les paires</th><th>Paires difficiles</th></tr><tr><td>Mots-clés TF-IDF (référence)</td><td class="n">0,64</td><td class="n">0,60</td></tr><tr class="hi"><td>Sens bge-m3</td><td class="n">0,74</td><td class="n">0,71</td></tr><tr><td>Reranker seul</td><td class="n">0,63</td><td class="n">0,60</td></tr><tr><td>Hybride : sens + rerank + temps</td><td class="n">0,72</td><td class="n">0,68</td></tr></table><p style="margin-top:14px">Trouver la source d’un post : juste du premier coup <b>54 %</b>, dans les cinq premiers <b>75 %</b> (mots-clés : 37 % / 53 %). Classer un nouveau post dans la bonne histoire : <b>82 %</b> du premier coup.</p>'],
  ['#a-3 .cols .cols .card', 'h', [
    '<small>Ancrage</small><h5>81 % des « mots changés » sont vraiment dans le post</h5><p>Le reste est filtré avant que quiconque le voie.</p>',
    '<small>Pourquoi les humains décident</small><h5>Deux modèles Albert ne sont d’accord qu’à 36 % sur les liens difficiles</h5><p>Donc l’IA ne décide jamais seule : le doute part chez les citoyens.</p>',
  ]],
  ['#a-3 .foot', 'h', 'Banc d’essai construit sans fuite à partir de nos 15 histoires (notebooks Colab 01–03). Chiffres : viewer/public/ai/ai_atlas.json → meta.'],

  ['#a-4 .head .sign', 'h', 'A4 · Les citoyens'],
  ['#a-4 .head .h3', 'h', 'Un lien, quatre réponses, quatre-vingt-dix secondes.'],
  ['#a-4 .card', 'h', [
    '<small>La question</small><h5>Comment le post 2 a-t-il modifié le post 1 ?</h5><p><span style="color:var(--faithful); font-weight:700">Fidèle</span> · <span style="color:var(--omission); font-weight:700">Omission</span> · <span style="color:var(--exag); font-weight:700">Exagération</span> · <span style="color:var(--addition); font-weight:700">Ajout</span>. Plus une ligne d’explication facultative. Pas de bouton vrai / faux.</p>',
    '<small>Qui est sollicité</small><h5>Seulement là où l’IA hésite</h5><p>La zone 45–80 %. Chaque réponse prend environ 90 secondes, comme un jeu : un lien à la fois.</p>',
    '<small>Quand un lien compte</small><h5>Trois groupes différents sont d’accord</h5><p>Ville, âge, métier différents, arrivés par des branches d’invitation différentes. Un court questionnaire, jamais de politique : ville, tranche d’âge, métier, moment où vous scrollez, deux centres d’intérêt.</p>',
  ]],
  ['#a-4 .foot', 'h', 'Les partenaires amènent des joueurs : écoles (éducation aux médias), associations, rédactions, bibliothèques. Dans ce prototype, les votants sont simulés (300 volontaires dans cinq villes).'],

  ['#a-5 .head .sign', 'h', 'A5 · Nono garde'],
  ['#a-5 .head .h3', 'h', 'On peut fabriquer un profil. Pas un comportement.'],
  ['#a-5 .body > .cols .card', 'h', [
    '<small>Règle 1 · accord</small><h5>Trois groupes distincts</h5><p>Un lien n’est confirmé que lorsque trois groupes de profils différents sont d’accord, chacun venu par une branche distincte du réseau d’invitations.</p><p><code>max matching ≥ 3 · weight ≥ 1.0</code></p>',
    '<small>Règle 2 · une seule voix</small><h5>Même porte, même timing</h5><p>Les comptes qui partagent la plupart de leurs votes, ou qui votent en rafale, comptent ensemble pour une seule voix.</p><p><code>Jaccard ≥ 0.75 or ≥ 6 votes / 5 s → Σw ≤ 1</code></p>',
    '<small>Règle 3 · leurres</small><h5>Les bots aveugles perdent du poids</h5><p>Des histoires leurres sont glissées dans le jeu. Confirmez-en une, et votre vote ne pèse plus qu’un dixième.</p><p><code>w × 0.1 · floor 0.05</code></p>',
  ]],
  ['#a-5 .body > .card.dark', 'h', '<div><small>Test d’attaque · 200 faux comptes</small><h5>Une rumeur sur l’eau du robinet à Lyon</h5></div><div><p style="margin:0">Simple comptage des votes : publiée après <b>12</b> faux comptes · précision 0,8</p><p style="margin:6px 0 0">Nono garde : <b>rien</b> de publié · précision 1,0</p></div>'],
  ['#a-5 .foot', 'h', 'Moteur déterministe (seed 42), journal d’événements, 28 tests. Les comptes du test sont simulés, et l’export le précise.'],

  ['#a-6 .head .sign', 'h', 'A6 · Construction et vie privée'],
  ['#a-6 .head .h3', 'h', 'Des fichiers statiques, aucun pistage, la vie privée par défaut.'],
  ['#a-6 .card', 'h', [
    '<small>Architecture</small><h5>Moteurs → fichiers → site</h5><p><b>Collecteur</b> (Python) : X, Telegram, web → SQLite.<br><b>Notebooks IA</b> (Albert) : embeddings, scores, étiquettes.<br><b>Nono garde</b> (Python) : le moteur de vote.<br>Tous écrivent du JSON ; le <b>site</b> (React, TypeScript, Vite) ne fait que le lire. Pas de backend, pas de base de données à pirater, fonctionne hors ligne.</p><p><b>Ensuite :</b> un petit backend de vote sur un hébergement souverain français.</p>',
    '<small>Garde-fous</small><h5>Intégrés aux données et au design</h5><p>· Comptes de moins de 10 000 abonnés → « Compte X #N », @mentions effacées<br>· Aucun vrai / faux nulle part ; on ne demande jamais de verdict à l’IA<br>· Liens prouvés et liens supposés n’ont pas le même aspect<br>· Le questionnaire ne parle jamais de politique<br>· Les simulations disent qu’elles sont des simulations</p><p><b>Ensuite :</b> une AIPD et un examen par la CNIL avant le lancement public.</p>',
  ]],
];

/* labels the JS draws (charts, diagrams, demo chrome) */
export const FR_UI = {
  shareAxis: 'PART DE TOUTES LES VUES QU’UN POST AURA',
  timeAxis: 'TEMPS DEPUIS LE POST →',
  thePost: 'le post',
  day: (n) => `${n} jour${n > 1 ? 's' : ''}`,
  halfViews: 'la moitié de ses vues',
  seen: (p) => `${p} % vu`,
  factCheck: 'FACT-CHECK',
  hoursDays: 'des heures… des jours',
  byThen: 'd’ici là, presque toutes les vues ont eu lieu',
  crowdNotes: 'Notes de la communauté : trop tard sur X · rien sur Instagram ni TikTok en Europe',
  fakeCrowd: 'FAUSSE FOULE',
  oneVoice: '= 1 voix',
  realPeople: 'VRAIES PERSONNES, GROUPES DIFFÉRENTS',
  confirmed: 'confirmé',
  aiSure: 'L’IA est sûre',
  aiUnsure: 'L’IA hésite',
  legendAi: 'IA seule, contestable par tous',
  legendPeople: 'vérifié par des citoyens',
  stories: ['Des milliers d’histoires', 'chaque jour'],
  nonoAi: ['Nono, l’IA', 'propose chaque lien'],
  citizens: ['Citoyens', '90 s chacun · Nono garde le vote'],
  observatory: ['L’Observatoire', 'pour tout le monde'],
  onMyFeed: 'Sur mon fil',
  slide: 'Diapo',
  beats: {
    search: 'Je cherche « Jensen »',
    found: 'Ce que Nono a trouvé',
    route: 'Le trajet vérifié',
    pending: '« Pas encore fait »',
    vote: 'J’aide à le faire',
    map: 'Tous les sujets',
  },
};

/* speaker notes (press N) */
export const FR_NOTES = {
  's-hook': '« Pour commencer, une petite question pour vous tous. Vous savez combien de temps il faut à un fact-checkeur pour prouver qu’une fausse info est fausse… [clic] et combien de personnes l’ont déjà vue d’ici là ? » (Marquer une pause, laisser la salle proposer un chiffre.)',
  's-problem': '« Presque ! En fait, à peu près la moitié de toutes les vues qu’un post aura un jour arrivent dans ses 80 premières minutes. [clic] Pendant ce temps, une vérification classique peut prendre des jours. Même les notes de la communauté sur X arrivent bien trop tard, et sur Instagram ou TikTok, ici en Europe, il n’existe rien de comparable. Quand la correction arrive enfin, des millions de personnes ont déjà vu la rumeur et sont passées à autre chose. »',
  's-shift': '« Alors comment corriger ce que les systèmes actuels ratent ? On a décidé de prendre du recul. [clic] Au lieu de se demander “comment prouver plus vite que c’est faux ?”, on se demande : comment n’importe quel citoyen peut-il vérifier une histoire lui-même, dès la première minute ? »',
  's-idea': '« Parce qu’honnêtement, la plupart des rumeurs virales ne sont même pas inventées à 100 %. Elles partent d’un vrai article, ou d’un vrai événement, et elles le déforment. On ne peut pas vérifier tout Internet à la main en une heure. Mais voir d’où vient une histoire, et ce qui a changé en route ? Avec l’IA d’aujourd’hui, ça prend quelques minutes. [clic] Alors c’est ce qu’on a construit. Narrative Observatory France, ou Narro, retrace comment une histoire change en passant d’une plateforme à l’autre, et permet à chacun de la vérifier en 90 secondes. Et on n’est pas un fact-checkeur de plus : on ne dit jamais ce qui est vrai ou faux. On montre ce qui a changé, et des citoyens confirment le trajet. Je vous montre comment ça marche. »',
  's-demo': '0 · « L’autre jour, je scrollais sur mon fil, et je tombe sur ce post complètement fou, soi-disant de Donald Trump : “WTF is going on with Jensen! And we thought Elon was the horny one?” Presque 25 millions de vues, et aucun contexte. Et là je me dis… attends, quoi ? Il a vraiment dit ça ? [clic] Alors je vais sur Narro. Je clique sur la barre de recherche, je tape un mot tout simple, “Jensen”, et voilà, c’est exactement cette histoire. Je clique dessus. »<br><br>1 · [clic] « Ce qui s’affiche d’abord, c’est ce que Nono a trouvé : la première étape de notre IA. En haut, les sources d’origine. En bas, les posts. Et l’IA trace les liens entre les deux. Chaque couleur vous dit comment un post a modifié la source : il l’a reprise fidèlement, il a omis quelque chose, il a exagéré, ou il a ajouté quelque chose. Et ce pourcentage ? C’est à quel point l’IA est sûre d’elle. »<br><br>2 · [clic] « Maintenant, regardez ce trait plein. Je clique dessus : il a déjà été vérifié par 128 citoyens. Quand une histoire est passée par l’IA puis par des humains, Narro reconstitue toute l’image : le trajet vérifié. Regardez comme c’est clair. Le vrai article d’où tout part, comment il est arrivé sur les réseaux, le moment exact où quelqu’un a ajouté cette fausse capture de Trump, et ce que la communauté en a conclu. Personne ne vous dit quoi penser. Vous voyez simplement tout le parcours. »<br><br>3 · [clic] « Et si je veux voir la même chose pour une autre histoire sur le même sujet ? Essayons celle-ci : une lettre soi-disant écrite par des salariés de Nvidia. J’ouvre son trajet vérifié et… ah. Il n’a pas encore été fait. Et c’est exactement là que vous intervenez. Quand l’IA n’est pas sûre, elle ne devine pas. Elle demande à des humains. »<br><br>[clic] « L’IA et les humains, ensemble. » (Se serrer la main sur scène.)<br><br>4 · [clic] « Je clique sur “Help make it”, et Narro m’emmène vers un lien que personne n’a encore vérifié. Voici la source, voici le post. Quel est le lien entre les deux ? Je choisis une réponse, j’ajoute une petite explication si je veux, et… j’envoie. C’est tout. Je viens d’apporter ma pierre à l’édifice, pour tout le monde. »<br><br>5 · [clic] « Et ça ne concerne pas que Jensen Huang. Économie, politique, santé, tech… chaque histoire a sa place sur cette carte, et on voit comment elles se rejoignent. »<br><br>La pastille bleue « suivant » s’allume quand un extrait est terminé. La vidéo reste en anglais.',
  's-nono': '« Vous avez peut-être remarqué ce petit personnage pendant la démo. Je vous présente Nono. Nono est là pour guider tous ceux qui utilisent la plateforme, et Nono a trois rôles. [clic] D’abord, Nono, c’est l’IA. Il lit les posts et les sources, et propose les premiers liens que vous avez vus. [clic] Ensuite, Nono, c’est le gardien. Quand des comptes s’organisent pour truquer les votes, Nono les repère, pour qu’une fausse foule ne puisse pas imposer un lien sur la carte. [clic] Et enfin, Nono vous accompagne, sous forme d’extension de navigateur. Parce que soyons honnêtes : les rumeurs, on ne les trouve pas sur notre site. On les trouve en scrollant son fil. »',
  's-ext': '« Et là, Nono s’allume : “Hé, celle-là, je la connais.” [clic] Un clic, et directement sur le post, vous voyez d’où ça part et ce qui a changé. [clic] Et si Nono ne l’a jamais vue ? Vous la lui envoyez, et des citoyens la vérifient sur Narro. »',
  's-scale': '« Vous vous demandez peut-être : d’accord, mais des milliers de nouvelles histoires sortent chaque jour. Comment ça peut suivre ? [clic] Le principe, c’est que l’IA fait le gros du travail sur chaque histoire, et les humains n’interviennent que là où l’IA n’est pas sûre, ou quand ils pensent qu’elle s’est trompée. Tout ce que l’IA met sur la carte est marqué comme pas encore vérifié par des humains, et tout le monde peut le contester. L’IA et les humains, ensemble. Nono garde les votes honnêtes, sans armée de modérateurs. Donc passer de quelques histoires à des milliers, ça ne veut pas dire embaucher des milliers de fact-checkeurs. Ça veut dire plus de citoyens, 90 secondes chacun. »',
  's-next': '« Et ce n’est que le début. La suite : plus de sources, plus de types de sources, comme les journaux et les sites officiels, et plus de formats : vidéo, audio, images. »',
  's-close': '« Et c’est maintenant que ça compte. Dans moins de cinq mois, la France élit son président. Et la Roumanie nous a déjà montré qu’une élection peut se gagner, et se perdre, sur les réseaux sociaux. [clic] Donc la question n’est pas de savoir si les rumeurs vont déferler sur 2027. Elles vont déferler. La question, c’est : qui verra la déformation à temps ? [clic] Avec Narrative Observatory France, des millions de citoyens le pourraient. Aidez-nous à y arriver avant le premier tour. Nous sommes l’équipe MX7. Je ne veux pas que les élections dans mon pays soient faussées. Et vous ? Merci. »',
  's-thanks': 'Merci. Des questions ? (Annexe : touche Fin, ou ouvrir ?slide=12.)',
  'a-0': 'Annexe pour les questions. Cliquer sur une carte pour y aller.',
  'a-1': 'D’où viennent les données et comment on les collecte.',
  'a-2': 'Comment l’IA fait les liens et ce que veut dire le pourcentage.',
  'a-3': 'La précision, et pourquoi les humains restent dans la boucle.',
  'a-4': 'Comment se passe l’intervention humaine.',
  'a-5': 'Comment fonctionne la couche de protection.',
  'a-6': 'Architecture et sécurité.',
};
