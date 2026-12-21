import type {
  ConjugationForm,
  ConjugationVerb,
  GrammarLesson,
  GrammarPoint,
  Lesson,
  Passage,
  PassageContext,
  PracticeItem,
  Unit,
  Vocab,
  Work,
  WorkContext,
  WorkNode,
} from '@/content/schema'
import { GAP, type Diagram, type DiagramPoint, type TableExerciseChoice } from '@/content/schema'
import { isCitation, isPassageLesson, itemsOfLesson, itemsOfUnit, lessonTables, type LessonTable } from '@/content/course'
import { findVocabGap, type TermSplit } from '@/content/text'
import { highlightExcerpts } from '@/content/highlights'
import { fragmentNoteSections, plainInline, splitNoteSections, type NoteTableBlock } from '@/content/notes'
import {
  findNode,
  headlineOf,
  nodesOf,
  placesAround,
  shortLabel,
  threadOf,
  workContextOf,
} from '@/content/work'
import { createRng, sample, seedFrom, shuffle, type Rng } from './rng'
import { createCard, type CardState } from './srs'

/**
 * Génération des exercices d'une session.
 *
 * Pour le vocabulaire, une leçon se découpe en blocs de trois-quatre mots
 * nouveaux : chaque bloc les fait travailler avant de passer aux suivants,
 * plutôt que de tout mélanger d'un coup. Aucun mot n'a d'écran de
 * présentation à part (voir `buildVocabSession`) : quatre familles
 * d'exercices, chacune déjà un vrai test, pas une auto-évaluation :
 *   - `match`     : relier des mots à leurs traductions ;
 *   - `choice`    : reconnaître la bonne traduction parmi des leurres (QCM) ;
 *   - `cloze`     : compléter une phrase en piochant dans une banque de mots ;
 *   - `flashcard` / `type` : réservés aux sessions de révision et
 *                   d'entraînement (`buildMixedSession`), qui reprennent des
 *                   mots déjà rencontrés plutôt qu'une leçon neuve. `flashcard`
 *                   n'y sert qu'en dernier ressort, quand le bassin est trop
 *                   pauvre pour un QCM et le mot sans exemple pour une phrase
 *                   à trou : l'auto-évaluation, là, reste la seule façon de
 *                   faire avancer la carte.
 *
 * La grammaire et la conjugaison ne se ramènent pas à des paires
 * terme/traduction : elles ont leurs propres exercices, et suivent elles le
 * niveau de maîtrise de la leçon — on y reconnaît d'abord, on y produit
 * ensuite. Elles se découpent elles aussi en blocs, et chaque élément y
 * gravit une échelle d'exigence (voir `grammarLadder`, `conjugationLadder`)
 * au lieu de recevoir toujours le même exercice.
 *   - `rule`         : présentation d'un point de grammaire avant pratique ;
 *   - `grammar-choice` : choisir la phrase entière correcte parmi ses variantes ;
 *   - `grammar-gap`  : phrase trouée, au clavier ou parmi des formes proposées ;
 *   - `conjugation-choice` : reconnaître une forme parmi celles du paradigme ;
 *   - `conjugation`  : produire une forme à partir du verbe, du temps, de la personne ;
 *   - `conjugation-match` : relier les personnes aux formes, d'un verbe ou de plusieurs mélangés.
 *
 * Une leçon de grammaire, de texte comprise, reprend les tableaux de son
 * rappel juste après lui, avant ses cartes (voir `tableExercises`) :
 *   - `table-bank` : une colonne vidée, ses cases à replacer depuis une banque ;
 *   - `table-cell` : une seule case, à écrire ou à révéler ;
 *   - `table-order` : pour un tableau de structure (voir `tableStructure`),
 *     ses lignes à remettre dans l'ordre du texte.
 *
 * Une unité-œuvre (voir `workSchema`) ajoute ses propres exercices, qui
 * portent sur son plan plutôt que sur une thèse isolée :
 *   - `work-locate` : une thèse, à situer parmi quelques emplacements voisins ;
 *   - `work-order` : les étapes du raisonnement d'un livre, à remettre dans l'ordre ;
 *   - `work-match` : des chapitres voisins à relier à ce qu'ils affirment.
 */

export type Direction = 'to-known' | 'to-learning'

export interface IntroExercise {
  kind: 'intro'
  id: string
  vocab: Vocab
}

export interface FlashcardExercise {
  kind: 'flashcard'
  id: string
  vocab: Vocab
  direction: Direction
}

export interface MatchExercise {
  kind: 'match'
  id: string
  pairs: Vocab[]
  /**
   * `text` : les jetons montrent le mot appris et sa traduction, à lire.
   * `audio` : le jeton de la langue apprise ne s'écrit plus, il se prononce
   * au toucher — pendant du `audio` de `ChoiceCue`, pour une manche entière
   * plutôt qu'un seul mot. Sans cette variante, l'association ne teste
   * jamais l'oreille : la même manche pouvait revenir plusieurs fois par
   * leçon sans jamais changer de nature, toujours la lecture.
   */
  cue: 'text' | 'audio'
}

/**
 * Ce qu'un QCM montre comme énoncé.
 *
 * Un mot n'a qu'une traduction, mais il a plusieurs façons d'être demandé —
 * et c'est ce qui manquait : la leçon ne posait qu'une seule question par
 * mot, toujours la même (« voici le français, trouvez l'anglais »), si bien
 * que vingt-trois exercices se ramenaient à deux gabarits.
 *
 *   `term`        : le mot anglais, on choisit son sens ;
 *   `translation` : le mot français, on choisit la forme anglaise ;
 *   `audio`       : le mot prononcé, on choisit son orthographe. L'anglais
 *                   ne s'écrit pas comme il se dit : sans ça, la moitié du
 *                   mot reste non apprise.
 *
 * Deux autres énoncés ont existé.
 *
 * `hint` : la note d'usage du mot (« regarde en arrière », « faux ami »…)
 * comme énoncé à deviner. Retiré : cette note ne désigne un mot sans
 * ambiguïté que par rapport aux autres mots de sa leçon d'origine
 * (« hitherto » s'y distingue de « henceforth », son opposé, écrit juste à
 * côté) ; dès que les distracteurs viennent d'ailleurs — une lettre qui
 * partage sa note avec une autre, une leçon qui n'a pas son mot-miroir, un
 * pool mêlant tout le cours en révision — deviner devient un pari sur une
 * association, plus un rappel du sens. Le champ `hint` lui-même reste : une
 * remarque affichée à la découverte d'un mot reste utile, seul son usage
 * comme énoncé de QCM a été supprimé.
 *
 * `sentence` : la phrase d'exemple traduite comme énoncé, en choisissant
 * toujours parmi des mots isolés. Retiré aussi : les options ne portant pas
 * la phrase, rien dans son contexte ne pesait sur le choix — deviner
 * revenait exactement à `translation`, avec plus de texte à lire pour la
 * même décision. La reconnaissance en contexte que ce cue visait existe déjà,
 * en le testant vraiment : voir l'exercice `cloze`, où c'est la phrase
 * elle-même, trouée, qui porte l'épreuve.
 */
export type ChoiceCue = 'term' | 'translation' | 'audio'

export interface ChoiceExercise {
  kind: 'choice'
  id: string
  vocab: Vocab
  cue: ChoiceCue
  /** La bonne réponse et ses leurres, déjà mélangés. */
  options: string[]
}

/** La réponse attendue : le sens quand on montre le mot, la forme sinon. */
export function choiceAnswer(vocab: Vocab, cue: ChoiceCue): string {
  return cue === 'term' ? vocab.translation : vocab.term
}

/** L'énoncé affiché. */
export function choicePrompt(vocab: Vocab, cue: ChoiceCue): string {
  switch (cue) {
    case 'term':
      return vocab.term
    case 'translation':
      return vocab.translation
    case 'audio':
      return vocab.term
  }
}

/** L'énoncé est-il dans la langue apprise ? Sert à l'attribut `lang`. */
export function choicePromptIsLearningLanguage(cue: ChoiceCue): boolean {
  return cue === 'term'
}

export interface ClozeExercise {
  kind: 'cloze'
  id: string
  vocab: Vocab
  sentence: TermSplit
  /** Mots proposés quand l'exercice se joue en banque de mots. */
  bank: string[] | null
}

/**
 * D'où vient l'énoncé d'une production libre (`type`).
 *
 *   `text`  : le mot est donné à l'écrit, dans l'autre langue — thème ou
 *             version.
 *   `audio` : le mot est seulement prononcé, jamais écrit — une dictée. Le
 *             pendant en production du `audio` de `ChoiceCue`, qui ne teste
 *             que la reconnaissance ; n'a de sens que pour écrire dans la
 *             langue apprise (`direction: 'to-learning'`) — dicter un mot
 *             déjà affiché en russe pour en redemander la traduction ne
 *             testerait que la lecture, pas l'écoute.
 */
export type TypeCue = 'text' | 'audio'

export interface TypeExercise {
  kind: 'type'
  id: string
  vocab: Vocab
  direction: Direction
  cue: TypeCue
}

/** Rappel de cours affiché avant la pratique d'un point de grammaire. */
export interface RuleExercise {
  kind: 'rule'
  id: string
  title: string
  notes: string
  /** Nature de la leçon : l'écran s'accorde à la couleur de sa piste. */
  topic: 'grammar' | 'conjugation' | 'vocab'
  /** Leçon de texte : le paragraphe cité en entier, lu avant d'en reconstituer les fragments. */
  passage?: Passage
  /** Introduction de l'unité de texte, affichée avant son premier paragraphe seulement. */
  intro?: string
  /**
   * Section d'un rappel coupé par `===`, propre au fragment qu'elle précède
   * (voir `buildPassageSession`) : pure explication, sans rien à citer.
   */
  fragment?: string
}

/**
 * Carte d'une leçon de texte (voir `passageSchema`) : fragment cité à
 * compléter, ou explication à trou. Pas d'échelle d'exigence ici, à la
 * différence de `grammar-gap` : c'est l'apprenant qui choisit, une fois pour
 * toutes, de révéler et s'auto-évaluer ou d'écrire la réponse (voir
 * `PassageCard`), une citation entière se prêtant mal à la seule saisie
 * exacte sur un téléphone.
 */
export interface PassageExercise {
  kind: 'passage'
  id: string
  point: GrammarPoint
  passage: PassageContext
}

/**
 * L'aide affichée sous une phrase de grammaire.
 *
 *   `translation` : la traduction française de la phrase est donnée — le sens
 *                   visé est acquis, il ne reste qu'à trouver la forme ;
 *   `sentence`    : la phrase anglaise seule. C'est la grammaire qui doit
 *                   trancher, sans que le français ne désigne la réponse.
 *
 * C'est l'écart entre les deux qui manquait : la traduction était affichée à
 * tous les coups, si bien qu'un point ne pouvait jamais être demandé deux fois
 * sans être demandé deux fois de la même façon.
 */
export type GrammarCue = 'translation' | 'sentence'

export interface GrammarGapExercise {
  kind: 'grammar-gap'
  id: string
  point: GrammarPoint
  cue: GrammarCue
  /** Formes proposées, ou `null` quand la réponse se saisit au clavier. */
  bank: string[] | null
  /** Thèse d'une unité-œuvre : où elle se trouve dans l'œuvre, affiché en tête de carte. */
  work?: WorkContext
}

/**
 * Remise en ordre : les étapes du raisonnement d'un livre (voir `threadOf`),
 * mélangées, à toucher dans l'ordre. Seuls les enchaînements réels se
 * remettent en ordre : des chapitres de même plan forment une seule étape.
 * Chaque étape mal placée compte manquée pour les thèses de ses chapitres.
 */
export interface WorkOrderExercise {
  kind: 'work-order'
  id: string
  work: Work
  rootId: string
  /** Les étapes dans l'ordre juste, chacune la liste de ses chapitres (voir `threadOf`). */
  steps: string[][]
  /** Rangs des étapes, dans l'ordre où la banque les propose. */
  bank: number[]
}

/**
 * Association : des chapitres voisins d'un même bloc, à relier à ce qu'ils
 * affirment (« chap. 3 » ↔ « La volonté générale ne peut errer »). C'est
 * entre voisins qu'on confond, d'où des manches tirées d'un seul bloc, dans
 * l'ordre du plan. Une paire manquée compte pour les thèses de son chapitre.
 */
export interface WorkMatchExercise {
  kind: 'work-match'
  id: string
  work: Work
  /** Une paire par chapitre : son emplacement à gauche, son affirmation à droite. */
  pairs: { id: string; left: string; right: string }[]
}

/**
 * Localiser : une thèse, donnée en entier, à situer dans l'œuvre parmi
 * quelques emplacements (« II, 4 », « II, 5 »…). Les leurres sont les
 * emplacements les plus proches dans le plan : c'est entre chapitres voisins
 * qu'on se trompe, pas entre le début et la fin du livre. Seuls les
 * emplacements s'affichent, sans les titres des chapitres, qui désigneraient
 * souvent la réponse d'eux-mêmes ; la correction les rappelle.
 */
export interface WorkLocateExercise {
  kind: 'work-locate'
  id: string
  point: GrammarPoint
  /** L'emplacement juste. */
  answer: WorkContext
  /** Emplacements proposés, le juste compris, dans l'ordre du plan ; vide quand l'emplacement se saisit. */
  options: string[]
  /**
   * L'emplacement se tape au clavier (« II, 4 », « chap. 4 », « 4 ») au lieu
   * de se choisir : pour une carte mûre, qui n'a plus besoin de voir les
   * voisins pour s'en souvenir (voir `matchesLocation`).
   */
  typed: boolean
}

/**
 * Ce qui désigne la phrase correcte quand on ne l'a pas encore trouvée.
 *
 *   `translation` : la traduction française de la phrase, quand l'auteur l'a
 *                   écrite — le sens visé est acquis, il ne reste qu'à repérer
 *                   la forme qui le porte ;
 *   `audio`       : la phrase correcte elle-même, prononcée plutôt qu'écrite.
 *                   Les options ne différant que par la terminaison en jeu, il
 *                   faut alors la reconnaître à l'oreille parmi des leurres
 *                   qui s'écrivent presque pareil — pendant du `audio` de
 *                   `ChoiceCue`, à l'échelle de la phrase plutôt que du mot.
 */
export type GrammarChoiceCue = 'translation' | 'audio'

/**
 * Choisir la phrase entière correcte plutôt que la forme isolée : chaque
 * option est la phrase complétée par l'une des formes plausibles. Le trou seul
 * se traite parfois par élimination mécanique ; la phrase entière oblige à la
 * relire, et c'est là que la règle s'entend.
 */
export interface GrammarChoiceExercise {
  kind: 'grammar-choice'
  id: string
  point: GrammarPoint
  cue: GrammarChoiceCue
  /** Phrases complètes — la bonne et ses variantes fautives, déjà mélangées. */
  options: string[]
}

/**
 * Sous quelle forme le verbe est donné.
 *
 *   `verb`        : l'infinitif anglais (« to work ») ;
 *   `translation` : l'infinitif français (« travailler »). Il faut alors
 *                   retrouver le verbe anglais *avant* de le conjuguer, ce qui
 *                   est le rappel réellement utile pour parler.
 *   `audio`       : l'infinitif prononcé, jamais écrit — pendant du `audio`
 *                   de `ChoiceCue`, réservé à la reconnaissance (`choice`) :
 *                   deviner la forme depuis l'écrit n'est pas ce que teste ce
 *                   cue, entendre l'infinitif et reconnaître l'orthographe de
 *                   la forme conjuguée parmi les leurres, si. Toujours côté
 *                   langue apprise, jamais un remplaçant de `translation`.
 */
export type ConjugationCue = 'verb' | 'translation' | 'audio'

export interface ConjugationExercise {
  kind: 'conjugation'
  id: string
  verb: ConjugationVerb
  form: ConjugationForm
  cue: ConjugationCue
}

/**
 * Reconnaître une forme parmi celles du paradigme. Les leurres sont d'abord
 * les autres personnes du même verbe — « have been working » contre « has been
 * working » est exactement la confusion que la leçon veut lever.
 */
export interface ConjugationChoiceExercise {
  kind: 'conjugation-choice'
  id: string
  verb: ConjugationVerb
  form: ConjugationForm
  cue: ConjugationCue
  options: string[]
}

/**
 * Association personnes ↔ formes. Un seul verbe présente son tableau
 * complet ; plusieurs verbes — toujours du même temps, puisqu'une leçon de
 * conjugaison n'en couvre qu'un — mélangent leurs paradigmes dans une seule
 * manche, ce qui teste une discrimination que le tableau isolé ne teste pas :
 * savoir à quel verbe appartient telle forme, pas seulement à quelle personne.
 */
export interface ConjugationMatchExercise {
  kind: 'conjugation-match'
  id: string
  verbs: ConjugationVerb[]
}

/** Une case d'un tableau de rappel : sa rangée, et sa colonne, 0 étant celle des étiquettes. */
export interface TableGap {
  row: number
  column: number
}

/**
 * Tableau à trous, en banque : un tableau du rappel (voir `noteTables`), dont
 * une colonne entière est vidée, à remplir en replaçant ses cases proposées
 * dans le désordre. Ce qu'on y replace est un ensemble fermé, pas une réponse
 * paraphrasable : la banque n'y donne rien qu'on ne doive savoir situer.
 */
