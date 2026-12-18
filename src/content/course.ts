import type {
  Course,
  Diagram,
  GrammarLesson,
  Lesson,
  Passage,
  LessonKind,
  LessonTableSettings,
  ManifestEntry,
  PracticeItem,
  TableExerciseChoice,
  Track,
  Unit,
} from './schema.ts'
import { noteTables, plainInline, type NoteTableBlock } from './notes.ts'
import { workContextOf } from './work.ts'

/**
 * Accès au contenu d'un cours, indépendamment de son agencement.
 *
 * Le reste de l'application ne devrait jamais parcourir `sections` ou
 * `tracks` à la main : ces fonctions donnent la même vue des deux.
 */

export interface LessonEntry {
  lesson: Lesson
  unit: Unit
  /** Piste d'appartenance, seulement pour l'agencement `library`. */
  track: Track | null
}

/** Toutes les unités d'un cours, dans l'ordre de déclaration. */
export function unitsOf(course: Course): { unit: Unit; track: Track | null }[] {
  if (course.layout === 'library') {
    return course.tracks.flatMap((track) => track.units.map((unit) => ({ unit, track })))
  }
  return course.sections.flatMap((section) => section.units.map((unit) => ({ unit, track: null })))
}

/** Toutes les leçons d'un cours, dans l'ordre de déclaration. */
export function lessonsOf(course: Course): LessonEntry[] {
  return unitsOf(course).flatMap(({ unit, track }) =>
    unit.lessons.map((lesson) => ({ lesson, unit, track })),
  )
}

export function findLesson(course: Course, lessonId: string): LessonEntry | null {
  return lessonsOf(course).find((entry) => entry.lesson.id === lessonId) ?? null
}

/** La clé de la parenthèse que forment les introductions d'une unité de texte. */
const INTRODUCTION_ASIDE = 'introduction'

/** La clé de la parenthèse que forment les leçons de repérage (« Repérage : le plan du traité 7 »). */
const REPERAGE_ASIDE = 'reperage'

/** Le titre d'une leçon de repérage : il commence par « Repérage ». */
export function isReperageTitle(title: string): boolean {
  return /^rep[ée]rage\b/i.test(title.trim())
}

/** Le repère d'une introduction d'unité de texte. */
export function isIntroductionLabel(label: string): boolean {
  return label.trim().toLowerCase() === 'introduction'
}

/**
 * La clé de parenthèse d'une leçon, d'après le repère de son texte et sa clé
 * `aside:` ; `null` hors parenthèse. Toute introduction d'une unité de texte
 * est une parenthèse, de même qu'une leçon de repérage (titre en « Repérage ») ;
 * des leçons de même nature qui se suivent n'en forment qu'une : leur clé
 * commune l'emporte sur celle écrite dans la leçon.
 */
export function asideKey(
  label: string | null | undefined,
  aside: string | null | undefined,
  title?: string | null,
): string | null {
  if (label && isIntroductionLabel(label)) return INTRODUCTION_ASIDE
  if (title && isReperageTitle(title)) return REPERAGE_ASIDE
  return aside ?? null
}

/**
 * La parenthèse (voir `aside` dans `lessonSchema`) que la leçon ouvre ou
 * continue, de cette leçon à la dernière de la parenthèse : ce que « Sauter
 * la parenthèse » remet à plus tard. Vide pour une leçon hors parenthèse. Les
 * leçons déjà passées de la parenthèse n'y sont pas : leurs cartes, déjà
 * vues, restent dans la révision.
 */
export function asideFrom(unit: Unit, lessonId: string): Lesson[] {
  const start = unit.lessons.findIndex((lesson) => lesson.id === lessonId)
  const keyOf = (lesson: Lesson) =>
    asideKey(lesson.kind === 'grammar' ? lesson.passage?.label : undefined, lesson.aside, lesson.title)
  const first = unit.lessons[start]
  const key = first && keyOf(first)
  if (!key) return []
  const rest: Lesson[] = []
  for (const lesson of unit.lessons.slice(start)) {
    if (keyOf(lesson) !== key) break
    rest.push(lesson)
  }
  return rest
}

/**
 * Les éléments pratiquables d'une leçon, à plat.
 * C'est cette liste qui alimente la révision espacée : un élément, une carte.
 *
 * `unit` n'est utile qu'à une leçon d'unité-œuvre : c'est le plan de l'unité
 * qui dit où se trouve chaque thèse (voir `WorkContext`). Sans lui, les
 * identifiants restent justes, seul l'en-tête des cartes manque.
 */
