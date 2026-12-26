# Cartophilo, projet

PWA de révision (React + Zustand + Capacitor, contenu en YAML compilé vers
JSON, voir `content/README.md`), dupliquée depuis Cartolang (app de
vocabulaire) en conservant son moteur d'exercices et son interface : cartes,
association de paires, QCM, phrase à trou, saisie, rappel de cours, révision
espacée (SM-2), séries/XP.

## Objectif

Préparer l'écrit du concours de l'agrégation externe de philosophie 2027.

Épreuves du programme 2027 (à l'écrit) :
1. **Dissertation hors-programme** : tout peut tomber.
2. **Dissertation sur programme**, thème : « la vie ».
3. **Explication de texte**, sur un auteur, Plotin ou Marx.

## Structure de l'interface prévue

4 cours/grands-onglets, un par épreuve (3 épreuves, mais Plotin et Marx sont
deux cours distincts puisque l'explication de texte porte sur l'un ou
l'autre) :

- **Hors-programme**
- **La vie**
- **Plotin**
- **Marx**

Chaque cours a ses propres sous-onglets (pistes), adaptés à la nature de
l'épreuve :

- **Plotin** et **Marx** (explication de texte) : trois sous-onglets communs :
  - **Glossaire** : notions centrales chez l'auteur, une leçon par entrée,
    reliées par des renvois ; pour en écrire une, utiliser la skill
    `glossaire` (`.claude/skills/glossaire/`) pour Plotin, `glossaire-marx`
    (`.claude/skills/glossaire-marx/`) pour Marx. Les définitions s'écrivent à
    part, dans `content/courses/<cours>/definitions.yaml` (une par entrée) :
    elles s'affichent au survol d'un renvoi, se citent dans un rappel par
    `[def]`, tiennent lieu de sous-titre, et nourrissent le **grand exercice
    de révision du glossaire** (bouton rond de l'onglet, `/glossaire-revision`),
    construit sur le modèle du repérage général des traités
    (`engine/treatises.ts`) : la notion à associer à sa définition et à son
    terme grec, par association, QCM puis écrit. Exception assumée à « pas
    de QCM ni d'association », comme pour les tableaux à trous : les
    définitions d'un glossaire forment un ensemble fermé.
  - **Idées** : thèses centrales chez l'auteur, en se concentrant sur les
    arguments déployés pour les défendre. Chez Plotin, le groupe « L'âme et
    sa descente » (`ame1` à `ame7`, 2026-11-23) est tiré de deux chapitres
    d'un mémoire de F. Lacroix sur le traité 6 et de l'article de Narbonne
    sur la non-descente (2008) ; toutes les citations de Plotin y sont dans
    la traduction GF (2026-12-02). Le groupe « L'unité des sens de la vie » (`plvie1` à
    `plvie3`) est tiré du chapitre de Michalewski dans le collectif *La vie
    comme problème pour la pensée* (scan ; citations de Plotin remises en GF le
    2026-12-02). Le groupe « Le néoplatonisme » (`sep-neo1`, `sep-neo2`, 2026-12-25)
    est tiré de l'article « Neoplatonism » de la SEP avec `cours-sep` : tout expliquer par un seul
    principe, puis le mal, l'éthique, l'école après Plotin et sa postérité.
    Juste avant lui, le groupe « Le stoïcisme » (`sep-stoi1` à `sep-stoi4`), tiré de l'article
    « Stoicism » de la SEP, venu du Hors-programme le 2026-12-26 : système et physique, Dieu, destin
    et âme, logique et connaissance, morale ; citations de Diogène Laërce, *Vies*, VII, dans la
    traduction Zévort. Chez Marx, la piste s'ouvre sur le
    cours tiré de l'article « Karl Marx » de la SEP (`sep-marx1` à
    `sep-marx4`, groupées sous « Idées générales »), écrit avec la
    skill `cours-sep`, puis (2026-12-26) sur le groupe « Hegel : la dialectique, l'esprit, l'État »
    (`sep-hegel1` à `sep-hegel5`, piste Manuel), tiré des quatre articles de la SEP sur Hegel :
    dialectique, *Phénoménologie* (trad. Lefebvre), nature, esprit et histoire, *Principes de la
    philosophie du droit*, esthétique (trad. Bénard revue), puis sur le cours tiré de l'introduction de Lucien Sève
    aux *Écrits philosophiques* de Marx (`philo1` à `philo7`, groupées sous
    « Le philosophique chez Marx », selon le § « Un cours sur un auteur, tiré
    d'un commentaire » de `content/philosophie.md`), puis suit le cours magistral d'agrégation sur Marx
    (de l'aliénation des *Manuscrits de 1844* aux *Grundrisse*), d'après les
    transcriptions de ses séances : `ali1`, `ali2`… dans l'ordre des séances,
    sans mention du cours dans les titres, citations des *Manuscrits* en GF
    et des *Grundrisse* dans l'édition de l'utilisateur, repères du manuscrit
    de Marx. Viennent ensuite les cours tirés de chapitres de commentaire :
    « Le travail comme expérience de la vérité (Marx) » (scan sans auteur ni
    titre de livre, p. 223-243), en trois unités groupées sous « Le travail
    comme expérience de la vérité » (`verite1` à `verite3`). Puis « Marx et
    Engels, penseurs du hasard » (article de Jean Quétier, p. 383-408 d'un
    volume dont le scan ne donne pas le titre), en trois unités groupées sous
    ce titre (`hasard1` à `hasard3`).
    Des unités-textes de la piste Textes portent sur les passages lus de
    suite : le travail aliéné du premier manuscrit, en cinq unités groupées
    sous « Le travail aliéné (Manuscrits de 1844) » (`m1844`, `m1844b` à
    `m1844e`, une thèse chacune, depuis le 2026-11-21), et `g1857` (le
    travail comme non-capital, III-9/10).
  - **Traductions de référence de Marx** (depuis le 2026-11-20) : une par
    œuvre, la GEME autant que possible, listées dans
    `content/courses/marx/traductions.md`. Toute citation de Marx, dans une
    unité-texte comme dans une unité classique, les adopte dans la mesure du
    possible.
  - **Repérage** : se repérer dans les différentes œuvres, savoir où se
    situe tel texte clef, etc. Une œuvre s'y traite en unité-œuvre (voir
    plus bas). Chez Plotin, la piste est l'index des 54 traités : chaque
    entrée porte son résumé (`summary`) et, quand il est écrit, son cours,
    une unité classique de la piste (`unit`, lancée depuis la fiche du
    traité ; `traite1` à `traite54`, d'après les notices de l'édition GF).
    Pour écrire ou refondre le cours d'un traité, utiliser la skill
    `cours-traite` (`.claude/skills/cours-traite/`), modèle : `traite7`.
  - **Repérage des textes** (2026-12-21) : un bouton rond de l'onglet Textes de
    Plotin (`/textes-reperage`, `TreatiseTrainRoute domain="texts"`) fait
    associer chaque titre d'unité-texte à son passage (« Traité 53, chap.
    7-8 »), sur le modèle du repérage des traités : association, QCM, écrit.
    Les entrées (`texts` de la piste) se lisent dans le titre des unités
    (« … (traité N, chap. X) », `textsOf`) : garder cette forme. Depuis le
    2026-12-26, l'onglet Textes de **Marx** a le même exercice : le passage s'y
    lit dans le `subtitle` de l'unité au titre daté (œuvre, puis lieu ; ce qui
    suit « : » et un rang « 2 / 5 » sont laissés, `textPassage`), et deux textes
    au même passage ne se rencontrent jamais dans un exercice (`clashes`).
    Rien à déclarer en ajoutant une unité ; `content:check` signale celle dont
    le passage ne se lit pas. **L'ordre
    chronologique est toujours privilégié** (ordre d'arrivée des traités,
    passages des textes, onglet des traités ouvert sur lui) ; l'ordre de
    Porphyre (les Ennéades) ne vient qu'en dernier type d'exercice.
  - **Textes** : une unité par texte étudié, qui fait savoir le citer
    (paragraphe par paragraphe, cartes-citation puis cartes-explication).
    Format et consignes dans `content/textes.md` ; pour en créer une,
    utiliser la skill `unite-texte` (`.claude/skills/unite-texte/`). Pour
    expliquer d'abord le texte dans un Claude Doc, la skill
    `explication-texte` (`.claude/skills/explication-texte/`) : le global
    provisoire, puis la lecture linéaire en profondeur, partie par partie et
    mot par mot, puis le retour au global qui corrige, une étape à la fois.
