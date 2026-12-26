---
name: unite-texte
description: Crée de A à Z une unité de texte Cartophilo (piste « Textes » de Marx ou de Plotin, ou unité de texte dans une piste du Hors-programme ou de La vie) à partir d'un texte à étudier (seul, l'analyse étant alors écrite et vérifiée d'abord), d'un PDF (y compris scanné ou sans texte sélectionnable), d'un commentaire, de notes d'édition ou d'un export Quizlet de cartes déjà écrites, ou règle sur une unité existante son niveau de citations (part du texte à apprendre par cœur, niveaux 1 à 4) : leçons d'introduction, une leçon par paragraphe avec texte intégral et rappel explicatif, cartes-citation aux trous choisis, cartes-explication, validation, branchement dans le cours, commit et push. À utiliser dès qu'on demande de « faire une unité-texte », « ficher ce texte pour l'app », « créer les cartes de ce passage », ou d'importer des cartes Quizlet portant sur un texte précis.
---

# Créer une unité de texte

Une unité de texte fait **comprendre, puis savoir citer, un texte précis**.
Elle s'ouvre, si le texte est difficile, par des leçons d'introduction ; puis
vient une leçon par paragraphe, qui montre le paragraphe en entier suivi de
son explication, puis ses **cartes-citation** (le texte même, troué sur ce
qu'il faut savoir restituer), puis ses **cartes-explication** (à trou, une
information centrale sur le paragraphe). L'app joue les cartes dans l'ordre
écrit, révélées ou écrites au choix.

Cette skill est autonome : ses règles suffisent. N'ouvrir `content/textes.md`
ou `content/philosophie.md` qu'en cas de doute précis, jamais par principe.

**Principe directeur : faire comprendre avant de faire apprendre.** Une carte-
citation fait apprendre par cœur ; on n'apprend pas par cœur un texte qu'on
ne comprend pas encore. D'où l'ordre : introduction, texte et explication,
puis citations, puis explications ciblées.

## Les deux modèles

Deux unités `approfondie` font référence (désignées par l'utilisateur le
2026-12-02). **Avant d'écrire une unité, en lire quelques leçons** (les deux
introductions, trois ou quatre leçons de texte qui se suivent, un
prolongement), dans celle qui ressemble le plus au cas traité ; jamais les
deux fichiers en entier.

| | « Le capitaliste, capital personnifié » | « L'un est une réalité » |
| --- | --- | --- |
| Fichier | `content/courses/marx/units/n1863.yaml` | `content/courses/plotin/units/t34c13.yaml` |
| Sources | le texte seul et son explication écrite d'abord (Claude Doc), sans commentaire | une synthèse de l'argumentation fournie, un rapport de jury, les notes d'édition |
| Repères | mouvements et parties (`"1.1"` à `"3.4"`), `part` nommant la partie | lignes (`"13, 36-50"`), `part` nommant l'argument |
| Leçons | 2 d'introduction, 39 de texte, 2 de prolongement | 2 d'introduction, 29 de texte, 3 de prolongement |
| Citations (avant le taux de base de 20-30 %, § 5) | niveau 2 (51 %) | niveau 2 (45 %) |

Ce qu'elles ont en commun, et qu'on reprend :

- **Première introduction** : le texte situé (œuvre, traduction, ce qui le
  précède immédiatement), la progression en une phrase, puis le tableau
  `Lieu | Ce qui s'y joue` (modèle : `hobbes-leviathan-13-i1`) et un piège
  (`n1863-i1`, `t34c13-i1`).
- **Seconde introduction** : la question, la réponse qu'elle écarte, la
  thèse, la problématique, puis le tableau des difficultés avec la réponse du
  texte. Pour la manière d'énoncer, suivre `n1863-i2` et le § 3 : les
  étiquettes « Sa thèse : » de `t34c13-i2` ne se reprennent pas.
- **Une leçon par proposition ou par incise** (de cinq à une quarantaine de
  mots), les leçons d'une même partie partageant `label` et `part`.
- **Le rappel** s'ouvre sur ce que fait le segment, reformulé en une phrase
  de thèse ; puis il produit l'analyse et la justifie par les mots du texte
  (« Marx expose, comme l'indique le conditionnel, la thèse qu'il écarte »),
  chaque raison menée jusqu'à sa conclusion, jamais en « Pourquoi X ? Parce
  que Y » (voir « Affirmer, puis justifier ») ; les notions en
  encadré à leur première apparition ; un exemple concret pour ce qui est
  abstrait ; la prémisse implicite dépliée ; les autres textes de l'auteur et
  les adversaires convoqués là où ils éclairent un mot ; un piège à la fin
  (`n1863-p1` à `p3`, `t34c13-m1` à `m1d`).
- **Les cartes** : quelques cartes-citation en cascade sur le segment, puis
  des cartes-explication nombreuses, qui suivent l'ordre du rappel (notions,
  prémisses, exemples, renvois cités).
- **La fin d'un mouvement** fait le point sur ce qu'il a établi et sur ce
  qui reste à montrer (`n1863-p16`).
- **Les prolongements** : le bilan (ce que le texte démontre et ce qu'il
  laisse sans preuve, sans redire ce que les leçons de texte ont déjà fait
  apprendre, `n1863-o1`, `t34c13-bilan`), puis la portée et les
  confrontations (`n1863-o2`, `t34c13-o2` et `o3`).

Les règles ci-dessous priment sur ce que ces unités feraient autrement.

## 0. Ce qu'il faut avoir avant de commencer

**Vide ou remplie.** Sauf indication contraire, une unité à créer reste pour le
moment **vide** (consigne du 2026-11-27) : le découpage seul, des leçons avec
leur `passage` (`label`, `part`, `text`), `notes: ""`, `points: []`, ni
introduction ni prolongement, `depth:` au niveau demandé. Couper en fin de
phrase, brancher et valider (§ 2, § 8), committer et pousser (§ 10). Le reste
de la skill vaut quand l'utilisateur demande une unité remplie, ou le
remplissage d'une unité vide. Un texte envoyé avec son commentaire scanné peut
appeler une unité remplie : si rien ne le dit, le demander.

- **Le cours et la piste** : la piste `textes` de `marx`, de `plotin` ou de
  `la-vie` ; pour le Hors-programme, qui n'a pas d'onglet Textes, la piste du
  domaine (par exemple `morale`), avec un `group` (« La morale d'Aristote »).
- **Le texte**, dans la traduction que l'utilisateur veut faire apprendre (le
  lui demander si le commentaire en cite une autre). **Si le commentaire en
  articule deux** (un même auteur, une seule démonstration qui va de l'un à
  l'autre), juger s'il vaut mieux les séparer en deux unités ou les traiter
  comme une seule (§ 1 « Plusieurs textes »), et le dire à l'utilisateur avant
  de créer quoi que ce soit s'il n'a pas déjà tranché.
- **La référence** : œuvre, livre, chapitre, lignes (Bekker, Stephanus,
  Ennéades…), traduction.
- **Le commentaire et les notes**, s'il y en a : ce sont eux qui disent ce qui
  compte dans le texte, donc où placer les trous et quoi expliquer.

Ne demander que ce qui manque vraiment, en une seule question groupée.

### Lire les sources

1. `pdftotext -enc UTF-8 -layout fichier.pdf sortie.txt`, puis lire la sortie.
2. **Si elle est vide** (scan, ou texte dessiné en tracés), depuis la racine
   du dépôt, avec un dossier au **chemin court** :
   ```bash
   PYTHONUTF8=1 python .claude/skills/unite-texte/pdf_pages.py fichier.pdf "$TEMP/pages"
   node .claude/skills/unite-texte/render_pages.cjs "$TEMP/pages"
   ```
   puis lire les PNG une à une. Signaler à l'utilisateur tout passage
   illisible ou douteux (grec empâté, marques manuscrites), et le coût de
   cette lecture : un PDF à texte sélectionnable, ou le texte collé, revient
   moins cher.
3. **Juger la fiabilité des sources** : une réponse ou un commentaire qui
   porte des traces de génération automatique (références trop précises,
   coquilles étrangères, « illustrations » plaquées) ne vaut pas une note
   d'édition. N'en tirer une carte que si l'information est attestée ou
   vérifiable ; sinon la signaler, sans la faire apprendre.

### Sans commentaire

Quand il n'y a que le texte, sans commentaire ni notes, ne rien demander de
plus et ne pas écrire pour autant au fil de l'eau d'emblée : **produire
d'abord le commentaire qui manque**, qui tiendra lieu, dans toute la suite de
la skill, de « commentaire » (découpage, trous, introduction, sources des
cartes-explication). Quand l'utilisateur veut cette explication dans un
Claude Doc, ou pour un texte difficile, l'écrire avec la skill
`explication-texte` (global provisoire, lecture linéaire en profondeur,
retour au global), dont les parties X.Y deviennent les repères des leçons.

1. **Chercher ce qui existe déjà.** Les notes et la notice de l'édition dont
   le texte est tiré, si l'utilisateur a le PDF (le lui demander une fois,
   sans bloquer s'il ne l'a pas) ; un notebook NotebookLM de l'auteur ou de
   l'œuvre, s'il en est donné un (pour Plotin, le notebook « Plotin » de
   `cours-traite`), interrogé comme au § 1 bis de `cours-traite` : dans le
   navigateur intégré, historique supprimé, une question à la fois, en
   rappelant à chaque fois l'œuvre, la traduction et l'incipit du passage ;
   enfin le dépôt (`grep` sur l'auteur et l'œuvre dans `content/courses/`) :
   un cours, une entrée de glossaire ou une unité-œuvre voisins disent déjà
   le contexte, et l'unité doit s'accorder avec eux.
