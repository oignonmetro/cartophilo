import { z } from 'zod'
import type { NoteTableBlock } from './notes.ts'

/**
 * Format d'écriture des cours (fichiers YAML de `content/`).
 *
 * Ce schéma est la seule source de vérité : `tools/content/build.ts` le
 * consomme pour valider puis compiler les YAML en JSON, et l'application
 * en dérive ses types. Toute évolution du format se fait ici.
 *
 * Deux agencements coexistent :
 *
 *   `path`    — parcours linéaire, une leçon débloque la suivante (cours débutant) ;
 *   `library` — pistes thématiques (vocabulaire, grammaire, conjugaison) que
 *               l'apprenant parcourt librement, dans l'ordre qu'il veut.
 *
 * Et trois natures de contenu, qui n'ont ni les mêmes données ni les mêmes
 * exercices : `vocab`, `grammar`, `conjugation`.
 */

const slug = z
  .string()
  .min(1)
  .regex(/^[a-z0-9][a-z0-9-]*$/, 'identifiant en minuscules, chiffres et tirets')

/** Marqueur de trou dans une phrase de grammaire. */
export const GAP = '___'

/** Une phrase d'exemple. `text` est dans la langue apprise. */
export const exampleSchema = z.object({
  text: z.string().min(1),
  translation: z.string().min(1),
})

/**
 * Une entrée de vocabulaire.
 *
 * - `term`        : le mot dans la langue apprise (anglais pour les cours fr-*)
 * - `translation` : sa traduction dans la langue de l'apprenant
 * - `alt`         : autres réponses acceptées à la saisie clavier
 * - `example`     : phrase d'exemple ; si elle contient `term`, un exercice
 *                   à trou est généré automatiquement
 * - `gap`         : portion exacte à masquer dans l'exemple, quand la forme
 *                   conjuguée ne se déduit pas du terme (« fell through »)
 * - `audio`       : réservé pour une version ultérieure, ignoré pour l'instant
 */
export const vocabSchema = z.object({
  id: slug,
  term: z.string().min(1),
  translation: z.string().min(1),
  alt: z.array(z.string().min(1)).default([]),
  hint: z.string().optional(),
  pos: z
    .enum([
      'nom',
      'verbe',
      'adjectif',
      'adverbe',
      'expression',
      'pronom',
      'préposition',
      'conjonction',
      'nombre',
      // Une carte peut porter une lettre plutôt qu'un mot : c'est ainsi que le
      // cours de russe enseigne l'alphabet, avec les mêmes exercices que le
      // vocabulaire (flashcard, association, QCM).
      'lettre',
    ])
    .optional(),
  example: exampleSchema.optional(),
  gap: z.string().min(1).optional(),
  audio: z.string().optional(),
})

/**
 * Un point de grammaire à pratiquer : une phrase trouée, sa réponse, et de
 * quoi comprendre l'erreur. `sentence` doit contenir le marqueur `___`.
 *
 * `options` est facultatif : quand il est fourni, l'exercice se joue en
 * choisissant parmi les formes proposées ; sinon la réponse est saisie.
 */
export const grammarPointSchema = z.object({
  id: slug,
  sentence: z.string().min(1),
  answer: z.string().min(1),
  alt: z.array(z.string().min(1)).default([]),
  options: z.array(z.string().min(1)).default([]),
  translation: z.string().optional(),
  explanation: z.string().optional(),
  /**
   * Repère d'un fragment cité, « 1/3 » par exemple, dans une leçon de texte
   * (voir `passageSchema`) : quand un paragraphe est trop long pour tenir sur
   * une carte, il se cite en plusieurs morceaux, et la carte dit lequel.
   * Affiché en tête de carte, jamais dans la phrase elle-même.
   */
  fragment: z.string().optional(),
  /**
   * Genre de la carte, quand la forme de la phrase ne le dit pas (voir
   * `isCitation`) : `true` pour une carte-citation (un trou dans une citation,
   * ou sa référence), `false` pour une carte-explication. Sert surtout hors
   * des leçons de texte, où une citation tirée d'un autre texte s'apprend
   * aussi, et où l'interrupteur « Citations » ne garde qu'elles.
   */
  citation: z.boolean().optional(),
})

/**
 * Le paragraphe étudié par une leçon de texte (voir content/textes.md) :
 * `label` le repère (« §1 », « Ouverture »), `text` le cite en entier. Sa
 * présence fait d'une leçon de grammaire une leçon de texte : cartes jouées
 * dans l'ordre écrit, en auto-évaluation par défaut, texte intégral lisible
 * depuis la bibliothèque.
 */