export interface TableBankExercise {
  kind: 'table-bank'
  id: string
  /** Le tableau en tant qu'élément de la révision espacée (voir `lessonTables`). */
  itemId: string
  /** La leçon dont le rappel porte le tableau. */
  title: string
  table: NoteTableBlock
  /** Cases à remplir, dans l'ordre du tableau. */
  holes: TableGap[]
  /** Leur texte, dans l'ordre où la banque le propose. */
  bank: string[]
  /** La colonne vidée est celle des repères d'un tableau de structure : on situe dans le texte. */
  locate?: boolean
  /**
   * Cases cachées sans être à remplir : les repères voisins, au-dessus et en
   * dessous de chaque trou d'un plan. Visibles, ils borneraient la réponse
   * (entre « 130a-e » et « 132a-b », ce ne peut être que « 130e-131e »).
   */
  masked?: TableGap[]
}

/**
 * Tableau à trous, une seule case : à écrire, ou à révéler puis à
 * s'auto-évaluer, comme une carte de texte (voir `PassageCard`).
 */
export interface TableCellExercise {
  kind: 'table-cell'
  id: string
  itemId: string
  title: string
  table: NoteTableBlock
  hole: TableGap
  /** La case est un repère (« 126a-128e ») : la réponse écrite se juge comme un emplacement. */
  locate?: boolean
  /** Les repères voisins, cachés pour ne pas borner la réponse (voir `TableBankExercise`). */
  masked?: TableGap[]
}

/**
 * Remise en ordre d'un tableau de structure (voir `tableStructure`) : ses
 * lignes, les moments d'une œuvre ou d'un passage, mélangées dans une
 * banque, à toucher dans l'ordre du texte. Le repère de chacune ne se
 * révèle qu'une fois placée, sans quoi il suffirait de ranger des numéros.
 */
export interface TableOrderExercise {
  kind: 'table-order'
  id: string
  itemId: string
  title: string
  table: NoteTableBlock
  /** La colonne révélée une fois la ligne placée : les repères, pour un plan. */
  column: number
  /** Cette colonne est celle des repères d'un tableau de structure : on range dans l'ordre du texte. */
  locate?: boolean
  /** Les lignes à ranger, dans l'ordre du texte. */
  rows: number[]
  /** Rangs dans `rows`, dans l'ordre où la banque les propose. */
  bank: number[]
}

/**
 * Repérage dans les traités d'un auteur (voir `treatises.ts`) : un traité se
 * dit de trois façons (son titre, sa numérotation « 53 [I, 1] », l'une de ses
 * thèses), et chaque exercice fait associer deux de ces façons. Ces exercices
 * ne notent pas des éléments de la révision espacée (`itemIdsOf` ne rend
 * rien) : ce sont des liens entre deux « colonnes » d'un traité, suivis par
 * `treatises` dans le store.
 */
export type TreatiseColumn = 'title' | 'number' | 'thesis' | 'example'
/**
 * Une association entre deux colonnes, dans un sens ou dans l'autre. Le titre sert
 * de pivot : on lie un traité à sa numérotation, à ses thèses ou à ses exemples, mais
 * jamais la numérotation à une thèse sans passer par le titre.
 */
export type TreatiseLink = 'title-number' | 'title-thesis' | 'title-example'

/**
 * Ce que l'exercice fait travailler : des traités (par défaut), ou les notions
 * du glossaire (`terms`), où la notion tient lieu de titre, le terme grec de
 * numérotation et la définition de thèse ; ou les unités-textes (`texts`), où le
 * titre de l'unité est le pivot et son passage (« Traité 53, chap. 7-8 ») la
 * numérotation. Seules les consignes changent.
 */
export type DrillDomain = 'treatises' | 'terms' | 'texts'

export interface TreatiseMatchExercise {
  kind: 'treatise-match'
  id: string
  domain?: DrillDomain
  /** Le lien que la manche fait établir, pour chacun de ses traités. */
  link: TreatiseLink
  /** Les deux colonnes : `left` vient de la première, `right` de la seconde (dans le sens où elles sont posées). */
  columns: [TreatiseColumn, TreatiseColumn]
  /** Une paire par traité : `id` est celui du traité, `thesis` le rang de la thèse quand une colonne en est une. */
  pairs: { id: string; left: string; right: string; thesis?: number; example?: number }[]
  /** La séance qui a formé la manche : un traité n'est « acquis » qu'à travers deux séances différentes. */
  session?: string
  /** Séance de remise à niveau : rien n'y est noté (tous les traités sont déjà validés). */
  practice?: boolean
}

export interface TreatiseChoiceExercise {
  kind: 'treatise-choice'
  id: string
  domain?: DrillDomain
  link: TreatiseLink
  /** Ce qui est montré, et ce qu'on cherche. */
  from: TreatiseColumn
  to: TreatiseColumn
  /** Le traité interrogé. */
  entryId: string
  prompt: string
  answer: string
  /** Réponses proposées, la bonne comprise, dans l'ordre d'affichage. */
  options: string[]
  /** Rang de la thèse interrogée (du traité `entryId`), quand une colonne est celle des thèses. */
  thesis?: number
  /** Rang de l'exemple interrogé, quand une colonne est celle des exemples. */
  example?: number
  session?: string
  practice?: boolean
}

/**
 * Écrit de repérage : la numérotation d'un traité d'après son titre, ou son
 * titre d'après l'une de ses thèses ou l'un de ses exemples (la numérotation
 * est alors donnée avec elle). La réponse se tape ; voir `treatiseAnswers.ts` pour la comparer.
 */
export interface TreatiseTypeExercise {
  kind: 'treatise-type'
  id: string
  domain?: DrillDomain
  link: TreatiseLink
  /** Ce qui est montré, et ce qu'on cherche. */
  from: TreatiseColumn
  to: TreatiseColumn
  entryId: string
  prompt: string
  /** La numérotation du traité, donnée avec une thèse pour retrouver son titre. */
  given?: string
  answer: string
  thesis?: number
  example?: number
  session?: string
  practice?: boolean
}

/**
 * Exercice qui n'existe pas encore : la séance en réserve une place, et il
 * se forme au moment de l'ouvrir, d'après ce que l'apprenant sait alors des
 * traités (voir `materializeTreatise`).
 */
export interface TreatiseGhostExercise {
  kind: 'treatise-ghost'
  id: string
  /** Manche d'association, QCM ou écrit : décidé à l'avance, pour le rythme de la séance. */
  shape: 'match' | 'choice' | 'type'
}

/**
 * Un schéma (voir `diagramSchema`) : l'image et ses points étiquetés, à
 * regarder avant de s'exercer. Présentation, comme le rappel : rien n'y est
 * noté.
 */
export interface DiagramStudyExercise {
  kind: 'diagram-study'
  id: string
  title: string
  diagram: Diagram
}

/**
 * Situer un point sur un schéma : son étiquette donnée, toucher le bon point
 * de l'image parmi tous ceux qu'elle porte, sans étiquette.
 */
export interface DiagramLocateExercise {
  kind: 'diagram-locate'
  id: string
  title: string
  diagram: Diagram
  point: DiagramPoint
}

/** Nommer un point d'un schéma : désigné sur l'image, son étiquette à écrire (ou à révéler). */
export interface DiagramNameExercise {
  kind: 'diagram-name'
  id: string
  title: string
  diagram: Diagram
  point: DiagramPoint
}

export type Exercise =
  | IntroExercise
  | FlashcardExercise
  | MatchExercise
  | ChoiceExercise
  | ClozeExercise
  | TypeExercise
  | RuleExercise
  | GrammarGapExercise
  | GrammarChoiceExercise
  | PassageExercise
  | ConjugationExercise
  | ConjugationChoiceExercise
  | ConjugationMatchExercise
  | WorkLocateExercise
  | WorkOrderExercise
  | WorkMatchExercise
  | TreatiseMatchExercise
  | TreatiseChoiceExercise
  | TreatiseTypeExercise
  | TreatiseGhostExercise
  | TableBankExercise
  | TableCellExercise
  | TableOrderExercise
  | DiagramStudyExercise
  | DiagramLocateExercise
  | DiagramNameExercise

/** Nombre de paires minimal pour tenter une manche d'association. */
export const MATCH_SIZE = 4
/**
 * Nombre de paires maximal d'une manche : la difficulté grandit avec ce qu'il
 * y a à mélanger — reconnaître six paires au milieu de douze jetons n'est pas
 * la même épreuve que quatre au milieu de huit — plutôt que de rester figée à
 * `MATCH_SIZE` une fois le bassin assez large pour offrir plus de choix. C'est
 * aussi ce que la grille peut montrer sans se replier (voir `PairBoard`).
 */
const MATCH_SIZE_MAX = 6
/** Nombre de mots proposés dans une banque de cloze. */
const BANK_SIZE = 4
/** Nombre d'options (bonne réponse comprise) proposées dans un QCM. */
const CHOICE_SIZE = 3

/**
 * Les exercices qui présentent sans évaluer : ils ne comptent pas dans le
 * score.
 *
 * `intro` en fait partie malgré ses trois boutons : découvrir un mot et le
 * déclarer nouveau n'est pas une faute, c'est l'état normal d'un mot qu'on
 * n'a jamais vu. Compté comme une erreur, il faisait échouer la leçon de
 * l'apprenant honnête — huit mots annoncés nouveaux sur une vingtaine
 * d'exercices suffisaient à passer sous la barre des 70 %. Les boutons
 * servent à amorcer la révision espacée, pas à noter.
 */
export function isPresentation(exercise: Exercise): boolean {
  return exercise.kind === 'rule' || exercise.kind === 'intro' || exercise.kind === 'diagram-study'
}

/**
 * L'exercice ne se joue-t-il qu'à l'oreille ? Sert à la mise en sourdine
 * temporaire (voir `useListeningMuteStore`) : seuls ceux-là n'ont aucune
 * façon de répondre sans le son, les autres cues du même exercice restent
 * jouables les yeux fermés — pas besoin de les sauter.
 */
export function isListeningExercise(exercise: Exercise): boolean {
  switch (exercise.kind) {
    case 'match':
    case 'choice':
    case 'type':
    case 'conjugation-choice':
    case 'grammar-choice':
      return exercise.cue === 'audio'
    default:
      return false
  }
}

/** Les éléments dont dépend un exercice : ce sont eux qui reçoivent la note. */
export function itemIdsOf(exercise: Exercise): string[] {
  switch (exercise.kind) {
    case 'rule':
    // Des traités, pas des éléments de révision : voir `TreatiseMatchExercise`.
    case 'treatise-match':
    case 'treatise-choice':
    case 'treatise-type':
    case 'treatise-ghost':
    case 'diagram-study':
      return []
    case 'diagram-locate':
    case 'diagram-name':
      return [exercise.point.id]
    case 'table-bank':
    case 'table-cell':
    case 'table-order':
      return [exercise.itemId]
    case 'work-order':
      return workOrderItems(exercise, exercise.steps.map((_, index) => index))
    case 'work-match':
      return workMatchItems(exercise, exercise.pairs.map((pair) => pair.id))
    case 'match':
      return exercise.pairs.map((pair) => pair.id)
    case 'conjugation-match':
      return exercise.verbs.flatMap((verb) => verb.forms.map((form) => form.id))
    case 'grammar-gap':
    case 'grammar-choice':
    case 'passage':
    case 'work-locate':
      return [exercise.point.id]
    case 'conjugation':
    case 'conjugation-choice':
      return [exercise.form.id]
    default:
      return [exercise.vocab.id]
  }
}

/**
 * Forme sous laquelle un mot apparaît réellement dans une phrase : la forme
 * fléchie donnée par l'auteur (`gap`) quand elle existe, sinon le terme
 * débarrassé de son « to » d'infinitif.
 */
function surfaceForm(vocab: Vocab): string {
  return vocab.gap ?? vocab.term.replace(/^to\s+/i, '')
}

/**
 * Phrase à trou. La banque, quand il y en a une, est construite autour de la
 * portion réellement masquée : proposer « to book » alors que la phrase
 * attend « booked » rendrait l'exercice impossible à réussir.
 *
 * `pool`, ici, n'a pas besoin d'être borné aux mots déjà rencontrés comme il
 * l'est pour un QCM : un leurre de banque ne demande que d'être rejeté, pas
 * reconnu, et peut donc venir de tout le vocabulaire de la leçon. Un bassin
 * trop court renverrait moins de quatre cases dans une grille à deux
 * colonnes — une rangée à moitié vide, qui a l'air d'un bug.
 */
function clozeFor(vocab: Vocab, pool: readonly Vocab[] | null, rng: Rng): ClozeExercise | null {
  if (!vocab.example) return null
  const sentence = findVocabGap(vocab.example.text, vocab.term, vocab.gap)
  if (!sentence) return null
  const bank = pool ? buildBank(sentence.match, vocab, pool, rng) : null
  return { kind: 'cloze', id: `cloze:${vocab.id}`, vocab, sentence, bank }
}

function buildBank(match: string, vocab: Vocab, pool: readonly Vocab[], rng: Rng): string[] {
  const distractors = sample(
    pool.filter((item) => item.id !== vocab.id),
    BANK_SIZE - 1,
    rng,
  )
    .map(surfaceForm)
    // Un leurre qui vaudrait la réponse offrirait deux bonnes cases.
    .filter((word) => normalizeAnswer(word) !== normalizeAnswer(match))
  return shuffle([match, ...distractors], rng)
}

/**
 * Manches d'association, en rampe : chaque manche ajoute une paire à la
 * précédente, de `MATCH_SIZE` à `MATCH_SIZE_MAX`.
 *
 * `from` dit combien de crans la rampe a déjà montés avant cet appel — c'est
 * lui qui la fait continuer d'un bloc au suivant, et d'une leçon à la
 * suivante à l'intérieur d'une même section (voir `sectionRank`). Zéro
 * repart du plancher.
 *
 * Ni taille fixe ni tirage au sort, donc. Une taille fixe retombait toujours
 * sur son plafond dès qu'il était atteignable — six paires, six paires, six
 * paires — et un tirage aléatoire faisait sauter la difficulté dans les deux
 * sens d'une manche à l'autre. Monter d'un cran à la fois donne à la place
 * une progression qui se sent : on relie quatre paires, puis cinq, puis six,
 * et une nouvelle section redescend au plancher avec ses lettres neuves.
 */
function matchRounds(
  pool: readonly Vocab[],
  rounds: number,
  rng: Rng,
  from: number,
  canSpeak: boolean,
): MatchExercise[] {
  if (pool.length < MATCH_SIZE) return []

  const result: MatchExercise[] = []
  const seen = new Set<string>()
  // Le tirage peut retomber sur la même grille : on redemande quelques fois
  // plutôt que d'accepter un doublon. La borne évite de tourner en rond quand
  // le bassin ne peut tout simplement plus offrir de composition inédite.
  for (let round = 0; round < rounds; round++) {
    // Le bassin plafonne la rampe autant que `MATCH_SIZE_MAX` : les premiers
    // blocs d'une leçon n'ont pas encore présenté six mots.
    const size = Math.min(MATCH_SIZE + from + round, MATCH_SIZE_MAX, pool.length)
    let pairs: Vocab[] | null = null
    for (let attempt = 0; attempt < 8 && !pairs; attempt++) {
      const draw = sample(pool, size, rng)
      const composition = draw
        .map((word) => word.id)
        .sort()
        .join()
      if (!seen.has(composition)) {
        seen.add(composition)
        pairs = draw
      }
    }
    if (!pairs) break
    // Une manche sur deux en moyenne, quand l'appareil sait parler : assez
    // pour varier d'un bloc à l'autre sans devenir la norme au point de
    // rendre la lecture, elle, rare.
    const cue = canSpeak && rng() < 0.5 ? 'audio' : 'text'
    result.push({ kind: 'match', id: `match:${round}:${cue}:${pairs.map((p) => p.id).join('-')}`, pairs, cue })
  }
  return result
}

/**
 * Départ d'une rampe calibrée pour finir sur la plus grande grille possible.
 *
 * Les sessions hors parcours — révision, entraînement, test de passage — n'ont
 * pas de position dans une progression : rien n'y commence ni n'y recommence,
 * et elles ne travaillent que du déjà-rencontré. Elles se règlent donc sur le
 * haut de l'échelle plutôt que sur le plancher, qui est réservé à la découverte.
 */
function rampEndingAtMax(rounds: number): number {
  return Math.max(0, MATCH_SIZE_MAX - MATCH_SIZE - rounds + 1)
}

/**
 * QCM : reconnaître la bonne réponse parmi des leurres piochés dans le reste
 * du bassin. `null` quand le bassin est trop petit pour offrir au moins un
 * leurre distinct de la réponse — un QCM à une seule option ne teste rien.
 */
function choiceFor(vocab: Vocab, cue: ChoiceCue, pool: readonly Vocab[], rng: Rng): ChoiceExercise | null {
  const answer = choiceAnswer(vocab, cue)
  const candidates = shuffle(
    pool.filter((item) => item.id !== vocab.id),
    rng,
  )
  const distractors: string[] = []
  for (const item of candidates) {
    if (distractors.length >= CHOICE_SIZE - 1) break
    // Les leurres se prennent du même côté que la réponse : proposer des sens
    // français en face d'un énoncé qui attend une forme anglaise donnerait un
    // QCM où la bonne case se repère à la langue.
    const word = choiceAnswer(item, cue)
    if (normalizeAnswer(word) === normalizeAnswer(answer)) continue
    if (distractors.some((seen) => normalizeAnswer(seen) === normalizeAnswer(word))) continue
    distractors.push(word)
  }
  if (distractors.length === 0) return null
  return {
    kind: 'choice',
    // L'énoncé entre dans l'identifiant : deux QCM sur le même mot sont deux
    // exercices distincts, pas deux rendus du même.
    id: `choice:${cue}:${vocab.id}`,
    vocab,
    cue,
    options: shuffle([answer, ...distractors], rng),
  }
}

