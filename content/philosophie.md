# Écrire une leçon de philosophie

Ce document adapte au format YAML de `content/README.md` les principes de la
skill **quizlet-fiche-sep**, conçue pour transformer un article de la Stanford
Encyclopedia of Philosophy (SEP) en fiches de révision à réponse unique. Les
quatre cours philosophiques (Hors-programme, La vie, Plotin, Marx) écrivent
tous leur contenu selon ces principes : ce fichier prime sur toute habitude
héritée de Cartolang, l'application de vocabulaire dont Cartophilo est issu.

**Décision de `kind` (referme le point ouvert dans `CLAUDE.md`) :** toutes les
pistes des quatre cours philosophiques utilisent `kind: grammar`, jamais
`vocab` ni `conjugation`. Le moteur grammar ne produit que deux exercices :
un rappel de cours (`notes`), puis une phrase à trou. C'est exactement le
format voulu, et à la condition suivante près, il exclut mécaniquement
l'association et le QCM, ce que `CLAUDE.md` demandait déjà pour Glossaire et
Repérage et qui vaut maintenant pour toutes les pistes philosophiques (hors
deux exercices qui portent sur un ensemble fermé : les tableaux à trous, et le
grand exercice de révision du glossaire, qui fait associer chaque notion à sa
définition et à son terme grec, voir `definitions.yaml` et la skill
`glossaire`) :

> **Ne jamais renseigner `options` sur un point de grammaire philosophique.**
> Avec `options`, l'exercice se joue en partie en banque de formes (un choix
> parmi des propositions, donc un QCM déguisé) ; sans `options`, il se joue
> toujours au clavier. `npm run content:check` signale tout point d'un cours
> philosophique qui porte `options` (voir plus bas).
>
> **Ne jamais renseigner `translation` sur un point de grammaire
> philosophique.** Ce champ existe pour l'apprentissage d'une langue
> (traduction dans la langue de l'apprenant) ; il n'a pas de sens ici, et sa
> présence changerait l'énoncé montré (voir `GrammarCue` dans
> `src/engine/exercises.ts`).

## Règle d'or : un point, une réponse unique et exacte