export function itemsOfLesson(lesson: Lesson, unit?: Unit): PracticeItem[] {
  switch (lesson.kind) {
    case 'vocab':
      return lesson.vocab.map((vocab) => ({ kind: 'vocab' as const, id: vocab.id, vocab }))
    case 'grammar': {
      const passage = lesson.passage ? { label: lesson.passage.label, heading: lesson.title } : undefined
      const work = lesson.work ? unit?.work : undefined
      const points: PracticeItem[] = lesson.points.map((point) => ({
        kind: 'grammar' as const,
        id: point.id,
        point,
        passage,
        work: work ? workContextOf(work, point.id) : undefined,
        workTree: work,
      }))
      const tables: PracticeItem[] = lessonTables(lesson).map(({ id, table, exercises }) => ({
        kind: 'table' as const,
        id,
        table,
        heading: lesson.title,
        ...(exercises ? { exercises } : {}),
      }))
      const diagrams: PracticeItem[] = lesson.work ? [] : lessonDiagramItems(lesson.diagrams, lesson.title)
      return [...points, ...tables, ...diagrams]
    }
    case 'conjugation':
      return lesson.verbs.flatMap((verb) =>
        verb.forms.map((form) => ({ kind: 'conjugation' as const, id: form.id, form, verb })),
      )
  }
}

/** Les points des schémas d'une leçon, chacun un élément de la révision espacée (voir `diagramSchema`). */
function lessonDiagramItems(diagrams: readonly Diagram[] | undefined, heading: string): PracticeItem[] {
  return (diagrams ?? []).flatMap((diagram) =>
    diagram.points.map((point) => ({ kind: 'diagram' as const, id: point.id, diagram, point, heading })),
  )
}

/** Un tableau du rappel d'une leçon, et l'identifiant qui le suit en révision espacée. */
export interface LessonTable {
  id: string
  table: NoteTableBlock
  /** Les exercices choisis dans `tables:` (voir `lessonTableSchema`) ; absents, ils se tirent seuls. */
  exercises?: TableExerciseChoice[]
}

/**
 * Les tableaux du rappel d'une leçon de grammaire (leçons de texte
 * comprises, unités-œuvres exclues), chacun un élément de la révision
 * espacée, joué en tableau à trous (voir `tableExercises`).
 *
 * Aucun identifiant à écrire dans le YAML : il se tire de la leçon et de la
 * ligne d'en-tête du tableau (« m7-l1:tableau:moment-repere-ce-qui-s-y-joue »).
 * Corriger ou ajouter des rangées garde donc l'historique de révision, et
 * insérer un autre tableau avant lui ne le fait pas passer à un autre
 * contenu, comme le ferait un numéro d'ordre. Changer l'en-tête en fait un
 * nouvel élément, repris de zéro. Deux tableaux de même en-tête dans une
 * même leçon prennent un suffixe (« -2 »). Un tableau sans aucune case
 * remplie n'a rien à demander et n'en est pas un.
 */
export function lessonTables(lesson: Lesson): LessonTable[] {
  if (lesson.kind !== 'grammar' || lesson.work) return []
  const tables = noteTables(lesson.notes ?? '')
  const ids = tableIds(lesson.id, tables)
  return tables.flatMap((table, index) => {
    const id = ids[index]
    if (!id) return []
    const settings = lesson.tables?.find((entry) => entry.table === tableKey(lesson.id, id))
    if (settings?.exercises.length === 0) return []
    const exercises = settings ? resolveTableExercises(table, settings) : []
    return [exercises.length > 0 ? { id, table, exercises } : { id, table }]
  })
}

/** La part d'un identifiant de tableau que nomme `tables:` (« moment-lieu-contenu »). */
export function tableKey(lessonId: string, id: string): string {
  return id.slice(`${lessonId}:tableau:`.length)
}

/**
 * La colonne que désigne une référence de `tables:` : son en-tête (sans
 * marqueurs, casse indifférente), ou son rang à partir de 1 ; `null` si
 * aucune ne répond.
 */
export function resolveTableColumn(table: NoteTableBlock, ref: string | number): number | null {
  const headers = [table.corner, ...table.columns]
  if (typeof ref === 'number') return ref >= 1 && ref <= headers.length ? ref - 1 : null
  const wanted = plainInline(ref).trim().toLowerCase()
  const index = headers.findIndex((header) => plainInline(header).trim().toLowerCase() === wanted)
  return index === -1 ? null : index
}

/**
 * La ligne que désigne une référence de `tables:` : l'étiquette de sa
 * première case (sans marqueurs, casse indifférente), ou son rang à partir
 * de 1 sous l'en-tête ; `null` si aucune ne répond.
 */