/** Les énoncés qu'un mot peut réellement soutenir, selon ce que l'appareil sait faire. */
function cuesFor(canSpeak: boolean): ChoiceCue[] {
  const cues: ChoiceCue[] = ['term', 'translation']
  if (canSpeak) cues.push('audio')
  return cues
}

/** Les énoncés qu'un thème peut soutenir — voir `TypeCue`. */
function themeCuesFor(canSpeak: boolean): TypeCue[] {
  const cues: TypeCue[] = ['text']
  if (canSpeak) cues.push('audio')
  return cues
}

/**
 * N'importe quel exercice encore inédit pour ce mot, pour le rattrapage de
 * couverture. On tente le QCM d'abord — il marche pour tout mot, là où la
 * phrase à trou demande un exemple exploitable.
 */
function firstAvailableExercise(
  word: Vocab,
  pool: readonly Vocab[],
  /** Bassin des leurres de banque, voir `clozeFor` — plus large que `pool`. */
  bankPool: readonly Vocab[],
  served: Served,
  canSpeak: boolean,
  rng: Rng,
): Exercise | null {
  for (const cue of shuffle(cuesFor(canSpeak), rng)) {
    if (hasServed(served, word.id, `choice:${cue}`)) continue
    const exercise = choiceFor(word, cue, pool, rng)
    if (!exercise) continue
    markServed(served, word.id, `choice:${cue}`)
    return exercise
  }
  if (!hasServed(served, word.id, 'cloze')) {
    const exercise = clozeFor(word, bankPool, rng)
    if (exercise) {
      markServed(served, word.id, 'cloze')
      return exercise
    }
  }
  return null
}

/** Mots nouveaux présentés avant de les pratiquer, par bloc. */
const BLOCK_SIZE = 4

/**
 * Découpe une leçon en blocs de taille équilibrée.
 *
 * `size` est une cible, pas une coupe : le reste se répartit sur tous les
 * blocs plutôt que de s'accumuler dans le dernier. Six mots donnent donc deux
 * blocs de trois, là où un découpage strict donnait quatre puis deux — et,
 * comme un bloc de deux n'a même pas de quoi remplir une manche
 * d'association, l'ancienne version recollait ce reliquat au bloc précédent
 * et retombait sur un unique bloc de six.
 *
 * C'était le défaut : présenter six mots d'affilée avant le premier exercice
 * demande de tout retenir d'un coup, exactement ce que les blocs existent
 * pour éviter. Répartir donne à la place la moitié des mots, les exercices
 * qui les travaillent, puis l'autre moitié.
 */
function blocksOf<T>(items: readonly T[], size = BLOCK_SIZE): T[][] {
  if (items.length === 0) return []

  const count = Math.ceil(items.length / size)
  const blocks: T[][] = []
  let start = 0
  for (let index = 0; index < count; index++) {
    // Ce qui reste, divisé par les blocs restants : les premiers prennent
    // l'élément en trop quand la division ne tombe pas juste. Mieux vaut
    // découvrir un mot de plus tôt que tard, quand il reste des exercices
    // derrière pour le travailler.
    const take = Math.ceil((items.length - start) / (count - index))
    blocks.push(items.slice(start, start + take))
    start += take
  }
  return blocks
}

/** Un nombre entier au hasard entre `min` et `max`, bornes comprises. */
function between(min: number, max: number, rng: Rng): number {
  return min + Math.floor(rng() * (max - min + 1))
}

/**
 * Session d'une leçon, quelle que soit sa nature.
 *
 * `level` ne joue que pour la grammaire et la conjugaison : c'est le nombre
 * d'étoiles déjà obtenues (0 à 2), qui détermine la difficulté du passage
 * suivant (reconnaissance puis production). Le vocabulaire l'ignore : ses
 * blocs suivent toujours la même progression, quel que soit le nombre de
 * passages sur la leçon.
 */
export function buildLessonSession(
  lesson: Lesson,
  level: number,
  seed?: number,
  /**
   * L'appareil sait-il prononcer ? Passé en paramètre plutôt que lu depuis
   * `lib/speech` : le moteur reste pur, testable sans navigateur, et une
   * session ne dépend pas d'un import à effet de bord.
   */
  canSpeak = false,
  /**
   * Rang de la leçon dans sa section (voir `sectionRank`). Fait monter la
   * taille des manches d'association au fil d'une section, et la ramène à son
   * plancher quand la suivante commence avec des lettres neuves. Zéro par
   * défaut : hors parcours, une leçon part du plancher.
   */
  rank = 0,
  /** Introduction de l'unité, pour la seule première leçon d'une unité de texte. */
  intro?: string,
  /** Plan de l'unité, pour une leçon d'unité-œuvre (voir `buildWorkSession`). */
  work?: Work,
): Exercise[] {
  const resolved = seed ?? seedFrom(lesson.id, level)
  // Un générateur à part pour les tableaux : les ajouter ne change rien au
  // tirage des cartes qui les précèdent.
  const tables = () => [
    ...tableExercises(lesson.title, lessonTables(lesson), createRng(seedFrom(resolved, 'tables'))),
    ...(lesson.kind === 'grammar'
      ? diagramExercises(lesson.title, lesson.diagrams ?? [], level, createRng(seedFrom(resolved, 'diagrams')))
      : []),
  ]
  if (isPassageLesson(lesson)) return beforeCards(buildPassageSession(lesson, level, intro), tables())
  if (lesson.kind === 'grammar' && lesson.work && work) return buildWorkSession(lesson, work, level, resolved)
  switch (lesson.kind) {
    case 'vocab':
      return buildVocabSession(lesson.id, lesson.vocab, lesson.notes, lesson.title, resolved, canSpeak, rank)
    case 'grammar':
      return beforeCards(
        buildGrammarSession(lesson.id, lesson.points, lesson.notes, lesson.title, level, resolved, canSpeak),
        tables(),
      )
    case 'conjugation':
      return buildConjugationSession(lesson.id, lesson.verbs, lesson.notes, lesson.title, level, resolved, canSpeak)
  }
}

/**
 * Les exercices-tableaux d'une leçon, glissés avant ses cartes : juste après
 * le rappel (et l'introduction) qui ouvre la session, ou en tête quand la
 * leçon, déjà vue, se passe de rappel.
 */
function beforeCards(session: Exercise[], tables: Exercise[]): Exercise[] {
  const first = session.findIndex((exercise) => !isPresentation(exercise))
  const at = first === -1 ? session.length : first
  return [...session.slice(0, at), ...tables, ...session.slice(at)]
}

/** Manches d'association et de QCM par bloc — un peu de variété d'une leçon à l'autre. */
const MATCH_ROUNDS_PER_BLOCK = [1, 2] as const
/**
 * Un mot peut recevoir jusqu'à trois QCM sur une leçon (un par énoncé — voir
 * `ChoiceCue`), mais une seule phrase à trou et deux thèmes au plus : sans
 * plafond au budget du bloc, le QCM finit par peser près de la moitié de
 * tous les exercices notés d'une leçon (mesuré : ~43 % avant ce plafond,
 * loin devant la phrase à trou ~19 % et le thème ~25 %), quand bien même
 * chacune de ses trois formes serait elle-même variée. Abaissé d'un cran, et
 * la phrase à trou reçoit le créneau libéré : elle reste sous-représentée
 * (une seule occasion par mot) alors que c'est elle qui teste le mot en
 * contexte plutôt qu'isolé.
 */
const CHOICE_ROUNDS_PER_BLOCK = [2, 3] as const
/** Phrases à trou par bloc, toujours en banque de mots à ce stade. */
const CLOZE_PER_BLOCK = 3
/**
 * Thèmes (français → langue apprise, à la main) par bloc.
 *
 * Sans eux, la leçon ne teste que la reconnaissance — association, QCM,
 * phrase à trou en banque — jamais la production : rien n'oblige à écrire le
 * mot, seulement à le repérer parmi des choix. Pour une écriture non latine,
 * cette absence pèse plus lourd qu'ailleurs : lire le cyrillique sans jamais
 * le tracer laisse la moitié de l'alphabet à l'état passif. Le thème vient
 * après le QCM et la phrase à trou dans la construction du bloc, pas avant :
 * il ne teste donc jamais un mot que ce même bloc n'a pas déjà fait
 * reconnaître au moins une fois.
 *
 * Quand l'appareil sait parler, une partie de ces créneaux devient une
 * dictée plutôt qu'un thème (voir `TypeCue`) : le français écrit disparaît,
 * seul le mot prononcé reste. Sans cette variante, le mot à écrire est
 * toujours donné par son sens — jamais par son seul son, la moitié de ce que
 * l'oreille doit apprendre à transcrire dans un alphabet nouveau.
 */
const THEME_PER_BLOCK = 2

/**
 * Ce qu'un mot a déjà reçu dans la session en cours.
 *
 * Sans cette mémoire, un mot pouvait recevoir deux fois sa phrase à trou —
 * la même phrase, le même trou — parce que chaque bloc repioche dans tout le
 * bassin sans savoir ce que les blocs précédents ont déjà servi.
 */
type Served = Map<string, Set<string>>

function hasServed(served: Served, wordId: string, signature: string): boolean {
  return served.get(wordId)?.has(signature) ?? false
}

function markServed(served: Served, wordId: string, signature: string): void {
  const seen = served.get(wordId) ?? new Set<string>()
  seen.add(signature)
  served.set(wordId, seen)
}

/** Combien d'exercices ciblés ce mot a déjà reçus (les manches d'association exclues). */
function servedCount(served: Served, wordId: string): number {
  return served.get(wordId)?.size ?? 0
}

/**
 * Ordonne le bassin du moins servi au plus servi, à égalité au hasard.
 *
 * Le tirage uniforme laissait des mots sans le moindre exercice ciblé de toute
 * la leçon — vus une fois à la présentation, noyés ensuite dans les manches
 * d'association, jamais interrogés seuls.
 */
function leastServedFirst(pool: readonly Vocab[], served: Served, rng: Rng): Vocab[] {
  return shuffle(pool, rng).sort((a, b) => servedCount(served, a.id) - servedCount(served, b.id))
}

/**
 * Remplit un budget d'exercices en servant, à chaque tour, l'élément le moins
 * servi jusque-là.
 *
 * Le recalcul à chaque tour n'est pas un détail : un tri unique en début de
 * bloc épuisait l'échelle d'exigence des points déjà rencontrés avant d'avoir
 * donné le moindre second exercice aux nouveaux — les premiers points d'une
 * leçon en recevaient trois, les derniers un seul.
 *
 * `next` rend l'exercice suivant que l'élément peut encore soutenir, ou `null`
 * quand il a tout reçu ; c'est lui qui tient à jour `served`. Un élément épuisé
 * sort du tirage plutôt que d'être redemandé à chaque tour.
 */
function serveLeastFirst<T>(
  pool: readonly T[],
  idOf: (item: T) => string,
  served: Served,
  budget: number,
  next: (item: T) => Exercise | null,
  rng: Rng,
  /**
   * À égalité de service, garde l'ordre du bassin au lieu de tirer au hasard :
   * les éléments encore jamais servis font donc leur première apparition dans
   * l'ordre où ils y sont rangés.
   */
  inOrder = false,
): Exercise[] {
  const result: Exercise[] = []
  const exhausted = new Set<string>()

  while (result.length < budget) {
    const candidates = pool.filter((item) => !exhausted.has(idOf(item)))
    if (candidates.length === 0) break

    const item = (inOrder ? candidates : shuffle(candidates, rng)).reduce((best, candidate) =>
      servedCount(served, idOf(candidate)) < servedCount(served, idOf(best)) ? candidate : best,
    )
    const exercise = next(item)
    if (exercise) result.push(exercise)
    else exhausted.add(idOf(item))
  }
  return result
}

/**
 * Session de vocabulaire, construite bloc par bloc plutôt qu'en présentant
 * la leçon entière d'un coup : trois-quatre mots nouveaux, puis quelques
 * manches d'association, quelques QCM, deux phrases à trou, et on
 * recommence avec les mots suivants s'il en reste. Les exercices d'un bloc
 * piochent dans tous les mots déjà présentés, pas seulement les siens — le
 * chemin révise en avançant plutôt que de cloisonner chaque bloc.
 *
 * Un mot n'a pas d'écran de présentation à part : la première rencontre se
 * fait dans la manche d'association qui suit, où le terme et sa traduction
 * apparaissent déjà côte à côte, sans qu'aucune mauvaise réponse ne soit
 * jamais proposée comme vraie ; c'est elle qui introduit, le QCM et la
 * phrase à trou qui testent ensuite. L'auto-évaluation à trois boutons
 * (savais / incertain / nouveau) a existé ici, mais elle se déclarait
 * fiable sur un mot qu'on vient de découvrir dans la même respiration ;
 * mieux vaut la remplacer par un vrai test, fût-il plus indulgent au
 * premier tour.
 *
 * `notes`, quand la leçon en porte, ouvre la session par un rappel. Le
 * texte peut se couper en plusieurs rappels distincts sur une ligne
 * `===` (voir `splitNoteSections`) : chacun s'affiche avant le bloc de
 * mots qui lui correspond, plutôt que de tout dire avant le premier
 * exercice, utile dès que le rappel est long, ou qu'il a plus à
 * expliquer que ce qu'un seul mot pris isolément peut montrer.
 */
function buildVocabSession(
  lessonId: string,
  vocab: readonly Vocab[],
  notes: string | undefined,
  title: string,
  seed: number,
  canSpeak: boolean,
  rank: number,
): Exercise[] {
  const rng = createRng(seed)
  // Les chiffres se comptent : mélanger « un, deux, trois » retire tout ce
  // que l'ordre enseigne, quand un chiffre appris avant les précédents ne
  // dit rien tant qu'on ne sait pas encore où il tombe dans la suite. Une
  // leçon entièrement faite de chiffres garde donc l'ordre de l'auteur ; le
  // reste continue de mélanger, pour ne pas cimenter par cœur la position
  // d'un mot dans sa leçon plutôt que le mot lui-même.
  const presented = vocab.every((word) => word.pos === 'nombre') ? vocab : shuffle(vocab, rng)
  const blocks = blocksOf(presented)
  // Un seul rappel sans marqueur `===` reste un seul rappel, devant le
  // premier bloc : le comportement d'origine, celui de tout le contenu déjà
  // écrit.
  const sections = notes ? splitNoteSections(notes) : []

  const exercises: Exercise[] = []
  const pool: Vocab[] = []
  const served: Served = new Map()
  // La rampe des manches d'association traverse les blocs au lieu de repartir
  // du plancher à chacun, et démarre au rang de la leçon dans sa section :
  // c'est ce qui la fait monter d'une leçon à l'autre. Une section n'a souvent
  // que deux leçons — sans ce report, la sixième paire n'apparaîtrait jamais.
  let ramp = rank

  blocks.forEach((block, blockIndex) => {
    pool.push(...block)

    const section = sections[blockIndex]
    const blockExercises: Exercise[] = section
      ? [{ kind: 'rule', id: `rule:${lessonId}:${blockIndex}`, title, notes: section, topic: 'vocab' }]
      : []

    const rounds = matchRounds(pool, between(...MATCH_ROUNDS_PER_BLOCK, rng), rng, ramp, canSpeak)
    ramp += rounds.length
    blockExercises.push(...rounds)

    // Les QCM vont d'abord aux mots les moins servis, et chacun reçoit un
    // énoncé qu'il n'a pas encore eu : c'est ce qui multiplie les questions
    // par mot au lieu de reposer toujours la même.
    let remaining = between(...CHOICE_ROUNDS_PER_BLOCK, rng)
    for (const word of leastServedFirst(pool, served, rng)) {
      if (remaining === 0) break
      const cue = sample(
        cuesFor(canSpeak).filter((candidate) => !hasServed(served, word.id, `choice:${candidate}`)),
        1,
        rng,
      )[0]
      if (!cue) continue
      const exercise = choiceFor(word, cue, pool, rng)
      if (!exercise) continue
      markServed(served, word.id, `choice:${cue}`)
      blockExercises.push(exercise)
      remaining -= 1
    }

    let clozesLeft = CLOZE_PER_BLOCK
    for (const word of leastServedFirst(pool, served, rng)) {
      if (clozesLeft === 0) break
      if (hasServed(served, word.id, 'cloze')) continue
      const exercise = clozeFor(word, presented, rng)
      if (!exercise) continue
      markServed(served, word.id, 'cloze')
      blockExercises.push(exercise)
      clozesLeft -= 1
    }

    // Le thème ne porte que sur un mot que ce bloc a déjà fait reconnaître au
    // moins une fois (QCM ou phrase à trou ci-dessus) : écrire de mémoire un
    // mot qu'on vient tout juste de découvrir ne teste rien, ça ne fait
    // qu'enseigner l'échec — la même raison qui retient la production à la
    // révision tant qu'une carte n'a pas tenu (voir `PRODUCTION_INTERVAL`).
    let themesLeft = THEME_PER_BLOCK
    for (const word of leastServedFirst(pool, served, rng)) {
      if (themesLeft === 0) break
      if (servedCount(served, word.id) === 0) continue
      const cue = sample(
        themeCuesFor(canSpeak).filter((candidate) => !hasServed(served, word.id, `theme:${candidate}`)),
        1,
        rng,
      )[0]
      if (!cue) continue
      markServed(served, word.id, `theme:${cue}`)
      blockExercises.push({ kind: 'type', id: `type:${cue}:${word.id}`, vocab: word, direction: 'to-learning', cue })
      themesLeft -= 1
    }

    // Rattrapage : un bloc peut compter plus de mots que de créneaux, et le
    // budget fixe laissait alors un mot sans le moindre exercice ciblé — vu à
    // la présentation, noyé ensuite dans les manches d'association, jamais
    // interrogé seul. Chaque mot du bloc en reçoit donc au moins un.
    for (const word of block) {
      if (servedCount(served, word.id) > 0) continue
      const exercise = firstAvailableExercise(word, pool, presented, served, canSpeak, rng)
      if (!exercise) continue
      blockExercises.push(exercise)
    }

    // Un QCM juste après une manche d'association peut retomber sur le même
    // mot, ou une phrase à trou reprendre celui du QCM qui la précède : ces
    // chocs locaux sont désamorcés à l'intérieur du bloc. La correction reste
    // bornée au bloc plutôt qu'à la session entière, sinon elle pourrait
    // aller chercher un mot du bloc suivant et faire apparaître sa première
    // rencontre en avance, avant même le reste de son propre bloc.
    exercises.push(...avoidAdjacentRepeats(blockExercises))
  })
  return exercises
}