Chaque point de grammaire (`sentence` / `answer`) a une réponse unique,
jamais paraphrasable. `answer` est toujours l'une de ces natures : un terme
technique, un nom propre (auteur, commentateur, titre d'œuvre), une référence
textuelle précise (partie, section, paragraphe), ou un chiffre. Jamais un
résumé ni une reformulation de l'idée posée par `sentence`.

Avant d'écrire un point, se demander : « quelqu'un qui connaît le texte par
cœur écrirait-il cette réponse avec exactement ces mots, ou pourrait-il
l'exprimer autrement ? » Si la seconde réponse est possible, restructurer le
point plutôt que de le garder tel quel.

Ce test est le plus dur à respecter sur les points qui portent un
raisonnement (une objection, une thèse défendue, la raison d'un échec
argumentatif) : le réflexe naturel est d'y écrire une réponse qui résume ou
explique. Ce contenu ne doit pourtant jamais être évité (les thèses et
objections centrales méritent le plus d'être retenues), mais construit dès
la rédaction comme un texte à trou : `sentence` pose tout sauf un mot ou un
groupe de mots pivot, `answer` est ce mot. Quand un point est dense ou
important mais qu'aucune réponse non paraphrasable ne se dégage
naturellement, préférer un trou qui isole un mot ou groupe de mots précis
plutôt que de forcer une réponse floue ou d'abandonner le point.

## Test de clarté pédagogique de `sentence`

Au-delà de l'exactitude de `answer`, chaque `sentence` doit permettre de
comprendre, à sa seule lecture, pourquoi ce point mérite d'être su : quel
problème il résout, quel enjeu de l'argumentation il éclaire. Un `sentence`
qui se contente de demander un fait isolé (« Kant appelle ___ la faculté de
juger le particulier sous l'universel. ») sans jamais indiquer sa portée est
insuffisant, même si `answer` est correct et non paraphrasable.

Avant de valider un point, se demander : « en le relisant dans six mois sans
le contexte de sa rédaction, est-ce que je comprends pourquoi il compte ? »
Si la réponse est non, développer `sentence` (au besoin sur plusieurs
phrases) pour restituer cet enjeu, quel que soit le type de point concerné.
`explanation` peut ajouter un complément (référence précise, mise en
perspective), mais ne dispense jamais `sentence` de porter seul l'essentiel
de la clarté : c'est `sentence` qui s'affiche d'abord, et il arrive qu'on
retrouve un point sans jamais dérouler son `explanation`.

## Autonomie de chaque carte

Une carte se réaffiche seule : la révision espacée la présente hors de
l'ordre où elle a été écrite, sans les cartes voisines ni le rappel sous
les yeux, parfois des semaines plus tard. `sentence` ne doit donc jamais
dépendre d'un repère posé ailleurs et non répété :

- **ni un ordinal renvoyant à une énumération tue**, du genre « la deuxième
  raison » ou « le second moment », sans dire de quoi il s'agit. Quand le
  texte source énumère plusieurs éléments (trois raisons, quatre moments,
  deux lectures) et qu'une carte en isole un, `sentence` doit nommer
  l'ensemble en même temps que le rang : « La deuxième des trois raisons
  kantiennes en faveur de… tient à ce que… », jamais « La deuxième raison
  tient à ce que… » tout court ;
- **ni un démonstratif renvoyant à une notion posée ailleurs**, du genre
  « cette distinction », « ce principe » ou « cette thèse », sans la
  rappeler en quelques mots au passage.

Avant de valider, se demander : « si cette carte apparaît seule, est-ce que
je sais de quoi « la deuxième » ou « cette distinction » parle, sans avoir
vu aucune autre carte de la lesson ? » Si la réponse est non, développer
`sentence` jusqu'à ce qu'elle tienne debout seule.

## Le relief dans la carte

Une carte dirige l'attention comme un rappel : `sentence` porte sa propre mise
en relief, dans toute carte de Cartophilo (tiré des retouches de l'utilisateur
sur `arvie1`, le 2026-11-06) :

- **le gras sur la notion interrogée**, celle dont la carte demande le terme
  grec, la définition ou un élément : « la **croissance** se dit en grec
  *___* », « la **vie** est l'ensemble des conditions… » ; et sur les éléments
  décisifs que la phrase donne sans les demander (« penser sa vie » et
  « décider de sa manière de vivre », raisons de la singularité de l'homme) ;
- **le souligné sur la question à laquelle répond le trou**, le cadre de la
  thèse : « __Pour un vivant, se mouvoir__, c'est réaliser les mouvements que
  sa ___ suppose », « __Parmi les vivants, l'homme se singularise par__ la
  ___ ». Le gras peut s'y loger (`__Pour un vivant, **se mouvoir**__`) ;
- **le relief peut toucher le trou, et même l'enjamber** : la phrase s'analyse
  entière, trous compris (`RichGaps`, `src/components/session/RuleNote.tsx`),
  de sorte que « __placent l'individu sous la__ ___ » comme « __sous la ___
  d'autrui__ » s'affichent bien ;
- **le trou sur le groupe qui compte**, pas sur son mot le plus faible :
  « le ___ (*alloiôsis*) », réponse « changement qualitatif », plutôt que « le
  changement ___ » ; « entre ___ », réponse « la nature et l'art », plutôt que
  le pôle secondaire « l'animé et l'___ ». **Dès que `answer` nomme une
  notion ou une formule à plusieurs mots qui ne se reconnaît que prise
  ensemble** (un concept et son qualificatif : « individu égoïste »,
  « personne morale », « l'être générique » ; une formule citée :
  « l'ensemble des rapports sociaux »), **le trou couvre le groupe entier**,
  y compris son premier mot quand celui-ci, pris seul, semble trop général ou
  trop faible pour mériter d'être caché (« individu », « personne », « être »,
  « essence », « ensemble ») : ce mot fait partie du nom, pas de l'habillage
  de la phrase qui l'amène. Le test : isolé, `answer` serait-il reconnu comme
  le nom complet de la chose, ou seulement comme un fragment qui ne prend
  sens qu'avec les mots laissés hors du trou ? Dans le second cas, élargir le
  trou. Ainsi, pour la formule des *Thèses sur Feuerbach*, tester
  « l'essence humaine est ___ », réponse « l'ensemble des rapports sociaux »,
  jamais « l'ensemble des ___ », réponse « rapports sociaux » (retouche de
  l'utilisateur sur `ali1-l2`, 2026-11-13).

## Ce qu'on interroge

**D'abord l'idée directrice de la leçon.** La thèse que la leçon défend, ou
l'idée qui la commande (la phrase d'ouverture en gras, ce que le rappel met
en coral dans son premier paragraphe), est ce qu'il faut retenir en premier :
elle a toujours sa carte, la première de la leçon, et souvent deux (la thèse,
puis sa raison). Une leçon dont toutes les cartes portent sur ses exemples, ses
noms et ses termes, sans que sa thèse soit jamais demandée, est manquée, même
dense. Ainsi, pour « L'art n'est pas la nature : Pandore, Dédale, Talos », la
carte « __La distinction de la nature et de l'art fait écho aux mythes
grecs__, où **le sommet de l'art** serait d'___ la vie à ses productions »
passe avant Héphaïstos, Pandore et Talos (retouche de l'utilisateur sur
`arvie1-l2`, 2026-11-06). De même, chaque paragraphe dont l'ouverture en gras
énonce une thèse a la sienne.

Un rappel bien mis en relief désigne lui-même ce qui mérite une carte : ses
termes (violet), les éléments d'une définition (amber), les membres d'une
opposition (vert et rouge), ce qui est établi (coral), ses citations (teal),
les termes grecs **au centre du propos** (blue). Une énumération qui compte
(les quatre mouvements naturels des vivants) se décline en une carte par
membre. Mais **on n'interroge pas tout** :

- **pas de carte redondante** : faire deviner « physicien » quand une autre
  carte fait deviner *phusikos*, ou « nature » quand la phrase d'une voisine
  la donne ; la carte la plus riche suffit ;
- **pas de terme grec en marge du propos** (*bios* / *zôè* dans une leçon sur
  le principe interne de mouvement) ; un terme grec n'appelle sa carte que
  quand la leçon le travaille ;
- **pas de carte qui redit un tableau** : ses colonnes exercées (banque, case
  seule) l'interrogent déjà ; une carte n'y revient que pour ce que le tableau
  ne dit pas (la raison, l'exemple, la citation) ou pour une colonne que ses
  exercices laissent de côté (`tables:` dans la leçon) ;
- **pas de détail secondaire** (un titre d'ouvrage moderne cité en passant,
  un acteur mineur d'un mythe, une pagination de second rang) ;
- **pas de répétition d'une leçon à l'autre dans une même unité** : un terme
  ou une thèse interrogé dans une leçon ne l'est pas de nouveau dans la
  suivante, même tiré d'une autre citation (*auxesis* en leçon 1 : pas
  d'*auxèsin* en leçon 5).

**Une carte à plusieurs informations importantes se dédouble** (règle de
l'utilisateur, 2026-11-30, tirée de ses retouches sur `ea1` et `vies1`,
appliquée à « Kant : l'esthétique » et à La vie > Manuel) : la même phrase,
juste après l'originale, avec le trou sur une autre information, la première
réponse reprenant sa place dans la phrase. Ainsi, après « __c'est dans les
jugements portant sur la beauté__ ___ […] une faculté dotée de son principe
propre » (« naturelle »), vient « __c'est dans les jugements portant sur la
beauté naturelle__ […] une faculté dotée de ___ » (« son principe propre »,
`ea1-l1-p16`). Se relit dès le premier jet, carte par carte : thèse et raison,
deux pôles, les membres d'une énumération, la notion et sa définition, le
terme et l'œuvre où il se dit.

- le trou dédoublé porte sur une information **qu'aucune autre carte de la
  leçon ne demande** : ce n'est alors pas une redondance. Un détail secondaire
  ne se dédouble pas ;
- **le relief se déplace avec le trou** : gras sur la notion que la nouvelle
  carte interroge, souligné, bien refermé, sur la question à laquelle elle
  répond (« Le relief dans la carte ») ;
- **la phrase ne souffle pas la réponse**, ni dans un titre, ni dans un mot qui
  la contient (« vertébrés » dans « invertébrés ») ; elle peut se raccourcir
  autour du nouveau trou ;
- un seul `___`, une réponse courte, le groupe entier ; l'`explanation` (la
  référence) se reporte ;
- l'originale garde son identifiant (la révision espacée s'y rattache), la
  nouvelle en prend un à la suite (`…-p3b`).

**Toute citation de l'auteur étudié s'apprend, avec sa référence** (règle de
l'utilisateur, 2026-11-21, pour toute unité) :

- chaque citation du rappel a ses cartes sur ses mots clefs et ses locutions
  importantes (ce qui est en teal) ;
- une citation importante se fait apprendre **en entier, étape par étape**,
  comme dans les unités-textes : un trou par morceau qui compte, la citation
  répétée à chaque carte (voir « Citation » plus bas et `content/textes.md`) ;
- **si je cite, je sais ce que je cite** : toute citation qu'on fait apprendre
  a aussi sa carte de référence, la citation donnée (au besoin abrégée par
  « [...] ») et le trou sur l'œuvre ou son repère (« au ___ » : « troisième
  manuscrit ») ;
- la citation d'un **commentateur ou d'un auteur secondaire** (pas l'auteur
  classique étudié) n'appelle pas forcément de carte, ni sur elle ni sur sa
  référence : on ne l'interroge que si elle sert hors du rappel ;
- **ces cartes portent `citation: true`** (cartes à trou dans la citation, et
  cartes de référence) : c'est ce que garde l'interrupteur « Citations » d'une
  séance, leçon ou révision, qui saute alors les cartes-explication et le
  rappel (voir `isCitation`, `isExplanationOnly`). Sans ce champ, seule une
  carte tout entière entre « » compte comme carte-citation. Dans l'éditeur
  visuel, le badge « cit. / expl. » d'une carte l'inverse d'un clic. Fait pour
  ali1 à ali5 (2026-11-21).

Ordre de grandeur, pour un rappel du Manuel ou d'un cours SEP : une carte pour
60 à 120 caractères de rappel (`arvie1` : 83 cartes pour cinq leçons), soit
une quinzaine à vingt-cinq pour un rappel de quatre paragraphes. Un rappel qui en donne moins de dix est
presque toujours sous-interrogé.

## Six familles de points, dans l'ordre du texte source

Les points d'une leçon suivent l'ordre du texte source, sans en-tête indiquant
leur famille : la distinction ci-dessous sert à la rédaction, jamais à
l'affichage.

1. **Terminologique** : `sentence` décrit ou définit ; `answer` est le terme
   technique.
2. **Attributionnel (auteur du texte source, ou personnage d'un dialogue)** :
   `sentence` pose une thèse sans nommer son auteur ; `answer` est son nom.
   Savoir qui défend une thèse donnée est presque toujours essentiel et doit
   rester testé, sans restriction.
3. **Attributionnel (commentateur secondaire)** : `sentence` pose la thèse du
   commentateur ; `answer` est son nom, **uniquement** si son identité relève
   d'un débat interprétatif substantiel (plusieurs commentateurs en désaccord
   explicite sur ce point précis dans le texte source). Sinon, intégrer son
   nom directement dans `sentence` et faire porter `answer` sur autre chose
   (le concept, la thèse, un terme technique). Ne jamais construire de point
   attributionnel quand la source se contente de citer une liste
   bibliographique sans différencier la thèse propre de chaque auteur cité.
4. **Localisation** : `sentence` rappelle l'enjeu ou la fonction du passage
   dans l'argumentation d'ensemble, puis introduit le passage à localiser,
   **sans aucun repère de position** (ni « vers la fin », ni « juste après…
   »), et sans jamais tourner la phrase en question (« où situer ce
   passage ? » est proscrit ; préférer une phrase fluide intégrée : « dans
   ___, … », « passage qui se trouve ___ »). `answer` situe le passage
   textuellement, en allant du plus général au plus précis : l'œuvre, puis la
   partie ou le paragraphe numéroté, puis sa position dans ce mouvement du
   texte (par son avancement propre, début / milieu / fin, ou par rapport
   à un autre moment marquant proche).

   > **Toujours transposer un repère de passage donné directement par la
   > source.** Quand l'article ou le PDF qui sert de source à la leçon
   > indique explicitement où se situe un passage cité ou discuté, par un
   > repère qui se lit et se retient (un numéro de paragraphe : « §10 » ; un
   > chapitre ou une section nommée : « Fondements, Première section » ; une
   > pagination Bekker ou Stéphanus), ce repère n'est plus seulement
   > documentaire : il doit apparaître dans le rappel (`notes`), **et** être
   > testé par un point de localisation dédié (`sentence` fluide, sans
   > repère de position, un trou sur le repère lui-même comme `answer`,
   > éventuellement précédé du nom de l'œuvre quand la référence à elle
   > seule resterait ambiguë : « §10 » suffit si l'œuvre est claire par
   > ailleurs dans la leçon, « Critique de la faculté de juger, §10 » sinon).
   > **Abandonner** ce point sans en chercher un substitut quand la source ne
   > donne pas un tel repère pour ce passage précis. Une pagination d'édition
   > (Akademie ou autre) qui ne s'accompagnerait d'aucun numéro de paragraphe
   > ou de section nommée n'entre pas dans cette règle : ni assez lisible ni
   > assez mémorisable pour servir de réponse, elle reste au mieux une
   > décoration dans `explanation`, jamais dans `sentence` ni exigée dans
   > `answer`.
5. **Citation** : un blanc marqué `___` au milieu d'une citation reproduite
   fidèlement depuis le texte source (jamais reconstituée de mémoire). Pour
   un passage jugé particulièrement important, plutôt qu'un seul point,
   décliner la citation intégrale en série de plusieurs lessons de grammaire
   consécutifs : chaque point répète l'intégralité de la citation, seul le
   trou se déplaçant d'un point à l'autre, jusqu'à ce que toutes les clauses
   importantes aient été testées une à une. La répétition intégrale y est
   volontaire, elle ne compte pas comme redondance à élaguer.

   > **Un seul `___` par `sentence`, sauf nécessité syntaxique.** Une
   > carte à plusieurs trous existe (le moteur les gère, voir `splitGaps`
   > dans `src/engine/exercises.ts` : `answer` donne les réponses dans
   > l'ordre, séparées par ` ; `), mais elle reste exceptionnelle : on n'y
   > recourt que lorsque la phrase ne se laisse pas trouer en un seul point
   > sans devenir fausse ou boiteuse (deux termes coordonnés qui ne se
   > comprennent qu'ensemble : « la ___ qui refroidit et les ___ qui
   > agissent », réponse « neige ; remèdes »). Sinon, dès qu'une phrase
   > source teste plusieurs informations à la fois (une énumération, deux
   > termes grecs introduits ensemble, deux arguments cités côte à côte), la
   > décliner en autant de points que de trous, chacun ne portant qu'un
   > `___`, les autres blancs de la phrase d'origine étant remplis par leur
   > vraie valeur. C'est la même méthode que pour une citation cascade,
   > appliquée plus largement.

6. **Distinction** : `sentence` isole un pôle conceptuel par une question ou
   une phrase à trou (« Par opposition à la beauté libre, la beauté ___
   suppose un concept de la perfection de l'objet. ») ; `answer` est le terme
   correspondant.

### Arguments

Pour chaque argument central du texte, produire localisation + attribution +
citation + distinction si pertinent, en plusieurs points plutôt qu'un seul.
Si l'argument ne comporte pas de terminologie ou de distinction propre, le
développer via un point de localisation ou de citation plus étoffé :
`sentence` peut faire plusieurs phrases si nécessaire. Il est bienvenu qu'un
même point de connaissance fasse l'objet de plusieurs points de grammaire
(densité qualitative, pluralité d'informations à mémoriser) : la répétition
d'une notion entre lessons n'est pas un problème, du moment que les points
restent cohérents entre eux.

### Débats et positions rivales

Quand une section pose un débat interprétatif, le rappel (`notes`) de la
lesson qui le couvre l'expose d'abord avec le même soin pédagogique qu'on y
consacrerait à quelqu'un qui ne le comprend pas du tout, avec un exemple
concret qui montre ce qui distingue les positions, pas seulement une
reformulation abstraite. Une fois le débat exposé dans `notes`, les points
qui le pratiquent précisent explicitement qui défend chaque position : la
source le précise presque toujours, ne jamais laisser cette attribution
implicite dans `sentence`.

## Règles éditoriales

Ce qui ne doit jamais apparaître dans `sentence`, `explanation` ou `notes` :

- Une référence à la matérialité de la source (« selon l'article », « le
  texte dit que », « la SEP précise que ») : fusionner l'information
  directement dans la phrase. `npm run content:check` signale ces tournures
  (voir plus bas), mais la liste qu'il connaît n'est pas exhaustive : rester
  vigilant au-delà.
- Un renvoi interne flou (« cette distinction », « ce passage », « cet
  auteur ») quand il n'est identifiable que par le contexte de rédaction :
  remplacer par un descripteur autosuffisant. Un renvoi déjà borné par un
  chiffre ou un déterminant précis (« ces quatre moments », « les trois
  formules ») peut rester.
- Un point de localisation tourné en question (« Où situer… ? »).

**Terminologie :** ne jamais inventer un terme ou une étiquette pour désigner
une thèse ou une position si le texte source ne l'emploie pas lui-même.

**Langue étrangère (allemand, latin, grec) :** pour chaque terme technique
kantien en allemand introduit par le texte source (`Gesinnung`, `Achtung`,
`Verstand`…), produire deux points séparés : un où `answer` est la traduction
française retenue, un où `answer` est le terme allemand original. Ne jamais
mélanger dans un même `answer` une traduction et le terme original entre
parenthèses.

**Citations :** ne jamais inventer ni reconstituer de mémoire une citation ;
la reprendre telle que le texte source la donne. Le texte source de départ
(les deux articles de la Stanford Encyclopedia of Philosophy sur Kant) cite
déjà en anglais des passages traduits des œuvres allemandes de Kant : partir
de cette traduction anglaise pour en donner une traduction française fidèle
plutôt que d'aller chercher une édition française tierce non vérifiée par
cette session.

> **Ponctuation d'une citation reprise depuis une source externe (PDF,
> export Quizlet ou autre) :** l'entourer de guillemets français `«…»` ;
> si elle contient elle-même une citation ou une réplique de dialogue,
> garder cette dernière entre guillemets droits `"…"` (jamais `«…»` en
> double, imbriqué dans `«…»`). Et quel que soit le style de tiret que la
> source utilise pour ses propres titres ou séparateurs, le remplacer par
> une virgule ou un deux-points avant import : l'interdiction du tiret
> cadratin (—), plus bas dans cette section, vaut aussi pour le texte
> repris d'une source externe, pas seulement pour la prose composée pour
> cette leçon. `npm run content:check` échoue sur le premier tiret cadratin
> trouvé, d'où qu'il vienne.

**Signe de paragraphe :** `§` seul, même devant plusieurs paragraphes
(« § 2-3 », « aux § 76-77 ») ; jamais le signe doublé, qui est l'usage
anglais.

**Points laissés de côté :** si un point du texte source paraît important
mais n'est qu'effleuré (renvoi à une note, à une référence bibliographique
non développée), le signaler dans un commentaire YAML plutôt que de produire
un point superficiel ou complété de mémoire.

## Le rappel de cours (`notes`)

Une lesson de grammaire n'affiche son rappel qu'une fois, avant tous ses
points (contrairement au vocabulaire, la marque `===` de
`content/README.md` n'y a pas d'effet de découpage). Ce rappel doit donc
suffire à situer presque tous les points de la lesson : c'est lui qui
porte la synthèse de la section du texte source, ses moments ou étapes, ses
règles, et les pièges d'interprétation courants, en s'appuyant sur les
mêmes conventions d'écriture que `content/README.md` documente
(paragraphes, listes `- …`, étiquettes `- terme : …`, pièges `! …`,
notions `? Terme : …` (le terme avec sa majuscule),
tableaux `| … | … |` pour une notion qui se divise selon deux axes, et les
cinq marqueurs `` `terme` ``, `**gras**`, `__souligné__`, `*italique*`,
`{couleur}texte{/couleur}`).

**Une carte peut dépasser le rappel, avec modération.** Quelques points
peuvent apprendre ce que le rappel ne dit pas : un détail savant tiré des
notes de l'édition (une source platonicienne, le terme grec qu'une
traduction rend, un renvoi à une autre œuvre, un débat de commentateurs).
La carte doit alors tenir entièrement seule. Ce reste l'exception : l'essentiel
de ce que la lesson fait apprendre passe par le rappel, et un lot de cartes
qui s'en écarte presque toujours signale un rappel à compléter.

**Un tableau devient un exercice.** Chaque tableau d'un rappel se rejoue
juste après le rappel, avant les cartes, comme tableau à trous : une colonne entière à remplir depuis une
banque, puis une case seule, à écrire ou à révéler (une case de plus de 60
caractères ne se demande jamais seule). Écrivez donc des cases courtes et
qui se distinguent les unes des autres : deux cases identiques dans une même
colonne restent interchangeables, mais une colonne de phrases presque
pareilles se replace au hasard.

**Un plan devient un exercice de repérage.** Un tableau dont une colonne
donne, sur toutes ses lignes, un repère dans le texte (« 126a-128e »,
« 54d-e », « 1094a1-b11 », « II, 3 », « chap. 1-5 », « §1-5 »), rangé dans
l'ordre du texte, est un tableau de structure : il se joue en remettant ses
moments dans l'ordre (le repère ne se révèle qu'une fois le moment placé),
puis en replaçant les repères, puis en écrivant un repère seul (« 126a »
vaut « 126a-128e »). Pour qu'un plan serve ainsi, mettre les repères dans
une colonne à part, un repère par case, sans autre texte ; trois lignes au
moins ; un numéro d'étape (« 1 », « II ») n'est pas un repère. Un plan n'a que **deux colonnes**, `Lieu | Ce qui s'y joue` : à gauche le
repère, à droite ce qu'il faut savoir dessus, sans colonne « Mouvement » ou
« Moment » à part (2026-12-03). Le repère renvoie à quelque chose qui se
voit dans le texte : une portion sans numéro propre se nomme en toutes
lettres (« § 2, ouverture », « § 2, première moitié », « § 2, seconde
moitié », « § 2, fin »), formes que le moteur reconnaît, plutôt que « § 2, 1
et 2 ». C'est la façon
la plus simple de donner à une unité classique ses exercices de repérage :
le plan d'ensemble dans le premier rappel, puis, dans des leçons de
repérage, le plan de chaque partie.

**Choisir les exercices d'un tableau.** Par défaut, ils se tirent seuls (ci-
dessus). Pour les fixer, la leçon porte une liste `tables:`, que l'onglet
Tableaux de l'éditeur écrit lui-même : pour chaque tableau réglé, son
en-tête en identifiant, et ses exercices dans l'ordre où la leçon les joue,
chacun sur une colonne (son en-tête, ou son rang à partir de 1) :

```yaml
  tables:
  - table: moment-lieu-contenu
    exercises:
    - {kind: order, column: Lieu}     # lignes à remettre dans l'ordre, le lieu révélé
    - {kind: bank, column: Contenu}   # colonne vidée, à remplir depuis une banque
    - {kind: cell, column: Lieu}      # une case, à écrire ou à révéler
    - {kind: cell, column: Lieu, row: programme}  # la case de cette ligne-là
```

Une case seule se tire au hasard dans sa colonne, sauf si `row` fixe sa
ligne (l'étiquette de la ligne, ou son rang à partir de 1) ; dans l'éditeur,
on la choisit en touchant la case sous l'aperçu.

En révision, ces exercices tournent, un par passage, sans la banque une fois
le tableau bien su. `exercises: []` laisse le tableau dans le rappel sans en
faire un exercice. Un réglage dont l'en-tête ne désigne plus aucun tableau
est ignoré (remarque de `content:check`).

Le tableau revient ensuite en révision espacée, comme une carte : son
identifiant se tire de la leçon et de sa ligne d'en-tête
(`m7-l1:tableau:moment-repere-ce-qui-s-y-joue`), sans rien à écrire dans le
YAML. Corriger ou ajouter des rangées garde son historique ; changer son
en-tête en fait un nouveau tableau, à réapprendre.

**Un schéma se touche (2026-12-18).** Quand une figure dit mieux qu'un
tableau où se situe chaque notion (l'échiquier qui figure l'ontologie du
*Tractatus*, dans `witt-tractatus1`), la leçon porte une liste `diagrams:`
(syntaxe dans `content/README.md`). Juste après le rappel, comme un tableau,
le schéma se présente avec toutes ses étiquettes, puis se joue : toucher le
point qui porte un nom, puis nommer un point désigné (écrire ou révéler).
Chaque point est un élément de la révision espacée, où il revient sous l'une
ou l'autre forme. Exception assumée à « pas de QCM ni d'association », comme
pour les tableaux : les points d'un schéma forment un ensemble fermé. Un
schéma n'ajoute rien qui ne soit dans le rappel : les notions qu'il situe y
sont expliquées, et leurs définitions ont leurs cartes.

**N'hésitez pas sur la mise en forme.** Un rappel purement en prose se lit
mal à l'écran : la mise en relief y est abondante, et chaque marque a une
fonction. Le gras porte le contenu décisif (pas la formule qui l'introduit)
et les conclusions ; le souligné, les propositions qui portent l'argument
(prémisses, membres d'une alternative) ; les deux se combinent pour
l'intitulé d'une étape. Les couleurs suivent un code fixe, le même dans tous
les cours. **Ce code fait référence** : les skills de contenu (`unite-texte`,
`cours-traite`, `cours-oeuvre`, `cours-sep`, `cours-dissertation`,
`glossaire`, `glossaire-marx`) le reprennent sans s'en écarter, sauf écart
nommé comme tel (harmonisé le 2026-11-05).

- `green` : la thèse retenue par l'auteur ;
- `red` et `pink` : le négatif, ce que l'auteur rejette, la thèse adverse,
  l'hypothèse réfutée, ce qui fait problème. Les deux ont la même valeur : le
  rose sert de variante au rouge, pour l'autre pôle d'une opposition dont le
  vert marque le premier, ou pour que deux membres négatifs voisins ne
  prennent pas la même couleur ; la conception naïve écartée se met volontiers
  en rose, sans obligation ;
- `violet` : les termes techniques et notions clés, en français ;
- `blue` : les termes étrangers, grecs, latins et allemands, en italique
  (`{blue}*zôê*{/blue}`, `{blue}*a priori*{/blue}`, `{blue}*Leib*{/blue}`),
  que le grec soit translittéré ou en caractères grecs ; le terme français
  qu'ils rendent garde sa couleur (violet si c'est une notion clé). Ajoutée
  le 2026-11-06 ; l'allemand y est passé, du violet, le 2026-11-21. Une
  citation allemande reste en teal ;
- `teal` : les citations du texte étudié. Le guillemet ouvrant en teal, puis en
  teal les mots clefs de la citation, les mots de liaison restant nus, le
  guillemet fermant avec le dernier membre : `{teal}« {/teal}bientôt
  {teal}ils succomberaient{/teal} s'ils n'avaient en eux {teal}un principe
  permanent de réaction »{/teal}`. Pas de citation écrite entière dans la
  couleur (`{teal}« … »{/teal}`), même courte : l'application n'en teinte que
  les guillemets (`quoteEdges` dans `src/content/notes.ts`), et ses mots clefs
  restent sans couleur ; le souligné d'un mot clef s'ajoute au teal, il ne le
  remplace pas (règle redite par l'utilisateur le 2026-11-21). Une hypothèse réfutée dans la citation prend le
  rouge, guillemets en teal. Écart : le glossaire de Plotin ne met pas de teal
  sur les citations (voir la skill `glossaire`) ;
- `sky` : la structure de l'œuvre (parties, chapitres), les sources qu'elle
  reprend (un dialogue de Platon, un discours qu'elle cite), et les noms des
  autres auteurs et des commentateurs convoqués (`{sky}Huneman{/sky}`,
  `{sky}Feuerbach{/sky}`) ; une thèse empruntée à un autre auteur prend le
  sky sur le nom, sa couleur logique sur le contenu ;
- `coral` : l'argument, ce qui établit comme ce qui est établi : la raison
  qui justifie (« le temps n'est pas le mouvement, car {coral}les mouvements
  sont eux-mêmes dans le temps{/coral} »), les propriétés établies, les
  conclusions ;
- `amber` : variante du corail, pour mettre en valeur ce qui est central ou ce
  qui fait comprendre un point difficile, souvent un argument ; et, d'emploi
  régulier : les éléments d'une définition, la prémisse, l'articulation d'un
  paragraphe (ses « trois temps »), les deux membres d'un parallèle, la nuance
  ou la prudence, la question mise en vedette ;
- `yellow` (un vert fluo à l'écran) : les exemples pris par le philosophe, les
  images et les analogies (l'aveugle-né, la caverne, le pouls du marathonien),
  même quand l'exemple n'est pas une image ;
- `plum` : les traités, réservée aux renvois `[[traiteN|traité N]]` qui la
  prennent d'office (ne pas l'écrire à la main).

Les paires vert/rouge, ou vert/rose, opposent les deux pôles d'une même
phrase (la laideur est un mélange / la vertu est une purification).

Ce code remplace la règle générale des « deux ou trois couleurs au plus » de
`content/README.md`. Vaut pour toute lesson écrite désormais, et pour les
lessons déjà écrites : une relecture qui ajoute du gras, du souligné et de
la couleur à un rappel resté trop uniforme est toujours bienvenue.

**« De nombreux rappels »** ne veut donc pas dire un rappel exceptionnellement
long, mais **de nombreuses lessons**, chacune bornée à une section ou
sous-section cohérente du texte source (une lesson par « moment » du beau
chez Kant, par exemple, plutôt qu'une lesson unique pour les quatre), chacune
avec son propre rappel. Un rappel qui déborde d'un écran est le signal qu'une
lesson couvre en réalité deux sections : mieux vaut la couper en deux
lessons successives, chacune avec son rappel et son lot de points, que de
la laisser grossir.

> **Trois points minimum par lesson.** `npm run content:check` refuse toute
> lesson de grammaire à moins de trois points (voir `tools/content/build.ts`)
> : ce plancher n'a rien à voir avec le découpage éditorial ci-dessus, c'est
> une contrainte du moteur. Une section source trop courte pour donner trois
> points distincts (un fait isolé, une seule citation courte) se rattache à
> la lesson voisine la plus proche par le sujet, plutôt que de rester seule
> et de faire échouer la validation.

## Ce que les retouches sur la sensibilité chez Descartes ont fixé (2026-12-10)

Tiré des retouches de l'utilisateur sur `desc-sens1` et `desc-sens2`. Ce sont
des écarts que le premier jet avait commis : à relire avant de rendre tout
cours tiré d'un commentaire.

- **La phrase d'ouverture en gras se colore par morceaux** : l'œuvre en
  `sky`, la notion en `violet`, la thèse en `amber`, ce qui est nié en `pink`
  (« **Dans la** {sky}**Seconde Méditation**{/sky}**,** {violet}**sentir**{/violet}
  **est d'abord** {amber}**un acte de l'âme**{/amber}**, qui** {pink}**ne suppose
  aucun corps**{/pink} »). Un gras d'un seul tenant, sans couleur, ne guide pas
  l'œil.
- **`green` ne marque pas toute thèse** : seulement la thèse retenue face à une
  thèse rejetée, dans la même phrase (« {red}autonomie du vivant{/red} » /
  « {green}lois génériques de la matière{/green} »). Une thèse ou un acquis
  isolé prend `coral` ou `amber`.
- **Les longues citations** : le teal sur les guillemets et les seuls membres
  décisifs, jamais sur toute la citation (voir `teal` plus haut).
- **Le souligné sur la proposition qui porte l'argument**, prémisse ou
  conséquence, entière s'il le faut (« __le corps n'est que l'élément signalé
  par la conscience…__ »).
- **Pas de pagination d'édition** (FA, AT, OC) quand l'œuvre a sa propre
  division ou une date : « *Méditations*, II », « *Principes*, I, art. 9 »,
  « *Discours*, V », « *Lettre à More*, 5 février 1649 ». Seul `AT` reste pour
  un texte sans division (*L'Homme*, AT XI, 120). Et **jamais de carte qui
  demande une pagination** (« FA II, 416 »).
- **Dans les cartes** : pas de souligné sur la phrase entière (le gras sur la
  notion interrogée suffit) ; le trou prend la locution entière (« équivocité du
  sentir », non « sentir ») ; une carte vague ou qui redit sa voisine
  (« la nature du ___ capable de sentir », réponse « sujet ») se supprime.

## Faire comprendre, pas seulement résumer (repris de `cours-traite`)

Les règles qui suivent viennent des retouches de l'utilisateur sur les cours
de traités de Plotin (`.claude/skills/cours-traite/SKILL.md`, § 4 à 6, qui
les détaille avec des exemples). Elles valent pour toute leçon
philosophique, et d'abord pour un cours tiré d'un article ou d'un
commentaire : le premier jet d'un tel cours est exact mais allusif, il dit
ce que pense l'auteur sans le faire comprendre.

**Le rappel argumente.** L'auteur s'y présente en « homme de fer » : une
pensée rendue claire, donc intéressante, et convaincante, chaque thèse
défendue comme on défendrait la sienne.
- **Le principe sous l'argument** : nommer ce qui rend l'argument
  contraignant, et pourquoi l'adversaire ne peut pas le refuser.
- **La notion contre sa version naïve** : dire ce qu'elle n'est pas, sur un
  débat concret.
- **Chaque image expliquée** : ce qu'elle montre, et où elle s'arrête.
- **Les alternatives déployées** en liste, branche par branche, puis la
  conclusion dite explicitement.
- **Des exemples concrets** : celui de l'auteur, signalé comme tel, et, s'il
  n'en donne pas, un exemple familier, jamais présenté comme le sien.
- **Pas de coq-à-l'âne** : un exemple, une objection ou une image n'entre que
  si la preuve en cours en a besoin, et la phrase qui l'amène dit à quoi il
  sert. Le raisonnement est attribué (« Kant anticipe une objection »).
- **Pas d'analyse de l'argumentation pour elle-même** (« la thèse est
  posée, non démontrée ») sauf quand cela change sa portée.

**Le fil.** Le premier paragraphe, affiché plus grand, dit la fonction de la
leçon dans l'ensemble, puis ce qu'elle établit. Ensuite un paragraphe par
étape, ouvert par une courte phrase en gras qui dit ce qu'elle établit, sans
numérotation (« Premier argument : » est proscrit) ; des connecteurs entre
les phrases (donc, or, car, en revanche) ; un pont vers la leçon suivante
quand une difficulté reste ouverte. Les pièges `! …` visent un contresens
précis.

**Les cartes font retenir le raisonnement, pas seulement les termes.** En
plus des six familles de points, des **cartes de pivot** : plusieurs
phrases qui refont l'argument pas à pas, sans guillemets, le trou sur la
prémisse ou le mot qui le fait tenir (« Dans la vie, les fonctions sont
simultanées ; la mort les déroule dans le temps, et change ainsi les
enchaînements logiques en enchaînements ___. »). Et, pour chaque citation
clé, la **cascade** (point 5 ci-dessus) est la règle, non l'exception.

**La passe de clarification**, avant la validation, leçon par leçon : pour
chaque paragraphe et chaque carte, (1) est-ce abstrait ? alors le
développer sur l'exemple même ; (2) peut-on s'y tromper ? alors désamorcer
le contresens dans le rappel et par un piège ; (3) y a-t-il un argument ?
alors le déplier jusqu'à convaincre (« si je ne croyais pas l'auteur, ce
paragraphe me ferait-il changer d'avis ? »), et lui donner sa carte de
pivot. La passe allonge le cours : c'est voulu.

### Ce que les retouches de la psychologie d'Aristote ajoutent

Retouches de l'utilisateur sur `sep-psy1` (2026-11-03), sur un premier jet
exact mais allusif.

**Une citation ne tient pas lieu d'étape.** L'argument de *Parties des
animaux*, I, 1 tenait en trois lignes : « une même science étudie les termes
relatifs l'un à l'autre », donc les intelligibles, « c'est-à-dire tout », puis
deux citations. L'utilisateur a retiré le mot « réduction » et les citations,
et écrit ce qu'elles supposaient : pourquoi étudier une faculté oblige à
étudier son objet (la sensation et les couleurs, les sons, les odeurs), pourquoi
les intelligibles sont la totalité (objets matériels, concepts mathématiques,
principes métaphysiques), ce qui s'ensuit (une science de toutes choses, qui
absorbe la philosophie), et où va donc l'étude de l'intelligence. À chaque
« donc », se demander ce qu'un lecteur qui ne connaît pas la thèse devrait
savoir pour l'accepter ; une formule technique sans exemple n'est pas une
prémisse expliquée.

**La mise en relief marque la structure, au mot près.** Elle ne colore pas
une phrase entière quand le contraste tient à quelques mots :
- une même nuance sur les deux membres d'un parallèle : `{amber}*ce qui* est
  commun à l'âme et au corps{/amber}` / `{amber}*si* tout est commun à l'âme et
  au corps{/amber}`, l'italique sur le mot qui fait la différence ;
- vert et rouge coupés à la virgule, quand une phrase affirme puis nie : `{green}__…
  tous les vivants,__{/green} {red}__non sur les seuls êtres humains…__{/red}` ;
- la question mise en vedette, puis ses réponses en paire : `{amber}__**L'âme
  relève-t-elle de la science de la nature ?**__{/amber}`, puis `__**Oui, pour**__
  {green}__**la plupart des états de l'âme**__{/green}` et `__**Non, pour**__
  {red}__**l'intelligence**__{/red}` ;
- le souligné sur les pôles (`__forme__` / `__matière__`, `__tous__` les états /
  `__états matériels__`), l'exemple en `yellow`.

**Citer à partir de ce qui apporte quelque chose.** Quand la phrase vient de
dire « ce qui est commun à l'âme et au corps », la citation commence à
« comme la sensation, la mémoire… » et ne le répète pas.

**Le vocabulaire de la traduction citée, partout.** Le cours suit Bodéüs : « intelligence » pour `nous`, jamais « intellect », y compris dans l'explication.

**Pas de reprise vague.** « Si tout est ainsi commun » devient « si tout est
commun à l'âme et au corps » : le lecteur n'a pas à remonter chercher le sens
d'un « ainsi ».

**Un tableau, et non un tableau puis une liste, quand les deux parlent des
mêmes lignes.** Les quatre causes avaient leur tableau, puis leurs citations de
la *Physique* en liste : la citation devient une colonne « Le texte », en face
de la cause. Changer ainsi l'en-tête reprend le tableau de zéro en révision :
le faire dès le premier jet.

**La *Métaphysique* se cite par ses lettres** : E, 1, et non VI, 1 (A = I,
Γ = IV, Z = VII, Λ = XII, M = XIII), dans les rappels comme dans les cartes.

### Ce que les retouches de la biologie d'Aristote ajoutent

Retouches de l'utilisateur sur `sep-arbio1` (2026-11-03) : elles confirment
les précédentes et y ajoutent ceci.

**Ne pas tout garder de l'article.** Une leçon sur l'état des sources (« Ce que
nous ne savons pas » : les textes compilés tard, « notes de cours » ou non, les
experts consultés) a été supprimée avec ses cartes. Ce qui ne sert pas à
comprendre ou à discuter la philosophie de l'auteur n'a pas à devenir une leçon,
même si l'article y consacre une section.

**Aller chercher la méthode de l'auteur, quand l'article ne donne que sa
conclusion.** « Avoir ses angles égaux à deux droits appartient au triangle comme
tel » est devenu la procédure de *Seconds Analytiques*, I, 5 : un triangle isocèle
en bronze, dont on retire chaque attribut, un par un, pour voir à quel moment la
propriété s'effondre. Le rappel montre comment on trouve le résultat, avant de
dire où il resservira (en biologie, ne pas expliquer la respiration espèce par
espèce).

**Une citation se glose aussitôt.** Après les quatre questions, « Autrement dit… »
dit ce que l'énoncé veut dire, avec ses termes grecs.

**Un tableau qui explique.** Un tableau de notions peut définir chacune dans sa
case (« **Le fait** (`to hoti`) : déterminer *si*… »), avec des exemples en forme
de questions, plutôt que de ranger des étiquettes : ici, la règle des cases
courtes passe après la compréhension. Une case de plus de 60 caractères ne se
demande jamais seule : prévoir alors la banque, ou `exercises: []`.

**Dans une longue citation, le teal désigne ce qui compte** (voir le code
plus haut) : guillemet ouvrant seul en `{teal}«{/teal}`, puis en teal les
membres décisifs, les mots de liaison restant nus (`{teal}ce qu'il connaît, il
ne le chercherait pas, parce qu'il le connaît{/teal}, et le connaissant, …`).
On y souligne aussi les
pôles (`__pourquoi__` / `__ce qu'est__`). Le souligné et le gras se posent donc
aussi à l'intérieur d'une citation.

**Plus de thèse entière en vert et soulignée.** Une phrase-thèse se distribue :
`{violet}science{/violet}` pour le terme, `amber` pour chaque élément de la
définition, `coral` pour ce qui en est établi.

### Un cours sur un auteur, tiré d'un commentaire

Quand la source est un livre ou un article sur un auteur (Huneman, *Bichat,
la vie et la mort*, pour le cours `bichat1` à `bichat4`), le cours porte sur
l'**auteur**, pas sur le commentaire :
- **pas de repérage du commentaire** : ni plan de ses chapitres, ni point de
  localisation dans ses pages ; les points de localisation portent sur les
  œuvres de l'auteur, avec les repères que donne le commentaire
  (*Recherches*, I, art. 7, §1) ;
- **une unité par grande partie du commentaire**, une leçon par section ou
  sous-section, dans son ordre ;
- **le texte du commentaire peut se reprendre mot pour mot, sans
  guillemets**, dès lors que le rappel l'explique bien (l'interdit de la
  paraphrase, propre aux traductions, ne vaut pas ici) ; les guillemets
  restent réservés aux citations de l'auteur et des autres auteurs ;
- **les citations que donne le commentaire font foi** : elles se reprennent
  telles quelles, avec ses repères, sans vérification dans l'œuvre ; seule
  leur copie se contrôle sur le PDF du commentaire
  (`python -I .claude/skills/cours-oeuvre/texte.py verifie "<pdf>" <fichier.yaml>`) ;
- **aucune citation de philosophe n'est mise de côté**, surtout quand le
  commentaire la donne en bloc : elle passe entière dans le rappel, avec sa
  référence (*Parties des animaux*, I, 1, 640b33-641a6, la main d'airain ou de
  bois), et se fait apprendre en cascade, un trou par carte (retouche de
  l'utilisateur sur `arvie1`, 2026-11-07). Cela vaut pour les philosophes
  (Aristote, Platon, Descartes, Hésiode cité par eux) ; **les phrases des
  commentateurs ne s'apprennent pas en morceaux** (Morel, Labarrière, Lennox,
  Pellegrin) : leur thèse a sa carte, leur phrase non ;
- **une paraphrase s'attache à sa référence** : la carte qui reformule un
  passage situé par le commentaire s'ouvre sur ce repère, comme une citation
  (« *Parties des animaux*, I, 1 : parce que la forme, identifiée à l'âme,
  fait du vivant une substance, le naturaliste qui examine les vivants
  __prendra ___ pour premier objet d'étude__ »), ou le donne entre
  parenthèses en fin de phrase ;
- **la lecture du commentateur se dit comme sienne** quand elle va au-delà
  de ce que l'auteur affirme (pour Huneman : la mort comme accès du savoir
  aux enchaînements organiques), et un point attributionnel sur un
  commentateur reste réservé aux vrais débats (Albury contre Huneman sur
  ce que Magendie doit à Bichat).

## Déroulé de rédaction

Le déroulé qui suit adapte celui de la skill quizlet-fiche-sep à une
rédaction sans validation humaine avant la relecture finale : on ne pose pas
de questions à l'utilisateur en cours de route, on écrit tout le cours, et
l'utilisateur le corrige en le relisant. La prudence qu'apporterait une
validation section par section se reporte sur un auto-audit systématique.

1. **Une section du texte source à la fois**, dans son ordre. Ne jamais
   traiter tout un article d'un bloc. Avant d'écrire, une courte analyse
   dans un fichier du dossier temporaire : la question de la section, sa
   thèse, contre qui, ses arguments dans l'ordre où ils s'enchaînent, les
   contresens qui guettent.
2. **Écrire d'abord le rappel (`notes`) de la lesson**, qui résume la section
   avec le soin pédagogique décrit ci-dessus : ce rappel sert de garde-fou de
   compréhension avant la rédaction des points.
3. **Écrire les points de la lesson**, dans l'ordre du texte, en appliquant
   dès la rédaction (pas seulement en relecture) la règle d'or et le test
   de clarté pédagogique.
4. **Passe de clarification** (voir plus haut) sur la leçon écrite.
5. **Auto-audit avant de passer à la section suivante**, sur l'ensemble des
   lessons déjà écrites du cours (pas seulement le dernier lot) :
   - chaque `sentence` passe-t-elle le test des six mois ?
   - chaque point attributionnel de commentateur secondaire relève-t-il
     réellement d'un débat interprétatif substantiel ? sinon, remonter le nom
     dans `sentence` et changer ce que porte `answer` ;
   - chaque terme allemand a-t-il ses deux points séparés (traduction ;
     terme original) ?
   - aucun `sentence`/`explanation`/`notes` ne référence la matérialité de la
     source, ni ne contient de renvoi flou ;
   - aucun point de localisation n'est tourné en question ;
   - aucun point ne porte `options` ni `translation` ;
   - l'idée directrice de chaque leçon, et la thèse de chaque paragraphe
     ouvert en gras, ont leur carte, en tête (« Ce qu'on interroge ») ;
   - chaque élément mis en relief du rappel qui compte a sa carte, sans
     redondance ni répétition d'une leçon à l'autre (« Ce qu'on interroge ») ;
   - chaque `sentence` porte son relief : gras sur la notion interrogée,
     souligné sur la question (« Le relief dans la carte ») ;
   - `answer` reste toujours un terme, un nom ou une référence courte, jamais
     une phrase qui résume l'idée.
6. **Compiler et valider** avec `npm run content:check` après chaque unité
   écrite (pas seulement à la fin) : une erreur trouvée tôt coûte moins cher
   à corriger qu'une erreur découverte après plusieurs unités de plus.

## Ce que `npm run content:check` vérifie en plus, pour ces cours

En complément des contrôles génériques de `content/README.md`, la validation
signale (en remarque, jamais bloquant : ce sont des heuristiques, elles se
trompent parfois) pour tout cours dont `learning` n'est pas un code de langue
naturelle (`hors-programme`, `la-vie`, `plotin`, `marx`) :

- un point de grammaire qui porte `options` ou `translation` (voir plus
  haut : ces champs ne devraient jamais être renseignés dans ces cours) ;
- une tournure de référence à la matérialité de la source (« selon le
  texte », « l'article dit que », « le texte précise »…) dans `sentence`,
  `explanation` ou `notes` ;
- un point de localisation tourné en question (« où se trouve… », « où
  situer… ») ;
- une réponse (`answer`) anormalement longue, qui sent la paraphrase plutôt
  que le terme ou la référence précise.

Voir `tools/content/difficulty.ts` (`philosophyContentRemarks`) pour le détail
des motifs recherchés.