export function resolveTableRow(table: NoteTableBlock, ref: string | number): number | null {
  if (typeof ref === 'number') return ref >= 1 && ref <= table.rows.length ? ref - 1 : null
  const wanted = plainInline(ref).trim().toLowerCase()
  const index = table.rows.findIndex((row) => plainInline(row.label).trim().toLowerCase() === wanted)
  return index === -1 ? null : index
}

/**
 * Les exercices choisis pour un tableau, ceux dont la colonne existe ; une
 * case seule dont la ligne ne se retrouve plus se tire au hasard.
 */
export function resolveTableExercises(table: NoteTableBlock, settings: LessonTableSettings): TableExerciseChoice[] {
  return settings.exercises.flatMap(({ kind, column, row }) => {
    const resolved = resolveTableColumn(table, column)
    if (resolved === null) return []
    const line = kind === 'cell' && row !== undefined ? resolveTableRow(table, row) : null
    return [line === null ? { kind, column: resolved } : { kind, column: resolved, row: line }]
  })
}

/**
 * L'identifiant de révision de chacun des tableaux d'un rappel, dans leur
 * ordre (voir `lessonTables`) ; `null` pour un tableau sans case remplie, qui
 * ne se joue pas. Partagé avec l'éditeur, qui montre ce qu'une retouche fait
 * de l'historique d'un tableau.
 */
export function tableIds(lessonId: string, tables: readonly NoteTableBlock[]): (string | null)[] {
  const seen = new Map<string, number>()
  return tables.map((table) => {
    if (!table.rows.some((row) => [row.label, ...row.cells].some((cell) => plainInline(cell)))) return null
    const base = `${lessonId}:tableau:${tableSlug(table)}`
    const count = (seen.get(base) ?? 0) + 1
    seen.set(base, count)
    return count === 1 ? base : `${base}-${count}`
  })
}