/** Remplit le trou d'une phrase de grammaire par la forme donnée. */
export function fillGap(sentence: string, form: string): string {
  return sentence.replace(GAP, form)
}

/** Nombre de phrases proposées (la bonne comprise) dans un QCM de grammaire. */
const GRAMMAR_CHOICE_SIZE = 3

/**
 * QCM sur la phrase entière : chaque option est la phrase complétée par l'une
 * des formes plausibles fournies par l'auteur. `null` quand la phrase n'a pas
 * de trou à remplir, ou pas une seule forme fautive à opposer — un QCM à une
 * option ne teste rien.
 */
function grammarChoiceFor(point: GrammarPoint, cue: GrammarChoiceCue, rng: Rng): GrammarChoiceExercise | null {
  if (!point.sentence.includes(GAP)) return null

  const distractors: string[] = []
  for (const option of shuffle(point.options, rng)) {
    if (distractors.length >= GRAMMAR_CHOICE_SIZE - 1) break
    // Une variante qui vaudrait la réponse offrirait deux bonnes cases.
    if (matchesAnswer(point.answer, point.alt, option)) continue
    distractors.push(fillGap(point.sentence, option))
  }
  if (distractors.length === 0) return null

  return {
    kind: 'grammar-choice',
    id: `sentence:${cue}:${point.id}`,
    point,
    cue,
    options: shuffle([fillGap(point.sentence, point.answer), ...distractors], rng),
  }
}

/**
 * L'échelle d'exigence d'un point de grammaire.
 *
 * C'est ce qui remplace l'exercice unique : la leçon ne posait qu'une phrase à
 * trou par point, si bien que six points faisaient six exercices, tous du même
 * gabarit, et qu'un second passage les reposait à l'identique. Un point gravit
 * maintenant cette échelle, échelon par échelon, et deux exercices sur un même
 * point ne se ressemblent plus.
 *
 * Un échelon peut proposer plusieurs formulations de difficulté équivalente :
 * on en tire une, ce qui fait qu'une leçon rejouée au même niveau ne repose
 * pas exactement les mêmes questions.
 */
/**
 * `choice` porte son propre cue (voir `GrammarChoiceCue`) : c'est un exercice
 * différent, qui ne connaît pas `sentence`. Une union discriminée sur `stage`
 * plutôt qu'un seul champ `cue` partagé, pour que ce soit le compilateur qui
 * l'empêche de se tromper d'ensemble.
 */
type GrammarVariant = { stage: 'choice'; cue: GrammarChoiceCue } | { stage: 'bank' | 'typed'; cue: GrammarCue }

type Ladder<T> = readonly (readonly T[])[]

/**
 * L'échelle suivie selon la maîtrise déjà acquise. Elle glisse plutôt qu'elle
 * ne s'allonge : à la découverte on ne réclame pas la phrase nue au clavier,
 * et une fois la leçon sue on ne redonne pas le QCM qui la déchiffrait.
 *
 * Un point ne reçoit en pratique que les deux premiers échelons d'une leçon de
 * six points (voir `GRAMMAR_PER_POINT_PER_BLOCK`) : le troisième sert aux
 * leçons courtes, où chaque point revient plus souvent.
 */
function grammarLadder(level: number): Ladder<GrammarVariant> {
  if (level <= 0)
    return [
      [{ stage: 'choice', cue: 'translation' }],
      [
        { stage: 'bank', cue: 'translation' },
        { stage: 'bank', cue: 'sentence' },
      ],
      [{ stage: 'typed', cue: 'translation' }],
      // Un point sans formes proposées ne peut ni QCM ni banque de mots : sans
      // ce dernier échelon il traverserait la découverte avec un seul exercice,
      // exactement le défaut qu'on répare.
      [{ stage: 'typed', cue: 'sentence' }],
    ]
  if (level === 1)
    return [
      [
        { stage: 'bank', cue: 'sentence' },
        { stage: 'choice', cue: 'translation' },
      ],
      [{ stage: 'typed', cue: 'translation' }],
      [{ stage: 'typed', cue: 'sentence' }],
    ]
  return [
    [{ stage: 'typed', cue: 'translation' }],
    [{ stage: 'typed', cue: 'sentence' }],
    [{ stage: 'bank', cue: 'sentence' }],
  ]
}

/**
 * Chance qu'un QCM de phrase se joue à l'audio plutôt qu'en traduction.
 *
 * Nettement plus bas qu'au vocabulaire ou à l'alphabet (un cue sur trois) :
 * là-bas l'audio prononce l'énoncé, la réponse reste à trouver. Ici il
 * prononce la phrase déjà juste (voir `GrammarChoiceCue`) — l'apprenant
 * reconnaît une terminaison à l'oreille plutôt qu'il n'applique la règle.
 * Utile en soi pour comprendre du russe parlé, mais annexe à ce que la piste
 * enseigne : un passage sur cinq y suffit, pas un sur deux.
 */
const GRAMMAR_CHOICE_AUDIO_CHANCE = 0.2

/**
 * Même fréquence basse que `GRAMMAR_CHOICE_AUDIO_CHANCE`, mais en rotation
 * plutôt qu'au tirage : c'est ainsi que la révision fait déjà varier le cue
 * de conjugaison (voir plus bas, `rotate(choiceCues, turn)`), et une carte
 * revue à date fixe doit retomber sur le même cue à traitement égal, pas sur
 * un nouveau tirage à chaque fois.
 */
const GRAMMAR_CHOICE_CUES: readonly GrammarChoiceCue[] = ['translation', 'translation', 'translation', 'translation', 'audio']

function grammarExercise(point: GrammarPoint, variant: GrammarVariant, canSpeak: boolean, rng: Rng): Exercise | null {
  if (variant.stage === 'choice') {
    const cue: GrammarChoiceCue = canSpeak && rng() < GRAMMAR_CHOICE_AUDIO_CHANCE ? 'audio' : variant.cue
    return grammarChoiceFor(point, cue, rng)
  }
  if (variant.stage === 'bank' && point.options.length < 2) return null
  // Retirer une traduction que l'auteur n'a pas écrite ne durcit rien : c'est
  // le même exercice sous un autre nom.
  const cue = point.translation ? variant.cue : 'sentence'
  return {
    kind: 'grammar-gap',
    // L'exigence entre dans l'identifiant : la même phrase au clavier et en
    // banque de mots sont deux exercices, pas deux rendus du même.
    id: `gap:${variant.stage}:${cue}:${point.id}`,
    point,
    cue,
    bank: variant.stage === 'bank' ? shuffle(point.options, rng) : null,
  }
}

/**
 * Le premier échelon que cet élément n'a pas encore gravi.
 *
 * La marque porte sur l'échelon, pas sur la formulation tirée : c'est ce qui
 * fait avancer sur l'échelle plutôt que de tourner à l'intérieur d'un échelon
 * dont plusieurs formulations restent disponibles.
 *
 * L'exercice construit est marqué lui aussi, et un échelon qui retombe dessus
 * passe son tour. Deux échelons peuvent en effet produire le même exercice
 * quand la matière manque : sans traduction, « pars du français » et « pars de
 * l'anglais » sont le même énoncé, et l'échelle poserait deux fois la même
 * question en croyant l'avoir durcie.
 */
function climb<T>(
  itemId: string,
  ladder: Ladder<T>,
  served: Served,
  rng: Rng,
  build: (variant: T) => Exercise | null,
): Exercise | null {
  for (const [rung, variants] of ladder.entries()) {
    if (hasServed(served, itemId, `rung:${rung}`)) continue
    for (const variant of shuffle(variants, rng)) {
      const exercise = build(variant)
      if (!exercise || hasServed(served, itemId, exercise.id)) continue
      markServed(served, itemId, `rung:${rung}`)
      markServed(served, itemId, exercise.id)
      return exercise
    }
  }
  return null
}

/** Points par bloc, et échelons servis à chacun par bloc. */
const GRAMMAR_BLOCK_SIZE = 3
const GRAMMAR_PER_POINT_PER_BLOCK = 2

/**
 * Grammaire : on relit la règle, puis on l'applique — par blocs de trois
 * points, comme le vocabulaire, chaque bloc reprenant aussi les points déjà
 * rencontrés pour les faire monter d'un échelon plutôt que de les abandonner
 * derrière lui.
 */
function buildGrammarSession(
  lessonId: string,
  points: readonly GrammarPoint[],
  notes: string | undefined,
  title: string,
  level: number,
  seed: number,
  canSpeak: boolean,
): Exercise[] {
  const rng = createRng(seed)
  const ladder = grammarLadder(level)
  // Les points se découvrent dans l'ordre où l'auteur les a écrits (blocs, puis
  // premier passage au sein de chaque bloc) : une leçon se construit pas à
  // pas, et le mélange est laissé à la révision espacée.
  const blocks = blocksOf(points, GRAMMAR_BLOCK_SIZE)

  // Le rappel de cours n'apparaît qu'à la découverte : au-delà, il donnerait
  // la réponse avant même la question.
  const exercises: Exercise[] =
    level <= 0 && notes ? [{ kind: 'rule', id: `rule:${lessonId}`, title, notes, topic: 'grammar' }] : []

  const served: Served = new Map()
  const pool: GrammarPoint[] = []

  for (const block of blocks) {
    pool.push(...block)

    const blockExercises = serveLeastFirst(
      pool,
      (point) => point.id,
      served,
      block.length * GRAMMAR_PER_POINT_PER_BLOCK,
      (point) =>
        climb(point.id, ladder, served, rng, (variant) => grammarExercise(point, variant, canSpeak, rng)),
      rng,
      true,
    )

    // Rattrapage : un point dont aucun échelon n'a pu être construit — formes
    // proposées manquantes, phrase sans trou — se rabat sur la saisie plutôt
    // que de traverser la leçon sans jamais être interrogé.
    for (const point of block) {
      if (servedCount(served, point.id) > 0) continue
      const fallback = climb(point.id, ladder, served, rng, (variant) =>
        grammarExercise(point, variant, canSpeak, rng),
      )
      if (fallback) blockExercises.push(fallback)
    }

    exercises.push(...avoidAdjacentRepeats(blockExercises))
  }
  return exercises
}

/**
 * Leçon de texte : le paragraphe se lit en entier, puis ses cartes se jouent
 * une fois chacune, dans l'ordre où elles sont écrites (les fragments cités,
 * puis ce qui les explique), jamais mélangées : reconstituer un texte suit
 * son fil, et une carte d'explication suppose le fragment qu'elle commente.
 * La révision espacée, elle, les reprendra ensuite dans le désordre.
 */
function buildPassageSession(
  lesson: GrammarLesson & { passage: Passage },
  level: number,
  intro: string | undefined,
): Exercise[] {
  const context: PassageContext = { label: lesson.passage.label, heading: lesson.title, source: lesson.passage.source }
  const cards = lesson.points.map((point) => passageExercise(point, context))
  if (level > 0) return cards

  // Un rappel coupé par `===` (voir `fragmentNoteSections`) explique le
  // paragraphe fragment par fragment : la première section s'affiche avec le
  // paragraphe entier, chacune des suivantes juste avant les cartes du
  // fragment qu'elle ouvre, avec sous les yeux le texte qu'elle couvre (ce
  // fragment, et les suivants jusqu'à la section d'après).
  const [head, ...rest] = fragmentNoteSections(lesson.notes ?? '')
  const first: Exercise = {
    kind: 'rule',
    id: `rule:${lesson.id}`,
    title: lesson.title,
    notes: head?.notes ?? '',
    topic: 'grammar',
    passage: lesson.passage,
    intro,
  }
  // Une unité peut n'avoir encore que ses cartes-citation, le rappel étant à
  // écrire plus tard : le paragraphe s'affiche alors seul à la découverte. Sans
  // paragraphe ni introduction non plus, il n'y aurait rien à montrer.
  const empty = !first.notes.trim() && !lesson.passage.text && !intro
  if (rest.length === 0) return empty ? cards : [first, ...cards]

  // Le texte de chaque fragment, tel que le cite sa première carte-citation.
  const texts = new Map<number, string>()
  let total = 0
  for (const point of lesson.points) {
    const index = fragmentIndex(point.fragment)
    if (index === null || !isCitation(point)) continue
    if (!texts.has(index)) texts.set(index, fragmentTextOf(point))
    total = Math.max(total, fragmentTotal(point.fragment) ?? index)
  }

  const pending = rest.map((section) => ({ start: section.fragment ?? 1, title: section.title, notes: section.notes }))
  pending.sort((a, b) => a.start - b.start)
  const exercises: Exercise[] = [first]
  for (const point of lesson.points) {
    const index = fragmentIndex(point.fragment)
    while (index !== null && pending.length > 0 && index >= pending[0]!.start) {
      const section = pending.shift()!
      const end = Math.max(section.start, (pending[0]?.start ?? total + 1) - 1)
      const covered = Array.from({ length: end - section.start + 1 }, (_, k) => texts.get(section.start + k))
      const range = end > section.start ? `${section.start}-${end}` : `${section.start}`
      exercises.push({
        kind: 'rule',
        id: `rule:${lesson.id}:${section.start}`,
        title: section.title ?? lesson.title,
        notes: section.notes,
        topic: 'grammar',
        passage: {
          label: `${lesson.passage.label} · ${range}/${total}`,
          text: highlightExcerpts(
            lesson.passage.text,
            covered.filter((text) => text !== undefined),
          ),
          source: lesson.passage.source,
        },
        fragment: `${range}/${total}`,
      })
    }
    exercises.push(passageExercise(point, context))
  }
  return exercises
}

/** Cases d'une colonne vidée, au plus : au-delà, la banque ne tient plus sous le tableau. */
const TABLE_BANK_MAX = 6
/**
 * Longueur au-delà de laquelle une case ne se demande pas seule : elle ne
 * s'écrirait plus, et se révèlerait sans rien qui la désigne vraiment.
 */
const TABLE_CELL_MAX = 60

/** Le texte d'une case, marqueurs compris : la colonne 0 est celle des étiquettes. */
export function tableCellText(table: NoteTableBlock, gap: TableGap): string {
  const row = table.rows[gap.row]
  if (!row) return ''
  return (gap.column === 0 ? row.label : row.cells[gap.column - 1]) ?? ''
}

/** L'en-tête de la colonne d'une case : le coin pour les étiquettes. */
export function tableColumnTitle(table: NoteTableBlock, column: number): string {
  return (column === 0 ? table.corner : table.columns[column - 1]) ?? ''
}

/**
 * Deux cases s'équivalent-elles ? Une case de banque qui porte le même texte
 * qu'une autre (deux « oui ») peut aller dans l'une ou l'autre.
 */
export function sameTableText(a: string, b: string): boolean {
  return normalizeForm(plainInline(a)) === normalizeForm(plainInline(b))
}

/** Les cases remplies d'une colonne, dans l'ordre du tableau. */
function filledInColumn(table: NoteTableBlock, column: number): TableGap[] {
  return table.rows
    .map((_, row) => ({ row, column }))
    .filter((gap) => plainInline(tableCellText(table, gap)).length > 0)
}

/** Lignes d'une remise en ordre, au plus : au-delà, on en tire autant, dans leur ordre. */
const TABLE_ORDER_MAX = 7

/**
 * Un repère dans un texte : pagination Stephanus ou Bekker (« 126a-128e »,
 * « 54d-e », « 1094a1-b11 »), ou division (« II, 3 », « chap. 1-5 »,
 * « §1-5 », « l. 3-11 », « 1, 13-fin » jusqu'à la fin du chapitre). Un
 * chapitre peut porter un exposant (« 8⁴ », ou « 8^4 » au clavier) : chez
 * Plotin, les chapitres 8¹ à 8⁵ du traité 2 (IV, 7), absents des manuscrits
 * de Ficin, se lisent entre le 8 et le 9.
 */
