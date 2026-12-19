# Écrire une unité de texte

Une unité de texte est consacrée à **un texte précis** (une note, un chapitre,
un traité) plutôt qu'à une notion ou à une thèse. Le texte y pèse beaucoup plus
lourd qu'ailleurs : une grande partie des cartes fait retrouver ses propres
mots, et l'apprentissage vise à **savoir le citer** (termes clefs, formules
clefs, phrases clefs quand il y en a).

Ces unités vivent dans la piste **Textes** de Marx, de Plotin et de La vie, et,
dans le Hors-programme, dans la piste du domaine. Pour le reste
(clarté de `sentence`, autonomie de chaque carte, règles éditoriales), les
principes de `content/philosophie.md` s'appliquent, avec les écarts décrits
ci-dessous.

**La date dans le titre.** Chez Marx, le titre d'une unité de texte finit
par sa date entre parenthèses, « Le travail aliéné (1844) » : la piste Textes
(`order: chronological` dans `course.yaml`) se range d'elle-même par cette
date, quel que soit l'ordre de `units:`, qui ne départage que les textes de
la même année ; la compilation refuse un titre sans date. Pour une période,
« (1857-1858) », c'est la première année qui compte.

**Le titre chez Plotin.** Il finit par le traité et le chapitre, sans l'ordre
de Porphyre : « La libre inclinaison de l'âme (traité 6, chap. 5) »,
« L'âme au rang moyen (traité 6, chap. 7-8) ». L'ordre de Porphyre reste, entre
crochets, dans le `group` (« Traité 6 [IV, 8] : … »).

## La référence

Le `subtitle` d'une unité de texte est sa **référence**, affichée en tête de
chacun de ses exercices : le titre de l'œuvre en italique, puis la place du
passage. « *Éthique*, I, Appendice » ; chez Plotin, « Traité 7 (*titre du
traité*), chap. 2, l. 27-48 » ; l'ordre de Porphyre, s'il y figure, est entre
crochets (« Traité 7 [V, 4] ») et ne se trouve jamais dans une réponse. Il est donc obligatoire, et complet à lui seul.
Quand l'unité articule plusieurs textes, le `source` d'un paragraphe, écrit de
même, le remplace sur ses exercices.

## Le déroulé

Chaque unité suit le même schéma :

1. **Pas de présentation** (`intro` sur l'unité) : le champ existe, et
   s'afficherait en tête du premier rappel et du texte intégral, mais une
   unité-texte n'en porte pas (retiré le 2026-11-28) : la situation du texte va
   dans le rappel de la première leçon d'introduction.
2. **Des leçons d'introduction, dès que le texte est difficile ou que la
   matière fournie le permet** (`<id>-i1`, `<id>-i2`…, `passage` avec
   `label: "Introduction"` et sans `text`) : un rappel qui donne le problème
   et les débats nécessaires pour comprendre le texte, puis des
   cartes-explication. On ne fait pas apprendre par cœur un texte qu'on ne
   comprend pas encore. **Pas de leçon consacrée aux notions** : chacune
   s'introduit au fil des leçons, dans un encadré `? Terme : définition` (le
   terme prend toujours une majuscule à sa première lettre) du
   rappel de la leçon où le texte s'en sert pour la première fois, et ses
   cartes vont dans cette leçon (demandé par l'utilisateur sur `n1863`).
   **La question, la thèse et la problématique ne s'annoncent pas comme
   telles** (ni « Sa thèse : » ni « Sa problématique : ») : elles s'énoncent
   directement (voir la skill `unite-texte`, § 3).
   **Les introductions forment d'office une parenthèse** (2026-12-01) : on
   peut les sauter d'un coup, leurs cartes attendant le rattrapage de l'unité.
   Aucune clé `aside:` à leur écrire.
3. **Une leçon par paragraphe ou par segment** (`§1`, `§2`…), dans l'ordre du
   texte, au grain que fixe le niveau de l'unité (voir « Trois niveaux »
   plus bas). Chacune
   présente d'abord le passage cité en entier, **suivi de son explication**
   (`notes` : ce que dit le paragraphe, comment il s'articule, les pièges),
   puis ses cartes, **jouées dans l'ordre écrit** (jamais mélangées) :
   - d'abord les **cartes-citation** : le fragment cité, avec un trou sur un
     terme, une formule ou une phrase clef ;
   - puis les **cartes-explication**, elles aussi à trou, qui font trouver une
     information centrale sur ce fragment (sa portée, ce qu'une image veut
     dire, le contresens à éviter).

   **Chaque morceau se situe par rapport aux autres** (2026-12-03) : en tête
   du rappel, après la thèse, une question en gras propre au passage, puis son
   rôle argumentatif précis dans l'économie du texte, proche (paragraphe,
   section) et lointaine (œuvre) : ce qu'il permet pour la suite, pourquoi
   maintenant, dans quel but (2026-12-04), avec une carte-explication (skill
   `unite-texte`, § 4 ; modèles `platon-phedre-ame`, `kant-crp-espace`).