export const passageSchema = z.object({
  label: z.string().min(1),
  /**
   * Absent pour une leçon d'introduction (`label: "Introduction"`), qui
   * prépare la lecture, ou de prolongement (`label: "Prolongement"`), qui la
   * poursuit hors du texte : son rappel et ses cartes-explication suffisent,
   * sans paragraphe cité à apprendre (voir `isTextlessPassageLabel`).
   */
  text: z.string().min(1).optional(),
  /**
   * L'ouvrage ou la référence cités par ce paragraphe : seulement utile
   * quand une même unité articule plusieurs textes (voir content/textes.md
   * « Une unité, plusieurs textes »). Affiché avec `label`, y compris en
   * révision où une carte revient seule, loin de sa leçon — sans lui, deux
   * fragments d'œuvres différentes portant le même repère (deux « §1 », par
   * exemple) seraient indiscernables.
   */
  source: z.string().min(1).optional(),
  /**
   * L'intitulé de la partie du paragraphe que cite cette leçon, quand une
   * explication très détaillée découpe un paragraphe en parties (dans
   * `label` : « 1.1 », « 1.2 »… quand l'unité n'analyse qu'un paragraphe,
   * « §103 (1) » quand elle en couvre plusieurs), et chaque partie en plusieurs
   * leçons qui en citent chacune une portion à la suite (voir
   * content/textes.md « Un paragraphe en parties »). « Lire le texte »
   * regroupe alors les leçons consécutives de même repère sous ce seul
   * intitulé, leurs portions mises bout à bout : le texte se relit d'un
   * tenant, comme il est écrit.
   */
  part: z.string().min(1).optional(),
})

/**
 * Les repères des leçons de texte sans paragraphe cité : l'introduction, avant
 * le texte, et le prolongement, après lui (un exposé de fond, une notion
 * voisine, la suite du commentaire). Toute autre leçon de texte cite le sien.
 */
export const TEXTLESS_PASSAGE_LABELS = ['Introduction', 'Prolongement'] as const

export function isTextlessPassageLabel(label: string): boolean {
  const normalized = label.trim().toLowerCase()
  return TEXTLESS_PASSAGE_LABELS.some((textless) => textless.toLowerCase() === normalized)
}

/** Une forme conjuguée : la personne et la forme attendue. */
export const conjugationFormSchema = z.object({
  id: slug,
  person: z.string().min(1),
  answer: z.string().min(1),
  alt: z.array(z.string().min(1)).default([]),
})

/** Un verbe à un temps donné, avec ses formes. */
export const conjugationVerbSchema = z.object({
  verb: z.string().min(1),
  translation: z.string().optional(),
  tense: z.string().min(1),
  note: z.string().optional(),
  forms: z.array(conjugationFormSchema).min(2),
})

export const lessonKindSchema = z.enum(['vocab', 'grammar', 'conjugation'])
export type LessonKind = z.infer<typeof lessonKindSchema>

const lessonBase = {
  id: slug,
  title: z.string().min(1),
  /** Rappel de cours affiché avant la pratique. */
  notes: z.string().optional(),
  /**
   * Parenthèse : des leçons consécutives d'une unité qui portent la même clé
   * forment un détour qu'on peut sauter d'un coup (« Voir plus tard »,
   * voir `asideFrom` et `LessonRoute`) ; leurs cartes attendent alors le
   * rattrapage de l'unité. Les introductions d'une unité de texte forment
   * d'office une parenthèse, sans clé à écrire (voir `asideKey`).
   */
  aside: z.string().min(1).optional(),
}

export const vocabLessonSchema = z.object({
  ...lessonBase,
  kind: z.literal('vocab'),
  vocab: z.array(vocabSchema).min(1),
})

/**
 * Les exercices choisis pour un tableau du rappel, à la place de ceux que
 * l'application tire d'elle-même (voir `tableExercises`). `table` est l'en-tête
 * du tableau en identifiant, comme dans son identifiant de révision
 * (« moment-lieu-contenu », voir `lessonTables`) ; `column`, l'en-tête de la
 * colonne visée, ou son rang (1 : la première, celle des étiquettes).
 *
 *   - `order` : les lignes à remettre dans l'ordre, la case de `column`
 *     révélée une fois la ligne placée ;
 *   - `bank` : la colonne vidée, ses cases à replacer depuis une banque ;
 *   - `cell` : une case de la colonne, à écrire ou à révéler ; `row`
 *     (l'étiquette de la ligne, ou son rang à partir de 1) la fixe, sans
 *     quoi elle se tire au hasard.
 *
 * Une liste vide laisse le tableau dans le rappel sans en faire un exercice
 * ni un élément de révision.
 */