const PAGINATION_SPAN = /^(\d{1,4})\s*([a-e])\s*(\d*)(?:\s*-\s*\d{0,4}\s*[a-e]?\s*\d*)?$/i
const DIVISION_SPAN =
  /^(?:(?:livre|liv\.|chap\.?|chapitres?|ch\.|§|l\.|lignes?|p\.)\s*)?([ivxlcdm]+|\d+(?:\^\d+|\.\d+)?)(?:\s*,\s*(?:l\.\s*)?(\d+))?(?:\s*-\s*(?:fin|[ivxlcdm]+|\d+(?:\^\d+|\.\d+)?)(?:\s*,\s*\d+)?)?$/i
/** Une portion de division nommée en toutes lettres (« § 2, première moitié »), et son rang dans la division. */
const PORTION_SPAN = /^(.+?)\s*,\s*(ouverture|début|première moitié|milieu|seconde moitié|deuxième moitié|fin)$/i
const PORTION_RANKS: Record<string, number> = {
  ouverture: 0,
  début: 0,
  'première moitié': 1,
  milieu: 2,
  'seconde moitié': 3,
  'deuxième moitié': 3,
  fin: 4,
}
const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹'

/** Les exposants d'un repère en notation clavier : « 8⁴ » → « 8^4 ». */
function plainSuperscripts(text: string): string {
  return text.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (digits) => `^${[...digits].map((digit) => SUPERSCRIPTS.indexOf(digit)).join('')}`)
}
const ROMAN_DIGITS: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 }

function romanOrNumber(text: string): number {
  // « 2.0121 » : la numérotation décimale du *Tractatus*, dont l'ordre est celui des nombres.
  if (/^\d+(?:\.\d+)?$/.test(text)) return Number(text)
  // « 8^4 » : après le 8, avant le 9.
  const raised = /^(\d+)\^(\d+)$/.exec(text)
  if (raised) return Number(raised[1]) + Number(raised[2]) / 10 ** raised[2]!.length
  const letters = text.toLowerCase()
  let total = 0
  for (let i = 0; i < letters.length; i++) {
    const value = ROMAN_DIGITS[letters[i]!] ?? 0
    const next = ROMAN_DIGITS[letters[i + 1] ?? ''] ?? 0
    total += value < next ? -value : value
  }
  return total
}

/**
 * Où commence un repère, en clef de tri (« 126a-128e » → [126, 0, 0],
 * « II, 3 » → [2, 3]) ; `null` si la case n'est pas un repère. Un simple
 * numéro (« 1 », « II ») n'en est pas un : c'est une énumération.
 */
export function locationKey(text: string): number[] | null {
  const plain = plainSuperscripts(plainInline(text).trim())
  if (/^(\d+|[ivxlcdm]+)$/i.test(plain)) return null
  const portion = PORTION_SPAN.exec(plain)
  if (portion) {
    const whole = DIVISION_SPAN.exec(portion[1]!)
    return whole && !whole[2] ? [romanOrNumber(whole[1]!), PORTION_RANKS[portion[2]!.toLowerCase()]!] : null
  }
  const pagination = PAGINATION_SPAN.exec(plain)
  if (pagination) {
    return [Number(pagination[1]), pagination[2]!.toLowerCase().charCodeAt(0) - 97, Number(pagination[3] || 0)]
  }
  const division = DIVISION_SPAN.exec(plain)
  if (division) return [romanOrNumber(division[1]!), Number(division[2] || 0)]
  return null
}

/**
 * Un repère tapé désigne-t-il le début de `label` ? « 3 » ou « chapitre 3 »
 * pour « chap. 3 », « 5 » pour « chap. 5-6 », « 1, 29 » pour « 1, 29-41 »,
 * « 8^4 » pour « chap. 8⁴ » ; mais « 1 » ne suffit pas pour « 1, 29-41 ».
 */
export function sameLocationStart(label: string, value: string): boolean {
  const expected = locationKey(label)
  if (!expected) return false
  const typed = plainSuperscripts(value.trim()).replace(/^(?:chapitres?|chap\.?|ch\.)\s*/i, '')
  const given = locationKey(typed) ?? (/^(\d+|[ivxlcdm]+)$/i.test(typed) ? [romanOrNumber(typed.toLowerCase())] : null)
  if (!given) return false
  const width = Math.max(expected.length, given.length)
  return Array.from({ length: width }, (_, i) => (expected[i] ?? 0) === (given[i] ?? 0)).every(Boolean)
}