2. **Écrire l'analyse du texte entier**, dans un fichier du dossier
   temporaire, avant la première leçon. Elle suit, étape par étape, les
   consignes que l'utilisateur a données pour Montaigne, « Sur un enfant
   monstrueux » (II, 30, conversation du 2026-09-29, d'où vient
   `la-vie/units/montaigne-monstre`) ; chaque étape s'écrit après la
   précédente et s'appuie sur elle, comme une suite de questions :
   1. **Établir le texte** : l'extraire en entier, rétablir ce que
      l'extraction a perdu (ligatures *fi*, *ff*), mettre les références
      marginales entre crochets, retirer les notes de bas de page.
   2. **La thèse** : l'affirmation principale, celle que toutes les autres
      justifient. Si elle réunit des affirmations de statut différent (chez
      Montaigne, l'une sur ce qui est, l'autre sur nos jugements), les
      distinguer et dire ce qui les lie : laquelle dépend de l'autre, pourquoi
      l'une ne suffit pas à l'autre, donc ce que l'auteur doit fournir (une
      preuve, une explication de l'erreur). Situer aussi la question à
      laquelle le texte répond, **contre qui** (adversaire, opinion du temps)
      et sa place dans l'œuvre. Qualifier chaque affirmation avec le
      vocabulaire reçu de la discipline (*ontologique*, *anthropologique*,
      *épistémologique*, *éthique*…), jamais avec une étiquette forgée pour
      l'occasion : l'analyse de Montaigne disait la seconde thèse « que l'on
      peut dire diagnostique », l'utilisateur l'a corrigée partout en
      « anthropologique », et la carte qui la faisait apprendre avec.
   3. **Les arguments et les sous-arguments**, distingués rigoureusement, en
      répondant à la question : qu'est-ce qui, dans ce texte, permet à
      l'auteur d'affirmer sa thèse ? Ouvrir sur un glossaire des notions que
      les arguments font jouer ensemble. Pour chaque argument : ses étapes,
      la prémisse implicite qui le rend concluant, ce qu'il établit et **ce
      qu'il ne suffit pas à établir**, qui appelle l'argument suivant (chez
      Montaigne, Dieu qui voit tout ne prouve pas qu'il n'y a pas de
      dérèglement réel, d'où le second sous-argument, Dieu qui produit).
      Finir chaque argument par ce qui a été établi.
   4. **Les portées, propres à ce texte** : les domaines qu'il touche
      réellement, choisis pour lui et non tirés d'une grille (pour
      Montaigne, l'utilisateur a demandé les portées épistémologique,
      anthropologique, éthique et esthétique parce que ce texte-là les
      porte ; un autre texte en appellera d'autres). Distinguer ce que le
      texte affirme de ce qu'on peut en tirer en le prolongeant. Y joindre
      ce que le texte fait comprendre des **concepts de l'épreuve** (pour La
      vie : *nature*, *vivant*, *norme*…). Élargir au-delà, vers d'autres
      angles d'analyse, se décide au cas par cas, quand le texte y prête.
      **Texte sur la vie** (La vie, ou tout texte qui porte sur un point
      précis ou un débat précis de la philosophie de la vie) : ne pas
      élargir la perspective très loin, mais **couvrir ce que le texte
      engage du concept de vie et de ce qui le concerne** (la biologie, le
      vivant, la mort, la santé et la maladie, le sens de la vie, la
      conduite de sa vie…), et viser précisément ce à quoi on n'aurait pas
      pensé une fois l'analyse finie : une fois l'explication écrite,
      reprendre ces domaines un à un et se demander ce que le texte en
      dit, suppose ou permet d'en penser (chez Montaigne, la vie qui
      fonctionne à travers l'anomalie, les membres de l'enfant sans tête
      « nourris et vivants », un vivant ou deux). Ne garder que ce que le
      texte autorise vraiment. Portées et confrontations vont aux leçons
      de prolongement (§ 3), jamais dans les leçons de texte. Un texte qui
      ne parle de la vie qu'indirectement (l'âme chez Aristote) reçoit en
      plus l'analyse explicite du concept : sa définition, son statut
      ontologique et épistémologique, ses rapports aux notions voisines
      (corps, âme, mort, vivant…), et les titres disent, autant que le
      propos le permet sans le forcer, quelque chose de la vie.
   5. **Les mouvements et l'explication linéaire** : découper le texte selon
      les arguments distingués, en mouvements (repérés par leurs lignes ou
      leurs paragraphes, chacun avec son rôle : pose, réfute, généralise,
      démontre, conclut), puis réorganiser tout ce qui précède linéairement,
      « extrait -> explication », chaque extrait cité en entier, dans
      l'ordre, et chaque argument à l'endroit du texte qui le porte ; une
      synthèse par mouvement (ce qui y a été établi), une conclusion ; les
      portées et les confrontations à part, après l'explication. C'est, pour
      l'explication, la forme de la fiche de Montaigne
      (`exemples/montaigne-II-30-analyse.txt`, telle que la conversation l'a rendue, avant les retouches) : préalables (thèse,
      mouvements, glossaire), puis les mouvements extrait par extrait. Le
      découpage en extraits est celui de l'unité (§ 1, « Paragraphe long,
      découpé en extraits » au § 4).
   À chaque étape, noter aussi **ce qui est décisif** (le mot, la modalité
   sur lesquels tient l'argument : la carte des trous, § 5, qu'aucun
   commentateur ne fournit ici), les **contresens** à éviter, et les
   **confrontations** avec les auteurs qui comptent pour l'épreuve (pour La
   vie, Canguilhem, Aristote, Bergson…), développées d'après leur texte,
   avec l'ouvrage, la partie et le chapitre, et non en une allusion :
   l'analyse ne disait de Canguilhem qu'une formule (« de valeur
   négative ») ; l'utilisateur en a tiré une quinzaine de cartes sur « La
   monstruosité et le monstrueux » (*La Connaissance de la vie*, I, 5) :
   écart statistique, tératologie, polarité de la vie, monstre et mort,
   monstre et pathologique.
   Relire l'analyse d'un bout à l'autre et corriger ce qui ne s'enchaîne
   pas : c'est la seule vue d'ensemble qu'aura l'unité.
3. **Vérifier ce qui sort du texte.** Ce que l'analyse tire du texte même
   (thèse, arguments, structure) s'atteste par le texte cité. Tout le reste
   (dates, place dans l'œuvre, renvois à d'autres textes, positions des
   commentateurs, débats d'interprétation) vient de ma connaissance et se
   vérifie par une recherche avant d'aller dans un rappel ou une carte :
   vérifier plutôt que retirer, mais ne faire apprendre que ce qui est
   confirmé, et signaler le reste dans le compte rendu. Un commentateur ne
   se nomme qu'avec une position attestée, jamais de mémoire seule.
   **Les renvois à d'autres textes de l'auteur se citent dans la traduction
   du texte étudié**, retrouvés dans son édition (PDF de l'utilisateur, par
   exemple `D:\Downloads`), avec le titre et la numérotation de chapitre de
   cette édition. La fiche de Montaigne citait de mémoire le texte ancien
   (« On s'apprivoise à toute étrangeté par l'usage », Villey) quand l'unité
   suit la traduction de Guy de Pernon (« on se fait à n'importe quelle
   étrangeté au fil du temps et par la force de l'habitude ») et numérotait
   « Des cannibales » en I, 31 au lieu de « Sur les cannibales », I, 30 :
   l'utilisateur a tout repris sur l'édition.
4. **Écrire l'unité** comme d'ordinaire (§ 1 à § 9), l'analyse tenant lieu de
   commentaire : les rappels la développent paragraphe par paragraphe, les
   leçons d'introduction et de prolongement en reprennent la question, les
   notions, les positions rivales et les enjeux, les trous suivent ce qu'elle
   a jugé décisif. Ce que l'analyse remarque sur la manière (la précision
   d'un récit, une prudence de témoin) se dit dans le rappel, sans faire
   trouer chaque détail qui l'illustre (§ 5, règle 7). Portées et
   confrontations vont en prolongement (§ 3), avec leurs cartes. Ce
   prolongement apporte du neuf et ne récapitule pas : chez Montaigne, la
   conclusion de l'analyse convertie telle quelle (« conjonction »,
   « regarde », « féconde ») redisait en réponses vagues ce que les extraits
   avaient déjà fait apprendre, et l'utilisateur l'a supprimée.
5. **Le dire dans le compte rendu** (§ 10) : l'unité repose sur ma propre
   analyse, avec les sources consultées (notebook, édition, recherches) et
   les points d'interprétation où une autre lecture était possible.

## 1. Préparer

- **Le niveau de l'unité** (`depth:` dans l'en-tête ; table complète dans
  `content/textes.md`, « Trois niveaux ») : il fixe le grain du découpage et
  l'ampleur du rappel, jamais la rigueur. Le choisir d'après le texte, ou
  prendre celui que l'utilisateur demande ; sinon `normale`, et le dire.
  - **`approfondie`** : texte dense et central, où chaque mot compte. Une
    leçon par segment de phrase (une proposition, une incise) ; le rappel
    interroge chaque mot. Modèles : `marx/units/n1863` et
    `plotin/units/t34c13` (voir « Les deux modèles »).
  - **`normale`** : le cas ordinaire. Une leçon par phrase ou par deux
    phrases ; le rappel interroge chaque phrase, ses mots décisifs, ses
    prémisses implicites, son lien avec la précédente. Modèle :
    `marx/units/m1844` à `m1844e`.
  - **`allegee`** : texte où il y a peu à expliquer et à commenter, dont le
    but est surtout d'être appris par cœur. Une leçon par paragraphe, ou,
    si le paragraphe est trop long, une leçon pour une, deux ou trois
    phrases. Le rappel ne donne pas les mouvements du texte : il en donne
    **la structure argumentative** (la thèse, ses raisons, chaque « donc »,
    ce qui est posé et ce qui est déduit), pour le comprendre vite et
    facilement. **4 à 8 cartes-explication par leçon** : chaque leçon
    condensant beaucoup de texte, le rapport entre texte et explication baisse
    déjà, et il n'y a pas à réduire en plus les cartes-explication.