export const tableExerciseKinds = ['order', 'bank', 'cell'] as const
export const lessonTableSchema = z.object({
  table: z.string().min(1),
  exercises: z
    .array(
      z.object({
        kind: z.enum(tableExerciseKinds),
        column: z.union([z.string().min(1), z.number().int().min(1)]),
        row: z.union([z.string().min(1), z.number().int().min(1)]).optional(),
      }),
    ),
})
export type LessonTableSettings = z.infer<typeof lessonTableSchema>

/** Un exercice choisi pour un tableau, sa colonne résolue (0 : les étiquettes). */
export interface TableExerciseChoice {
  kind: (typeof tableExerciseKinds)[number]
  column: number
  /** La ligne de la case seule, quand elle est fixée (0 : la première sous l'en-tête). */
  row?: number
}

/**
 * Un point d'un schéma (voir `diagramSchema`) : une étiquette posée sur
 * l'image, à `x` % de sa largeur depuis la gauche et `y` % de sa hauteur
 * depuis le haut. Chaque point est un élément de la révision espacée, sous
 * son `id`, unique dans tout le cours comme celui d'une carte.
 */
export const diagramPointSchema = z.object({
  id: slug,
  label: z.string().min(1),
  /** Autres réponses acceptées au clavier. */
  alt: z.array(z.string().min(1)).default([]),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  /**
   * Une zone plutôt qu'un point (une colonne de l'échiquier, une rangée) :
   * rectangle en % de l'image, `x` et `y` son coin haut gauche. Le repère
   * à toucher reste en (`x`, `y`) du point ; la zone s'éclaire quand le point
   * est désigné, et une fois la réponse donnée.
   */
  zone: z
    .object({
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
      w: z.number().positive().max(100),
      h: z.number().positive().max(100),
    })
    .optional(),
  /** Ce que le point désigne, affiché une fois la réponse donnée. */
  explanation: z.string().optional(),
})

/**
 * Schéma : une image dont on apprend à situer et à nommer les points, comme
 * les diagrammes de Quizlet (voir `diagramExercises`). `image` est un chemin
 * sous `public/` (« diagrams/tractatus.svg »), servi avec l'application.
 * Ce qu'on y replace est un ensemble fermé, comme les cases d'un tableau :
 * exception assumée à « pas de QCM ni d'association ».
 */
export const diagramSchema = z.object({
  id: slug,
  title: z.string().min(1).optional(),
  image: z.string().min(1).regex(/^[^/][^:]*$/, 'chemin relatif sous public/'),
  /** Description de l'image, pour qui ne la voit pas. */
  alt: z.string().min(1),
  /** Largeur sur hauteur de l'image, pour réserver sa place avant chargement. */
  ratio: z.number().positive().optional(),
  points: z.array(diagramPointSchema).min(3),
})

export const grammarLessonSchema = z.object({
  ...lessonBase,
  kind: z.literal('grammar'),
  // Une leçon de texte peut n'avoir encore que son paragraphe : ses
  // cartes-citation se créent ensuite (voir `content/textes.md`). Toute autre
  // leçon en veut au moins une (voir le `refine` plus bas).
  points: z.array(grammarPointSchema),
  passage: passageSchema.optional(),
  /** Les exercices choisis pour certains tableaux du rappel (voir `lessonTableSchema`). */
  tables: z.array(lessonTableSchema).optional(),
  /** Les schémas de la leçon, joués après le rappel et ses tableaux (voir `diagramSchema`). */
  diagrams: z.array(diagramSchema).optional(),
  /**
   * Leçon d'une unité-œuvre (voir `workSchema`) : l'identifiant de la partie
   * de l'œuvre qu'elle couvre, un livre en général. Jamais écrit à la main :
   * le compilateur l'ajoute en dérivant les leçons de l'arbre de l'œuvre.
   */
  work: z.string().optional(),
}).refine((lesson) => lesson.points.length > 0 || lesson.passage !== undefined || (lesson.diagrams?.length ?? 0) > 0, {
  path: ['points'],
  message: 'Too small: expected array to have >=1 items',
})

export const conjugationLessonSchema = z.object({
  ...lessonBase,
  kind: z.literal('conjugation'),
  verbs: z.array(conjugationVerbSchema).min(1),
})

export const lessonSchema = z.discriminatedUnion('kind', [
  vocabLessonSchema,
  grammarLessonSchema,
  conjugationLessonSchema,
])