export function compareKeys(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

/**
 * Un tableau de structure : il donne le plan d'une œuvre ou d'un passage,
 * une ligne par moment, avec une colonne de repères (« Lieu », « Repère »)
 * remplie sur toutes ses lignes et rangée dans l'ordre du texte. Il sert
 * alors au repérage : remettre les moments dans l'ordre, et les situer
 * (voir `tableExercises`). Trois lignes au moins ; la colonne renvoyée est
 * celle des repères. `null` pour tout autre tableau.
 */
/** Un numéro seul (« 7 », « 2.01 », « IV ») en clef de tri ; `null` pour tout autre texte. */
function bareNumberKey(text: string): number[] | null {
  const plain = plainInline(text).trim()
  return /^(\d+(?:\.\d+)?|[ivxlcdm]+)$/i.test(plain) ? [romanOrNumber(plain)] : null
}

export function tableStructure(table: NoteTableBlock): { column: number } | null {
  if (table.rows.length < 3) return null
  const width = table.columns.length + 1
  // Au moins une autre colonne que celle des repères : sinon rien à situer.
  if (width < 2) return null
  for (let column = 0; column < width; column++) {
    const cells = table.rows.map((_, row) => tableCellText(table, { row, column }))
    const located = cells.map((cell) => locationKey(cell))
    // Un numéro seul (« 7 ») n'est pas un repère dans une énumération, mais
    // l'est parmi d'autres repères : la dernière proposition du *Tractatus*
    // après « 6-6.54 ». Il en faut alors au moins deux vrais autour de lui.
    const real = located.filter((key) => key !== null).length
    const keys = located.map((key, row) => key ?? (real >= 2 ? bareNumberKey(cells[row]!) : null))
    if (keys.some((key) => key === null)) continue
    if (keys.every((key, index) => index === 0 || compareKeys(keys[index - 1]!, key!) <= 0)) return { column }
  }
  return null
}

/**
 * Ce qu'une ligne donne à lire, hors son repère : son étiquette et ses autres
 * cases. Un simple numéro d'étape (« 1 », « II ») est laissé de côté : il
 * donnerait l'ordre qu'on demande de retrouver.
 */
export function tableRowText(table: NoteTableBlock, row: number, except: number): string[] {
  return Array.from({ length: table.columns.length + 1 }, (_, column) => column)
    .filter((column) => column !== except)
    .map((column) => tableCellText(table, { row, column }))
    .filter((text) => {
      const plain = plainInline(text).trim()
      return plain.length > 0 && !/^(\d+|[ivxlcdm]+)\.?$/i.test(plain) && !carriesLocation(plain)
    })
}

/**
 * Une case qui porte un repère (« 130a-e », « II, 3 », « (131a) ») : montrée
 * dans une remise en ordre, elle donnerait l'ordre qu'on demande de retrouver.
 */
function carriesLocation(plain: string): boolean {
  return /\b\d+[a-e](?:\s*[-–]\s*\d*[a-e]?)?\b|\b(?:\d+|[ivxlcdm]+),\s*\d+/i.test(plain)
}

/**
 * Les repères voisins des trous d'un plan, cachés : sans eux, un trou entre
 * deux repères visibles se devine (voir `TableBankExercise.masked`).
 */
function maskedAround(table: NoteTableBlock, holes: readonly TableGap[]): TableGap[] {
  const taken = new Set(holes.map((gap) => gap.row))
  const column = holes[0]?.column ?? 0
  const rows = new Set<number>()
  for (const { row } of holes) {
    for (const near of [row - 1, row + 1]) {
      if (near >= 0 && near < table.rows.length && !taken.has(near)) rows.add(near)
    }
  }
  return [...rows].sort((a, b) => a - b).map((row) => ({ row, column }))
}

/** Des trous qui ne se touchent pas (au plus `max`) : deux repères voisins se borneraient l'un l'autre. */
function sparseHoles(gaps: readonly TableGap[], max: number, rng: Rng): TableGap[] {
  let best: TableGap[] = []
  for (let attempt = 0; attempt < 12 && best.length < max; attempt++) {
    const picked: TableGap[] = []
    for (const gap of shuffle([...gaps], rng)) {
      if (picked.length < max && picked.every((other) => Math.abs(other.row - gap.row) > 1)) picked.push(gap)
    }
    if (picked.length > best.length) best = picked
  }
  return best.sort((a, b) => a.row - b.row)
}

/**
 * Une colonne entière à remplir depuis une banque : `column` si on l'impose
 * (les repères d'un tableau de structure), sinon tirée parmi celles d'au
 * moins deux cases remplies (une banque d'une seule case ne demande rien).
 */
function tableBankFor(
  itemId: string,
  title: string,
  table: NoteTableBlock,
  rng: Rng,
  column: number | null = null,
  locate = column !== null,
  except: number | null = null,
): TableBankExercise | null {
  const width = table.columns.length + 1
  const columns = Array.from({ length: width }, (_, each) => each).filter(
    (each) => filledInColumn(table, each).length >= 2 && (column === null || each === column) && each !== except,
  )
  if (columns.length === 0) return null
  const chosen = columns[Math.floor(rng() * columns.length)]!
  const gaps = filledInColumn(table, chosen)
  // Un plan se situe sans voisins visibles : des trous écartés, leurs voisins cachés.
  const holes = locate
    ? sparseHoles(gaps, TABLE_BANK_MAX, rng)
    : (gaps.length > TABLE_BANK_MAX ? sample(gaps, TABLE_BANK_MAX, rng) : gaps).sort((a, b) => a.row - b.row)
  if (holes.length < 2) return null
  const masked = locate ? maskedAround(table, holes) : []
  return {
    kind: 'table-bank',
    id: `table-bank:${itemId}:${chosen}`,
    itemId,
    title,
    table,
    holes,
    bank: shuffle(
      holes.map((gap) => tableCellText(table, gap)),
      rng,
    ),
    ...(locate ? { locate: true } : {}),
    ...(masked.length > 0 ? { masked } : {}),
  }
}

/**
 * Une case seule, prise si possible hors de la colonne `avoid` (celle que la
 * banque vient de remplir) et courte (voir `TABLE_CELL_MAX`), ou dans la
 * seule colonne `only` (les repères d'un tableau de structure). `anyLength`
 * lève la condition de longueur, pour un tableau qui n'a que des cases
 * longues et doit pourtant revenir en révision : révélée, une case longue
 * se juge encore.
 */
function tableCellFor(
  itemId: string,
  title: string,
  table: NoteTableBlock,
  rng: Rng,
  avoid: number | null = null,
  anyLength = false,
  only: number | null = null,
  locate = only !== null,
): TableCellExercise | null {
  const width = table.columns.length + 1
  const cells = Array.from({ length: width }, (_, column) => filledInColumn(table, column))
    .flat()
    .filter((gap) => only === null || gap.column === only)
    .filter((gap) => anyLength || plainInline(tableCellText(table, gap)).length <= TABLE_CELL_MAX)
  const elsewhere = cells.filter((gap) => gap.column !== avoid)
  const pool = elsewhere.length > 0 ? elsewhere : cells
  if (pool.length === 0) return null
  const hole = pool[Math.floor(rng() * pool.length)]!
  return {
    kind: 'table-cell',
    id: `table-cell:${itemId}:${hole.row}:${hole.column}`,
    itemId,
    title,
    table,
    hole,
    ...(locate ? { locate: true } : {}),
    ...(locate ? { masked: maskedAround(table, [hole]) } : {}),
  }
}

/**
 * La banque d'un tableau de structure : on y replace les moments (leurs
 * étiquettes), non les repères. Les repères restent affichés, rangés dans
 * l'ordre du texte : ce qu'on demande est ce qui se trouve à tel endroit, et
 * cela ne se devine pas en lisant des numéros, comme se devinerait une
 * banque de repères (le trou entre « 130a-e » et « 132a-b »). À défaut d'une
 * autre colonne à remplir, on retombe sur les repères, trous écartés et
 * voisins cachés.
 */
function structureBankFor(
  itemId: string,
  title: string,
  table: NoteTableBlock,
  rng: Rng,
  column: number,
): TableBankExercise | null {
  return tableBankFor(itemId, title, table, rng, null, false, column) ?? tableBankFor(itemId, title, table, rng, column)
}

/** La remise en ordre d'un tableau de structure : toutes ses lignes, ou un tirage gardé dans leur ordre. */
function tableOrderFor(
  itemId: string,
  title: string,
  table: NoteTableBlock,
  column: number,
  rng: Rng,
  locate = true,
): TableOrderExercise | null {
  if (table.rows.length < 2) return null
  const all = table.rows.map((_, row) => row)
  const rows = all.length > TABLE_ORDER_MAX ? sample(all, TABLE_ORDER_MAX, rng).sort((a, b) => a - b) : all
  const order = rows.map((_, index) => index)
  let bank = shuffle(order, rng)
  // Un mélange qui rendrait l'ordre juste ne demanderait rien : on le décale d'un cran.
  if (bank.every((value, index) => value === index)) bank = [...bank.slice(1), bank[0]!]
  return {
    kind: 'table-order',
    id: `table-order:${itemId}:${rows.join('+')}`,
    itemId,
    title,
    table,
    column,
    ...(locate ? { locate: true } : {}),
    rows,
    bank,
  }
}

/**
 * Un exercice choisi pour un tableau (voir `lessonTableSchema`) ; `null` si
 * sa colonne n'a pas de quoi le porter (une banque d'une seule case, une
 * colonne vide). On situe dans le texte quand la colonne est celle des
 * repères d'un plan.
 */
function chosenTableExercise(
  itemId: string,
  title: string,
  table: NoteTableBlock,
  choice: TableExerciseChoice,
  rng: Rng,
): Exercise | null {
  const locate = tableStructure(table)?.column === choice.column
  switch (choice.kind) {
    case 'order':
      return tableOrderFor(itemId, title, table, choice.column, rng, locate)
    case 'bank':
      return tableBankFor(itemId, title, table, rng, choice.column, locate)
    case 'cell': {
      if (choice.row === undefined) return tableCellFor(itemId, title, table, rng, null, true, choice.column, locate)
      const hole = { row: choice.row, column: choice.column }
      if (!plainInline(tableCellText(table, hole))) return null
      return {
        kind: 'table-cell',
        id: `table-cell:${itemId}:${hole.row}:${hole.column}`,
        itemId,
        title,
        table,
        hole,
        ...(locate ? { locate: true } : {}),
        ...(locate ? { masked: maskedAround(table, [hole]) } : {}),
      }
    }
  }
}

/**
 * Les tableaux à trous d'une leçon, à jouer après ses cartes. Pour chaque
 * tableau de son rappel (voir `lessonTables`) :
 *
 *   - un tableau de structure (voir `tableStructure`) devient un exercice de
 *     repérage : ses moments à remettre dans l'ordre du texte, puis ses
 *     moments à replacer en face de leurs repères (affichés), puis un repère
 *     seul, ses voisins cachés ;
 *   - tout autre tableau : une colonne entière à remplir depuis une banque,
 *     puis une case seule, prise si possible dans une autre colonne, à
 *     écrire ou à révéler.
 *
 * Joués juste après le rappel, avant les cartes (voir `beforeCards`). La
 * colonne et la case changent d'un passage à l'autre sur la leçon, la graine
 * suivant son niveau.
 */
export function tableExercises(title: string, tables: readonly LessonTable[], rng: Rng): Exercise[] {
  return tables.flatMap(({ id, table, exercises }): Exercise[] => {
    if (exercises) {
      return exercises
        .map((choice) => chosenTableExercise(id, title, table, choice, rng))
        .filter((exercise) => exercise !== null) as Exercise[]
    }
    const structure = tableStructure(table)
    if (structure) {
      const order = tableOrderFor(id, title, table, structure.column, rng)
      const bank = structureBankFor(id, title, table, rng, structure.column)
      const cell = tableCellFor(id, title, table, rng, null, false, structure.column)
      return [order, bank, cell].filter((exercise) => exercise !== null) as Exercise[]
    }
    const bank = tableBankFor(id, title, table, rng)
    const cell = tableCellFor(id, title, table, rng, bank?.holes[0]?.column ?? null)
    return [bank, cell].filter((exercise) => exercise !== null) as Exercise[]
  })
}

/**
 * Les exercices des schémas d'une leçon (voir `diagramSchema`), joués après
 * ses tableaux, avant ses cartes : le schéma étiqueté à regarder, puis
 * chacun de ses points à situer sur l'image, puis à nommer. Au troisième
 * passage sur la leçon (`level` 2), on ne situe plus : on nomme seulement.
 */
export function diagramExercises(title: string, diagrams: readonly Diagram[], level: number, rng: Rng): Exercise[] {
  return diagrams.flatMap((diagram): Exercise[] => {
    const study: Exercise = { kind: 'diagram-study', id: `diagram:${diagram.id}`, title, diagram }
    const locate = level >= 2 ? [] : shuffle(diagram.points, rng).map((point) => diagramLocateFor(title, diagram, point))
    const name = shuffle(diagram.points, rng).map((point) => diagramNameFor(title, diagram, point))
    return [study, ...locate, ...name]
  })
}

function diagramLocateFor(title: string, diagram: Diagram, point: DiagramPoint): DiagramLocateExercise {
  return { kind: 'diagram-locate', id: `diagram-locate:${point.id}`, title, diagram, point }
}

function diagramNameFor(title: string, diagram: Diagram, point: DiagramPoint): DiagramNameExercise {
  return { kind: 'diagram-name', id: `diagram-name:${point.id}`, title, diagram, point }
}

/**
 * Un point de schéma en révision espacée : jeune, il se situe et se nomme
 * une révision sur deux ; mûr, il se nomme, sans l'aide des autres points.
 */
function diagramReviewFor(title: string, diagram: Diagram, point: DiagramPoint, unaided: boolean, turn: number): Exercise {
  return !unaided && turn % 2 === 0 ? diagramLocateFor(title, diagram, point) : diagramNameFor(title, diagram, point)
}

/**
 * Un tableau en révision espacée. Un tableau de structure fait tourner ses
 * trois exercices de repérage tant qu'il est jeune ; mûr, un repère seul et
 * la remise en ordre. Tout autre tableau : sa colonne en banque une révision
 * sur deux, une case seule l'autre ; mûr, la case seule, sans la banque qui
 * la désignerait.
 */
function tableReviewFor(
  itemId: string,
  title: string,
  table: NoteTableBlock,
  rng: Rng,
  unaided: boolean,
  turn: number,
  choices?: readonly TableExerciseChoice[],
): Exercise {
  if (choices) {
    // Mûr, le tableau se passe de banque s'il a autre chose à demander.
    const helped = choices.filter((choice) => choice.kind !== 'bank')
    const forms = unaided && helped.length > 0 ? helped : choices
    for (const choice of rotate(forms, turn)) {
      const exercise = chosenTableExercise(itemId, title, table, choice, rng)
      if (exercise) return exercise
    }
  }
  const structure = tableStructure(table)
  if (structure) {
    const order = () => tableOrderFor(itemId, title, table, structure.column, rng)
    const bank = () => structureBankFor(itemId, title, table, rng, structure.column)
    const cell = () => tableCellFor(itemId, title, table, rng, null, false, structure.column)
    const forms: (() => Exercise | null)[] = unaided ? [cell, order] : [order, bank, cell]
    for (const form of rotate(forms, turn)) {
      const exercise = form()
      if (exercise) return exercise
    }
    return order() ?? cell()!
  }
  const bank = !unaided && turn % 2 === 0 ? tableBankFor(itemId, title, table, rng) : null
  return (
    bank ??
    tableCellFor(itemId, title, table, rng) ??
    tableBankFor(itemId, title, table, rng) ??
    tableCellFor(itemId, title, table, rng, null, true)!
  )
}

/** Écart minimal entre un exercice raté et sa reprise : assez pour ne pas répondre de mémoire. */
export const RETRY_GAP = 6

/**
 * Cartes-citation d'un même fragment (ou d'un même paragraphe cité d'un seul
 * tenant) : elles répètent le même texte, le trou se déplaçant de l'une à
 * l'autre. `null` pour tout autre exercice.
 */
function citedTextOf(exercise: Exercise): string | null {
  if (exercise.kind !== 'passage' || !isCitation(exercise.point)) return null
  const { source, heading, label } = exercise.passage
  return [source ?? '', heading, label, exercise.point.fragment ?? ''].join('\u0000')
}

/**
 * Où réinsérer dans la file l'exercice raté à `position`.
 *
 * `RETRY_GAP` places plus loin, et, pour une carte-citation, après toutes les
 * cartes à venir qui citent le même fragment : chacune d'elles affiche en
 * clair ce que la carte ratée trouait, si bien qu'une reprise glissée au
 * milieu de la cascade se réussissait en recopiant la carte d'à côté. Une
 * reprise réussie est censée dire si la réponse revient de mémoire.
 */
export function retryIndex(queue: readonly Exercise[], position: number): number {
  let at = Math.min(queue.length, position + RETRY_GAP)
  const failed = queue[position]
  const cited = failed ? citedTextOf(failed) : null
  if (cited === null) return at
  for (let index = position + 1; index < queue.length; index++) {
    if (citedTextOf(queue[index]!) === cited) at = Math.max(at, index + 1)
  }
  return at
}

/**
 * Ce que le mode « citations seules » saute (voir `citationsOnly` dans le
 * store) : les cartes-explication, les tableaux, et les sections de rappel
 * propres à un fragment. Dans une leçon de texte, le premier rappel reste,
 * réduit au paragraphe (voir `RuleNote`) ; dans une leçon classique, le
 * rappel saute aussi, les cartes-citation donnant chacune leur citation
 * entière. Les cartes-citation se jouent toutes.
 */
export function isExplanationOnly(exercise: Exercise): boolean {
  if (exercise.kind === 'passage' || exercise.kind === 'grammar-gap' || exercise.kind === 'grammar-choice') {
    return !isCitation(exercise.point)
  }
  if (exercise.kind === 'table-bank' || exercise.kind === 'table-cell' || exercise.kind === 'table-order') return true
  if (exercise.kind === 'diagram-study' || exercise.kind === 'diagram-locate' || exercise.kind === 'diagram-name') return true
  return exercise.kind === 'rule' && (exercise.fragment !== undefined || exercise.passage === undefined)
}

/** Une carte-citation, de leçon de texte ou de leçon classique (voir `isCitation`). */
export function isCitationExercise(exercise: Exercise): boolean {
  return (
    (exercise.kind === 'passage' || exercise.kind === 'grammar-gap' || exercise.kind === 'grammar-choice') &&
    isCitation(exercise.point)
  )
}

/**
 * Ce que le mode « repérage seul » saute (voir `locateOnly` dans le store) :
 * dans une unité-œuvre, tout exercice qui ne fait pas associer une idée à une
 * référence. La remise en ordre, et la phrase à trou de repli (une carte de lien, une thèse sans voisin pour servir de leurre) ;
 * restent la localisation et l'association.
 */
export function isNonLocating(exercise: Exercise): boolean {
  if (exercise.kind === 'work-order') return true
  return exercise.kind === 'grammar-gap' && exercise.work !== undefined
}

/** « 3/7 » → 7 ; `null` sans total. */
function fragmentTotal(fragment: string | undefined): number | null {
  const match = fragment ? /\/\s*(\d+)\s*$/.exec(fragment) : null
  return match ? Number(match[1]) : null
}

/** « 3/7 » → 3 ; `null` sans repère de fragment. */
function fragmentIndex(fragment: string | undefined): number | null {
  const match = fragment ? /^(\d+)\s*\//.exec(fragment) : null
  return match ? Number(match[1]) : null
}

/**
 * Le texte d'un fragment, tel que le cite sa carte-citation, trous remplis :
 * « « Il était ___ » » et « d'une forme ordinaire » → « Il était d'une forme
 * ordinaire ». Plusieurs trous se remplissent dans l'ordre des réponses
 * séparées par « ; ».
 */
function fragmentTextOf(point: GrammarPoint): string {
  const gaps = point.sentence.split(GAP).length - 1
  const answers = gaps > 1 ? point.answer.split(/\s*;\s*/) : [point.answer]
  let index = 0
  const filled = point.sentence.replaceAll(GAP, () => answers[index++] ?? '')
  return filled.trim().replace(/^«\s*/, '').replace(/\s*»$/, '')
}

function passageExercise(point: GrammarPoint, passage: PassageContext): PassageExercise {
  return { kind: 'passage', id: `passage:${point.id}`, point, passage }
}

/**
 * Niveau de leçon (étoiles déjà obtenues) à partir duquel on saisit
 * l'emplacement plutôt que de le choisir : la troisième fois qu'on la joue.
 */
const WORK_LOCATE_TYPED_LEVEL = 2
/** Emplacements proposés pour localiser une thèse, le juste compris. */
const WORK_LOCATE_OPTIONS = 4
/** Parmi combien de voisins les plus proches se tirent les leurres : assez pour varier d'une fois à l'autre. */
const WORK_LOCATE_NEIGHBOURS = 5

/**
 * Leçon d'unité-œuvre, pour une partie de premier niveau (un livre).
 *
 *   1. bloc par bloc, chaque thèse dans l'ordre du plan, à localiser dans
 *      l'œuvre plutôt que restituée au mot près (voir `workLocateFor`),
 *      suivie des cartes des liens qui aboutissent dans le bloc, puis d'une
 *      association entre ses chapitres et ce qu'ils affirment ;
 *   2. enfin, les étapes du raisonnement à remettre dans l'ordre.
 * Une unité-œuvre fait savoir *où* se trouve une idée, pas la citer au mot
 * près (c'est le travail de l'unité de texte, `content/textes.md`) : la
 * phrase à trou au clavier (`grammar-gap`) n'y sert donc que de repli, pour
 * une thèse sans emplacement propre à situer (la carte d'un lien) ou sans
 * voisin pour servir de leurre (voir `workLocateFor`). À partir de la
 * troisième fois qu'une leçon est rejouée, l'emplacement se saisit au
 * clavier au lieu de se choisir.
 *
 * Les thèses se jouent dans l'ordre du plan, jamais mélangées : c'est la
 * progression de l'œuvre qu'on apprend, et la révision espacée les
 * reprendra ensuite dans le désordre.
 */
export function buildWorkSession(
  lesson: GrammarLesson,
  work: Work,
  level: number,
  seed: number,
): Exercise[] {
  const root = lesson.work ? findNode(work, lesson.work) : null
  if (!root) return lesson.points.map((point) => workGapExercise(point, workContextOf(work, point.id)))
  const rng = createRng(seed)
  const exercises: Exercise[] = []

  // Un livre sans blocs se traite comme un seul bloc.
  const blocks = root.parts.length > 0 ? root.parts : [root]

  for (const block of blocks) {
    // Chaque partie du bloc, dans l'ordre du plan : ses thèses, puis les
    // cartes des liens qui y aboutissent, au moment même où le lien se fait.
    // À la découverte, le rappel d'un groupe de parties (`recaps`) précède
    // la première d'entre elles.
    for (const node of nodesOf(block)) {
      if (level <= 0) {
        for (const recap of work.recaps.filter((each) => each.at === node.id)) {
          exercises.push({
            kind: 'rule',
            id: `recap:${recap.at}`,
            title: recap.title,
            notes: recap.notes,
            topic: 'grammar',
            passage: { label: recap.label },
          })
        }
      }
      const cards = [...node.points, ...work.links.filter((link) => link.to === node.id).flatMap((link) => link.points)]
      for (const point of cards) {
        const context = workContextOf(work, point.id)
        const locate = workLocateFor(point, work, context, rng, level >= WORK_LOCATE_TYPED_LEVEL)
        exercises.push(locate ?? workGapExercise(point, context))
      }
    }

    exercises.push(...workMatchesFor(work, block))
  }

  const order = workOrder(work, root.id, rng)
  if (order) exercises.push(order)
  return exercises
}

/** Chapitres par manche d'association : au moins trois, pas plus que la grille n'en montre. */
const WORK_MATCH_MIN = 3
const WORK_MATCH_MAX = 6

/**
 * Les manches d'association d'un bloc : ses chapitres dans l'ordre du plan,
 * par manches d'au plus six ; un reste trop court rejoint la manche d'avant
 * plutôt que de former une manche à deux paires, qui se résoudrait seule.
 */
export function workMatchesFor(work: Work, block: WorkNode): WorkMatchExercise[] {
  const places = nodesOf(block).filter((node) => node.parts.length === 0 && node.points.length > 0)
  if (places.length < WORK_MATCH_MIN) return []
  const rounds = Math.ceil(places.length / WORK_MATCH_MAX)
  const size = Math.ceil(places.length / rounds)
  const result: WorkMatchExercise[] = []
  for (let start = 0; start < places.length; start += size) {
    const chunk = places.slice(start, start + size)
    result.push({
      kind: 'work-match',
      id: `work-match:${chunk.map((node) => node.id).join('+')}`,
      work,
      pairs: chunk.map((node) => ({ id: node.id, left: shortLabel(node.label), right: headlineOf(node) })),
    })
  }
  return result
}

/** Les thèses des chapitres `nodeIds` : ce que la révision espacée note pour une association. */
export function workMatchItems(exercise: WorkMatchExercise, nodeIds: readonly string[]): string[] {
  return nodeIds.flatMap((id) => findNode(exercise.work, id)?.points.map((point) => point.id) ?? [])
}

/** En deçà de trois étapes, il n'y a pas d'ordre à retrouver, seulement un choix. */
const WORK_ORDER_MIN = 3

/** La remise en ordre d'une partie, si son fil compte assez d'étapes. */
export function workOrder(work: Work, rootId: string, rng: Rng): WorkOrderExercise | null {
  const root = findNode(work, rootId)
  if (!root) return null
  const steps = threadOf(root).map((step) => step.map((node) => node.id))
  if (steps.length < WORK_ORDER_MIN) return null
  const order = steps.map((_, index) => index)
  let bank = shuffle(order, rng)
  // Un mélange qui rendrait l'ordre juste ne demanderait rien : on le décale d'un cran.
  if (bank.every((value, index) => value === index)) bank = [...bank.slice(1), bank[0]!]
  return { kind: 'work-order', id: `work-order:${rootId}`, work, rootId, steps, bank }
}

/** Les thèses des étapes `indexes` d'une remise en ordre : ce que la révision espacée note. */
export function workOrderItems(exercise: WorkOrderExercise, indexes: readonly number[]): string[] {
  return indexes.flatMap((index) =>
    (exercise.steps[index] ?? []).flatMap((id) => findNode(exercise.work, id)?.points.map((point) => point.id) ?? []),
  )
}

/**
 * Localiser une thèse, si elle a un emplacement propre (pas la carte d'un
 * lien) et, pour le choisir, au moins un voisin pour servir de leurre.
 */
export function workLocateFor(
  point: GrammarPoint,
  work: Work,
  context: WorkContext | undefined,
  rng: Rng,
  typed = false,
): WorkLocateExercise | null {
  if (!context?.nodeId) return null
  if (typed) return { kind: 'work-locate', id: `locate-typed:${point.id}`, point, answer: context, options: [], typed }
  const places = placesAround(work, context.nodeId)
  const at = places.findIndex((node) => node.id === context.nodeId)
  if (at === -1) return null
  const neighbours = places
    .map((node, index) => ({ node, distance: Math.abs(index - at) }))
    .filter(({ node }) => node.id !== context.nodeId && node.label !== context.label)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, WORK_LOCATE_NEIGHBOURS)
    .map(({ node }) => node)
  if (neighbours.length === 0) return null
  const picked = new Set([context.nodeId, ...sample(neighbours, WORK_LOCATE_OPTIONS - 1, rng).map((node) => node.id)])
  return {
    kind: 'work-locate',
    id: `locate:${point.id}`,
    point,
    answer: context,
    options: places.filter((node) => picked.has(node.id)).map((node) => node.label),
    typed,
  }
}

/**
 * Carte d'une thèse d'unité-œuvre : au clavier d'emblée, comme tout le contenu
 * philosophique (aucune banque, voir content/philosophie.md), l'emplacement
 * de la thèse en tête de carte.
 */
function workGapExercise(point: GrammarPoint, work: WorkContext | undefined): GrammarGapExercise {
  return { kind: 'grammar-gap', id: `gap:${point.id}`, point, cue: 'sentence', bank: null, work }
}

/** Séparateur des réponses d'une carte à plusieurs trous, dans l'ordre des trous. */
export const GAP_ANSWER_SEPARATOR = ';'

/**
 * Découpe une phrase à trous et répartit la réponse entre ses trous.
 *
 * Une carte de texte peut porter plusieurs `___`, sa réponse les remplissant
 * dans l'ordre, séparées par « ; » (« l'accommodement ; moralement »). Si le
 * compte ne tombe pas juste, la réponse entière va au premier trou plutôt que
 * d'en laisser un vide : mieux vaut une carte mal découpée qu'une réponse
 * perdue.
 */
export function splitGaps(sentence: string, answer: string): { parts: string[]; fills: string[] } {
  const parts = sentence.split(GAP)
  const gaps = parts.length - 1
  const pieces = answer.split(GAP_ANSWER_SEPARATOR).map((piece) => piece.trim())
  const fills =
    gaps > 1 && pieces.length === gaps ? pieces : Array.from({ length: gaps }, (_, i) => (i === 0 ? answer : ''))
  return { parts, fills }
}

/**
 * Répartit entre les trous ce qui est en cours de frappe : chaque « ; » passe
 * au trou suivant, sans attendre que toutes les réponses soient là
 * (contrairement à `splitGaps`, fait pour une réponse complète). Ce qui
 * déborde du dernier trou y reste.
 */
export function typedGaps(typed: string, gaps: number): string[] {
  const pieces = typed.split(GAP_ANSWER_SEPARATOR)
  return Array.from({ length: gaps }, (_, i) =>
    (i === gaps - 1 ? pieces.slice(i).join(GAP_ANSWER_SEPARATOR) : (pieces[i] ?? '')).trim(),
  )
}

/** Nombre de formes proposées (la bonne comprise) dans un QCM de conjugaison. */
const CONJUGATION_CHOICE_SIZE = 3

/**
 * QCM de conjugaison. Les leurres viennent d'abord des autres personnes du
 * même verbe : c'est là que se joue la confusion réelle (« have been working »
 * contre « has been working »). Les autres verbes du bassin complètent quand
 * le paradigme est trop court.
 */