- **Hors-programme**, un sous-onglet par domaine philosophique :
  - La morale
  - La métaphysique (dont, depuis le 2026-12-02, le groupe « La métaphysique d'Aristote (SEP) »,
    `sep-meta1` à `sep-meta4`, tiré de l'article de Reeve et écrit avec `cours-sep`, citations de la
    *Métaphysique* dans la traduction GF de Duminil et Jaulin, et l'unité-texte `lambda6` ; et,
    depuis le 2026-12-10, le groupe « Spinoza : le nécessaire et le possible », `sep-modal1` à
    `sep-modal4`, tiré de l'article de Newlands « Spinoza's Modal Metaphysics » avec `cours-sep`,
    réuni à « Spinoza : l'Éthique » sous le grand groupe « Spinoza », citations de l'*Éthique*
    dans la traduction Appuhn ; puis, le même jour, « Spinoza : la physique », `sep-phys1` à
    `sep-phys4`, tiré de l'article de Manning « Spinoza's Physical Theory », dans le même grand
    groupe ; et,
    depuis le 2026-12-25, le groupe « La liberté chez les Anciens », `sep-lib1` à `sep-lib3`, tiré de
    l'article d'O'Keefe « Ancient Theories of Freedom and Determinism » avec `cours-sep`, après les
    cours sur Platon : Aristote et Plotin cités en GF, Cicéron, Lucrèce, Épicure et Alexandre d'Aphrodise dans
    des traductions anciennes)
  - L'esthétique
  - La politique (dont, depuis le 2026-12-03, le groupe « Locke : la philosophie politique »,
    `sep-locke1` à `sep-locke5`, tiré de l'article de Tuckness dans la SEP et écrit avec
    `cours-sep` : pas de « (SEP) » dans le titre, concepts clefs en français, le terme
    anglais entre parenthèses, et citations de Locke données dans la traduction de David Mazel, italiques de l'original remis, corrections entre crochets là où elle fausse l'anglais,
    l'anglais entre crochets ; les leçons « Le texte », `…-tN`, donnent en entier
    des passages du *Second Treatise* dans la leçon de l'édition Laslett ; puis, après Locke, « Rawls : la justice comme équité »,
    `sep-rawls1` à `sep-rawls3`, 2026-12-26, tiré de l'article de la SEP avec `cours-sep`, citations de
    *Théorie de la justice* dans la traduction Audard, situées par leur section)
  - Les sciences humaines
  - L'épistémologie (dont, depuis le 2026-12-18, le groupe « Wittgenstein : le Tractatus »,
    `witt-tractatus1` à `witt-tractatus4`, tiré du Quizlet de l'utilisateur et de l'introduction
    de Chiara Pastorini ; citations du *Tractatus*, Préface et lettre à Ficker comprises, dans
    la traduction de référence, celle de Chauviré et Plaud, GF, 2021, depuis le 2026-12-19 ;
    puis « Wittgenstein : l'atomisme logique », `sep-atom1` et `sep-atom2`, 2026-12-26, tiré de l'article de la SEP
    avec `cours-sep`, redites voulues avec le précédent, *Recherches* citées en Dastur *et al.* ; puis, même jour,
    les unités-textes « Wittgenstein : textes du Tractatus », `tlp-objets`, `tlp-langage`, `tlp-image`,
    `tlp-philosophie`, `tlp-montrer`, `tlp-sujet`, `tlp-lois`, `tlp-valeur`, `tlp-mort`, `tlp-silence`, courtes, dans
    l'ordre du texte, chacune dépliant l'argument que la numérotation tait (tableaux « Étape | L'argument… » aux
    prémisses implicites ; `tlp-objets-i2` expose la numérotation), les trois groupes réunis sous le grand groupe
    « Wittgenstein » ; puis « Popper : conjectures et
    réfutations », `sep-popper1` à `sep-popper3`, 2026-12-26, tiré de l'article de la SEP avec
    `cours-sep`, Popper paraphrasé avec ses références faute de traduction fournie ; et, de même,
    « Kuhn : la structure des révolutions scientifiques », `sep-kuhn1` à `sep-kuhn3`, citations dans la
    traduction Laure Meyer, « Champs »)