4. **Une ouverture, facultative** : un court prolongement hors du texte (un
   autre texte de l'auteur, la postérité d'une formule), traité comme un
   paragraphe de plus, avec son propre texte et au moins une carte.
5. **Des leçons de prolongement, facultatives** (`<id>-o1`, `<id>-o2`…,
   `passage` avec `label: "Prolongement"` et sans `text`) : le pendant des
   leçons d'introduction, après les paragraphes. Un rappel et des
   cartes-explication pour ce que le commentaire développe après le texte,
   sans citer de passage : un exposé de fond, une notion voisine, la
   conclusion d'un essai. Pour faire apprendre un autre texte, préférer
   l'ouverture.

**La mise en forme du texte cité** suit celle de l'original : `*italique*`,
`**gras**`, `__souligné__` s'écrivent dans `text` comme dans un rappel, et
s'affichent partout où le texte est lu. Dans l'éditeur, le texte s'écrit tel
qu'il se lira, sans marqueurs : boutons G, I, S, m (ou Ctrl+B, Ctrl+I, Ctrl+U,
Ctrl+Maj+I) sur la sélection ; un second appui retire la mise en forme.

**Surligner le texte cité** : le marqueur de couleur des rappels,
`{amber}…{/amber}`, s'écrit dans `text` et s'y lit comme un coup de
surligneur (un fond teinté sous les mots), partout où le texte est montré :
leçon, extraits d'un rappel fragment par fragment, « Revoir le rappel »,
« Lire le texte ». Il ne traverse jamais une ligne vide (un marqueur par
alinéa), et `npm run content:check` refuse un marqueur jamais fermé. Il se
pose dans l'éditeur, sans rien taper (voir « Dans l'éditeur visuel »). Les
cartes n'en portent pas : leurs phrases citent les mots seuls. **Les
surlignages sont ceux de l'utilisateur** : une réécriture de l'unité les
reporte, comme ses autres mises en relief, et on n'en ajoute pas de soi-même.

**« Ouverture » et « prolongement » sont réservés aux élargissements** à
propos de l'ensemble du texte, hors de l'extrait. Le dernier paragraphe de
l'extrait ne s'appelle jamais ainsi, ni dans son libellé, ni dans son titre, ni
dans les commentaires de l'unité : c'est un paragraphe comme les autres
(« conclusion », « dernier moment »…).

Une leçon de texte sans `text` qui n'est ni une introduction ni un
prolongement est signalée par `npm run content:check` : elle disparaîtrait de
« Lire le texte ».

Un paragraphe peut être sauté s'il ne mérite pas d'être appris : ses voisins
gardent leur numéro (§2 puis §4).

## Trois niveaux

Une unité de texte s'écrit à l'un de trois niveaux, que dit le champ `depth`
de l'unité (`approfondie`, `normale`, `allegee` ; absent, `normale`). Le
niveau change **le grain du découpage et l'ampleur du commentaire, jamais la
rigueur** : à tous les niveaux, rien n'est affirmé sans être justifié, et
chaque « donc », chaque prémisse implicite du passage expliqué est dépliée
(voir la skill `unite-texte`, § 4, « Le rappel »). Le niveau se choisit d'après le texte,
non d'après le temps dont on dispose (décidé avec l'utilisateur le
2026-11-26).