- **Identifiant de l'unité** : court, sans accent, unique dans le cours
  (`n1841`, `t10c1`, `m8`). Leçons `<id>-i1`, `<id>-i2`… (introduction),
  `<id>-p1`, `<id>-p2`… (paragraphes), `<id>-o1`, `<id>-o2`…
  (prolongement), `<id>-ouverture` ; cartes
  `<id>-p1-1`… Un identifiant ne se réutilise jamais : la révision espacée
  s'y rattache.
- **Fusions au remplissage** (demandé le 2026-11-28) : au moment de remplir
  une unité laissée vide, relire son découpage et réunir les leçons voisines
  qui sont claires et peu denses et portent un même mouvement (environ 180
  mots au plus après réunion ; deux courts paragraphes voisins peuvent l'être,
  repère `"§33-34"`, sans couper un paragraphe entre deux repères). La
  première leçon garde son identifiant, toutes les cartes sont gardées, et
  celles qui citent un morceau reçoivent un `fragment` (`1/2`, `2/2`). Modèle :
  les unités `hobbes-leviathan-13` et `-14`. **Pas pour Plotin**, dont
  l'écriture est très dense.
- **Découpage en paragraphes** : la numérotation du texte s'il en a une ;
  sinon ses mouvements, repérés par leurs lignes (`label: "1178a22-28"`,
  `"l. 3-11"`), de préférence selon le découpage du commentaire. Un intitulé
  court par paragraphe, qui dit son mouvement. Un paragraphe sans intérêt
  pour l'épreuve peut être sauté. **Puis les leçons, au grain du niveau** :
  quand un paragraphe se coupe en plusieurs leçons (`normale`, `approfondie`,
  ou un long paragraphe d'une unité `allegee`), chaque leçon cite sa seule
  portion dans `passage.text`, et toutes portent le même `label` et le même
  `part`, pour que « Lire le texte » recouse le paragraphe ; leurs
  identifiants suivent celui du paragraphe (`<id>-p1`, `<id>-p1b`,
  `<id>-p1c`…), sans numéro dans le titre. Les cartes-citation citent alors
  leur seul segment, entre « », sans `fragment`.
- **Dialogues** (Platon, Plotin) : dans `passage.text`, chaque réplique,
  ouverte par son tiret, fait son propre alinéa (une ligne vide avant elle),
  même quand l'édition ou le PDF les enchaîne. Les tirets d'incise restent
  dans la phrase. Quand l'édition nomme le personnage au lieu du tiret
  (Brisson pour le *Criton*), son nom en capitales est suivi de deux-points :
  « SOCRATE : … », « CRITON : … », « LES LOIS : … » (`m7`, `p1`).
- **Fragments** : un paragraphe de plus de 80 mots environ se cite en
  plusieurs fragments (`1/3`, `2/3`, `3/3`), coupés aux fins de phrase.
- **Paragraphe en parties** : quand l'utilisateur veut une explication très
  détaillée d'un paragraphe long (chaque mot, chaque phrase, chaque
  argument), le découper en mouvements, chaque mouvement en trois ou quatre
  parties, repérées `"1.1"`, `"1.2"`… `"3.4"` si l'unité n'analyse que ce
  paragraphe (`"§103 (1)"`, `"§103 (2)"`… si elle en couvre plusieurs), avec
  les mêmes numéros et intitulés dans l'explication écrite, et
  chaque partie en plusieurs leçons, une par
  groupe de mots ou de phrases à expliquer : chaque leçon cite sa seule
  portion dans `passage.text` et porte l'intitulé de sa partie dans
  `passage.part` (voir `content/textes.md`, « Un paragraphe en parties » ;
  modèle : `marx/units/n1863`). Vérifier que les portions mises bout à bout
  redonnent le paragraphe exact.
- **Introduction** : décider s'il faut des leçons d'introduction (§ 3). Oui
  dès que le texte est difficile, ou que le commentaire consacre une partie au
  problème ou aux débats. Les notions, elles, n'y vont pas : repérer pour
  chacune la leçon où le texte s'en sert pour la première fois, qui la
  définira dans un encadré (§ 4).
- **Ce qui compte** : relire le commentaire et les notes pour repérer, dans
  chaque paragraphe, la thèse, les notions, les images, et ce que le
  commentateur désigne comme décisif. C'est la carte des trous (§ 5).

### Plusieurs textes