/**
 * Une entrée d'index de référence pure (voir Plotin, piste Repérage) : un
 * traité des Ennéades, identifié par son rang chez Porphyre (l'ordre de
 * lecture retenu) et son rang chronologique (l'ordre d'écriture, selon la
 * Vie de Plotin). `summary` reste facultatif : la fiche existe avant d'avoir
 * son résumé, affichée alors avec un simple message d'attente.
 */
export const treatiseEntrySchema = z.object({
  id: slug,
  title: z.string().min(1),
  /** Numéro de l'Ennéade chez Porphyre, 1 à 6 (I à VI). */
  ennead: z.number().int().min(1).max(6),
  /** Rang du traité au sein de son Ennéade, 1 à 9. */
  numberInEnnead: z.number().int().min(1).max(9),
  /** Rang chronologique de rédaction, 1 à 54 (voir la Vie de Plotin). */
  chrono: z.number().int().min(1).max(54),
  /** Traité mis en gras dans l'index (les plus importants, d'après la table de référence). */
  highlight: z.boolean().optional(),
  /**
   * Rang d'apprentissage dans l'entraînement au repérage (voir `learningOrder`) :
   * les traités qui en ont un arrivent d'abord, dans l'ordre de ce rang (1, 2, 3…),
   * avant ceux qui sont seulement en gras.
   */
  priority: z.number().int().min(1).optional(),
  /**
   * Thèses principales défendues dans le traité (au plus trois, vérifiées dans la notice de
   * l'édition) : elles servent aux exercices qui font associer une thèse à son traité.
   */
  theses: z.array(z.string().min(1)).max(3).optional(),
  /**
   * Exemples dont le traité fait usage, chacun avec sa fonction argumentative
   * (ce qu'il démontre, illustre ou permet d'expliquer) : le même exemple sert
   * en effet à des choses différentes d'un traité à l'autre (le feu et sa
   * chaleur, en V, 4, 2, en V, 1, 3 ou en I, 2, 1), si bien qu'on ne le donne
   * jamais nu. Ils servent aux exercices qui font associer un exemple à son
   * traité.
   */
  examples: z.array(z.string().min(1)).max(6).optional(),
  /** Résumé affiché au clic ; absent tant qu'il n'a pas encore été rédigé. */
  summary: z.string().optional(),
  /**
   * Le cours du traité : une unité de la même piste (rangée dans ses
   * `units`), que sa fiche permet d'ouvrir. Absent tant qu'il n'est pas écrit.
   */
  unit: slug.optional(),
})
export type TreatiseEntry = z.infer<typeof treatiseEntrySchema>

/**
 * Une notion du glossaire, réduite à ce qui s'apprend par cœur : la notion
 * elle-même, son terme grec et sa définition. Les définitions s'écrivent à
 * part, dans `content/courses/<id>/definitions.yaml` (une ligne par entrée) ;
 * la notion et le terme grec sont lus dans le titre de l'entrée
 * (« Vie (`zôê`) »). Elles nourrissent trois choses : la bulle qui s'ouvre
 * au survol d'un renvoi, la citation `[def]` dans un rappel, et le grand
 * exercice de révision du glossaire (voir `engine/treatises.ts`).
 */
export const termEntrySchema = z.object({
  /** L'identifiant de l'unité du glossaire (`g-vie`). */
  id: slug,
  /** La notion, sans le terme grec : « Vie ». */
  title: z.string().min(1),
  greek: z.string().min(1).optional(),
  /** Un attribut, sans majuscule ni point final, qui complète « la vie est … » ; balisage de rappel permis. */
  definition: z.string().min(1),
  /** Rang dans l'ordre alphabétique du glossaire. */
  order: z.number().int().min(0),
})

export type TermEntry = z.infer<typeof termEntrySchema>

/**
 * Une unité-texte réduite à ce qui s'apprend pour se repérer : son titre et son
 * passage (« Traité 53, chap. 7-8 », en numérotation chronologique ; chez
 * Marx, l'œuvre et le lieu, « Le Capital, livre I, chapitre 1, section 4,
 * §114-119 »). Lue dans le titre ou le sous-titre de l'unité (voir
 * `textPassage`), compilée, jamais écrite à la main ; elle nourrit le grand exercice de repérage des textes
 * (voir `engine/treatises.ts`).
 */