function conjugationChoiceFor(
  verb: ConjugationVerb,
  form: ConjugationForm,
  cue: ConjugationCue,
  pool: readonly ConjugationVerb[],
  rng: Rng,
): ConjugationChoiceExercise | null {
  const siblings = verb.forms.filter((other) => other.id !== form.id).map((other) => other.answer)
  const strangers = shuffle(
    pool.filter((other) => other !== verb),
    rng,
  ).flatMap((other) => other.forms.map((otherForm) => otherForm.answer))

  const distractors: string[] = []
  for (const candidate of [...shuffle(siblings, rng), ...strangers]) {
    if (distractors.length >= CONJUGATION_CHOICE_SIZE - 1) break
    if (matchesAnswer(form.answer, form.alt, candidate)) continue
    if (distractors.some((seen) => normalizeForm(seen) === normalizeForm(candidate))) continue
    distractors.push(candidate)
  }
  if (distractors.length === 0) return null

  return {
    kind: 'conjugation-choice',
    id: `cchoice:${cue}:${form.id}`,
    verb,
    form,
    cue,
    options: shuffle([form.answer, ...distractors], rng),
  }
}

interface ConjugationVariant {
  stage: 'choice' | 'typed'
  cue: ConjugationCue
}

/**
 * L'échelle d'exigence d'une forme conjuguée. La piste n'avait qu'un seul
 * exercice ciblé — écrire la forme — donné une fois par forme et à l'identique
 * à chaque passage ; il manquait l'échelon de reconnaissance en dessous, et
 * au-dessus le rappel qui part du français, celui dont on a réellement besoin
 * pour parler.
 */
function conjugationLadder(level: number, canSpeak: boolean): Ladder<ConjugationVariant> {
  const base: Ladder<ConjugationVariant> =
    level <= 0
      ? [
          [{ stage: 'choice', cue: 'verb' }],
          [
            { stage: 'typed', cue: 'verb' },
            { stage: 'choice', cue: 'translation' },
          ],
          [{ stage: 'typed', cue: 'translation' }],
        ]
      : level === 1
        ? [
            [{ stage: 'choice', cue: 'translation' }],
            [{ stage: 'typed', cue: 'verb' }],
            [{ stage: 'typed', cue: 'translation' }],
          ]
        : [
            [{ stage: 'typed', cue: 'verb' }],
            [{ stage: 'typed', cue: 'translation' }],
            [{ stage: 'choice', cue: 'translation' }],
          ]
  // Un échelon sur trois n'offre que l'écrit à la reconnaissance : sans
  // cette variante, la piste de conjugaison resterait la seule à n'avoir
  // jamais fait travailler l'oreille, quand le vocabulaire, lui, l'a côté
  // QCM, thème et association. Ajoutée comme une alternative de plus au
  // même échelon plutôt qu'un échelon à part : elle ne durcit rien, elle
  // varie seulement le canal de l'énoncé.
  if (!canSpeak) return base
  return base.map((rung) => (rung.some((variant) => variant.stage === 'choice') ? [...rung, { stage: 'choice', cue: 'audio' }] : rung))
}

function conjugationExercise(
  verb: ConjugationVerb,
  form: ConjugationForm,
  variant: ConjugationVariant,
  pool: readonly ConjugationVerb[],
  rng: Rng,
): Exercise | null {
  // Partir du français suppose que l'auteur l'ait écrit ; sans traduction,
  // l'énoncé n'aurait pas de verbe à montrer et retomberait sur l'anglais.
  // `climb` écarte alors l'échelon, qui ferait doublon. Ne concerne que
  // `translation` : `audio` ne dépend en rien de la traduction française.
  const cue = variant.cue === 'translation' && !verb.translation ? 'verb' : variant.cue
  if (variant.stage === 'choice') return conjugationChoiceFor(verb, form, cue, pool, rng)
  return { kind: 'conjugation', id: `conj:${cue}:${form.id}`, verb, form, cue }
}

/** Verbes par bloc, et échelons servis à chaque forme par bloc. */
const CONJUGATION_BLOCK_SIZE = 2
const CONJUGATION_PER_FORM_PER_BLOCK = 2

function conjugationMatchOf(verbs: readonly ConjugationVerb[]): ConjugationMatchExercise {
  return {
    kind: 'conjugation-match',
    id: `cmatch:${verbs.map((verb) => verb.verb).join('+')}:${verbs[0]!.tense}`,
    verbs: [...verbs],
  }
}

/**
 * Conjugaison : on relie d'abord les personnes aux formes — le tableau entier
 * d'un coup —, puis on reconnaît chaque forme, puis on la produit. Par blocs de
 * deux verbes, les blocs suivants reprenant les formes déjà vues pour les faire
 * monter d'un échelon.
 */
function buildConjugationSession(
  lessonId: string,
  verbs: readonly ConjugationVerb[],
  notes: string | undefined,
  title: string,
  level: number,
  seed: number,
  canSpeak: boolean,
): Exercise[] {
  const rng = createRng(seed)
  const ladder = conjugationLadder(level, canSpeak)
  const blocks = blocksOf(shuffle(verbs, rng), CONJUGATION_BLOCK_SIZE)

  const exercises: Exercise[] =
    level <= 0 && notes ? [{ kind: 'rule', id: `rule:${lessonId}`, title, notes, topic: 'conjugation' }] : []

  const served: Served = new Map()
  const pool: ConjugationVerb[] = []

  for (const block of blocks) {
    pool.push(...block)

    // À la découverte, l'association présente le tableau de chaque verbe neuf
    // isolément — mélanger déroulerait la présentation avant qu'elle soit
    // faite. Au passage suivant, une seule manche qui mélange tout le bloc :
    // plus qu'un rappel de tableau, elle demande de reconnaître à quel verbe
    // appartient telle forme, une confusion que le tableau isolé ne teste
    // pas. Ensuite on va droit à la pratique.
    const pairable = block.filter((verb) => verb.forms.length >= 2)
    // Un nombre impair de verbes laisse le dernier bloc à un seul verbe : sans
    // partenaire dans son propre bloc, il resterait condamné à une manche
    // solitaire pour toute la leçon. On va lui en chercher un dans les blocs
    // déjà vus plutôt que de le priver du mélange.
    const crossVerbPool =
      level === 1 && pairable.length === 1
        ? [...pairable, ...sample(pool.filter((verb) => verb !== pairable[0]), 1, rng)]
        : pairable
    const rounds: ConjugationVerb[][] =
      level <= 0
        ? shuffle(pairable, rng).map((verb) => [verb])
        : level === 1 && crossVerbPool.length > 0
          ? [crossVerbPool]
          : []
    const blockExercises: Exercise[] = rounds.map(conjugationMatchOf)

    const budget =
      block.reduce((total, verb) => total + verb.forms.length, 0) * CONJUGATION_PER_FORM_PER_BLOCK
    blockExercises.push(
      ...serveLeastFirst(
        pool.flatMap((verb) => verb.forms.map((form) => ({ verb, form }))),
        (entry) => entry.form.id,
        served,
        budget,
        (entry) =>
          climb(entry.form.id, ladder, served, rng, (variant) =>
            conjugationExercise(entry.verb, entry.form, variant, pool, rng),
          ),
        rng,
      ),
    )

    for (const verb of block) {
      for (const form of verb.forms) {
        if (servedCount(served, form.id) > 0) continue
        const fallback = climb(form.id, ladder, served, rng, (variant) =>
          conjugationExercise(verb, form, variant, pool, rng),
        )
        if (fallback) blockExercises.push(fallback)
      }
    }

    exercises.push(...avoidAdjacentRepeats(blockExercises))
  }
  return exercises
}

/**
 * Intervalle à partir duquel on retire les aides : plus de banque de mots
 * sous la phrase à trou, la réponse se saisit. Trois jours, soit la première
 * révision réussie après la graduation.
 */
const UNAIDED_INTERVAL = 3

/**
 * Intervalle à partir duquel on demande le mot en production libre — voir la
 * traduction française et écrire le mot anglais, sans contexte.
 *
 * Sept jours, soit deux révisions réussies après la graduation. C'est le
 * rappel le plus coûteux qui soit : tant que la carte n'a pas tenu quelques
 * jours, le mot n'est simplement pas encore récupérable, et le demander ne
 * teste rien — ça ne fait qu'enseigner l'échec. La reconnaissance, puis la
 * traduction vers le français, préparent ce rappel-là au lieu de le brusquer.
 */
const PRODUCTION_INTERVAL = 7

/**
 * Échelon de rappel qu'une carte est en état de soutenir.
 *
 *   `recognize`  : la carte est encore en apprentissage, elle n'a pas passé
 *                  une nuit — on la reconnaît, on ne la produit pas ;
 *   `comprehend` : elle a gradué, on la rappelle dans le sens facile
 *                  (anglais → français : la réponse est dans sa langue) ;
 *   `produce`    : elle a tenu plusieurs jours, elle peut se produire de
 *                  mémoire dans la langue apprise.
 *
 * Une rechute réduit l'intervalle sans revenir à l'apprentissage (voir
 * `review`, srs.ts) : un mot oublié redescend donc de lui-même vers le rappel
 * aidé, sauf s'il tenait depuis assez longtemps pour rester au-dessus de
 * `PRODUCTION_INTERVAL` malgré la réduction — un seul oubli ne suffit alors
 * pas à faire retomber une carte mûre jusqu'à la reconnaissance.
 */
type RecallStage = 'recognize' | 'comprehend' | 'produce'

function recallStage(card: CardState): RecallStage {
  if (card.step !== null) return 'recognize'
  if (card.interval < PRODUCTION_INTERVAL) return 'comprehend'
  return 'produce'
}

/**
 * Fait tourner une liste de `by` crans.
 *
 * C'est ce qui remplace le tirage au sort dans le choix de la forme d'un
 * exercice. Un tirage indépendant retombe sur la même forme une fois sur
 * deux quand il n'y en a que deux, et les tirages successifs d'une carte
 * revue chaque jour n'ont aucune mémoire l'un de l'autre : mesuré sur une
 * carte mûre toujours réussie, le même exercice revenait treize fois de
 * suite. Une rotation, elle, ne peut pas répéter tant que la liste offre
 * plus d'une forme.
 */
function rotate<T>(items: readonly T[], by: number): T[] {
  if (items.length === 0) return []
  const at = ((Math.trunc(by) % items.length) + items.length) % items.length
  return [...items.slice(at), ...items.slice(0, at)]
}

/**
 * Combien de fois une carte a déjà été répondue.
 *
 * Aucun champ ne le compte à lui seul : `reps` ne démarre qu'à la graduation
 * (les paliers d'apprentissage, à une puis dix minutes, ne l'incrémentent
 * pas), et `step` retombe à zéro à chaque rechute. Les trois additionnés
 * avancent, eux, à chaque réponse — c'est tout ce qu'on demande à un compteur
 * de rotation. Les deux seules collisions possibles, la graduation et la
 * rechute, changent aussi d'échelon : la forme servie change donc de toute
 * façon.
 */
function answersTo(card: CardState): number {
  return card.reps + card.lapses + (card.step ?? 0)
}

/**
 * Le rang d'une carte dans sa propre rotation.
 *
 * `drill` décale d'un cran, pour que la révision et l'entraînement d'une même
 * journée — deux étapes qui se suivent sur le parcours — ne servent pas le
 * même exercice sur le même mot à quelques minutes d'intervalle.
 */
function turnOf(card: CardState, drill: boolean): number {
  return answersTo(card) + (drill ? 1 : 0)
}

/**
 * Une façon de faire travailler un mot. Les échelons n'en offrent pas les
 * mêmes : voir `vocabFormsFor`.
 */
type VocabForm =
  | { kind: 'cloze' }
  | { kind: 'type'; direction: Direction; cue: TypeCue }
  | { kind: 'choice'; cue: ChoiceCue }

/**
 * Les formes qu'un échelon autorise, dans l'ordre où elles se succèdent.
 *
 * La production ne redescend jamais vers la reconnaissance : un mot mûr
 * alterne entre saisie libre et phrase à trou, il ne revient pas au QCM. La
 * variété se prend donc là où elle est légitime — à la reconnaissance, où les
 * trois énoncés du QCM sont autant d'exercices réellement différents.
 *
 * Un mot sans phrase d'exemple perd la forme `cloze` en chemin (`clozeFor`
 * rend `null`) et se rabat sur la suivante ; il n'a alors qu'une forme à son
 * échelon mûr, et rien ici ne peut y remédier — c'est au contenu de fournir
 * une phrase.
 */
function vocabFormsFor(stage: RecallStage, canSpeak: boolean): VocabForm[] {
  if (stage === 'produce') {
    // La dictée ne s'ajoute qu'en production vers la langue apprise, pour la
    // même raison qu'au premier passage — voir `TypeCue`.
    return [
      { kind: 'type', direction: 'to-learning' as const, cue: 'text' as const },
      { kind: 'cloze' },
      ...(canSpeak ? [{ kind: 'type' as const, direction: 'to-learning' as const, cue: 'audio' as const }] : []),
    ]
  }
  if (stage === 'comprehend') return [{ kind: 'type', direction: 'to-known', cue: 'text' }, { kind: 'cloze' }]
  return [{ kind: 'cloze' }, ...cuesFor(canSpeak).map((cue) => ({ kind: 'choice' as const, cue }))]
}

/** Construit la forme demandée, ou `null` si le mot ne peut pas la soutenir. */
function vocabFormExercise(
  form: VocabForm,
  vocab: Vocab,
  /** Bassin des leurres et des banques de mots ; `null` retire l'aide. */
  pool: readonly Vocab[] | null,
  rng: Rng,
): Exercise | null {
  if (form.kind === 'cloze') return clozeFor(vocab, pool, rng)
  if (form.kind === 'type')
    return { kind: 'type', id: `type:${form.cue}:${vocab.id}`, vocab, direction: form.direction, cue: form.cue }
  return pool ? choiceFor(vocab, form.cue, pool, rng) : null
}

/**
 * Session mélangée à partir de cartes existantes.
 *
 * `unaided` distingue les deux usages : la révision laisse les aides
 * (banque de mots, auto-évaluation), l'entraînement les retire et fait
 * réellement saisir la réponse — c'est ce qu'on vient y chercher.
 *
 * Ce qu'il ne fait pas, c'est décider du sens de traduction : celui-ci suit
 * la maturité de chaque carte et rien d'autre. Forcer la production libre
 * parce que l'étape s'appelle « approfondissement » revenait à réclamer des
 * mots vus quelques minutes plus tôt.
 *
 * Dans chaque échelon, plusieurs énoncés restent possibles plutôt qu'un seul :
 * sans quoi une carte revue chaque jour poserait indéfiniment la même
 * question, quand la leçon d'origine en offrait déjà plusieurs.
 */