Rare, mais parfois le bon choix (voir § 0) : un commentaire construit une
seule démonstration à partir de deux textes du même auteur, s'appuyant sur
l'un pour éclairer l'autre. Les séparer romprait ce mouvement et dupliquerait
dans les deux unités la thèse qui les tient ensemble ; une seule unité peut
alors les citer l'un après l'autre, à condition que chaque leçon porte sa
référence dans **`passage.source`** (l'ouvrage cité, par exemple `"Discours
sur l'origine et les fondements de l'inégalité"`), affichée avec `label`
partout où la carte peut revenir détachée de sa leçon (révision, « Lire le
texte »).

`label` change de nature avec l'ouvrage, et **recommence** à chaque
changement de texte plutôt que de continuer la numérotation du texte
précédent : `§1, §2…` pour un texte qu'on cite habituellement par paragraphe
(des chapitres courts et numérotés dans l'édition de référence, comme *Du
contrat social*) ; sinon, un repère qui ne prétend à aucune réalité textuelle
— `"Fragment 1"`, `"Fragment 2"`… — plutôt qu'un faux `§n`, surtout si
l'extrait est fragmenté sans suivre les alinéas du texte.

## 2. Écrire au fil de l'eau

Une leçon à la fois, directement dans le fichier : ne jamais rédiger toute
l'unité d'un bloc.

1. Créer `content/courses/<cours>/units/<id>.yaml` avec l'en-tête et la
   première leçon seulement ; ajouter `<id>` à la fin de `units:` dans la
   piste visée de `content/courses/<cours>/course.yaml`, et incrémenter
   `version:` de ce même fichier.
2. Valider (§ 8), corriger.
3. Ajouter la leçon suivante **à la fin du fichier**, sans relire ni
   réécrire les précédentes. Valider. Recommencer.

Pour chaque leçon, écrire **d'abord le rappel** (`notes`) : il sert de
garde-fou de compréhension avant de choisir les trous.

```yaml
# Unité de texte (voir content/textes.md) : <œuvre, référence, traduction>.

id: <id>
title: "<Titre court du texte> (<année>)"   # date obligatoire chez Marx : la piste Textes se trie par elle ; chez Plotin : « <Titre> (traité X, chap. Y) », sans l'ordre de Porphyre
subtitle: "<*Œuvre*, livre, chapitre, lignes>"   # la référence, affichée sur chaque exercice ; chez Marx, c'est aussi la réponse du repérage des textes : œuvre, puis lieu le plus précis possible
icon: page
color: coral                      # la couleur de la piste
group: "<Groupe>"                 # facultatif hors du Hors-programme : traité, ensemble de passages, auteur ; suivre les voisines de la piste
depth: normale                    # approfondie | normale | allegee, voir § 1
lessons:                          # pas d'`intro:` sur une unité-texte (voir plus bas)
- id: <id>-i1
  title: "<Le texte, sa place, le problème>"
  notes: |-
    <Rappel d'introduction, voir § 3.>
  passage:
    label: "Introduction"          # pas de `text` : rien à citer
  points:
  - id: <id>-i1-1
    sentence: "<Carte-explication autonome avec un ___>"
    answer: "<réponse unique>"
    alt: []
- id: <id>-p1
  title: "<Intitulé du mouvement>"
  notes: |-
    <Explication du paragraphe, voir § 4.>
  passage:
    label: "§1"                    # ou les lignes : "1178a9-22"
    # source: "<Ouvrage cité>"     # seulement si l'unité en articule plusieurs, voir § 1
    text: "<Le paragraphe en entier, tel quel, sans guillemets autour>"
  points:
  - id: <id>-p1-1
    fragment: "1/2"
    sentence: "« <Le fragment 1/2 en entier, avec ___ sur ce qui compte> »"
    answer: "<le texte masqué>"
    alt: []
  - id: <id>-p1-2
    fragment: "1/2"
    sentence: "« <Le même fragment, trous : ___ … ___> »"
    answer: "<réponse 1> ; <réponse 2>"
    alt: []
  - id: <id>-p1-9
    sentence: "<Carte-explication autonome avec un ___>"
    answer: "<réponse unique>"
    alt: []
```

**Pas de `intro:` sur une unité-texte** (demandé le 2026-11-28, retiré des 37
unités qui en avaient) : la « Présentation » qu'il affiche en tête du premier
rappel redit ce que la leçon d'introduction explique. La situation du texte va
dans le rappel de `<id>-i1` (§ 3), ou nulle part.

Toutes les chaînes entre guillemets droits doubles : les phrases contiennent
des deux-points. En Python, les écrire avec `json.dumps(s, ensure_ascii=False)`
(qui échappe tout ce qu'il faut) et placer le générateur dans un fichier
plutôt que dans une commande : le terminal altère les barres obliques
inverses.

## 3. Les leçons d'introduction

**Leur nombre ne dépend que du texte, jamais du niveau** : y a-t-il beaucoup
à savoir pour le comprendre (ce qui le précède, le débat où il entre, ce
qu'il suppose) ? Aucune si le texte se comprend de lui-même ; une s'il suffit
de le situer et d'en donner le plan ; deux quand il faut aussi poser la
question, la réponse ordinaire qu'il conteste, sa thèse, sa problématique et
ses difficultés (modèle : `m1844-i1`, « Le texte, sa place et son plan », puis
`rousseau-le-droit-du-plus-fort-i2`, « La question, la thèse, la
problématique » ; le tableau `Difficulté | Où elle se trouve | Réponse du
texte` se prend à `m1844-i2`, dont les étiquettes ne se reprennent pas).

**La question, la thèse et la problématique ne s'annoncent pas comme telles**
(retouches de l'utilisateur sur `rousseau-le-droit-du-plus-fort-i2`,
2026-11-27). Le rappel les énonce directement : ni « La question : », ni « Sa
thèse : », ni « Sa problématique : », ni « Pourquoi est-ce une question ?
Parce que… ». C'est la phrase et son enchaînement qui disent leur rôle :

- la question vient dans la phrase qui la porte (« **Le texte se demande si
  {amber}la force peut fonder un droit{/amber}** ») ;
- ce qui en fait une difficulté suit aussitôt, sans être introduit (« De
  fait, les pouvoirs établis sont presque tous nés de la force… ») ;
- la thèse s'affirme en tête de son paragraphe (« {coral}**La force ne fait
  pas droit.**{/coral} ») ;
- la problématique s'enchaîne par un connecteur et se pose en question,
  soulignée (« __Dès lors, comment montrer que… ?__ »).

La règle vaut aussi quand le modèle cité plus haut, ou une analyse écrite au
préalable (§ 0), emploie ces étiquettes. Le titre de la leçon, lui, peut les
nommer.

Avant la première leçon-paragraphe, ces leçons donnent ce qu'il
faut pour comprendre le texte : le problème auquel il répond, les positions
rivales et leurs tenants, sa place dans l'œuvre. **Jamais de leçon sur les
notions** (« notions à connaître », définitions préalables) : l'utilisateur
les a fait supprimer sur `n1863`, il veut les découvrir petit à petit, au
moment où l'explication en a besoin. Chaque notion se définit donc dans un
encadré `? Terme : définition` du rappel de la leçon où le texte l'emploie
pour la première fois (§ 4), avec ses cartes ; une notion que la seule
introduction emploie s'y glose en passant, entre parenthèses ou par
apposition, sans encadré. Un rappel par leçon, un
écran au plus : au-delà, couper en deux leçons. Puis des cartes-explication
(§ 6). Les cartes de contexte général (débats d'interprétation, arguments
voisins, place dans l'œuvre) vont là, pas dans les paragraphes — sauf quand
le commentaire les développe à propos d'une ligne précise du texte : elles
suivent alors le commentaire (§ 6, « Tout le commentaire »).

**Le plan du texte**, dans la première leçon d'introduction : deux ou trois
phrases qui disent la progression, chaque groupe de lignes en gras avec son verbe
(« **Les lignes 412b17-25 refont l'expérience sur l'œil** »), puis un tableau de
structure à **deux colonnes**, `Lieu | Ce qui s'y joue`. **Modèle :
`hobbes-leviathan-13-i1`** (Léviathan, XIII), donné en exemple par
l'utilisateur le 2026-12-05 ; s'y conformer avant tout autre. Une ligne par
mouvement argumentatif ; un seul repère dans la colonne Lieu. Pas de colonne
« Mouvement » (jugée en trop par l'utilisateur, 2026-12-03).

Ce que ce modèle a de bon, et qu'on reprend à chaque ligne :

- **Une thèse par ligne, dite clairement** : une phrase simple, qu'on comprend
  sans avoir lu le texte (« Sans loi, **rien n'est injuste**, et il n'y a ni
  propriété ni tien ni mien »), sans jargon ni allusion.
- **L'enchaînement se lit d'une ligne à l'autre** : chaque ligne reprend ce
  que la précédente a établi et dit ce qu'elle en tire (« L'égalité des
  aptitudes donne l'égalité des espérances », « De la défiance naît
  l'anticipation », « Cette guerre ne laisse… »). Lue de haut en bas, la
  colonne déroule la logique argumentative du texte, pas une liste de sujets.
- **Le mot clef en gras**, un (au plus deux) par ligne : la notion qui porte
  la thèse du lieu (**égaux**, **anticipation**, **gloire**, **puissance
  commune**), pour guider la lecture du tableau d'un coup d'œil.
- La raison ou l'exemple qui porte la thèse, brièvement, entre parenthèses ou
  après deux points (« par le corps (le plus faible peut tuer le plus
  fort) »).

- **Lieu**, à gauche : le repère seul, dans une forme que le moteur reconnaît.
  Une portion sans numéro propre se nomme en toutes lettres (« § 2, première
  moitié »), pas « § 2, 1 et 2 ».
- **Ce qui s'y joue**, à droite : tout ce qu'il faut savoir de ce lieu, en une
  phrase complète : ce que fait l'auteur et sur quoi, la thèse établie et sa
  raison (« la puissance de vivre suppose l'âme, ce qui exclut le cadavre et
  la semence »). On doit pouvoir suivre l'argument du texte en lisant cette
  seule colonne. Jamais un verbe sans objet (« poser », « montrer »), ni
  l'exemple employé à la place du rôle (« la hache », « l'œil »).

**Leçons de prolongement** : le plus souvent une ou deux, leur pendant à la fin de l'unité,
après les paragraphes. Elles reçoivent ce que le commentaire développe *après*
le texte sans le commenter ligne à ligne (un exposé de fond, une notion
voisine, la conclusion d'un essai thématique), et, **toujours, les portées et
les confrontations** : la leçon de texte explique le texte, et rien d'autre ne
s'y mêle (demandé par l'utilisateur sur `aristote-ame-vue-oeil` ; modèle de
construction : les leçons `o1` et `o2` de `bichat-vie-mort`). Une leçon-paragraphe
garde seulement une phrase qui dit ce que le passage établit pour le concept de
l'épreuve. Les passages parallèles qui servent à comprendre une ligne restent
dans sa leçon ; ceux qui en tirent une thèse sur autre chose passent en
prolongement. S'il y a deux leçons, l'une pour les portées (le concept), l'autre
pour les confrontations (les auteurs et les débats) ; un texte riche peut en
demander une de plus (`t34c13` : bilan et deux autres). Même forme qu'une
introduction : `label: "Prolongement"`, pas de `text`, un rappel et des
cartes-explication. Avec un commentaire, ce qui prépare la lecture va en
introduction, ce qui la prolonge en prolongement. Pour faire apprendre un autre
texte, c'est une ouverture (§ 6), avec son texte, placée juste après les
paragraphes et avant les prolongements.

## 4. Le rappel de chaque paragraphe

Affiché sous le texte cité, avec le titre « Explication ». C'est un vrai
commentaire du passage, pas un résumé d'une ligne.

**Tout justifier, à tous les niveaux.** Le rappel s'interroge sur tout ce
qu'il touche (« pourquoi ce mot ? pourquoi cette phrase ici ? pourquoi
« donc » ? ») et n'accepte rien qui ne soit justifié : il cherche chaque
prémisse implicite, chaque articulation, même imperceptible, et mène chaque
question jusqu'à sa conclusion ; mais ces questions restent dans l'atelier,
le rappel n'en donne que la réponse (ci-dessous). Le niveau ne
règle que **ce sur quoi** portent ces questions : chaque mot (`approfondie`),
chaque phrase (`normale`), la chaîne d'arguments du passage (`allegee`).
C'est le reproche de l'utilisateur aux premières versions de `m1844` à
`m1844e` (2026-11-22) : des sous-parties de deux phrases juxtaposées, des
prémisses posées sans être dépliées (« Prémisse implicite : … » sans suite),
de l'allemand en parenthèse sans conséquence, aucune notion définie, aucun
exemple. À éviter :

- les intertitres numérotés dans un même rappel (« 1.1 », « 1.2 ») : un
  rappel suit un seul fil ;
- une remarque de traduction qui ne mène à aucune conclusion : relever
  l'allemand seulement quand il change le sens (un « donc » effacé, un
  mot qui revient d'un texte à l'autre) ;
- une phrase de commentateur gardée entre guillemets sans son nom : la
  rendre en paraphrase.

Le rappel contient :

- **la thèse**, dans un premier paragraphe dont l'idée directrice est en
  gras ;
- **la fonction et l'enjeu du morceau** par rapport aux autres (voir « Situer
  chaque morceau », ci-dessous) ;