| | Approfondie | Normale | Allégée |
|---|---|---|---|
| Pour quel texte | dense et central : chaque mot compte, on pourrait avoir à l'expliquer | le cas ordinaire | peu à expliquer et à commenter ; le but est surtout de l'apprendre par cœur |
| Modèle | `n1863` (Marx), `t34c13` (Plotin) | `m1844` à `m1844e` | à venir |
| Une leçon pour | un segment de phrase (une proposition, une incise) | une ou deux phrases | un paragraphe ; s'il est trop long, une, deux ou trois phrases |
| Le rappel | interroge chaque mot (« pourquoi ce mot, cette tournure, cet ordre ? ») jusqu'à sa conclusion | interroge chaque phrase : ses mots décisifs, ses prémisses implicites, son articulation avec la précédente | donne la structure argumentative du passage (thèse, raisons, « donc », ce qui est posé et ce qui est déduit), pour le comprendre vite et facilement ; pas les mouvements du texte |
| Notions, exemples | un encadré pour chaque notion, un exemple pour chaque question | un encadré pour chaque notion nouvelle, un exemple par leçon | les notions sans lesquelles on ne comprend pas ; un exemple si le passage est abstrait |
| Autres textes de l'auteur | cités et expliqués : en quoi ils éclairent la phrase | cités quand ils éclairent | seulement s'ils sont indispensables |
| Cartes-explication | nombreuses (une par question du rappel, environ) | quelques-unes par leçon | 4 à 8 par leçon (voir ci-dessous) |

**Une unité allégée garde 4 à 8 cartes-explication par leçon** (décidé avec
l'utilisateur le 2026-12-02). Plus l'unité est allégée, plus chaque leçon
condense de texte : le rapport entre texte et explication baisse déjà de
lui-même, il n'y a donc pas à réduire en plus le nombre de cartes-explication.

**Les leçons d'introduction ne dépendent pas du niveau**, mais du texte
seul : y a-t-il beaucoup à savoir pour le comprendre (ce qui le précède, le
débat où il entre, des notions qu'il suppose) ? Un texte allégé peut avoir
deux leçons d'introduction, un texte approfondi une seule, ou aucune si le
texte se comprend de lui-même.

**Changer de niveau sans perdre la révision.** On peut reprendre une unité à
un niveau supérieur (une allégée devenue normale, une normale devenue
approfondie) : on redécoupe les leçons, et les cartes-citation gardent leurs
identifiants, recentrées sur leur nouveau segment, ainsi que les
cartes-explication dont le contenu ne change pas (refonte de `m1844` à
`m1844e`, 2026-11-22 et 23). Des leçons consécutives d'un même paragraphe
portent le même `label` et le même `part` : « Lire le texte » les recoud
en un seul paragraphe.

## Le format

```yaml
id: n1841
title: Note sur les disciples de Hegel (1841)
subtitle: Thèse de doctorat, Ire partie, chapitre 4, note 2
lessons:
- id: n1841-p1
  title: "Contre l'explication morale du système hégélien"   # intitulé du §
  passage:
    label: "§1"                    # repère affiché (« §1 », « Ouverture »)
    text: "C'est par pure ignorance que les disciples de Hegel…"   # le § en entier
  points:
  - id: n1841-p1-1
    fragment: "1/3"                # le paragraphe est cité en trois morceaux
    sentence: "« C'est par ___ que les disciples de Hegel… »"
    answer: "pure ignorance"
  - id: n1841-p1-2
    fragment: "1/3"
    sentence: "« … par ___ et autres choses semblables, en un mot : ___. … »"
    answer: "l'accommodement ; moralement"   # un trou, une réponse, dans l'ordre
  - id: n1841-p1-9                  # carte-explication : pas de `fragment`
    sentence: "Quand Marx dit que les disciples expliquent Hegel « en un mot : moralement », …"
    answer: "convenance"
```

- **`passage`** fait d'une leçon de grammaire une leçon de texte : c'est lui qui
  déclenche l'ordre gardé, l'en-tête de carte et le texte intégral.
  `passage.text` est le paragraphe tel qu'il est cité, sans guillemets autour ;
  une ligne vide y sépare deux alinéas. **Dans un dialogue** (Platon, Plotin),
  chaque réplique, ouverte par son tiret, fait son propre alinéa (2026-12-04) ;
  les tirets d'incise restent dans la phrase. Quand l'édition nomme le
  personnage (Brisson : « SOCRATE », « CRITON », « [LOIS] »), son nom en
  capitales est suivi de deux-points : « SOCRATE : … », « LES LOIS : … »
  (2026-12-05, `m7`, `p1`) ; les cartes-citation, sur une ligne, gardent ces
  noms et ces deux-points.
- **`fragment`** (« 1/3 ») ne sert que lorsqu'un paragraphe est trop long pour
  tenir sur une carte et se cite en plusieurs morceaux. Il s'affiche en tête de
  carte (« §1 · 1/3 »), jamais dans `sentence`. Une carte-citation porte le
  fragment entier, entre `«…»`, même si elle n'en teste qu'un morceau.
- **Plusieurs trous par carte** sont permis ici, à la différence des autres
  leçons (voir `content/philosophie.md`) : `answer` donne leurs réponses dans
  l'ordre, séparées par `;`. Si le nombre de réponses ne correspond pas au
  nombre de trous, toute la réponse va dans le premier trou.
- **Choisir les trous avec pertinence** : le trou porte sur ce qu'il faudrait
  restituer en citant la phrase : d'abord sa thèse (« ___ est celle qui
  traduit la vertu qui reste » : « la vie la plus heureuse »), puis ce que le
  commentaire désigne comme décisif, fût-ce une modalité (« à titre
  secondaire », cœur du passage selon Bodéüs) ; jamais une remarque de
  méthode, un mot que le contexte fait deviner, ni une carte en double. Des
  cartes qui se recoupent restent utiles quand elles varient les trous ou
  font apprendre une citation pas à pas (A, puis A+B, puis A+B+C).
  Règles détaillées dans la skill `unite-texte`.
- **La quantité de cartes-citation varie avec le texte**, et se demande par
  niveau, même une fois l'unité faite : 1, les formules à citer (jusqu'à 25 %
  des mots dans un trou) ; 2, l'essentiel (35 à 50 %) ; 3, large (65 à 80 %) ;
  4, par cœur (90 % au moins). **Le taux de base est de 20 à 30 %**, ajusté
  d'après le texte, sauf exceptions : il n'est que rarement utile d'apprendre
  beaucoup de citations. Détail dans la skill `unite-texte`, § 5, « Le
  niveau de citations » ; mesure : `couverture.mjs`, dans le même dossier.