export const textEntrySchema = z.object({
  /** L'identifiant de l'unité-texte (`t53c7`). */
  id: slug,
  /** Le titre de l'unité, sans la mention du passage : « Le « nous » et le vivant ». */
  title: z.string().min(1),
  /** « Traité 53, chap. 7-8 », ou l'œuvre et le lieu ; deux textes peuvent avoir le même. */
  passage: z.string().min(1),
  /** Rang dans l'ordre chronologique : traité puis chapitre, ou date de l'œuvre puis ordre de la piste. */
  order: z.number().int().min(0),
})

export type TextEntry = z.infer<typeof textEntrySchema>

/**
 * Ce qui relie une partie d'une œuvre à la précédente (voir `workNodeSchema`,
 * champ `rel`), ou deux parties éloignées (voir `workLinkSchema`). Liste
 * fermée : c'est ce qui permet de dessiner le plan d'une œuvre toujours avec
 * les mêmes signes, et de décider quels exercices ont un sens (on ne fait pas
 * remettre dans l'ordre des chapitres qui déclinent une même idée).
 *
 *   `declinaison`            : même plan que la précédente, une autre face du même objet ;
 *   `limite`                 : borne ce que la précédente vient de poser ;
 *   `application`            : cas particulier, mise en œuvre de la précédente ;
 *   `consequence`            : se déduit de la précédente ;
 *   `probleme-solution`      : résout la difficulté que la précédente fait surgir ;
 *   `changement-de-question` : ouvre une autre question ;
 *   `reprise`                : reprend une idée déjà formulée, pour un autre usage ;
 *   `objection-reponse`      : répond à une objection faite à la précédente.
 */
export const workRelationSchema = z.enum([
  'declinaison',
  'limite',
  'application',
  'consequence',
  'probleme-solution',
  'changement-de-question',
  'reprise',
  'objection-reponse',
])
export type WorkRelation = z.infer<typeof workRelationSchema>

/**
 * Une partie d'une œuvre : livre, bloc de chapitres, chapitre. L'arbre qu'elles
 * forment est le plan de l'œuvre (voir `workSchema`).
 *
 * `rel` dit ce qui la relie à la partie qui la précède au même niveau ; la
 * première d'un niveau n'en a pas. Une partie porte ses propres thèses
 * (`points`, phrases trouées comme n'importe quel point de grammaire), ses
 * sous-parties (`parts`), ou les deux.
 */
export interface WorkNode {
  id: string
  /** Emplacement dans l'œuvre : « Livre II », « chap. 1-5 », « II, 3 ». */
  label: string
  /** Titre donné par l'auteur (« Si la volonté générale peut errer »). */
  title?: string
  /**
   * Ce qu'un chapitre affirme (« La souveraineté est inaliénable ») : une
   * phrase claire, pas le titre de l'auteur, qui n'est souvent qu'un intitulé
   * (« Si la volonté générale peut errer »). C'est ce que l'association et la
   * remise en ordre montrent du chapitre (voir `headlineOf`) ; jamais
   * interrogée.
   */
  summary?: string
  rel?: WorkRelation
  points: GrammarPoint[]
  parts: WorkNode[]
}

export const workNodeSchema: z.ZodType<WorkNode, unknown> = z.object({
  id: slug,
  label: z.string().min(1),
  title: z.string().min(1).optional(),
  summary: z.string().min(1).optional(),
  rel: workRelationSchema.optional(),
  points: z.array(grammarPointSchema).default([]),
  parts: z.array(z.lazy(() => workNodeSchema)).default([]),
})

/**
 * Un lien entre deux parties que l'arbre ne rend pas voisines : le chapitre 6
 * qui reprend une formule du chapitre 3, par exemple. `points` porte les
 * cartes qui justifient le lien, le cas échéant.
 */
export const workLinkSchema = z.object({
  from: slug,
  to: slug,
  rel: workRelationSchema,
  points: z.array(grammarPointSchema).default([]),
})
export type WorkLink = z.infer<typeof workLinkSchema>

/**
 * Un rappel de cours sur un groupe de parties liées (« chap. 4-6 », « §1-5,
 * premier moment du beau ») : leur résumé, leur plan, les formules du texte à
 * retenir. Affiché à la découverte d'une leçon, juste avant les thèses de la
 * partie `at`, la première du groupe. Il ne suit pas forcément l'arbre : un
 * groupe peut réunir des parties de deux blocs voisins, d'où son propre
 * repère (`label`). Mêmes marqueurs qu'un rappel de leçon.
 */
export const workRecapSchema = z.object({
  at: slug,
  label: z.string().min(1),
  title: z.string().min(1),
  notes: z.string().min(1),
})
export type WorkRecap = z.infer<typeof workRecapSchema>