- **l'argument pas à pas** ;
- **un tableau** dès qu'une notion se compare sur deux axes (quatre
  exemples et ce dont ils ont besoin, deux vertus, trois lectures) ;
- **un piège** (`! …`) en fin : le contresens à éviter ;
- **les notions en encadré** (`? Terme : définition`, en violet ; le terme
  prend toujours une majuscule à sa première lettre, « ? Réminiscence »,
  « ? Forme intelligible (*eidos*) », 2026-12-01) : chaque
  notion que l'explication emploie (*valeur*, *capital*, *substance*,
  *idéologie*…) se définit dans un encadré, à la leçon où le texte s'en
  sert pour la première fois, et l'explication s'en sert sans la redéfinir.
  Jamais de leçon d'introduction consacrée aux notions : l'utilisateur les
  veut introduites petit à petit (`n1863`). Les cartes qui les font
  apprendre vont dans cette même leçon. L'encadré se place avant la phrase
  du rappel qui emploie la notion, jamais après ; il garde l'exemple concret
  qui la fait comprendre (« une table qui demande deux fois plus de travail
  qu'une chaise vaut deux fois plus »), et sa définition reste en un ou deux
  membres colorés comme le reste du rappel. Une notion déjà définie ne se
  redéfinit pas plus loin : l'explication s'en sert.

### Affirmer, puis justifier

Demandé par l'utilisateur le 2026-12-17, sur `n1867b`. Le rappel ne procède
pas par « **Pourquoi X ?** Parce que Y » : il énonce l'analyse, et la justifie
par les particularités du texte (un mode, une conjonction, un adverbe, une
reprise). Son modèle : « Marx expose, comme l'indique le conditionnel, la
thèse **qu'il écarte** : […]. Ce qu'il refuse, c'est cet ordre. »

### D'après un rapport de jury

- Toutes les analyses **positives** du rapport figurent dans les rappels, en
  entier : échos à d'autres textes, notes, références, étymologies, exemples.
  On peut reformuler, jamais résumer ni paraphraser.
- Un texte cité par le rapport se cite **au mot près**, avec sa référence,
  dans la traduction de référence ; quand celle-ci ne l'a pas (les notes du
  *Capital* I, absentes du texte GEME), dans la traduction que cite le rapport.
- Les **contresens** relevés vont dans un encadré piège (`! …`), à l'étape où
  ils se commettent ; il n'est pas nécessaire de les reprendre tous.
- Avant de publier, relire le rapport paragraphe par paragraphe en face des
  rappels, et vérifier chaque citation par script.

### Situer chaque morceau dans l'économie du texte

**Dans toute unité de texte, à tous les niveaux** (demandé par l'utilisateur
le 2026-12-03) : chaque leçon de texte dit ce que son morceau **fait** par
rapport aux autres, et ce qui s'y joue. On ne comprend un passage qu'en le
rapportant à ce qui précède et à ce qui suit. Modèle : `platon-phedre-ame`.

- **Où** : en tête du rappel, juste après la thèse, dans un paragraphe ouvert
  par une affirmation en gras propre au passage (« **Cette première étape
  établit…** »), et non par une question ; jamais une étiquette répétée de leçon en
  leçon (« Fonction : », « Enjeu : »).
- **Quoi** : le **rôle argumentatif précis** du morceau dans l'économie
  générale du texte, aux deux échelles (précisé le 2026-12-04) : proche (le
  paragraphe, la section) et lointaine (l'œuvre). Répondre à : qu'est-ce que
  cela permet pour la suite ? pourquoi maintenant, et pas plus tôt ni plus
  tard ? dans quel but ? Donc la **fonction** (à quelle demande il répond, ce
  qu'il reprend, ce qu'il prépare) et l'**enjeu** (ce qu'on perdrait sans
  lui), avec le repère des passages visés, proches ou lointains. Ce qui se
  dit d'un autre lieu de l'œuvre se vérifie, ou ne s'écrit pas.
- **Longueur** : quelques phrases, une seule si la place du morceau est
  vraiment simple. Pas de redite du plan de l'introduction :
  « après la première preuve vient la deuxième » ne situe rien.
- **Carte** : une carte-explication par leçon sur cette fonction ou cet
  enjeu (identifiant `…-e1` dans le modèle), qui se comprend hors de la leçon.
- **Introductions** : dire de même ce que l'extrait fait dans l'œuvre
  (pourquoi à cet endroit, ce que la suite en tire), avec sa carte.

Une unité refondue ou reprise reçoit ce paragraphe là où il manque.

Retouches de l'utilisateur sur Bichat, à anticiper :

- **Pas de précaution de méthode dans l'intitulé ni dans la phrase** (« Bichat
  ne nomme personne, et Huneman ne commente pas l'expression : il faut la
  reconstruire ») : la question suffit, et le tableau dit lui-même, par sa
  colonne de limite, que la piste est fragile.
- **Pas d'attribution à un commentateur** (« d'après Huneman », « Huneman
  note que », « Huneman le résume ») pour ce que le texte ou le raisonnement
  établit déjà ; le nom ne reste que pour une position qui lui appartient en
  propre (voir § 6, « Un commentateur »). Une phrase qui résume le texte se
  dit sans lui.
- **Cases de tableau courtes** : une référence principale par case ; les
  textes d'appoint (une méthode, un second auteur) qui l'alourdissent sont
  retirés.
- **`tables:` dans la leçon** quand un tableau est écrit : une banque sur la
  colonne qui s'apprend, une case seule (`cell`) sur chaque étiquette qu'on
  ne peut pas formuler autrement, ici les trois termes de la définition
  (`« fonctions »`, `« ensemble »`, `« qui résistent à la mort »`).

### La mise en relief du rappel

Même règles que pour les unités-œuvres (`cours-traite`, « La mise en
relief », et `content/philosophie.md`) : le rappel se lit d'un coup d'œil, et
chaque marque a une fonction. Les retouches de l'utilisateur sur
`bichat-vie-mort` les ont confirmées sur une unité de texte.

- **Gras** sur le contenu décisif et les conclusions, pas sur la formule qui
  l'introduit ; **souligné** (`__…__`) sur les propositions qui portent
  l'argument (prémisses, membres d'une alternative). Les deux se combinent
  pour l'intitulé d'une étape.
- **Couleurs**, le code fixe de `content/philosophie.md` (harmonisé le
  2026-11-05), toujours le même : `green` la thèse retenue ;
  `red` et `pink` ont la même valeur (le négatif, ce qui est rejeté, le
  contraire, l'opposition) et alternent surtout pour la lisibilité : deux
  membres négatifs voisins ne prennent pas la même couleur ; `violet` les termes techniques et notions
  clés ; `blue` les termes étrangers, grecs, latins et allemands, en
  italique (`{blue}*Leib*{/blue}`) ; `teal` les citations ; `sky` la structure, les sources et les
  autres auteurs ; `coral` l'argument (la raison qui justifie, les
  propriétés établies, les conclusions) ; `amber`, variante du corail, ce
  qui est central ou fait comprendre un point difficile, et les emplois
  réguliers listés plus bas ; `yellow` les exemples, images et analogies.
- **Dans la phrase de thèse d'ouverture**, seuls les mots qui portent
  l'idée sont colorés, la phrase n'est pas entièrement en couleur : par
  exemple la question en `amber`, la notion définie en `violet`, la
  définition en `coral` (`**Le texte répond à la question**
  {amber}**« qu'est-ce que la vie ? »**{/amber} **par une définition :**
  {violet}**la vie**{/violet} **est**
  {coral}**l'ensemble des fonctions qui résistent à la mort**{/coral}**.**`).
  Chaque couleur garde son rôle ; ce découpage n'est qu'un exemple.