- **Rappels** : jamais d'italique à l'intérieur d'un gras
  (`**L'*Éthique* dit…**`) ; l'analyseur ne sait pas les imbriquer et affiche
  les astérisques.
- **Unité sans rappel** : `notes` est facultatif sur une leçon de texte. Une
  unité peut ne porter, dans un premier temps, que le paragraphe (`passage.text`)
  et ses cartes-citation, pour apprendre les citations avant d'écrire les
  explications : la leçon s'ouvre sur le paragraphe seul (sans titre
  « Explication »), puis joue ses cartes. Le rappel s'ajoute plus tard sans rien
  changer d'autre. Une leçon sans rappel, sans paragraphe ni introduction
  s'ouvre directement sur ses cartes.
- **Rappel fragment par fragment** : un long paragraphe peut expliquer ses
  extraits un à un. Le rappel commence par une vue d'ensemble, affichée avec
  le paragraphe entier ; puis une ligne `=== k Intitulé` ouvre la section de
  l'extrait qui commence au fragment k, affichée juste avant ses cartes, sous
  son intitulé, avec le texte qu'elle couvre (du fragment k jusqu'à la
  section suivante). Chaque extrait range ses cartes-citation puis ses
  cartes-explication. Exemple : *D'un enfant monstrueux* (La vie).
- **Est carte-citation** toute carte qui porte un `fragment`, ou qui tient
  tout entière entre « » ; une carte-explication qui s'ouvre sur une citation
  continue après le ». C'est ce que le mode « Citations » garde (voir plus
  bas).
- **Pas de minimum de trois points** : une ouverture peut n'en avoir qu'un.
- **Pas de limite de longueur pour `answer`** : une carte-citation peut faire
  retrouver une phrase entière.