/**
 * Plan d'une unité-œuvre : ses parties de premier niveau sont les livres (une
 * leçon chacun, dérivée par le compilateur), `links` relie les parties
 * éloignées, et `recaps` résume les groupes de parties liées. Voir
 * content/oeuvres.md.
 */
export const workSchema = z.object({
  parts: z.array(workNodeSchema).min(1),
  links: z.array(workLinkSchema).default([]),
  recaps: z.array(workRecapSchema).default([]),
})
export type Work = z.infer<typeof workSchema>

/**
 * Teinte d'une piste ou d'une unité. Palette distincte de celle des rappels
 * (`noteColorSchema`) : chacune a ses propres variables CSS (`--color-unit-*`
 * contre `--color-*`), si bien qu'on peut retoucher l'une sans changer
 * l'autre.
 */
export const unitColorSchema = z.enum([
  'teal',
  'violet',
  'coral',
  'amber',
  'sky',
  'yellow',
  'green',
  'red',
  'orange',
  'blue',
  'pink',
])

/**
 * Un sujet de dissertation de la liste d'une piste « Sujets » (voir La vie) :
 * son intitulé, et, une fois traité, l'unité de la piste qui le traite.
 */
export const subjectSchema = z.object({
  title: z.string().min(1),
  unit: slug.optional(),
})
export type Subject = z.infer<typeof subjectSchema>

/** Un groupe de la liste des sujets (un type d'intitulé : questions fermées, couples…). */
export const subjectGroupSchema = z.object({
  title: z.string().min(1),
  /** Ce que ce type d'intitulé demande, affiché en tête du groupe ouvert. */
  note: z.string().optional(),
  subjects: z.array(subjectSchema).min(1),
})
export type SubjectGroup = z.infer<typeof subjectGroupSchema>

/** Couleur du marqueur `{couleur}…{/couleur}` dans un rappel (voir `content/notes.ts`). */
export const noteColorSchema = z.enum(['teal', 'violet', 'coral', 'amber', 'sky', 'yellow', 'green', 'red', 'pink', 'plum', 'blue'])

export const unitSchema = z.object({
  id: slug,
  title: z.string().min(1),
  /** Sous-titre affiché sur la carte ou la bannière. */
  subtitle: z.string().optional(),
  /** Nom d'icône rendu à côté du titre (voir `src/components/icons.tsx`). */
  icon: z.string().default('book'),
  color: unitColorSchema.default('teal'),
  /** Repère de difficulté affiché tel quel, par exemple « B2.1 ». */
  level: z.string().optional(),
  /**
   * Regroupe plusieurs unités d'une même piste sous un même repli
   * (voir `LibraryScreen`), par exemple « L'esthétique de Kant » pour
   * plusieurs unités qui en couvrent chacune une partie. Deux unités
   * consécutives portant le même `group` tombent dans le même repli ;
   * sans lui, l'unité s'affiche seule, comme avant.
   */
  group: z.string().optional(),
  /**
   * Niveau d'approfondissement d'une unité de texte (voir `content/textes.md`,
   * « Trois niveaux ») : `approfondie` (une leçon par segment de phrase),
   * `normale` (une ou deux phrases par leçon), `allegee` (un texte à
   * apprendre par cœur, peu à commenter). Absent : normale. Sans effet sur
   * l'app, il dit à l'auteur à quel grain l'unité est écrite.
   */
  depth: z.enum(['approfondie', 'normale', 'allegee']).optional(),
  /**
   * Principe du système que l'unité défend (2026-12-20), par exemple
   * « procession et conversion » pour une unité de texte qui en est le texte
   * majeur : une clé de voûte s'affiche alors à côté du titre, le principe en
   * infobulle (voir `PrincipleMark`).
   */
  principle: z.string().min(1).optional(),
  /**
   * Introduction d'une unité de texte (contexte, grandes idées), facultative :
   * affichée en tête du texte intégral et avant le premier paragraphe.
   */
  intro: z.string().optional(),
  /**
   * Plan d'une unité-œuvre (voir `workSchema`). Sa présence dispense d'écrire
   * `lessons` : le compilateur en dérive une leçon par partie de premier niveau.
   */
  work: workSchema.optional(),
  /**
   * `archived` retire l'unité de l'application sans la supprimer : le fichier
   * reste validé par `content:check`, mais le compilateur ne la met pas dans
   * le cours publié. Retirer le champ (ou écrire `available`) suffit à la
   * réactiver ; absent, l'unité est disponible.
   */
  status: z.enum(['available', 'archived']).optional(),
  /** Nature du contenu ; héritée de la piste par le compilateur. */
  kind: lessonKindSchema,
  /**
   * Vide pour une entrée « à rédiger » (une notion du glossaire dont le cours
   * n'est pas encore écrit) : la carte s'affiche, sans rien à ouvrir.
   */
  lessons: z.array(lessonSchema).default([]),
})