- **Les paires vert/rouge (ou vert/rose, rouge et rose étant
  interchangeables)** opposent les deux pôles d'une même
  phrase : ce que la vie n'est pas, `{red}une chose{/red}`, `{red}une
  substance{/red}`, mais `{green}__une activité, un ensemble de
  fonctions__{/green}` ; le statut de ce qu'on ignore en `pink`, ce que
  l'on peut malgré tout savoir en `amber`.
- **Une notion et ce qu'on lui refuse** : la notion en `violet` gras, le
  verdict sur elle en `pink` (`**la** {violet}**physiologie**{/violet}
  **n'est** {pink}**pas une science reconnue**{/pink}`).
- **Dense, mais par petits groupes de mots** : les retouches de Bichat
  colorent beaucoup (presque chaque phrase porte une ou deux marques), sur
  un mot ou un membre court, jamais sur une phrase entière. Ce qui reste nu :
  les mots de liaison, la transition, le contexte historique. Un ensemble
  qu'on retient comme tel (« le vivant est entouré d'une destruction
  permanente ») se marque en `__souligné__`, avec la couleur du rôle sur son
  noyau (`__le vivant est entouré d'{red}une destruction permanente{/red}__`).
- **Rôles qui reviennent d'une retouche à l'autre** :
  - `violet` la notion, **chaque fois** qu'elle est le sujet de la phrase
    (`vie`, `mort`, `santé`, `milieu`, `menace`), et le terme cité entre
    guillemets (`{violet}« vie »{/violet}`) ;
  - `coral` la conclusion d'une phrase ou d'un paragraphe, la thèse que
    l'argument établit, et ce que le texte « fait comprendre » ; sur
    l'intitulé d'une étape, son dernier membre (`Le principe de réaction est
    le **{coral}principe de la vie{/coral}**`) ;
  - `amber` l'articulation (les « trois temps » d'un paragraphe, chacun
    marqué), la question en vedette, les éléments d'une définition, la
    prémisse, la thèse épistémologique (ce qu'on ne connaît que par ses
    effets), la nuance ou la prudence, la phrase de synthèse ;
  - `yellow` les exemples, cas et images : les âges (l'enfant, l'adulte, le
    vieillard), le pouls du fonctionnaire et du marathonien, « l'un se nourrit
    de l'autre », la comparaison avec l'anatomie ;
  - `sky` les noms des commentateurs et des auteurs convoqués
    (`{sky}Huneman{/sky}`, `{sky}Canguilhem{/sky}`, `{sky}**Claude
    Bernard**{/sky}`) ;
  - `red` ou `pink` ce que l'auteur écarte (le calcul en physiologie, le
    mécanisme, les « considérations abstraites », l'essence), et le cercle
    vicieux qu'on lui oppose ; `green` le contraire retenu (l'« aperçu
    général », ce qu'une phrase pose comme réponse).
- **Une citation** se marque en `teal`, mais pas seulement ses guillemets :
  les mots clefs de la citation sont teintés aussi. On découpe donc la
  citation : guillemet ouvrant `{teal}« {/teal}`, puis en teal les membres
  décisifs, les mots de liaison restant nus, le guillemet fermant avec le
  dernier membre (`{teal}« {/teal}bientôt {teal}ils succomberaient{/teal}
  s'ils n'avaient en eux {teal}un principe permanent de réaction »{/teal}`),
  voir `content/philosophie.md`. Jamais de citation écrite entière dans la
  couleur (`{teal}« … »{/teal}`), même courte : l'application n'en teinte que
  les guillemets, et ses mots clefs restent sans couleur.
- **Gras d'intitulé** : il ne couvre que ce qui est dit, ponctuation
  comprise, et il se rompt autour d'une couleur (`**par une définition :**
  {violet}**la vie**{/violet} **est**`). Une question posée dans
  l'intitulé y est seule en gras (`**Que visent les « considérations
  abstraites » ?**`), sans phrase de précaution sur les sources.
- Reporter ces marques dans les cartes-explication (gras sur les termes clés
  et les conclusions, souligné sur les prémisses), et **garder les retouches
  de l'utilisateur** lors d'une réécriture.

**Paragraphe long, découpé en extraits** (une fiche linéaire qui explique
extrait par extrait) : une seule leçon pour le paragraphe, dont le rappel
s'ouvre sur une vue d'ensemble du mouvement (affichée avec le paragraphe
entier : un tableau `Fragment | Ce qui s'y joue`, aux mêmes exigences
que le plan du texte, § 3), puis une section par
extrait, ouverte par `=== k Intitulé`, où k est le premier fragment de
l'extrait : elle s'affiche juste avant ses cartes, avec le texte qu'elle
couvre. Fragments numérotés à la suite dans le paragraphe (un extrait long en
couvre plusieurs) ; les cartes de chaque extrait à la suite, citations puis
explications. Plutôt qu'une leçon par extrait : « Lire le texte » montre
alors de vrais paragraphes.