- **Une carte-explication dit à quoi elle sert** : un exemple, une définition
  ou un terme grec s'ouvre sur ce qu'il montre dans le raisonnement du texte
  (« Les biens extérieurs sont la matière de l'action, non ce qui fait sa
  valeur : le vice en a besoin autant que la vertu. Sans argent… »), et le
  rappel de la leçon le dit aussi. Voir `content/philosophie.md`, « Test de
  clarté pédagogique de `sentence` ». Modèle : `m8-i2-13`, `m8-i2-14`.

## Une unité, plusieurs textes

Un commentaire articule parfois deux textes d'un même auteur autour d'une
seule démonstration (l'un cité, expliqué, puis repris pour illustrer l'analyse
de l'autre) : les séparer en deux unités couperait ce va-et-vient, et
répéterait dans chacune la thèse commune qui les tient ensemble. Dans ce cas,
une seule unité peut les citer l'un après l'autre, à condition que chaque
paragraphe porte sa référence propre dans **`passage.source`** (l'ouvrage
cité, par exemple `"Discours sur l'origine de l'inégalité"` ou `"Du contrat
social, I, 8"`) :

```yaml
lessons:
- id: <id>-l1
  title: "…"
  passage:
    source: "Discours sur l'origine et les fondements de l'inégalité"
    label: "Fragment 1"     # voir plus bas : pas de §n ici
    text: "…"
- id: <id>-l4
  title: "…"
  passage:
    source: "Du contrat social, I, 8"
    label: "§1"
    text: "…"
```

`source` s'affiche avec `label`, dans « Lire le texte » (un repère sépare
visuellement le passage à un nouvel ouvrage) comme en tête de carte, y compris
en révision : sans lui, deux fragments d'œuvres différentes portant le même
repère (deux « §1 », par exemple) seraient indiscernables une fois la carte
détachée de sa leçon.

**Le repère change de nature avec l'ouvrage**, et recommence à chaque fois
qu'on change de texte : rien n'oblige `label` à suivre `§1, §2…` d'un bout à
l'autre de l'unité. Un texte au découpage en paragraphes reconnu (le Contrat
social, par exemple, dont les chapitres sont courts et numérotés dans les
éditions de référence) garde `§1`, `§2`… Un texte qu'on ne cite pas
habituellement par paragraphe (le Second Discours, par exemple), ou dont
l'extrait est fragmenté sans suivre les alinéas du texte, prend un repère qui
ne prétend à aucune réalité textuelle — `"Fragment 1"`, `"Fragment 2"`… —
plutôt qu'un faux `§n`.

## Un paragraphe en parties

Une explication très détaillée d'un paragraphe long (le Chapitre VI de Marx,
`n1863`) le découpe en **mouvements**, chaque mouvement en **trois ou quatre
parties**, et chaque partie en **plusieurs leçons**, une par phrase ou groupe
de phrases à expliquer : un repère par mouvement donnerait trop de leçons au
même repère. Le repère nomme la partie : quand l'unité n'analyse qu'un seul
paragraphe, `"1.1"`, `"1.2"`… `"3.4"` (mouvement, puis partie), sur le
découpage de l'explication écrite (le Claude Doc de l'utilisateur, où les
mêmes numéros intitulent les parties) ; quand elle en couvre plusieurs, le
paragraphe et la partie, `"§103 (1)"`, `"§103 (2)"`… Chaque leçon cite
seulement la portion qu'elle explique, dans `passage.text`, et porte
l'intitulé de sa partie dans **`passage.part`**, le même pour toutes les
leçons de la partie :

```yaml
- id: n1863-p3
  title: "« Par conséquent » : la domination de la chose sur l'homme"
  passage:
    label: "1.3"
    part: "La domination de la chose sur l'homme"
    text: "La domination du capitaliste sur le travailleur est par conséquent…"
```

« Lire le texte » regroupe les leçons consécutives de même repère, même
`part` et même `source` en une seule section, intitulée par `part`, leurs
portions mises bout à bout : le paragraphe s'y relit d'un tenant. En leçon et
en révision, la carte garde le repère de sa partie et le titre de sa leçon.
Une leçon sans `part` reste, comme avant, une section à elle.

## Dans l'app

- La carte se joue au choix en **révélant la réponse puis en s'auto-évaluant**
  (par défaut, comme une flashcard), ou en **l'écrivant**. L'apprenant bascule
  sur la carte elle-même, et son choix vaut ensuite pour toutes. En mode écrit,
  une réponse jugée fausse peut être rattrapée par « J'avais bon ».