/** L'en-tête d'un tableau en identifiant : « Ce qui s'y joue » → « ce-qui-s-y-joue ». */
function tableSlug(table: NoteTableBlock): string {
  const slug = [table.corner, ...table.columns]
    .map(plainInline)
    .join(' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '')
  return slug || 'sans-en-tete'
}

/** Une leçon de texte : un paragraphe cité, puis ses cartes, dans l'ordre (voir `passageSchema`). */
export function isPassageLesson(lesson: Lesson): lesson is GrammarLesson & { passage: Passage } {
  return lesson.kind === 'grammar' && lesson.passage !== undefined
}

/** Une section de « Lire le texte » : un paragraphe, ou une partie de paragraphe faite de plusieurs leçons. */
export interface TextSheetSection {
  id: string
  label: string
  title: string
  text: string
  source?: string
}

/**
 * Regroupe les leçons consécutives qui citent les portions d'une même partie
 * de paragraphe (même repère, même ouvrage, et un intitulé de partie, voir
 * `passageSchema.part`) : leurs portions se lisent bout à bout, sous
 * l'intitulé de la partie. Une leçon sans `part` reste une section à elle,
 * sous son propre titre, comme avant.
 */
export function groupParts(lessons: (GrammarLesson & { passage: Passage })[]): TextSheetSection[] {
  const sections: TextSheetSection[] = []
  let previous: Passage | undefined
  for (const lesson of lessons) {
    const { label, text = '', source, part } = lesson.passage
    const last = sections[sections.length - 1]
    if (last && part && previous?.part === part && previous.label === label && previous.source === source) {
      last.text = `${last.text.trimEnd()} ${text.trimStart()}`
    } else {
      sections.push({ id: lesson.id, label, title: part ?? lesson.title, text, source })
    }
    previous = lesson.passage
  }
  return sections
}

/**
 * Une carte-citation cite le texte : elle porte un fragment, ou tient tout
 * entière entre « ». Une carte-explication peut s'ouvrir sur une citation
 * (« « Normal » vient du latin ___ ») : elle continue alors après le ».
 * Le champ `citation` d'une carte l'emporte sur cette lecture : il marque
 * notamment, dans une unité classique, les cartes qui font apprendre une
 * citation et sa référence.
 */
export function isCitation(card: { sentence: string; fragment?: string; citation?: boolean }): boolean {
  if (card.citation !== undefined) return card.citation
  const sentence = card.sentence.trim()
  return Boolean(card.fragment) || (sentence.startsWith('«') && sentence.endsWith('»'))
}

/**
 * La leçon réduite à ses cartes-citation, pour le mode « citations
 * seulement » (voir `citationsOnly` dans le store) : sans son explication, le
 * paragraphe d'une leçon de texte s'affiche seul à la découverte, et les
 * cartes-explication sont sautées. Vaut aussi pour une leçon classique qui
 * fait apprendre des citations (voir `isCitation`). `null` quand la leçon n'a
 * rien à réduire : ce n'est pas une leçon de grammaire, ou elle n'a aucune
 * carte-citation (introduction, prolongement), auquel cas elle se joue en
 * entier plutôt que de ne rien laisser à jouer.
 */
export function citationsOnlyLesson(lesson: Lesson): Lesson | null {
  if (lesson.kind !== 'grammar') return null
  const points = lesson.points.filter(isCitation)
  if (points.length === 0) return null
  return { ...lesson, notes: undefined, points }
}

/** Une unité consacrée à un texte : au moins une de ses leçons en cite un paragraphe. */
export function isTextUnit(unit: Unit): boolean {
  return unit.lessons.some(isPassageLesson)
}

/**
 * La référence du texte qu'étudie la leçon, dans une unité de texte : le
 * sous-titre de l'unité, ou la source du paragraphe quand l'unité articule
 * plusieurs textes (voir `passageSchema.source`). `null` hors unité de texte.
 */
export function textReference(unit: Unit, lesson: Lesson): string | null {
  if (!isTextUnit(unit)) return null
  const source = lesson.kind === 'grammar' ? lesson.passage?.source : undefined
  return source ?? unit.subtitle ?? null
}

/** Une unité-œuvre : son plan tient lieu de contenu, ses leçons en dérivent (voir `workSchema`). */
export function isWorkUnit(unit: Unit): unit is Unit & { work: NonNullable<Unit['work']> } {
  return unit.work !== undefined
}

export function itemsOfUnit(unit: Unit): PracticeItem[] {
  return unit.lessons.flatMap((lesson) => itemsOfLesson(lesson, unit))
}

export function findUnit(course: Course, unitId: string): Unit | null {
  return unitsOf(course).find(({ unit }) => unit.id === unitId)?.unit ?? null
}

export function itemsOfCourse(course: Course): PracticeItem[] {
  return lessonsOf(course).flatMap((entry) => itemsOfLesson(entry.lesson))
}

/** Index élément → leçon, pour retrouver un élément depuis une carte de révision. */
export interface ItemLocation {
  item: PracticeItem
  lessonId: string
  unitId: string
  trackId: string | null
}

export function indexItems(course: Course): Map<string, ItemLocation> {
  const byId = new Map<string, ItemLocation>()
  for (const { lesson, unit, track } of lessonsOf(course)) {
    for (const item of itemsOfLesson(lesson, unit)) {
      byId.set(item.id, { item, lessonId: lesson.id, unitId: unit.id, trackId: track?.id ?? null })
    }
  }
  return byId
}

/**
 * Libellé d'une nature de contenu : « 12 points », « 1 forme ».
 *
 * `grammar` porte aussi bien une règle de langue (le cours `demo`) qu'un
 * fait philosophique isolé (les quatre cours de philosophie, voir
 * `content/philosophie.md`) : « point », déjà le nom du champ `points:` dans
 * le contenu, couvre les deux sans trancher pour l'un contre l'autre.
 */
export const KIND_LABELS: Record<LessonKind, { one: string; many: string }> = {
  vocab: { one: 'mot', many: 'mots' },
  grammar: { one: 'point', many: 'points' },
  conjugation: { one: 'forme', many: 'formes' },
}

export function countLabel(kind: LessonKind, count: number): string {
  const { one, many } = KIND_LABELS[kind]
  return `${count} ${count > 1 ? many : one}`
}

/**
 * Même libellé, mais pour une leçon dont on connaît le contenu — « 6 lettres »
 * là où le compte générique dirait « 6 mots ».
 *
 * Une carte de vocabulaire peut porter une lettre plutôt qu'un mot (c'est
 * ainsi que le cours de russe enseigne l'alphabet), et une leçon de l'unité
 * d'alphabet n'en contient alors que. Annoncer « 6 mots » sous six lettres
 * cyrilliques décrirait mal ce qui attend l'apprenant ; une leçon mixte, elle,
 * reste comptée en mots.
 */
export function lessonCountLabel(lesson: Lesson): string {
  const items = itemsOfLesson(lesson)
  if (lesson.kind === 'vocab' && lesson.vocab.every((entry) => entry.pos === 'lettre')) {
    return `${items.length} ${items.length > 1 ? 'lettres' : 'lettre'}`
  }
  return countLabel(lesson.kind, items.length)
}

/**
 * Les lettres qu'une unité enseigne, dans l'ordre où elle les enseigne —
 * `null` si elle n'en enseigne aucune (l'immense majorité des unités).
 *
 * Sert de sous-titre à sa carte dans la bibliothèque (voir `LibraryScreen`) :
 * pour une unité d'alphabet, les lettres elles-mêmes disent mieux ce qu'il y
 * a à apprendre qu'une phrase de description, et se lisent d'un coup d'œil.
 */
export function unitLetters(unit: Unit): string | null {
  const letters = unit.lessons.flatMap((lesson) =>
    lesson.kind === 'vocab' ? lesson.vocab.filter((entry) => entry.pos === 'lettre').map((entry) => entry.term) : [],
  )
  return letters.length > 0 ? letters.join(' ') : null
}

/**
 * `name` ne porte que la langue (« Anglais », « Russe ») ; ce qui identifiait
 * jusqu'ici un cours dans les libellés d'accessibilité — « Anglais B1» —
 * se recompose ici plutôt que de dupliquer le niveau dans `name`.
 */
export function courseLabel(course: { name: string; level?: string }): string {
  return course.level ? `${course.name} ${course.level}` : course.name
}

/** Un groupe de cours qui partagent la même langue apprise. */
export interface LanguageGroup {
  /** Code de la langue apprise (`learning`), qui distingue deux groupes. */
  learning: string
  name: string
  flag: string
  courses: ManifestEntry[]
}

/**
 * Regroupe les cours du sélecteur par langue apprise, sans réordonner : un
 * groupe apparaît à la position de son premier cours, et les cours d'un même
 * groupe gardent entre eux l'ordre du manifeste. C'est ce qui distingue les
 * niveaux d'une même langue (B1, B2, C1) sans dupliquer le drapeau et le nom
 * sur chaque ligne.
 */
export function groupCoursesByLanguage(courses: readonly ManifestEntry[]): LanguageGroup[] {
  const groups: LanguageGroup[] = []
  const byLearning = new Map<string, LanguageGroup>()

  for (const course of courses) {
    let group = byLearning.get(course.learning)
    if (!group) {
      group = { learning: course.learning, name: course.name, flag: course.flag, courses: [] }
      byLearning.set(course.learning, group)
      groups.push(group)
    }
    group.courses.push(course)
  }
  return groups
}

/**
 * Pistes dont les unités se rangent d'elles-mêmes par ordre alphabétique de
 * leur titre, quel que soit l'ordre de `units:` dans `course.yaml` : le
 * glossaire, où l'on cherche une notion par son nom. La compilation
 * (`tools/content/build.ts`) et l'éditeur visuel appliquent le même tri.
 */
export const ALPHABETICAL_TRACKS: ReadonlySet<string> = new Set(['glossaire'])

/** Tri alphabétique insensible à la casse et aux accents (Â se classe avec A). */
export function sortByTitle<T extends { title: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' }))
}

/**
 * Ordre d'une piste, déclaré par `order:` dans `course.yaml` : `chronological`
 * range les unités par la date que porte leur titre, en fin de titre et entre
 * parenthèses (« Le travail aliéné (1844) »), comme la piste Textes de Marx.
 */
export type TrackOrder = 'chronological'

/**
 * L'année d'un titre : la première année (quatre chiffres) de sa dernière
 * parenthèse, « (1857-1858) » donnant 1857 ; `null` si le titre n'en porte pas.
 */
export function titleYear(title: string): number | null {
  const groups = [...title.matchAll(/\(([^()]*)\)/g)]
  const last = groups.at(-1)?.[1]
  const year = last?.match(/\b(\d{4})\b/)
  return year ? Number(year[1]) : null
}

/**
 * Tri chronologique par l'année du titre ; tri stable, de sorte que des textes
 * de la même année gardent l'ordre de `units:` (celui de l'œuvre). Un titre
 * sans date passe en dernier : la compilation le refuse de toute façon.
 */
export function sortByDate<T extends { title: string }>(items: readonly T[]): T[] {
  const yearOf = (item: T) => titleYear(item.title) ?? Number.POSITIVE_INFINITY
  return [...items].sort((a, b) => yearOf(a) - yearOf(b))
}

/** Les unités d'une piste dans l'ordre où l'app les montre. */
export function orderTrackUnits<T extends { title: string }>(
  trackId: string,
  order: TrackOrder | undefined,
  units: readonly T[],
): T[] {
  if (ALPHABETICAL_TRACKS.has(trackId)) return sortByTitle(units)
  if (order === 'chronological') return sortByDate(units)
  return [...units]
}