Mise en forme : des paragraphes plutôt que des puces (les puces seulement
pour une énumération courte et vraiment parallèle), du gras pour l'idée
directrice, `*titre*`, `` `terme grec` ``. **Jamais d'italique à l'intérieur
d'un gras** (`**L'*Éthique* dit…**`) : l'analyseur ne sait pas les imbriquer
et affiche les astérisques ; sortir le titre du gras.

## 5. Les cartes-citation (d'abord)

- **Fidélité absolue** : le texte vient de la source fournie, mot pour mot,
  dans la traduction retenue ; jamais de mémoire.
- **Une carte répète son fragment entier**, entre `« »`, et porte son
  `fragment` ; un paragraphe court, cité d'un seul tenant, n'en a pas.
- **En cascade** : pour chaque fragment, une carte par morceau qui compte, le
  trou se déplaçant d'une carte à l'autre. La répétition est voulue.
- **Plusieurs trous** dans une carte quand les termes vont ensemble :
  `answer` les donne dans l'ordre, séparés par ` ; `.
- **La réponse est exactement le texte masqué**, même une phrase entière.

Deux règles commandent toute série de cartes-citation, dans cet ordre.

### Règle 1 : choisir ce qui doit être appris

Avant d'écrire une carte, dresser fragment par fragment la liste de **ce que
l'utilisateur devrait savoir par cœur, ces morceaux pris seuls** :

- les mots qui posent le problème ;
- la thèse ou la réponse, **entière** même quand la phrase est longue ;
- les membres de l'argument ;
- les exemples et les images, dans leur formulation.

Les transitions, les connecteurs et les chevilles restent hors des morceaux.
**Jamais de découpage mécanique** du texte en tranches contiguës, une carte par
tranche : le niveau règle combien on retient, le choix reste un jugement sur
chaque phrase. Même au niveau 4, les cascades se bâtissent sur des morceaux
qui ont un sens.

Modèle donné par l'utilisateur (`plotin/units/t7c2`, premier paragraphe) :
« comment naît-il » ; « demeure inchangé » ; la réponse entière, « En chaque
chose, il y a un acte qui appartient à la réalité […] tout en étant différent
de la chose elle-même. » ; « feu, pour lequel il y a la chaleur qui constitue
sa réalité, et une autre chaleur qui naît de la première » ; « le feu exerce
l'acte qui est naturellement inhérent à sa réalité tout en restant du feu ».

### Règle 2 : apprendre les morceaux longs en cascade

**Un morceau long ne se demande jamais d'un bloc sans avoir été préparé.** Dès
qu'un morceau choisi passe neuf mots environ, des cartes plus courtes, prises
**à l'intérieur de lui**, le précèdent :

1. les mots ou groupes décisifs ;
2. les membres de phrase ;
3. pour une très longue phrase, ses grandes propositions ;
4. le morceau entier.

- Jusqu'à huit mots environ, une seule carte suffit. À neuf ou dix, un trou
  intérieur puis le morceau. Au-delà, deux au moins.
- Les trous d'un fragment vont du plus court au plus long.
- La cascade n'élargit pas la part apprise : elle ne sort pas des morceaux
  choisis à la règle 1.
- **En réduisant un niveau, on retire des morceaux, jamais la cascade de ceux
  qu'on garde.**

### Le niveau de citations

La quantité de cartes-citation **varie d'un texte à l'autre** : l'un est plein
de phrases chocs, de passages célèbres, de formules utiles et de définitions,
un autre se comprend plus qu'il ne se cite. Elle se mesure par la **part des
mots du texte qui passent dans au moins un trou**, et se demande par niveau, à
l'écriture ou **une fois l'unité faite** (« niveau 3 sur le Léviathan XIII »,
« monte cette leçon au niveau 4 »). Demandé sur une unité restée vide, un
niveau autorise ses cartes-citation, sans les rappels ni les
cartes-explication.

| Niveau | Part apprise | Ce qu'on fait apprendre |
| --- | --- | --- |
| **1, formules** | jusqu'à 25 % environ | les phrases chocs, les passages célèbres, les définitions, les formules utiles : de quoi citer le texte dans une copie |
| **2, essentiel** | 35 à 50 % | de plus, la thèse de chaque leçon et les mots clefs de chaque articulation |
| **3, large** | 65 à 80 % | de plus, tous les membres de l'argument, par morceaux de phrases, et quelques phrases entières |
| **4, par cœur** | 90 % au moins | tout le texte, en cascade : mots clefs, puis morceaux de phrases, puis parfois la phrase entière (modèle : `plotin/units/t1c9`, 115 cartes) |

- Ces fourchettes sont des visées. Entre deux, `couverture.mjs` classe ainsi :
  moins de 30 %, niveau 1 ; de 30 à moins de 57 %, niveau 2 ; de 57 à moins de
  90 %, niveau 3 ; 90 % et plus, niveau 4. Pour une cible intermédiaire (55 à
  60 %), parler en pourcentage.
- Le niveau de citations est **indépendant de `depth`**, qui règle le grain du
  découpage et l'ampleur du rappel.
- **Sans demande**, viser le taux de base, **20 à 30 %**, ajusté d'après le
  texte (voir « Choisir le niveau »), et le dire dans le compte rendu avec la
  part mesurée.
- La part vaut pour l'unité, **répartie selon la richesse** : une phrase
  célèbre ou une définition reçoit sa cascade complète même au niveau 1, une
  transition peut n'avoir aucune carte. Au niveau 4, chaque leçon atteint 90 %.
- À tout niveau, dans un fragment, **les trous vont du plus court au plus
  long** (le mot décisif, le membre de phrase, la phrase).
- Au niveau 4, les règles 4 et 7 ci-dessous cèdent devant les grands trous : un
  mot qu'on devinerait ou un détail s'apprend dans le membre qui le contient,
  jamais par un trou à lui seul.
- **Monter le niveau d'une unité** : seulement ajouter. Les cartes existantes
  gardent leur identifiant (la révision espacée s'y rattache) et celles de
  l'utilisateur restent telles quelles ; les nouvelles prennent des
  identifiants à la suite, s'insèrent à leur place dans la progression et ne
  doublent aucune carte.
- **Le baisser** : voir « Pour abaisser une unité », plus bas.
- **Mesurer** avant et après, depuis la racine du dépôt :
  ```bash
  node .claude/skills/unite-texte/couverture.mjs content/courses/<cours>/units/<id>.yaml
  ```
  La commande donne la part de chaque leçon, le total et le niveau atteint, et
  signale toute carte dont le texte ne se retrouve pas dans sa leçon (à
  corriger, sauf substitution voulue comme un grec translittéré).

#### Choisir le niveau

**Le taux de base est de 20 à 30 % des mots du texte** (décidé avec
l'utilisateur le 2026-12-03, sur l'unité de Kant sur l'espace, descendue de
49 à 22 %). Il n'est que rarement utile d'apprendre beaucoup de citations
d'un texte : on part de ce taux et on l'ajuste d'après le texte, un
dépassement restant une exception à justifier, ou une demande de
l'utilisateur.

- **La part se répartit très inégalement** : elle monte sur les formules et
  les définitions qui frappent par leur lettre même (jusqu'à 60 % d'une
  leçon), elle tombe vers 10 % sur les leçons les moins marquantes dans leur
  formulation (exemple, transition, remarque de méthode, liste).
- **Les exceptions suivent la densité en phrases frappantes**, non
  l'importance du texte ni sa difficulté. Ce qui demande à être compris va
  dans le rappel et les cartes-explication. Au-dessus du taux de base, les
  réglages déjà demandés donnent des plafonds, jamais des visées : 45 % pour
  ce qui se résume ou se suit sans se réciter, 55 à 60 % pour un texte où
  quelques formules portent l'argument, 65 % pour un traité argumentatif
  traduit.
- **Le niveau 4 est l'exception** : une page dont la lettre même est ce qu'on
  cite (« les deux infinis » de Pascal, Montaigne sur la coutume, Rousseau sur
  le droit du plus fort, la statue de Plotin, 1 [I, 6], 9, l'ouverture du
  traité 6). Ne pas le conseiller pour un texte parce qu'il est court ou
  célèbre, et ne pas baisser de soi-même celui qui l'a déjà.
- Les unités écrites avant cette règle gardent leur part : ne pas les
  abaisser sans demande.
- Dans une liste, un exemple ou une anecdote, **des trous courts sur les
  termes**, jamais la cascade jusqu'à la phrase entière.
- Conseiller un niveau en **pourcentage visé**, avec ce qu'on garderait en
  priorité.

**Pour abaisser une unité** : dresser d'abord la liste des formules à garder
et celle des cartes à retirer, puisqu'une carte retirée perd son historique de
révision, et attendre l'accord (si l'utilisateur donne la cible et demande
qu'on fasse soi-même la sélection, retirer sans attendre et rendre compte) ;
retirer alors les cartes les plus longues qui
sortent des formules gardées, en laissant les
trous courts sur les mots clefs ; garder la cascade entière des formules retenues,
et au moins une carte par fragment ; vérifier qu'aucune carte longue restante
n'a perdu ses cartes préparatoires ; mesurer, et dater le nouveau pourcentage
dans l'en-tête du fichier.

### Choisir les trous

Jamais au hasard. Le trou porte sur **ce qu'il faudrait restituer en citant
la phrase dans une copie**, et c'est le commentaire qui dit ce qui compte.

1. **La thèse de la phrase** : le sujet dont elle parle et ce qu'elle en
   affirme (« ___ est celle qui traduit la vertu qui reste » : « la vie la
   plus heureuse »). Puis les notions et termes techniques, puis les images
   et formules frappantes.
2. **Ce que le commentaire désigne comme décisif**, même si c'est une
   modalité ou une incise : chez Aristote, « à titre secondaire » est le cœur
   du passage selon Bodéüs et mérite sa carte. Une incise ne se troue pas
   parce qu'elle est une incise ; elle ne se laisse pas non plus de côté pour
   cette raison.
3. **Le groupe qui porte le sens**, pas un mot isolé qui en dépend : « qui
   leur est propre » (l'automotricité) plutôt que « mouvement considérable » ;
   « arrachés à leurs parents » (l'image) plutôt que « dès la naissance ».
   Même piège avec un nom composé : un nom très général (individu, personne,
   être, essence, ensemble) qui précède ou suit le mot le plus distinctif ne
   reste pas hors du trou comme un simple habillage, il fait partie du nom
   complet de la notion (« l'ensemble des rapports sociaux », pas
   « rapports sociaux » après « l'ensemble des ___ »).
4. **Pas de trou qui se devine** : un mot que le contexte ou une symétrie
   donne (« subjectif » après « purement objective », « la vertu morale »
   après « la vertu intellectuelle ») ; s'il compte, il partage sa carte avec
   un autre trou (« objective ; subjectif »). Pas de trou sur une remarque de
   méthode (« un exposé rigoureux outrepasse notre propos »).
5. **Pas de doublon parfait** : jamais deux cartes identiques, ni deux trous
   qui ne diffèrent que par un mot sans rien apprendre de plus (« humaines »
   puis « des actes humains »). En revanche, **garder** les cartes qui se
   recoupent pour varier l'information (trous différents sur la même phrase)
   ou pour apprendre une citation pas à pas : d'abord la partie A, puis A+B,
   puis A+B+C. Cette progression est voulue.
6. **Aucune thèse sans carte** : relire chaque fragment et vérifier que ce
   qu'il affirme d'essentiel a sa carte (« celui qui médite ne requiert aucun
   appui de ce genre »).
7. **Pas de carte sur un détail sans enjeu** : dans un récit ou une
   description, l'âge, une mesure, une incise de témoin ne se trouent pas
   pour eux-mêmes. Chez Montaigne, l'utilisateur a supprimé « très
   simple », « qui se disaient être », « quatorze mois tout juste »,
   « quatre doigts environ », « plus courts et plus menus », « La nourrice
   nous a dit aussi » ; il a gardé ce qui porte la thèse (« d'une forme
   ordinaire », « comme les autres enfants de son âge »).
8. **Le trou sur le noyau, son cadre visible** : le verbe introducteur, la
   conjonction ou le groupe qui amène l'idée restent dans la phrase, et le
   trou ne prend que ce qui la porte : « Je ___ » (« vis avant-hier »),
   « de peur que ___ » (« les événements ne viennent le démentir »),
   « se raccordant à ___ » (« une seule tête »), « pourraient bien
   constituer pour le roi ___ » (« un présage favorable »). C'est le pendant
   de la règle 3 : le trou s'élargit quand le mot seul ne dit rien
   (« pâtre du Médoc », « regard humain »), il se resserre quand ce qui
   l'entoure n'apprend rien.

## 6. Les cartes-explication (ensuite, en fin de paragraphe)

En unité allégée, **4 à 8 par leçon** de texte (voir `content/textes.md`,
« Trois niveaux »).

Elles font trouver ce qu'il faut savoir *sur* le paragraphe : la portée d'une
formule, le sens d'une image, un terme technique et son grec, le contresens à
éviter, un renvoi, une note d'édition, un repère de localisation.

- **Source** : le commentaire, les notes, le rappel ; chaque carte reprend un
  point du rappel ou des notes, jamais une affirmation non attestée. Sans
  commentaire, le rappel ne vaut source que pour ce qu'il tire du texte ;
  le reste doit avoir été vérifié (§ 0, « Sans commentaire »).
- **Tout le commentaire**, digressions comprises : ce qu'il explique sans
  porter directement sur le texte (autres œuvres de l'auteur, notions de
  fond, débats, réception) se fait carte dès que cela aide à comprendre le
  texte, même indirectement. C'est ce qui ouvre l'unité sur les textes voisins
  qui comptent. Chaque carte va dans la leçon dont traite la section du
  commentaire (une section qui commente les lignes 3-4 va dans leur leçon ;
  un exposé de fond sans ligne précise, dans une leçon d'introduction ou,
  s'il vient après le texte dans le commentaire, de prolongement, à créer
  au besoin), et, dans cette leçon, **à sa place dans l'ordre du
  commentaire** parmi les autres cartes-explication : relire le scan page à
  page pour l'insérer au bon endroit. Le rappel en dit l'essentiel en une ou
  deux phrases.
- **Une carte à plusieurs informations importantes se dédouble**, dès la
  première écriture : la même phrase, juste après l'originale, avec le trou sur
  une autre information, qu'aucune autre carte de la leçon ne demande, la
  première réponse reprenant sa place. Le relief se déplace avec le trou
  (gras sur la notion interrogée, souligné sur la question), la phrase ne
  souffle pas la réponse, `explanation` se reporte. Sans en abuser : un détail
  secondaire ne se dédouble pas (voir `content/philosophie.md`, « Ce qu'on
  interroge »).
- **Réponse unique, non paraphrasable** : un terme, un nom, une référence
  courte. Sinon, déplacer le trou sur un mot pivot.
- **Une référence se trouve entière** : « II, 31 », pas « 31 » ; livre et
  chapitre en deux trous (« XVI ; 8 ») plutôt qu'un trou sur l'un et
  l'autre en clair ; pas de variante en chiffres arabes dans `alt`.
- **Un renvoi à citer se fait cascade** : une citation d'un autre texte que
  l'unité fait apprendre (« Des boiteux », III, 11 ; « Sur la façon de
  ménager sa volonté », III, 10) ne tient pas en une carte au trou d'un
  mot. Elle est donnée en entier, précédée de sa référence (« *Les Essais*,
  III, 10, « … » : « … » »), et trouée comme une carte-citation : chacun
  de ses morceaux, puis le titre, puis la référence.
- **Un nom propre obscur** (un lieu, une institution) s'éclaire dans
  `explanation` sur sa carte (le Médoc : « un berger de la région du Médoc,
  au nord-ouest de Bordeaux »).
- **Mise en relief** : la notion en **gras**, ce qui la caractérise ou la
  justifie en __souligné__, comme l'utilisateur l'a fait dans presque toutes
  les cartes-explication de Montaigne.
- **Carte autonome** : elle revient seule en révision ; pas de « ce
  passage », « cette formule » sans les rappeler.
- **Portée visible** : la phrase dit pourquoi le point compte.
- **Jamais** de référence à la source (« selon le texte »), de terme inventé,
  de localisation tournée en question.
- **Un commentateur** n'est une réponse que s'il y a un débat réel (deux
  lectures qui s'opposent) ; sinon son nom va dans la phrase. Ne jamais
  attribuer une position à un nom qu'aucune source fiable n'atteste.
- Mise en forme permise dans la phrase : `*titre*`, `` `terme` ``, gras.

**Ouverture** (facultative) : un prolongement hors du texte, en leçon
`<id>-ouverture`, `label: "Ouverture"`, avec son texte et au moins une carte.

**Ponctuation** : aucun tiret cadratin (—) hors des guillemets français ;
dans une citation, garder ceux de l'auteur.

## 7. Partir d'un export Quizlet

Quand l'utilisateur fournit ses propres cartes (une par ligne,
`recto :: verso`, le recto commençant souvent par `§n, <intitulé> : ` et une
citation finissant par `(k/n)`), les reprendre **telles quelles** et les
structurer avec un court script Python (lancé avec `PYTHONUTF8=1`) :

- `§n` et l'intitulé donnent la leçon ; `(k/n)` devient `fragment` ; une
  carte sans préfixe appartient au paragraphe en cours.
- **Texte intégral** : remplir les trous des cartes-citation de chaque
  fragment et vérifier que toutes donnent le même texte ; une divergence
  trahit une coquille, à corriger et à signaler.
- **Ordre** : cartes-citation puis cartes-explication, l'ordre du fichier
  gardé dans chaque groupe.
- Appliquer ensuite la règle des trous (§ 5) et proposer les rappels et
  l'introduction (§ 3, § 4) ; corriger seulement les coquilles évidentes, et
  signaler le reste sans le réécrire.

## 8. Valider sans bruit

```bash
npm run content:check 2>&1 | grep -E -A4 "✗|<id>" ; npm run content:check 2>&1 | grep -c "Contenu valide"
```

Ne lire que les erreurs (`✗`) et les remarques qui citent l'unité. Ne pas
ouvrir l'app dans le navigateur : l'utilisateur regarde l'unité en ligne.

## 9. Relire avant de terminer

Pour toute l'unité, vérifier :

- [ ] des leçons d'introduction si le texte est difficile, et de
      prolongement pour les portées, les confrontations et ce que le
      commentaire développe après le texte, chacune avec son rappel et ses
      cartes ; aucune portée ni confrontation dans une leçon de texte ;
- [ ] un rappel complet (thèse, argument, tableau s'il y a lieu, piège) pour
      chaque paragraphe ;
- [ ] chaque leçon de texte situe son morceau (rôle argumentatif proche et
      lointain : ce qu'il permet, pourquoi maintenant, dans quel but), avec sa
      carte (§ 4) ; les introductions disent ce que l'extrait fait dans
      l'œuvre ;
- [ ] sur une unité reprise ou relue, **toutes** les demandes en vigueur
      appliquées sans attendre un rappel, y compris celles postérieures à sa
      création (situation des morceaux, 20 à 30 % de citations réparties selon
      l'importance et non également, plans en deux colonnes, texte surligné,
      gras et soulignage des cartes) ;
- [ ] chaque trou choisi d'après la règle (§ 5) : thèse d'abord, ce que le
      commentaire juge décisif, pas de trou qui se devine, pas de doublon,
      aucune thèse sans carte ;
- [ ] la quantité de cartes-citation au niveau demandé, ou choisi d'après le
      texte, et mesurée avec `couverture.mjs` (§ 5) ;
- [ ] les cartes-explication à plusieurs informations importantes dédoublées
      (§ 6) ;
- [ ] chaque carte-explication attestée par une source ; les points douteux
      signalés, pas appris ;
- [ ] tout le commentaire couvert, digressions comprises, chaque carte dans
      la bonne leçon et dans l'ordre du commentaire (§ 6) ;
- [ ] pas d'italique dans un gras, pas de tiret cadratin hors citation ;
- [ ] sans commentaire : l'analyse écrite avant la première leçon, et ce
      qui ne sort pas du texte vérifié ou signalé ; les renvois cités dans
      la traduction de l'unité, d'après son édition ; des portées choisies
      pour ce texte, passées domaine par domaine (§ 0), qui apprennent du
      neuf au lieu de récapituler ;
- [ ] `version:` du cours incrémentée.

## 10. Terminer

1. Dernière validation (§ 8).
2. Commit sur `main` et push, sans demander (règle du projet), message en
   français : « Ajoute l'unité de texte <titre> (<cours>) », avec en corps
   les leçons et les cartes, et ce qui a été corrigé ou laissé de côté. Faire
   `git fetch` avant de pousser.
3. Rapporter en quelques lignes : leçons et cartes créées, niveau de
   citations et part mesurée, passages illisibles ou douteux, points à vérifier sur le texte ; sans commentaire,
   les sources consultées et les choix d'interprétation.

Les fichiers écrits restent en fins de ligne LF : en Python, écrire avec
`newline=''` après avoir normalisé `\r\n` en `\n`.

## 11. Refondre une ancienne unité

Une unité antérieure aux normes (sans `depth:`) se refond **au cas par cas**
(rappel vide et cartes riches, ou l'inverse), en demandant à l'utilisateur
dès qu'un choix lui revient. Outil : `refonte.py` (même dossier), qui lit un
plan YAML (son en-tête dit le format) et remonte les cartes existantes mot
pour mot : une carte-citation va dans la leçon dont le segment contient ses
trous, recentrée sur lui, avec son identifiant ; `paras:` reprend un rappel
paragraphe par paragraphe et signale tout paragraphe perdu ; `edit:` et
`after:` corrigent ou insèrent des cartes à leur place. Règles tirées de la
refonte de septembre (2026-11-26) :

- fusionner les leçons très courtes (pas chez Plotin, voir § 1) ; couper les longs paragraphes selon
  leurs fragments ; laisser tel quel un paragraphe déjà découpé en extraits
  (`=== k`) ;
- ne rien retirer d'une unité tirée d'un scan : on répartit et on complète ;
- reprendre aussi les exercices : citation d'une autre œuvre référence
  d'abord (« *Timée*, 51d : « … » »), puis cascade ; pas de trou sur un mot
  banal (« une », « nom », « partout ») ; pas de « selon le commentaire » ;
- ne committer que ses propres fichiers (`git add` fichier par fichier) :
  l'éditeur visuel ou une autre session peuvent modifier le dépôt en même
  temps.