- **La vie** : les sous-onglets de Plotin et Marx (Idées, Textes), le
  Repérage s'y appelant **Œuvres** (unités-œuvres sur les œuvres classiques
  du thème), et, à la place du Glossaire, **Sujets** : la liste des sujets
  passés à consulter (`content/courses/la-vie/sujets.yaml`, rangés par type
  d'intitulé, avec une recherche), puis les sujets traités, une unité de la
  piste chacun, reliée à son intitulé par `unit` dans `sujets.yaml`, écrite
  à partir d'une dissertation avec la skill `cours-dissertation`
  (`.claude/skills/cours-dissertation/`), sans contenu sur la méthode de la
  copie. Le cours d'une œuvre d'un autre auteur
  que Plotin (leçons, rappels, cartes, comme les traités, à partir d'un
  notebook NotebookLM et du PDF de l'édition) s'écrit avec la skill
  `cours-oeuvre` (`.claude/skills/cours-oeuvre/`), qui reprend la méthode
  de `cours-traite`. Les cours tirés d'articles de la Stanford Encyclopedia
  of Philosophy sont rangés dans la piste **Idées** (l'ancienne piste SEP y a
  été fusionnée le 2026-11-06), un groupe par article, « … (SEP) »
  (`sep-vie…`, `sep-mort…`, `sep-camus…`, `sep-bio…`, `sep-psy…`,
  `sep-arbio…`), écrits avec la skill `cours-sep` (`.claude/skills/cours-sep/`),
  selon `content/philosophie.md`. S'y ajoute le groupe « Penser la vie, de Descartes à Kant »
  (`vie-org1` à `vie-org7`, 2026-12-26), tiré d'un cours d'agrégation d'après ses transcriptions
  (Kant en GF, Renaut), et, sans « (SEP) » dans le titre, « Bergson : la durée et la vie »
  (`sep-berg1` à `sep-berg3`, 2026-12-26), citations de Bergson reprises de son texte,
  et « Nietzsche : la valeur de la vie » (`sep-nietz1` à `sep-nietz3`, même jour), citations dans la
  traduction d'Henri Albert. La piste **Manuel** suit le manuel collectif
  sur la vie, un groupe par chapitre (titré par le sujet du chapitre, jamais
  par le nom de son auteur), à partir des scans océrisés qu'en donne
  l'utilisateur, selon le § « Un cours sur un auteur, tiré d'un commentaire »
  de `content/philosophie.md` et la conduite de `cours-sep` : d'abord
  l'introduction de Chaintreuil et Rouquayrol (`intro1` à `intro5`), puis
  « Vraie vie et modes de vie dans la philosophie antique » de Chapuis
  (`vies1` à `vies6`), « Penser la vie à partir de son terme : le *Phédon*
  de Platon » de Proust (`phmort1` à `phmort5`, sous « Le Phédon : penser
  la vie à partir de son terme »), puis « De la biologie à l'éthique : Aristote et la
  vie » de Ribas (`arvie1` à `arvie4`), et « Canguilhem : la philosophie à
  l'épreuve de l'activité normative du vivant » de Depetris (`cang1` à
  `cang4`, sous « Canguilhem et l'activité normative du vivant »).

## Décidé : la correspondance technique avec le moteur de contenu

Toutes les pistes des quatre cours philosophiques utilisent `kind: grammar`
(jamais `vocab` ni `conjugation`) : rappel de cours puis phrase à trou, sans
`options` ni `translation` sur les points, ce qui exclut mécaniquement
l'association et le QCM. Voir `content/philosophie.md` pour le détail — ce
fichier adapte au format YAML de ce dépôt les principes de la skill
**quizlet-fiche-sep** (réponse unique non paraphrasable, six familles de
points, règles éditoriales, déroulé de rédaction) et prime sur toute autre
consigne de contenu ci-dessous pour les quatre cours philosophiques.

Ceci répond aussi à l'ancienne consigne « restreindre ou exclure
l'association et le QCM pour Glossaire et Repérage » : elle vaut désormais,
par construction du `kind` choisi, pour toutes les pistes philosophiques —
pas seulement Glossaire et Repérage.

## Consigne pour le contenu à écrire

- Contenu philosophique (Hors-programme, La vie, Plotin, Marx) : suivre
  `content/philosophie.md` à la lettre ; pour une unité de texte (piste
  Textes), `content/textes.md` en précise les écarts.
- Dialogues (2026-12-04) : dans tout texte cité de Platon ou de Plotin
  (`passage.text`) qui prend la forme d'un dialogue, chaque réplique, ouverte
  par son tiret, commence à la ligne (une ligne vide avant elle). Les tirets
  d'incise restent dans la phrase. Quand l'édition nomme le personnage, son
  nom en capitales est suivi de deux-points (« SOCRATE : … », 2026-12-05).
- Unité-œuvre (se repérer dans une œuvre entière : où se trouve chaque idée,
  fil rouge, relations entre chapitres) : localiser, associer, remettre dans
  l'ordre ; format et consignes dans `content/oeuvres.md`. On n'y écrit que
  le plan (`work`), jamais `lessons`. Les schémas qu'elle a eus un temps
  (plan dessiné, « Voir la carte », plan à trous) sont supprimés
  définitivement, code compris (2026-10-07) : ne pas les recréer.
- Grands groupes (2026-12-02) : `supergroups`, sur une piste de `course.yaml`,
  réunit des groupes d'unités sous un repli de niveau supérieur (« Aristote »
  dans La métaphysique et dans les Idées de La vie, « Platon » dans La
  métaphysique, « Kant » dans L'esthétique et L'épistémologie) ; voir
  `content/README.md`.
- Tableau à trous : tout tableau `| … |` d'un rappel de leçon devient,
  juste après le rappel et avant les cartes, deux exercices (`tableExercises` dans
  `src/engine/exercises.ts`) : une colonne vidée à remplir depuis une banque
  (exception assumée à « pas de QCM ni d'association », parce que ce qu'on
  y replace est un ensemble fermé, pas une réponse paraphrasable), puis une
  seule case, à écrire ou à révéler. Chaque tableau est un élément de la
  révision espacée, d'identifiant tiré de sa leçon et de sa ligne d'en-tête
  (`lessonTables` dans `src/content/course.ts`) : changer l'en-tête d'un
  tableau en fait un nouvel élément, repris de zéro. Un tableau de
  structure (une colonne de repères, « 126a-128e », « II, 3 », rangée dans
  l'ordre du texte, voir `tableStructure`) devient un exercice de
  repérage : ses moments à remettre dans l'ordre, puis ses repères à
  replacer, puis un repère seul. La banque y replace les moments (les repères
  restent affichés : une banque de numéros se range sans rien savoir, et un
  trou entre « 130a-e » et « 132a-b » se devine) ; le repère seul a ses
  voisins du dessus et du dessous cachés ; la remise en ordre ne montre
  aucune case qui porte elle-même un repère. Dans l'éditeur visuel (`/#/editeur`),
  un tableau s'y édite sur place, dans le rappel (case touchée, Entrée, Tab,
  poignées de ligne et de colonne : `EditableTable`) ; l'onglet Tableaux les
  édite aussi en grille, dit ce que chacun deviendra (et
  pourquoi un plan n'est pas reconnu) et en joue un aperçu ; il y fixe aussi,
  au besoin, les exercices de chaque tableau et leurs colonnes (`tables:`
  dans la leçon, voir `lessonTableSchema` et `content/philosophie.md`).
- Schémas (2026-12-18) : une leçon peut porter `diagrams:`, une image de
  `public/diagrams/` aux points placés en pourcentage (zones facultatives) ;
  après le rappel, le schéma se présente, puis se joue (toucher le point
  nommé, puis nommer le point désigné), et chaque point entre en révision
  espacée (`diagramExercises` dans `src/engine/exercises.ts`,
  `DiagramExercise.tsx`). Syntaxe dans `content/README.md`.
- Revoir plus tard (2026-11-21) : en séance, une carte peut être remise à
  plus tard (`deferred` dans le store) ; elle n'est pas notée, sort de la
  maîtrise affichée et des révisions, et attend le **rattrapage** de son
  unité (nœud `catchup` de `unitPath.ts`, juste avant la séance finale,
  qu'il retient ; `buildCatchupSession`). Le rattrapage s'ouvre à tout
  moment depuis la carte de l'unité, et une bonne réponse lève le report.
- Cartes composées (2026-12-02, `src/engine/cascade.ts`) : une carte-citation
  qui troue ce que trouent d'autres cartes de sa leçon, à la même place du
  même fragment, ne s'interroge pas tant que ces membres ne sont pas sus.
  En séance elle passe derrière eux (`holdComposite`), hors leçon elle amène
  les membres non sus (`missed` sur la carte, `withUnknownMembers`), et le
  report d'un membre l'emporte. Le lien se déduit des phrases : rien à écrire
  dans le contenu.
- Cartes jamais testées (2026-11-30) : dans les étapes d'une unité
  (révision, entraînement, approfondissement, séance finale), les cartes
  sans aucune réponse, juste ou fausse, des leçons déjà faites (ajoutées par
  une mise à jour, le plus souvent) passent avant toutes les autres
  (`untestedEntries`, `unitPath.ts`). La révision générale (« Réviser ») ne
  sert toujours que les cartes échues.
- Parenthèse (2026-11-23) : des leçons consécutives d'une unité qui portent
  la même clé `aside:` (ainsi `aside: parmenide` sur `platon-idees-i1b`,
  `i1d`, `i1c`) forment une parenthèse. Dans leur séance, rappel compris,
  un bouton « Voir plus tard » remet à plus tard ses cartes, de la
  leçon en cours à la dernière de la parenthèse, compte ces leçons pour
  faites et reprend le parcours juste après (`asideFrom`, `LessonRoute`).
  Dans l'éditeur visuel, le bouton « ( ) Parenthèse », dans la barre du
  haut (à côté d'Annuler), y met la leçon ouverte : elle rejoint la parenthèse d'une leçon voisine, ou en
  ouvre une (`asideKeyFor`) ; l'arborescence marque ces leçons d'un « ( ) ».
  Toute leçon d'introduction d'une unité de texte (`passage.label:
  "Introduction"`) est d'office une parenthèse (2026-12-01, `asideKey` dans
  `src/content/course.ts`) : les introductions qui se suivent n'en font
  qu'une, sans clé `aside:` à écrire. Il en va de même (2026-12-02) des
  leçons de repérage, dont le titre commence par « Repérage » (« Repérage :
  le plan du traité 7 », unités-œuvres comprises).
- Le moteur de vocabulaire (`kind: vocab`, plus aucun cours ne l'emploie
  depuis le retrait du cours `demo`) n'a plus d'écran de présentation à part (l'ancienne
  auto-évaluation « nouveau / incertain / je savais ») : un mot rencontre
  directement un vrai exercice.
- Remplissez systématiquement `example` sur chaque mot de vocabulaire : c'est
  ce qui permet la phrase à trou, l'exercice à privilégier maintenant que la
  première rencontre avec un mot se fait dans un exercice qui compte (voir
  `content/README.md`).