/**
 * Un grand groupe d'une piste : il réunit sous un même repli des groupes
 * d'unités (voir `group` dans `unitSchema`), par exemple « Aristote » pour les
 * groupes sur cet auteur. Il les nomme, et les rassemble à la place du premier
 * d'entre eux, qu'ils se suivent ou non (voir `content/groups.ts`).
 */
export const supergroupSchema = z.object({
  title: z.string().min(1),
  groups: z.array(z.string().min(1)).min(1),
})
export type Supergroup = z.infer<typeof supergroupSchema>

/**
 * Une piste de l'agencement `library` : un onglet de l'écran d'accueil.
 *
 * `units` peut être vide : c'est ce qui permet de publier le squelette d'un
 * niveau (ses trois pistes, ses couleurs) avant d'y avoir écrit la moindre
 * leçon. L'écran affiche alors un état « à venir » pour cette piste.
 */
export const trackSchema = z.object({
  id: slug,
  title: z.string().min(1),
  subtitle: z.string().optional(),
  kind: lessonKindSchema,
  color: unitColorSchema.default('teal'),
  icon: z.string().default('book'),
  /** Trait vertical avant cet onglet, pour isoler un sous-ensemble de pistes. */
  dividerBefore: z.boolean().default(false),
  units: z.array(unitSchema),
  /** Les grands groupes de la piste (voir `supergroupSchema`). */
  supergroups: z.array(supergroupSchema).optional(),
  /**
   * Index de référence pur : une liste plate d'entrées cliquables, chacune
   * ouvrant un résumé, sans jamais passer par le moteur de leçons ni la
   * révision espacée (voir `treatiseEntrySchema`). `units` reste vide pour
   * une telle piste ; `undefined` pour toute piste ordinaire.
   */
  entries: z.array(treatiseEntrySchema).optional(),
  /** Les notions d'un glossaire qui ont leur définition (voir `termEntrySchema`) ; compilé, jamais écrit à la main. */
  terms: z.array(termEntrySchema).optional(),
  /** Les unités-textes dont le titre dit le passage (voir `textEntrySchema`) ; compilé, jamais écrit à la main. */
  texts: z.array(textEntrySchema).optional(),
  /**
   * Liste de sujets à consulter (voir `subjectGroupSchema`), lue dans le
   * fichier que nomme la piste dans `course.yaml` : les `units` de la piste
   * sont alors les sujets traités, chacun relié à son intitulé par `unit`.
   */
  subjects: z.array(subjectGroupSchema).optional(),
})

export const sectionSchema = z.object({
  id: slug,
  title: z.string().min(1),
  units: z.array(unitSchema).min(1),
})

const courseBase = {
  id: slug,
  /** Nom affiché de la langue apprise. */
  name: z.string().min(1),
  /** Code BCP-47 de la langue apprise. */
  learning: z.string().min(2),
  /** Code BCP-47 de la langue de l'apprenant (interface). */
  known: z.string().min(2),
  /** Emoji ou drapeau affiché dans l'en-tête. */
  flag: z.string().default('🇬🇧'),
  /** Repère de niveau affiché à la sélection, par exemple « B2 ». */
  level: z.string().optional(),
  /** Phrase de présentation affichée à la sélection du cours. */
  tagline: z.string().optional(),
  /**
   * `archived` retire le cours de la sélection sans le supprimer : le contenu
   * reste versionné, validé par la CI, et réactivable en changeant ce champ.
   */
  status: z.enum(['available', 'archived']).default('available'),
  /**
   * Cours proposé en premier tant que l'apprenant n'a rien choisi. Sans ce
   * marqueur explicite, le premier cours disponible par ordre alphabétique
   * de dossier ferait office de défaut — imprévisible, et faux dès qu'un
   * cours plus riche existe à côté d'un squelette vide. Au plus un cours
   * devrait le porter ; s'il y en a plusieurs, le premier rencontré gagne.
   */
  default: z.boolean().default(false),
  /** Incrémentée à chaque publication de contenu ; sert aux mises à jour. */
  version: z.number().int().positive(),
}

export const pathCourseSchema = z.object({
  ...courseBase,
  layout: z.literal('path'),
  sections: z.array(sectionSchema).min(1),
})