- **« Lire le texte »**, sur la carte de l'unité dans la bibliothèque, ouvre à
  tout moment l'introduction et tous les paragraphes à la suite.
- En révision, une carte revient seule, avec l'en-tête de son paragraphe.
- **Les cartes composées attendent leurs membres.** Une carte-citation dont le
  trou contient ceux d'autres cartes du même fragment, à la même place (la
  proposition après ses mots clefs, la citation entière après ses
  propositions), ne s'interroge qu'une fois ces membres réussis : en séance,
  elle passe derrière un membre manqué ; en révision, elle amène avec elle les
  membres non sus ; un membre remis à plus tard l'emporte avec lui. Rien à
  écrire : le lien se lit sur les cartes (`src/engine/cascade.ts`), il suffit
  que leurs phrases citent le même texte, mot pour mot.
- Une longue réponse manquée (plus de soixante caractères) peut passer sans
  recopie : « Passer la réécriture », ou Entrée sur le champ vide.
- **« Citations »**, interrupteur dans l'en-tête d'une leçon qui cite un
  texte : allumé, il saute en direct les cartes-explication et les rappels de
  fragment, et le paragraphe s'affiche sans son rappel ; le réglage vaut
  ensuite pour les leçons suivantes. Une leçon sans carte-citation
  (introduction, prolongement) ne montre pas l'interrupteur. Les révisions ne
  changent pas.

## Ponctuation

Les tirets cadratins (—) sont gardés à l'intérieur des guillemets français,
parce qu'ils appartiennent au texte cité. Partout ailleurs, on les remplace
(virgule, deux-points, parenthèses). `npm run content:check` ne signale que
ceux qui sont hors citation.

## Dans l'éditeur visuel

L'éditeur (`npm run dev`, puis `/#/editeur`) sait créer une unité de texte à
la main, sans toucher au YAML.

« + Nouvelle unité » demande d'abord le genre de l'unité (classique ou de
texte), puis, dans le même formulaire, la référence, la présentation et le
repère de la première leçon (`§1`, `Introduction`, `Prolongement`…). Chaque leçon d'une unité
de texte gagne un onglet **Texte** : on y colle le paragraphe dans son cadre, un champ
« Référence » facultatif y renseigne `passage.source` (utile seulement si
l'unité articule plusieurs textes, voir plus haut), puis on
sélectionne le morceau à faire retrouver et « Trouer dans sa phrase » (ou
« dans tout le paragraphe ») crée la carte-citation correspondante. Dans
l'onglet Exercices, chaque carte porte son genre (citation ou explication) et
son repère de fragment, et « Trier : citations d'abord » regroupe les
cartes-explication en fin de leçon.

**Le texte cité** s'écrit dans un seul cadre, en tête de l'onglet Rappel comme
dans l'onglet Texte, tel qu'il se lira : sa barre porte les mises en forme et
les couleurs du rappel, une couleur y étant un surlignage. On sélectionne des
mots, puis on touche une couleur ; la même couleur, retouchée, l'efface.
Ctrl+Z annule. Dans l'onglet Texte, la même sélection sert à créer une
carte-citation, sous le texte. Tout s'enregistre avec la leçon.

Pour une longue liste déjà écrite (au format Quizlet : une carte par ligne,
`recto :: verso`, voir la skill `unite-texte`, § 7),
« ⇪ Importer une liste… » sous l'unité découpe la liste en leçons d'après les
préfixes `§n, Intitulé :`. Le découpage se retouche avant création : « ✂ Couper
ici » entre deux cartes, « Fusionner avec la précédente », repère et titre de
chaque leçon, texte du paragraphe reconstitué depuis les cartes-citation (deux
cartes qui ne redonnent pas le même texte sont signalées). Sans préfixe `§n`,
les leçons sont numérotées d'office à partir de « Premier § » (1 par défaut) :
un extrait qui commence au paragraphe 27 de son chapitre se règle sur 27, et
ses leçons deviennent §27, §28… ; un repère retouché à la main n'est pas
renuméroté. Les repères suivent la numérotation du chapitre, pas celle de
l'extrait (voir *Montaigne : la force de la tradition*, §27 à §37).