function buildMixedSession(
  entries: readonly { card: CardState; item: PracticeItem }[],
  seed: number,
  drill: boolean,
  canSpeak: boolean,
): Exercise[] {
  if (entries.length === 0) return []
  const rng = createRng(seed)

  // Les distracteurs des banques de mots viennent des autres mots de la session.
  const vocabPool = entries
    .map((entry) => (entry.item.kind === 'vocab' ? entry.item.vocab : null))
    .filter((vocab): vocab is Vocab => vocab !== null)

  const exercises = entries.map(({ card, item }): Exercise => {
    const unaided = drill || card.interval >= UNAIDED_INTERVAL
    const turn = turnOf(card, drill)

    // Une carte de texte revient telle qu'on l'a apprise, avec l'en-tête de
    // son paragraphe : seule, en révision, c'est lui qui dit de quel texte
    // elle vient.
    if (item.kind === 'grammar' && item.passage) return passageExercise(item.point, item.passage)
    // Une thèse d'unité-œuvre revient localisée, jamais restituée au mot
    // près : seule, en révision, c'est son emplacement qui dit de quel
    // chapitre il s'agit (voir `buildWorkSession`, même principe).
    if (item.kind === 'grammar' && item.work) {
      // Une carte qui tient (ou l'approfondissement) saisit l'emplacement au lieu de le choisir.
      const locate = item.workTree ? workLocateFor(item.point, item.workTree, item.work, rng, unaided) : null
      return locate ?? workGapExercise(item.point, item.work)
    }

    if (item.kind === 'table') return tableReviewFor(item.id, item.heading, item.table, rng, unaided, turn, item.exercises)
    if (item.kind === 'diagram') return diagramReviewFor(item.heading, item.diagram, item.point, unaided, turn)

    if (item.kind === 'grammar') {
      // Reconnaître avant de produire : tant que la carte est jeune, la
      // phrase entière (QCM) et la phrase à trou en banque se relaient d'une
      // révision à l'autre plutôt que de retomber sur le même gabarit — la
      // carte mûre, elle, reste sur la production, sans repli vers le plus
      // facile.
      if (!unaided && turn % 2 === 1) {
        // Même rotation que la conjugaison juste en dessous, mais bien plus
        // rarement à l'audio (voir `GRAMMAR_CHOICE_CUES`) : ici l'audio donne
        // à entendre la phrase déjà juste, pas l'énoncé — un entraînement de
        // l'oreille annexe à la règle, pas son test.
        const choiceCues = canSpeak ? GRAMMAR_CHOICE_CUES : (['translation'] as const)
        const choice = grammarChoiceFor(item.point, rotate(choiceCues, turn)[0], rng)
        if (choice) return choice
      }
      return {
        kind: 'grammar-gap',
        id: `gap:${item.id}`,
        point: item.point,
        // La traduction française reste tant que la carte est jeune : c'est
        // l'aide qu'on retire en dernier, quand la forme est déjà su.
        cue: unaided ? 'sentence' : 'translation',
        bank: !unaided && item.point.options.length > 1 ? shuffle(item.point.options, rng) : null,
      }
    }

    if (item.kind === 'conjugation') {
      // L'infinitif français ne peut ouvrir l'énoncé que si l'auteur l'a
      // écrit ; sans lui la rotation n'a qu'un énoncé et ne tourne pas.
      const cues: ConjugationCue[] = item.verb.translation ? ['verb', 'translation'] : ['verb']
      const fromFrench = rotate(cues, turn)[0] === 'translation'
      // Une carte encore en apprentissage se reconnaît, elle ne se produit
      // pas : réclamer une forme rencontrée le jour même n'enseigne que
      // l'échec. C'est ce que le vocabulaire fait déjà avec sa flashcard.
      if (!unaided && recallStage(card) === 'recognize') {
        // La reconnaissance a une troisième entrée que la production n'a
        // pas : le son, jamais un remplaçant de `translation` — voir
        // `ConjugationCue`. `cues` (au-dessus) reste sans lui : c'est aussi
        // la rotation de la forme produite plus bas, où il n'a pas de sens.
        const choiceCues = canSpeak ? [...cues, ('audio' as const)] : cues
        const choice = conjugationChoiceFor(item.verb, item.form, rotate(choiceCues, turn)[0], [item.verb], rng)
        if (choice) return choice
      }
      // Sur une carte mûre, partir du français de temps en temps : c'est le
      // rappel réellement utile pour parler, personne ne partant en
      // conversation d'un infinitif anglais déjà trouvé.
      return {
        kind: 'conjugation',
        id: `conj:${item.id}`,
        verb: item.verb,
        form: item.form,
        cue: fromFrench ? 'translation' : 'verb',
      }
    }

    const vocab = item.vocab
    const stage = recallStage(card)

    // La phrase à trou porte le mot dans la langue apprise : elle reste un
    // rappel, mais le contexte le tire, là où la page blanche ne tire rien.
    // Sa banque de mots disparaît dès que la carte tient — et toujours à la
    // production, où c'est justement l'aide qu'on vient retirer. À la
    // reconnaissance elle reste même à l'entraînement : la retirer
    // reviendrait à réclamer de mémoire un mot vu quelques minutes plus tôt.
    const aided = stage === 'recognize' || !unaided
    const pool = stage === 'produce' || !aided ? null : vocabPool

    // Chaque révision avance d'un cran dans les formes de l'échelon : le mot
    // ne peut pas recevoir deux fois de suite le même exercice tant que son
    // échelon en offre plus d'un. Le QCM ne se construit qu'avec un bassin —
    // il n'apparaît donc qu'à la reconnaissance, jamais en repli sur une
    // carte mûre, qui ne doit pas redescendre vers le plus facile.
    for (const form of rotate(vocabFormsFor(stage, canSpeak), turn)) {
      const exercise = vocabFormExercise(form, vocab, form.kind === 'choice' ? vocabPool : pool, rng)
      if (exercise) return exercise
    }

    // Ni QCM (bassin trop pauvre pour un leurre distinct) ni phrase à trou
    // (pas d'exemple) : aucun test n'est constructible, l'auto-évaluation
    // reste alors le seul moyen de faire avancer la carte.
    return { kind: 'flashcard', id: `flash:${vocab.id}`, vocab, direction: 'to-known' }
  })

  const count = vocabPool.length >= MATCH_SIZE ? 1 : 0
  const rounds = matchRounds(vocabPool, count, rng, rampEndingAtMax(count), canSpeak)
  // Les éléments jamais testés (voir `untestedEntries`) ouvrent la séance :
  // quittée en route, elle les aura au moins interrogés.
  const untested = new Set(exercises.filter((_, index) => entries[index]!.card.lastReviewed === null))
  const ordered = shuffle(exercises, rng).sort((a, b) => Number(untested.has(b)) - Number(untested.has(a)))
  return [...ordered, ...rounds]
}

/**
 * Ce qui a bougé dans un lot de cartes depuis la dernière fois qu'on en a
 * construit une session.
 *
 * Sans cette empreinte, la graine par défaut ne tenait qu'au nombre de cartes
 * et à la première d'entre elles — deux choses qui se répètent d'un jour à
 * l'autre, les cartes échues ensemble revenant ensemble. Deux révisions du
 * même lot rendaient la même session, question pour question et dans le même
 * ordre.
 *
 * Le compte des réponses ne suffit pas seul : `srs.review` laisse
 * volontairement une carte revue le jour même là où elle est, si bien que
 * rejouer une leçon deux fois de suite ne le faisait pas bouger.
 * `lastReviewed`, lui, est réécrit à chaque réponse, massée ou non.
 *
 * Reste pur : aucune horloge lue ici, seulement l'état des cartes. La même
 * entrée rend toujours la même session — c'est ce qui permet de reprendre
 * une session interrompue là où on l'a laissée, et de la tester.
 */
function fingerprintOf(cards: readonly CardState[]): string {
  let answers = 0
  let last = 0
  for (const card of cards) {
    answers += answersTo(card)
    last = Math.max(last, card.lastReviewed ?? 0)
  }
  return `${answers}:${last}`
}

function progressOf(entries: readonly { card: CardState }[]): string {
  return fingerprintOf(entries.map((entry) => entry.card))
}

/**
 * La même empreinte, pour une leçon qu'on rejoue.
 *
 * Une leçon rouverte repartait de `seedFrom(id, level, 0)` : le compteur de
 * tentatives ne bouge qu'avec « Recommencer », si bien que revenir sur une
 * leçon redonnait exactement la même session. Ce que l'apprenant a répondu
 * entre-temps, lui, a bougé.
 */
export function lessonProgress(lesson: Lesson, cards: Record<string, CardState>): string {
  return fingerprintOf(itemsOfLesson(lesson).flatMap((item) => cards[item.id] ?? []))
}

/**
 * Session de révision : construite à partir des cartes échues, avec leurs
 * aides. Chaque carte est interrogée à l'échelon qu'elle a atteint — on
 * reconnaît, puis on traduit vers le français, puis on produit en anglais.
 */
export function buildReviewSession(
  entries: readonly { card: CardState; item: PracticeItem }[],
  seed?: number,
  canSpeak = false,
): Exercise[] {
  if (entries.length === 0) return []
  return buildMixedSession(
    entries,
    seed ?? seedFrom('review', entries.length, entries[0]!.item.id, progressOf(entries)),
    false,
    canSpeak,
  )
}

/**
 * Session d'entraînement : les éléments déjà rencontrés d'une unité, mélangés,
 * sans attendre les échéances et sans les aides — banque de mots retirée,
 * réponse réellement saisie plutôt qu'auto-évaluée.
 *
 * Ce n'est pas une révision anticipée : c'est l'alternative au fait de rejouer
 * une leçon à l'identique. Mélanger les éléments de toute l'unité ancre mieux
 * que de reprendre un bloc déjà vu dans le même ordre.
 *
 * L'exigence porte sur les aides, jamais sur le sens de traduction : celui-ci
 * suit la maturité de chaque carte, faute de quoi l'étape réclamerait en
 * production libre des mots vus le jour même.
 */
export function buildPracticeSession(
  entries: readonly { card: CardState; item: PracticeItem }[],
  seed?: number,
  canSpeak = false,
): Exercise[] {
  if (entries.length === 0) return []
  return buildMixedSession(
    entries,
    seed ?? seedFrom('practice', entries.length, entries[0]!.item.id, progressOf(entries)),
    true,
    canSpeak,
  )
}

/**
 * Session de rattrapage d'une unité : les cartes remises à plus tard (voir
 * `CATCHUP_ID`), reprises comme à leur découverte.
 *
 * Une carte reportée n'a souvent jamais été apprise : la reprendre en
 * révision, à l'échelon d'une carte déjà sue, la réclamerait de mémoire sans
 * l'avoir jamais montrée. Chaque leçon concernée est donc rejouée à son
 * premier niveau, puis réduite à ses cartes reportées et aux rappels qui les
 * précèdent : le rappel de tête (paragraphe, rappel de cours) dès qu'une de
 * ses cartes revient, une section de fragment seulement si une carte la suit.
 * Les cartes qui n'y trouveraient aucun exercice (une association à
 * plusieurs paires, par exemple) passent par une session de révision, pour
 * ne jamais disparaître du rattrapage.
 */
export function buildCatchupSession(unit: Unit, deferredIds: readonly string[], seed: number): Exercise[] {
  const wanted = new Set(deferredIds)
  const covered = new Set<string>()
  const session: Exercise[] = []

  unit.lessons.forEach((lesson, rank) => {
    if (!itemsOfLesson(lesson, unit).some((item) => wanted.has(item.id))) return
    const full = buildLessonSession(lesson, 0, seedFrom(seed, lesson.id), false, rank, undefined, unit.work)
    const keeps = (exercise: Exercise) => {
      const ids = itemIdsOf(exercise)
      return ids.length > 0 && ids.every((id) => wanted.has(id))
    }
    full.forEach((exercise, index) => {
      if (exercise.kind !== 'rule') {
        if (!keeps(exercise)) return
        session.push(exercise)
        for (const id of itemIdsOf(exercise)) covered.add(id)
        return
      }
      // Jusqu'où porte ce rappel : le suivant de même rang (une section de
      // fragment s'arrête au prochain rappel, quel qu'il soit).
      const head = exercise.fragment === undefined
      let end = index + 1
      while (end < full.length) {
        const next = full[end]!
        if (next.kind === 'rule' && (!head || next.fragment === undefined)) break
        end += 1
      }
      if (full.slice(index + 1, end).some((next) => next.kind !== 'rule' && keeps(next))) session.push(exercise)
    })
  })

  const now = Date.now()
  const rest = deferredIds.filter((id) => !covered.has(id))
  if (rest.length === 0) return session
  const items = new Map(itemsOfUnit(unit).map((item) => [item.id, item]))
  const entries = rest.flatMap((id) => {
    const item = items.get(id)
    return item ? [{ card: createCard(id, now), item }] : []
  })
  return [...session, ...buildReviewSession(entries, seedFrom(seed, 'rest'))]
}

/** Découpe une phrase de grammaire autour de son marqueur `___`. */
export function splitGap(sentence: string): { before: string; after: string } {
  const at = sentence.indexOf(GAP)
  if (at === -1) return { before: sentence, after: '' }
  return { before: sentence.slice(0, at), after: sentence.slice(at + GAP.length) }
}

/**
 * Vérifie une réponse de grammaire ou de conjugaison.
 *
 * Comparaison stricte sur l'article et le « to » : les variantes réellement
 * acceptables se déclarent dans `alt`, elles ne se devinent pas.
 */
export function matchesAnswer(expected: string, alt: readonly string[], value: string): boolean {
  const given = normalizeForm(value)
  return given.length > 0 && [expected, ...alt].some((candidate) => acceptedForms(candidate).includes(given))
}

/**
 * Ce qui est entre parenthèses dans une réponse attendue est facultatif :
 * « Lois d'Athènes (οἱ Νόμοι) » s'accepte avec ou sans la précision. Les deux
 * formes sont donc admises, comparées une fois normalisées.
 */
function acceptedForms(candidate: string): string[] {
  const full = normalizeForm(candidate)
  const bare = normalizeForm(candidate.replace(/\s*\([^)]*\)/g, ''))
  return bare && bare !== full ? [full, bare] : [full]
}

/** Nombre d'éléments distincts qu'une leçon fera travailler. */
export function itemCountOf(lesson: Lesson): number {
  return itemsOfLesson(lesson).length
}

/**
 * Une manche d'association : elle porte plusieurs éléments à la fois, et sert
 * de présentation au bloc qu'elle ouvre.
 */
function isRound(exercise: Exercise): boolean {
  return exercise.kind === 'match' || exercise.kind === 'conjugation-match'
}

/**
 * Réordonne localement pour qu'un exercice n'enchaîne pas, autant que
 * possible, sur le même élément que le précédent. Une manche d'association
 * fait exception des deux côtés : elle porte plusieurs éléments à la fois,
 * alors la corriger déplacerait un exercice d'un autre type pour rien — et
 * ça romprait justement l'ordre présentation → reconnaissance → production
 * que les blocs veulent imposer.
 */
function avoidAdjacentRepeats(exercises: readonly Exercise[]): Exercise[] {
  const result = exercises.slice()
  for (let i = 1; i < result.length; i++) {
    if (isRound(result[i - 1]) || isRound(result[i])) continue
    if (!sharesVocab(result[i - 1], result[i])) continue
    const swap = result.findIndex(
      (candidate, index) =>
        index > i &&
        !isRound(candidate) &&
        !sharesVocab(result[i - 1], candidate) &&
        (index + 1 >= result.length || !sharesVocab(result[i], result[index + 1])),
    )
    if (swap !== -1) [result[i], result[swap]] = [result[swap], result[i]]
  }
  return result
}

function sharesVocab(a: Exercise, b: Exercise): boolean {
  const idsA = new Set(itemIdsOf(a))
  return itemIdsOf(b).some((id) => idsA.has(id))
}

/** Casse, accents, ponctuation : ce qu'on ignore dans tous les cas. */
function normalizeCore(value: string): string {
  return value
    .trim()
    .toLowerCase()
    // « 8³ », « 8^3 » et « 83 » sont la même réponse : l'exposant se tape rarement.
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (digits) => [...digits].map((digit) => SUPERSCRIPTS.indexOf(digit)).join(''))
    .replace(/(\d)\^(\d)/g, '$1$2')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,!?;:"“”„«»()]/g, '')
    .replace(/[’‘]/g, "'")
}

function collapse(value: string): string {
  return value
    .replace(/'/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Forme exacte attendue — grammaire, conjugaison, phrase à trou.
 *
 * Ici l'article et le « to » de l'infinitif ne sont pas du bruit : ils sont
 * souvent l'objet même de l'exercice. Les ignorer reviendrait à accepter
 * « a little » là où la leçon enseigne « little », ou « postpone » là où elle
 * enseigne « to postpone » — soit exactement la distinction qu'on évalue.
 */
export function normalizeForm(value: string): string {
  return collapse(foldGreek(normalizeCore(value)))
}

/**
 * Lettres grecques d'une réponse (le `Θ` de « Θ10 »), ramenées à une forme
 * qui se tape sur n'importe quel clavier : on peut répondre « Θ10 », « theta
 * 10 » ou « thêta10 ». Les lettres qui ressemblent à une lettre latine (Ε, Ζ,
 * Α…) deviennent cette lettre, parce que le contenu écrit « E4 » avec un E
 * latin, et que le E grec tapé ou collé doit être reconnu aussi.
 *
 * Appliqué des deux côtés de la comparaison : seule l'équivalence compte, la
 * forme repliée n'est jamais affichée.
 */
const GREEK_FOLD: Record<string, string> = {
  α: 'a', β: 'b', γ: 'gamma', δ: 'delta', ε: 'e', ζ: 'z', η: 'h', θ: 'theta', ι: 'i', κ: 'k',
  λ: 'lambda', μ: 'm', ν: 'n', ξ: 'xi', ο: 'o', π: 'pi', ρ: 'p', σ: 'sigma', ς: 'sigma', τ: 't',
  υ: 'y', φ: 'phi', χ: 'x', ψ: 'psi', ω: 'omega',
}
/** Noms de lettres ressemblant à une lettre latine, repliés sur elle (« epsilon 4 » = « E4 »). */
const LOOKALIKE_NAMES: Record<string, string> = {
  alpha: 'a', beta: 'b', epsilon: 'e', zeta: 'z', eta: 'h', iota: 'i', kappa: 'k', mu: 'm', nu: 'n',
  omicron: 'o', rho: 'p', tau: 't', upsilon: 'y', chi: 'x',
}

function foldGreek(value: string): string {
  const letters = value.replace(/[Ͱ-Ͽ]/g, (letter) => GREEK_FOLD[letter] ?? letter)
  // Seulement une réponse qui touche au grec ou à un chiffre : un mot français
  // ne doit pas se replier parce qu'il s'écrit comme un nom de lettre.
  if (letters === value && !/\d/.test(value)) return value
  return letters
    .replace(/\b(alpha|beta|epsilon|zeta|eta|iota|kappa|mu|nu|omicron|rho|tau|upsilon|chi)\s*(?=\d)/g, (_, name: string) => LOOKALIKE_NAMES[name]!)
    .replace(/\b(gamma|delta|theta|lambda|xi|pi|sigma|phi|psi|omega)\s+(?=\d)/g, '$1')
}


/**
 * Réponse de vocabulaire saisie au clavier.
 * On ignore en plus les articles courants et le « to » de l'infinitif :
 * l'exercice porte sur le mot, pas sur son déterminant.
 */
export function normalizeAnswer(value: string): string {
  return collapse(normalizeCore(value).replace(/^(le |la |les |l'|un |une |des |to |the |a |an )/, ''))
}

export function isAnswerCorrect(vocab: Vocab, direction: Direction, value: string): boolean {
  const expected =
    direction === 'to-known' ? [vocab.translation, ...vocab.alt] : [vocab.term]
  const given = normalizeAnswer(value)
  return given.length > 0 && expected.some((candidate) => normalizeAnswer(candidate) === given)
}