export const libraryCourseSchema = z.object({
  ...courseBase,
  layout: z.literal('library'),
  tracks: z.array(trackSchema).min(1),
})

export const courseSchema = z.discriminatedUnion('layout', [pathCourseSchema, libraryCourseSchema])

export type Example = z.infer<typeof exampleSchema>
export type Vocab = z.infer<typeof vocabSchema>
export type GrammarPoint = z.infer<typeof grammarPointSchema>
export type Diagram = z.infer<typeof diagramSchema>
export type DiagramPoint = z.infer<typeof diagramPointSchema>
export type Passage = z.infer<typeof passageSchema>
export type ConjugationForm = z.infer<typeof conjugationFormSchema>
export type ConjugationVerb = z.infer<typeof conjugationVerbSchema>
export type VocabLesson = z.infer<typeof vocabLessonSchema>
export type GrammarLesson = z.infer<typeof grammarLessonSchema>
export type ConjugationLesson = z.infer<typeof conjugationLessonSchema>
export type Lesson = z.infer<typeof lessonSchema>
export type Unit = z.infer<typeof unitSchema>
export type Track = z.infer<typeof trackSchema>
export type Section = z.infer<typeof sectionSchema>
export type PathCourse = z.infer<typeof pathCourseSchema>
export type LibraryCourse = z.infer<typeof libraryCourseSchema>
export type Course = z.infer<typeof courseSchema>

export type UnitColor = z.infer<typeof unitColorSchema>
export type NoteColor = z.infer<typeof noteColorSchema>

/**
 * Un élément pratiquable, quelle que soit sa nature. C'est l'unité que la
 * révision espacée suit : chaque `id` correspond à une carte.
 */
export type PracticeItem =
  | { kind: 'vocab'; id: string; vocab: Vocab }
  | {
      kind: 'grammar'
      id: string
      point: GrammarPoint
      passage?: PassageContext
      work?: WorkContext
      /** Le plan entier de l'unité-œuvre : de quoi proposer d'autres emplacements (voir `WorkLocateExercise`). */
      workTree?: Work
    }
  | { kind: 'conjugation'; id: string; form: ConjugationForm; verb: ConjugationVerb }
  /** Un tableau du rappel d'une leçon (voir `lessonTables`), qui revient en tableau à trous. */
  | { kind: 'table'; id: string; table: NoteTableBlock; heading: string; exercises?: TableExerciseChoice[] }
  /** Un point d'un schéma (voir `diagramSchema`), à situer puis à nommer sur l'image. */
  | { kind: 'diagram'; id: string; diagram: Diagram; point: DiagramPoint; heading: string }

/**
 * D'où vient un point de leçon de texte : ce qu'en affiche l'en-tête de sa
 * carte, y compris en révision, où il revient seul, loin de sa leçon.
 */
export interface PassageContext {
  /** « §1 », « Ouverture »… */
  label: string
  /** L'intitulé du paragraphe, c'est-à-dire le titre de sa leçon. */
  heading: string
  /** Voir `passageSchema.source`. */
  source?: string
}

/**
 * Où se trouve, dans l'œuvre, la thèse que porte un point d'unité-œuvre : ce
 * qu'en affiche l'en-tête de sa carte, y compris en révision.
 */
export interface WorkContext {
  /** « II, 3 », ou « II, 6 → chap. 7-12 » pour la carte d'un lien. */
  label: string
  /** Titre de la partie, quand l'auteur lui en donne un. */
  title?: string
  /** La partie qui porte la thèse ; absente pour la carte d'un lien, qui n'a pas d'emplacement unique. */
  nodeId?: string
}

/** Entrée du manifeste listant les cours disponibles. */
export const manifestEntrySchema = z.object({
  id: slug,
  name: z.string(),
  learning: z.string(),
  known: z.string(),
  flag: z.string(),
  level: z.string().optional(),
  tagline: z.string().optional(),
  layout: z.enum(['path', 'library']),
  status: z.enum(['available', 'archived']),
  // `.default(false)`, pas requis : un manifeste mis en cache avant
  // l'ajout de ce champ (voir `contentCache.ts`) doit rester lisible.
  default: z.boolean().default(false),
  version: z.number().int().positive(),
  file: z.string(),
  itemCount: z.number().int().nonnegative(),
  lessonCount: z.number().int().nonnegative(),
})

export const manifestSchema = z.object({
  generatedAt: z.string(),
  courses: z.array(manifestEntrySchema),
})

export type ManifestEntry = z.infer<typeof manifestEntrySchema>
export type Manifest = z.infer<typeof manifestSchema>
