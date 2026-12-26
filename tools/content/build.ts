/**
 * Compilateur de contenu.
 *
 *   content/courses/<id>/course.yaml   → métadonnées, et agencement du cours
 *   content/courses/<id>/units/*.yaml  → une unité par fichier
 *
 * produit
 *
 *   public/content/<id>.json           → cours compilé, embarqué dans l'app
 *   public/content/manifest.json       → index des cours (sert aux mises à jour)
 *
 * Le champ `kind` (vocab / grammar / conjugation) n'est écrit qu'une fois, sur
 * la piste ; le compilateur le propage aux unités puis aux leçons avant de
 * valider. Les fichiers d'unités restent donc courts.
 *
 * Usage :
 *   npm run content:build     compile
 *   npm run content:check     valide sans écrire (utilisé par la CI)
 */
import { readdirSync, readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'
import { z } from 'zod'
import {
  courseSchema,
  subjectSchema,
  supergroupSchema,
  treatiseEntrySchema,
  unitColorSchema,
  unitSchema,
  workSchema,
  GAP,
  type ConjugationLesson,
  type Course,
  type GrammarLesson,
  type LessonKind,
  type Manifest,
  type SubjectGroup,
  type TreatiseEntry,
  type Unit,
  type VocabLesson,
  type Work,
} from '../../src/content/schema.ts'
import { allNodes, lessonsFromWork } from '../../src/content/work.ts'
import { findVocabGap } from '../../src/content/text.ts'
import { noteLinkTargets, noteTables, parseNotes, plainInline } from '../../src/content/notes.ts'
import {
  definitionRefs,
  definitionText,
  expandDefinitions,
  termsOf,
  textPassage,
  textsOf,
  type DefinitionSource,
} from '../../src/content/definitions.ts'
import {
  ALPHABETICAL_TRACKS,
  itemsOfCourse,
  itemsOfLesson,
  lessonsOf,
  resolveTableColumn,
  resolveTableRow,
  orderTrackUnits,
  tableIds,
  titleYear,
  tableKey,
  unitsOf as unitsOfCourse,
} from '../../src/content/course.ts'
import { lostInRewrite } from '../../src/screens/editor/richNotes.ts'
import { brokenHighlight } from '../../src/content/highlights.ts'
import {
  alphabetGatingRemarks,
  conjugationVerbRemarks,
  duplicateAcrossCourses,
  grammarPointRemarks,
  philosophyContentRemarks,
  vocabularyScopeRemarks,
} from './difficulty.ts'

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const contentDir = join(root, 'content', 'courses')
const outDir = join(root, 'public', 'content')
const checkOnly = process.argv.includes('--check')

/**
 * Le fichier course.yaml décrit l'ossature et référence les unités par
 * identifiant ; les unités elles-mêmes vivent dans units/.
 */
const courseFileSchema = z.discriminatedUnion('layout', [
  courseSchema.options[0].omit({ sections: true }).extend({
    sections: z
      .array(z.object({ id: z.string(), title: z.string(), units: z.array(z.string()).min(1) }))
      .min(1),
  }),
  courseSchema.options[1].omit({ tracks: true }).extend({
    tracks: z
      .array(
        z.object({
          id: z.string(),
          title: z.string(),
          subtitle: z.string().optional(),
          kind: z.enum(['vocab', 'grammar', 'conjugation']),
          color: unitColorSchema.default('teal'),
          icon: z.string().default('book'),
          dividerBefore: z.boolean().default(false),
          // Vide, une piste publie le squelette d'un niveau avant tout contenu.
          units: z.array(z.string()),
          // Grands groupes, qui réunissent des groupes d'unités.
          supergroups: z.array(supergroupSchema).optional(),
          // Index de référence pure (voir Plotin, piste Repérage) : entrées
          // écrites en clair ici, jamais renvoyées à units/ comme les leçons.
          entries: z.array(treatiseEntrySchema).optional(),
          // Liste de sujets (voir La vie, piste Sujets) : le nom d'un fichier
          // du dossier du cours, lu par `loadSubjects`.
          subjects: z.string().optional(),
          // Ordre des unités, sinon celui de `units:` (voir `orderTrackUnits`) :
          // `chronological` les range par la date de leur titre.
          order: z.enum(['chronological']).optional(),
        }),
      )
      .min(1),
  }),
])

class ContentError extends Error {}

/**
 * Signalements qui n'invalident pas le contenu mais méritent un regard.
 * Une traduction identique au terme, par exemple : défendable pour un
 * grand débutant (« bus » est le même mot), douteux au-delà.
 */
const warnings: string[] = []

function warn(where: string, message: string) {
  warnings.push(`${where} : ${message}`)
}

function reportWarnings() {
  if (warnings.length === 0) return
  console.log(`\n${warnings.length} remarque(s) :`)
  for (const line of warnings) console.log(`  · ${line}`)
}

function fail(file: string, message: string): never {
  throw new ContentError(`${file}\n    ${message}`)
}

function readYaml(file: string): unknown {
  try {
    return parseYaml(readFileSync(file, 'utf8'))
  } catch (error) {
    fail(file, `YAML illisible : ${(error as Error).message}`)
  }
}

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || '(racine)'} : ${issue.message}`)
    .join('\n    ')
}

/**
 * Un rappel que l'éditeur visuel ne saurait pas réécrire à l'identique (le
 * plus souvent une espace restée seule en gras entre deux couleurs) fait
 * échouer les tests, donc la CI : on le signale ici, avant de pousser.
 */
function checkNotesRewrite(file: string, raw: unknown, problems: string[]) {
  const lessons = (raw as { lessons?: { id?: string; notes?: unknown; passage?: { text?: unknown } }[] } | null)?.lessons
  if (!Array.isArray(lessons)) return
  for (const lesson of lessons) {
    const text = lesson?.passage?.text
    const broken = typeof text === 'string' ? brokenHighlight(text) : null
    if (broken !== null) {
      problems.push(
        `${file}\n    leçon "${lesson.id}" : surlignage du texte cité mal formé (un {couleur} jamais fermé, ou à cheval sur deux alinéas) :\n    ${broken}`,
      )
    }
    if (typeof lesson?.notes !== 'string') continue
    const lost = lostInRewrite(lesson.notes)
    if (lost === null) continue
    problems.push(
      `${file}\n    leçon "${lesson.id}" : l'éditeur ne saurait pas réécrire ce passage du rappel sans perdre une mise en forme ` +
        `(une espace seule en gras ? écrire **a** **b** plutôt que **a b** coupé par des couleurs) :\n    ${lost}`,
    )
  }
}

/** Propage la nature du contenu depuis la piste jusqu'aux leçons. */
function withKind(raw: unknown, kind: LessonKind): unknown {
  if (typeof raw !== 'object' || raw === null) return raw
  const unit = raw as Record<string, unknown>
  const lessons = Array.isArray(unit.lessons) ? unit.lessons : []
  return {
    ...unit,
    kind: unit.kind ?? kind,
    lessons: lessons.map((lesson) =>
      typeof lesson === 'object' && lesson !== null
        ? { ...(lesson as Record<string, unknown>), kind: (lesson as Record<string, unknown>).kind ?? unit.kind ?? kind }
        : lesson,
    ),
  }
}

/**
 * Une unité-œuvre n'écrit que son plan (`work`) : ses leçons, une par partie
 * de premier niveau, en sont dérivées ici, avant validation, pour être
 * contrôlées exactement comme des leçons écrites à la main. Un plan mal formé
 * est laissé tel quel : la validation de l'unité le signalera à sa place.
 */
function withWorkLessons(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw
  const unit = raw as Record<string, unknown>
  if (unit.work === undefined || unit.lessons !== undefined || typeof unit.id !== 'string') return raw
  const work = workSchema.safeParse(unit.work)
  if (!work.success) return raw
  return { ...unit, lessons: lessonsFromWork(unit.id, work.data) }
}

/**
 * Charge chaque fichier d'unité indépendamment des autres : une unité mal
 * formée ne doit pas empêcher de voir les problèmes des suivantes. Avant ce
 * correctif, la première erreur (YAML illisible, schéma invalide…) stoppait
 * la lecture du dossier et masquait tout le reste du cours ; c'est ainsi
 * qu'une coquille dans `m4.yaml` avait caché, une session durant, une
 * coquille indépendante dans `m5.yaml`, jamais signalée avant qu'on la
 * cherche à la main.
 */
function loadUnits(dir: string, kindOf: (unitId: string) => LessonKind): Map<string, Unit> {
  const unitsDir = join(dir, 'units')
  if (!existsSync(unitsDir)) fail(unitsDir, 'dossier units/ manquant')

  const units = new Map<string, Unit>()
  const problems: string[] = []

  for (const name of readdirSync(unitsDir).sort()) {
    if (!name.endsWith('.yaml') && !name.endsWith('.yml')) continue
    const file = join(unitsDir, name)
    const expected = basename(name).replace(/\.ya?ml$/, '')

    let raw: unknown
    try {
      raw = parseYaml(readFileSync(file, 'utf8'))
    } catch (error) {
      problems.push(`${file}\n    YAML illisible : ${(error as Error).message}`)
      continue
    }

    // À la seule vérification : la compilation, elle, ne doit pas bloquer le
    // déploiement pour une mise en forme.
    if (checkOnly) checkNotesRewrite(file, raw, problems)

    const parsed = unitSchema.safeParse(withKind(withWorkLessons(raw), kindOf(expected)))
    if (!parsed.success) {
      problems.push(`${file}\n    ${formatIssues(parsed.error)}`)
      continue
    }
    const unit = parsed.data

    if (unit.id !== expected) {
      problems.push(`${file}\n    l'identifiant "${unit.id}" ne correspond pas au fichier "${expected}"`)
      continue
    }
    if (units.has(unit.id)) {
      problems.push(`${file}\n    unité "${unit.id}" définie deux fois`)
      continue
    }
    units.set(unit.id, unit)
  }

  if (problems.length) fail(dir, problems.join('\n\n  '))
  return units
}


function buildCourse(courseId: string): Course {
  const dir = join(contentDir, courseId)
  const courseFile = join(dir, 'course.yaml')
  if (!existsSync(courseFile)) fail(courseFile, 'fichier course.yaml manquant')

  const meta = courseFileSchema.safeParse(readYaml(courseFile))
  if (!meta.success) fail(courseFile, formatIssues(meta.error))
  if (meta.data.id !== courseId) {
    fail(courseFile, `l'identifiant "${meta.data.id}" ne correspond pas au dossier "${courseId}"`)
  }

  // La nature du contenu d'une unité vient de la piste qui la référence ;
  // un parcours n'a pas de piste et ne contient que du vocabulaire.
  const kindByUnit = new Map<string, LessonKind>()
  if (meta.data.layout === 'library') {
    for (const track of meta.data.tracks) {
      for (const unitId of track.units) kindByUnit.set(unitId, track.kind)
    }
  }
  const units = loadUnits(dir, (unitId) => kindByUnit.get(unitId) ?? 'vocab')

  const used = new Set<string>()
  const take = (unitId: string, from: string): Unit => {
    const unit = units.get(unitId)
    if (!unit) fail(courseFile, `l'unité "${unitId}" est référencée par ${from} mais units/${unitId}.yaml n'existe pas`)
    if (used.has(unitId)) fail(courseFile, `l'unité "${unitId}" est référencée deux fois`)
    used.add(unitId)
    return unit
  }

  const assembled =
    meta.data.layout === 'library'
      ? {
          ...meta.data,
          tracks: meta.data.tracks.map(({ order, ...track }) => {
            const resolved = track.units.map((unitId) => take(unitId, `la piste "${track.id}"`))
            if (order === 'chronological') {
              const undated = resolved.filter((unit) => titleYear(unit.title) === null)
              if (undated.length) {
                fail(
                  courseFile,
                  `la piste "${track.id}" se range par date : ${undated.map((unit) => `"${unit.id}" (« ${unit.title} »)`).join(', ')} doit porter sa date en fin de titre, entre parenthèses, « … (1844) »`,
                )
              }
            }
            // Le glossaire se consulte comme un vrai glossaire, ses entrées
            // triées alphabétiquement plutôt que dans l'ordre où elles ont
            // été ajoutées ; une piste `order: chronological` se range par la
            // date des titres ; les autres gardent l'ordre déclaré (Idées suit
            // le texte source, Repérage l'ordre des Ennéades).
            const units = orderTrackUnits(track.id, order, resolved)
            if (track.subjects === undefined) return { ...track, units, subjects: undefined }
            const subjects = loadSubjects(join(dir, track.subjects))
            checkSubjects(join(dir, track.subjects), subjects, units.map((unit) => unit.id))
            return { ...track, units, subjects }
          }),
        }
      : {
          ...meta.data,
          sections: meta.data.sections.map((section) => ({
            ...section,
            units: section.units.map((unitId) => take(unitId, `la section "${section.id}"`)),
          })),
        }

  for (const unitId of units.keys()) {
    if (!used.has(unitId)) fail(join(dir, 'units', `${unitId}.yaml`), 'unité jamais référencée dans course.yaml')
  }

  const parsed = courseSchema.safeParse(assembled)
  if (!parsed.success) fail(courseFile, formatIssues(parsed.error))

  // Les unités archivées sont contrôlées comme les autres, puis retirées du
  // cours publié : l'application ne les voit pas, le dépôt les garde prêtes.
  const course = withDefinitions(parsed.data, dir)
  checkCoherence(course, dir)
  return withoutArchivedUnits(course)
}

/**
 * Fichier d'une liste de sujets : des groupes, chacun avec ses intitulés,
 * écrits en clair (une chaîne) ou, une fois traités, avec l'unité qui les
 * traite (`{ title, unit }`).
 */
const subjectsFileSchema = z.array(
  z
    .object({
      group: z.string().min(1),
      note: z.string().min(1).optional(),
      subjects: z.array(z.union([z.string().min(1), subjectSchema.strict()])).min(1),
    })
    .strict(),
)

function loadSubjects(file: string): SubjectGroup[] {
  if (!existsSync(file)) fail(file, 'fichier de sujets manquant')
  const read = subjectsFileSchema.safeParse(readYaml(file))
  if (!read.success) fail(file, formatIssues(read.error))
  return read.data.map(({ group, note, subjects }) => ({
    title: group,
    ...(note ? { note } : {}),
    subjects: subjects.map((subject) => (typeof subject === 'string' ? { title: subject } : subject)),
  }))
}

/**
 * Chaque sujet traité est une unité de la piste, et chaque unité de la piste
 * traite un sujet de la liste : sans quoi elle ne s'ouvrirait de nulle part.
 */
function checkSubjects(file: string, groups: readonly SubjectGroup[], units: readonly string[]) {
  const problems: string[] = []
  const seen = new Map<string, string>()
  const linked = new Set<string>()
  for (const group of groups) {
    for (const subject of group.subjects) {
      const where = seen.get(subject.title)
      if (where) problems.push(`le sujet « ${subject.title} » figure deux fois (${where}, ${group.title})`)
      seen.set(subject.title, group.title)
      if (!subject.unit) continue
      if (!units.includes(subject.unit)) problems.push(`le sujet « ${subject.title} » renvoie à l'unité "${subject.unit}", absente des units de la piste`)
      if (linked.has(subject.unit)) problems.push(`l'unité "${subject.unit}" traite plusieurs sujets`)
      linked.add(subject.unit)
    }
  }
  for (const unit of units) {
    if (!linked.has(unit)) problems.push(`l'unité "${unit}" ne traite aucun sujet de la liste (ajoutez-lui \`unit: ${unit}\`)`)
  }
  if (problems.length) fail(file, problems.join('\n    '))
}

const definitionsFileSchema = z.record(
  z.string(),
  z.union([
    z.string().min(1),
    z.object({ def: z.string().min(1), grec: z.string().min(1).optional(), notion: z.string().min(1).optional() }).strict(),
  ]),
)

/**
 * Les définitions du glossaire (`definitions.yaml`, voir `termEntrySchema`) :
 * chacune cite une entrée d'une piste de glossaire ; elles sont citées dans
 * les rappels par `[def]` ou `[def:id]`, remplacées ici par leur texte ; elles
 * tiennent lieu de sous-titre à l'entrée qui n'en a pas ; et elles forment,
 * avec la notion et le terme grec du titre, les `terms` de la piste, qui
 * nourrissent le grand exercice de révision.
 */
function withDefinitions(course: Course, dir: string): Course {
  const file = join(dir, 'definitions.yaml')
  const raw = existsSync(file) ? (readYaml(file) ?? {}) : {}
  const read = definitionsFileSchema.safeParse(raw)
  if (!read.success) fail(file, formatIssues(read.error))
  const sources = new Map<string, DefinitionSource>(Object.entries(read.data))
  const definitions = new Map([...sources].map(([id, source]) => [id, definitionText(source).trim()]))

  const glossaries = course.layout === 'library' ? course.tracks.filter((track) => ALPHABETICAL_TRACKS.has(track.id)) : []
  const glossaryUnits = new Set(glossaries.flatMap((track) => track.units.map((unit) => unit.id)))
  const problems: string[] = []
  for (const id of sources.keys()) {
    if (!glossaryUnits.has(id)) problems.push(`la définition "${id}" ne correspond à aucune entrée de glossaire`)
  }
  for (const [id, text] of definitions) {
    if (/^\p{Lu}/u.test(plainInline(text)) && !/^\p{Lu}\p{Lu}/u.test(plainInline(text))) {
      warn(`définition "${id}"`, 'commence par une majuscule : elle complète « la notion est … »')
    }
    if (/[.;:]\s*$/.test(text)) problems.push(`la définition "${id}" finit par un point : elle complète « la notion est … »`)
    if (definitionRefs(text).length) problems.push(`la définition "${id}" cite une définition : elle doit tenir seule`)
  }

  const expandUnit = (unit: Unit): Unit => {
    const lessons = unit.lessons.map((lesson) => {
      if (!('notes' in lesson) || !lesson.notes) return lesson
      for (const ref of definitionRefs(lesson.notes)) {
        const target = ref ?? unit.id
        if (!definitions.has(target)) {
          problems.push(`leçon "${lesson.id}" : [def${ref ? `:${ref}` : ''}] cite une définition absente de definitions.yaml ("${target}")`)
        }
      }
      return { ...lesson, notes: expandDefinitions(lesson.notes, unit.id, definitions) }
    })
    const definition = definitions.get(unit.id)
    const subtitle = unit.subtitle ?? (definition ? capitalize(plainInline(definition)) : undefined)
    return { ...unit, lessons, ...(subtitle ? { subtitle } : {}) } as Unit
  }

  let result: Course
  if (course.layout === 'library') {
    result = {
      ...course,
      tracks: course.tracks.map((track) => {
        const units = track.units.map(expandUnit)
        if (track.id === 'textes') {
          const live = units.filter((unit) => unit.status !== 'archived')
          const texts = textsOf(live)
          // Une piste qui a son repérage doit y faire entrer chaque texte : un
          // titre ou un sous-titre où le passage ne se lit pas l'en exclurait en silence.
          if (texts.length > 0) {
            for (const unit of live) {
              if (!textPassage(unit)) warn(`unité "${unit.id}"`, 'passage illisible (titre ou sous-titre) : absente du repérage des textes')
            }
          }
          return { ...track, units, ...(texts.length ? { texts } : {}) }
        }
        if (!ALPHABETICAL_TRACKS.has(track.id)) return { ...track, units }
        for (const unit of units) {
          if (unit.lessons.length > 0 && unit.status !== 'archived' && !definitions.has(unit.id)) {
            warn(`entrée "${unit.id}"`, 'pas de définition dans definitions.yaml : absente du survol et du grand exercice')
          }
        }
        const live = units.filter((unit) => unit.status !== 'archived')
        const terms = termsOf(live, sources)
        return { ...track, units, ...(terms.length ? { terms } : {}) }
      }),
    }
  } else {
    result = { ...course, sections: course.sections.map((section) => ({ ...section, units: section.units.map(expandUnit) })) }
  }
  if (problems.length) fail(file, problems.join('\n  '))
  return result
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * Le cours tel que l'application le reçoit : sans ses unités archivées (voir
 * `unitSchema.status`). Une section de parcours qui n'aurait plus d'unité
 * disparaît avec elles ; une piste de bibliothèque reste, vide, comme une
 * piste en préparation.
 */
function withoutArchivedUnits(course: Course): Course {
  const keep = (units: Unit[]) => units.filter((unit) => unit.status !== 'archived')
  if (course.layout === 'library') {
    return { ...course, tracks: course.tracks.map((track) => ({ ...track, units: keep(track.units) })) }
  }
  return {
    ...course,
    sections: course.sections.map((section) => ({ ...section, units: keep(section.units) })).filter((section) => section.units.length > 0),
  }
}

/** Règles qui dépassent la validation fichier par fichier. */
function checkCoherence(course: Course, dir: string) {
  const itemOwner = new Map<string, string>()
  const lessonIds = new Set<string>()
  const problems: string[] = []

  const unitIds = new Set(unitsOfCourse(course).map(({ unit }) => unit.id))
  for (const { unit } of unitsOfCourse(course)) {
    if (unit.work) checkWork(unit.id, unit.work, problems)
    checkNoteLinks(`unité "${unit.id}"`, unit.intro, unitIds, problems)
  }

  for (const { lesson, unit } of lessonsOf(course)) {
    if (lessonIds.has(lesson.id)) problems.push(`leçon "${lesson.id}" définie deux fois`)
    lessonIds.add(lesson.id)

    if (unit.kind !== lesson.kind) {
      problems.push(`leçon "${lesson.id}" de nature ${lesson.kind} dans une unité ${unit.kind}`)
    }

    checkNotesMarkup(lesson.id, 'notes' in lesson ? lesson.notes : undefined)
    checkNoteLinks(`leçon "${lesson.id}"`, 'notes' in lesson ? lesson.notes : undefined, unitIds, problems)
    if (lesson.kind === 'grammar') {
      for (const point of lesson.points) {
        if (noteLinkTargets(`${point.sentence} ${point.explanation ?? ''}`).length) {
          warn(`leçon "${lesson.id}"`, `renvoi [[…]] dans la carte "${point.id}" : les renvois ne vont que dans les rappels, une carte tient seule`)
        }
      }
    }
    if (lesson.kind === 'vocab') checkVocabLesson(lesson, problems, course.learning)
    if (lesson.kind === 'grammar') checkGrammarLesson(lesson, problems)
    if (lesson.kind === 'conjugation') checkConjugationLesson(lesson, problems, course.level ?? '')
  }

  for (const { lesson } of lessonsOf(course)) {
    for (const item of itemsOfLesson(lesson)) {
      const owner = itemOwner.get(item.id)
      if (owner) problems.push(`identifiant "${item.id}" déjà utilisé dans la leçon "${owner}"`)
      itemOwner.set(item.id, lesson.id)
    }
  }

  // Un cours qui enseigne un alphabet doit rester déchiffrable de bout en bout.
  const vocabLessons = lessonsOf(course)
    .map(({ lesson }) => lesson)
    .filter((lesson): lesson is VocabLesson => lesson.kind === 'vocab')
  for (const remark of alphabetGatingRemarks(vocabLessons)) warn(`cours "${course.id}"`, remark)

  for (const remark of checkVocabularyScope(course)) warn(`cours "${course.id}"`, remark)

  const grammarLessons = lessonsOf(course)
    .map(({ lesson }) => lesson)
    .filter((lesson): lesson is GrammarLesson => lesson.kind === 'grammar')
  for (const remark of philosophyContentRemarks(course.learning, grammarLessons)) warn(`cours "${course.id}"`, remark)

  if (course.layout === 'library') {
    for (const track of course.tracks) {
      if (track.entries) checkIndexTrack(track.id, track.entries, track.units.map((unit) => unit.id), problems)
    }
  }

  checkEmDashes(course)

  if (problems.length) fail(dir, problems.join('\n    '))
}

/**
 * Le plan d'une unité-œuvre : identifiants uniques, liens qui visent des
 * parties existantes, pas de relation (`rel`) sur la première partie d'un
 * niveau (aucune voisine ne la précède), et au moins une thèse par partie
 * sans sous-partie (un chapitre vide n'aurait rien à replacer dans le plan à
 * trous).
 */
function checkWork(unitId: string, work: Work, problems: string[]) {
  const where = `unité "${unitId}"`
  const ids = new Set<string>()
  for (const node of allNodes(work)) {
    if (ids.has(node.id)) problems.push(`${where} : partie "${node.id}" définie deux fois`)
    ids.add(node.id)
    if (node.parts.length === 0 && node.points.length === 0) {
      problems.push(`${where} : la partie "${node.id}" n'a ni sous-partie ni thèse`)
    }
    const first = node.parts[0]
    if (first?.rel) problems.push(`${where} : "${first.id}" ouvre son niveau, elle ne peut pas porter de relation (rel)`)
    for (const [field, text] of [['label', node.label], ['title', node.title], ['summary', node.summary]] as const) {
      if (text && hasUnquotedEmDash(text)) {
        warn(where, `partie "${node.id}" (${field}) contient un tiret cadratin (—) hors citation ; remplacez-le`)
      }
    }
  }
  for (const part of work.parts) {
    if (part.rel) problems.push(`${where} : "${part.id}" est une partie de premier niveau, sans relation (rel)`)
  }
  for (const link of work.links) {
    for (const end of [link.from, link.to]) {
      if (!ids.has(end)) problems.push(`${where} : le lien ${link.from} → ${link.to} vise une partie inconnue "${end}"`)
    }
  }
  const anchors = new Set<string>()
  for (const recap of work.recaps) {
    if (!ids.has(recap.at)) problems.push(`${where} : le rappel "${recap.label}" vise une partie inconnue "${recap.at}"`)
    if (anchors.has(recap.at)) problems.push(`${where} : deux rappels s'affichent avant la partie "${recap.at}"`)
    anchors.add(recap.at)
    if (plainInline(recap.notes).includes('*')) {
      warn(where, `rappel "${recap.label}" : un astérisque reste affiché, gras ou italique mal fermé`)
    }
    if (hasUnquotedEmDash(recap.notes)) warn(where, `rappel "${recap.label}" contient un tiret cadratin (—) hors citation ; remplacez-le`)
  }
}

/**
 * Un index de référence (voir `treatiseEntrySchema`) échappe au moteur de
 * leçons, donc aux contrôles ci-dessus : identifiants et repères doivent
 * rester cohérents à l'intérieur de la piste elle-même.
 */
function checkIndexTrack(trackId: string, entries: readonly TreatiseEntry[], units: readonly string[], problems: string[]) {
  const ids = new Set<string>()
  const positions = new Map<string, string>()
  const linked = new Map<string, string>()
  for (const entry of entries) {
    // Le cours d'un traité est une unité de la piste, ouverte depuis sa fiche.
    if (entry.unit) {
      if (!units.includes(entry.unit)) {
        problems.push(`piste "${trackId}" : l'entrée "${entry.id}" renvoie à l'unité "${entry.unit}", absente des units de la piste`)
      }
      const other = linked.get(entry.unit)
      if (other) problems.push(`piste "${trackId}" : l'unité "${entry.unit}" est le cours de "${other}" et de "${entry.id}"`)
      linked.set(entry.unit, entry.id)
    }
    if (ids.has(entry.id)) problems.push(`piste "${trackId}" : entrée "${entry.id}" définie deux fois`)
    ids.add(entry.id)

    const position = `${entry.ennead},${entry.numberInEnnead}`
    const owner = positions.get(position)
    if (owner) {
      problems.push(
        `piste "${trackId}" : entrées "${owner}" et "${entry.id}" partagent la même position (Ennéade ${entry.ennead}, n°${entry.numberInEnnead})`,
      )
    }
    positions.set(position, entry.id)
  }
}

const EM_DASH = '—'

/**
 * Le tiret cadratin d'une citation appartient à son auteur, pas au rédacteur :
 * on le garde entre guillemets français (voir content/philosophie.md), on ne
 * cherche donc le tiret qu'en dehors d'eux.
 */
function hasUnquotedEmDash(text: string): boolean {
  return text.replace(/«[^»]*»/g, '').includes(EM_DASH)
}

/**
 * Aucun champ de contenu ne doit porter de tiret cadratin (—) : consigne
 * app-wide, pas seulement philosophique (voir CLAUDE.md). Un aller-retour
 * de nettoyage a déjà été nécessaire une fois sur dix fichiers réécrits ;
 * ce contrôle attrape la régression dès la prochaine unité générée, plutôt
 * qu'au terme d'un passage de relecture séparé.
 */
function checkEmDashes(course: Course) {
  for (const { lesson } of lessonsOf(course)) {
    const fields: [string, string | undefined][] = [['le rappel (notes)', lesson.notes]]

    if (lesson.kind === 'vocab') {
      for (const v of lesson.vocab) {
        fields.push(
          [`mot "${v.id}" (term)`, v.term],
          [`mot "${v.id}" (translation)`, v.translation],
          [`mot "${v.id}" (hint)`, v.hint],
          [`mot "${v.id}" (example)`, v.example?.text],
          [`mot "${v.id}" (example.translation)`, v.example?.translation],
        )
        v.alt.forEach((a, i) => fields.push([`mot "${v.id}" (alt[${i}])`, a]))
      }
    }
    if (lesson.kind === 'grammar') {
      for (const p of lesson.points) {
        fields.push(
          [`point "${p.id}" (sentence)`, p.sentence],
          [`point "${p.id}" (answer)`, p.answer],
          [`point "${p.id}" (explanation)`, p.explanation],
          [`point "${p.id}" (translation)`, p.translation],
        )
        p.alt.forEach((a, i) => fields.push([`point "${p.id}" (alt[${i}])`, a]))
        p.options.forEach((o, i) => fields.push([`point "${p.id}" (options[${i}])`, o]))
      }
    }
    if (lesson.kind === 'conjugation') {
      for (const v of lesson.verbs) {
        fields.push([`verbe "${v.verb}" (translation)`, v.translation], [`verbe "${v.verb}" (note)`, v.note])
        for (const f of v.forms) {
          fields.push([`verbe "${v.verb}" forme "${f.person}" (answer)`, f.answer])
          f.alt.forEach((a, i) => fields.push([`verbe "${v.verb}" forme "${f.person}" (alt[${i}])`, a]))
        }
      }
    }

    // `passage.text` n'est pas contrôlé : c'est le texte de l'auteur, tout
    // entier une citation.
    for (const [where, text] of fields) {
      if (text && hasUnquotedEmDash(text)) {
        warn(`leçon "${lesson.id}"`, `${where} contient un tiret cadratin (—) hors citation ; remplacez-le (deux-points, virgule, parenthèses)`)
      }
    }
  }

  if (course.layout === 'library') {
    for (const track of course.tracks) {
      for (const entry of track.entries ?? []) {
        const fields: [string, string | undefined][] = [
          [`entrée "${entry.id}" (title)`, entry.title],
          [`entrée "${entry.id}" (summary)`, entry.summary],
        ]
        for (const [where, text] of fields) {
          if (text?.includes(EM_DASH)) {
            warn(`piste "${track.id}"`, `${where} contient un tiret cadratin (—) ; remplacez-le (deux-points, virgule, parenthèses)`)
          }
        }
      }
    }
  }
}

/**
 * Rassemble le lexique du cours, puis confronte grammaire et conjugaison à lui.
 *
 * Le contrôle ne vaut que pour un cours qui écrit dans un alphabet non latin :
 * ailleurs, le découpage en mots ne dirait rien de fiable (formes verbales
 * anglaises, apostrophes, traits d'union), et la contrainte n'a jamais été
 * posée pour ces cours-là. Voir `vocabularyScopeRemarks`.
 */
function checkVocabularyScope(course: Course): string[] {
  const lessons = lessonsOf(course).map(({ lesson }) => lesson)
  const vocab = lessons
    .filter((lesson): lesson is VocabLesson => lesson.kind === 'vocab')
    .flatMap((lesson) => lesson.vocab.map((entry) => entry.term))
  if (!vocab.some((term) => /\p{Script=Cyrillic}/u.test(term))) return []

  const conjugated: string[] = []
  const drilled: string[] = []
  const sentences: { where: string; text: string }[] = []

  for (const lesson of lessons) {
    if (lesson.kind === 'conjugation') {
      for (const verb of lesson.verbs) {
        conjugated.push(verb.verb)
        for (const form of verb.forms) conjugated.push(form.answer)
      }
    }
    if (lesson.kind === 'grammar') {
      for (const point of lesson.points) {
        drilled.push(point.answer, ...point.alt, ...point.options)
        sentences.push({ where: `point "${point.id}"`, text: point.sentence })
      }
    }
  }

  return vocabularyScopeRemarks({ vocab, conjugated, drilled }, sentences)
}

function checkVocabLesson(lesson: VocabLesson, problems: string[], learning: string) {
  if (lesson.vocab.length < 4) {
    problems.push(
      `leçon "${lesson.id}" : ${lesson.vocab.length} mot(s), il en faut au moins 4 pour l'exercice d'association`,
    )
  }

  const seen = new Set<string>()
  for (const vocab of lesson.vocab) {
    const key = vocab.term.toLowerCase()
    if (seen.has(key)) problems.push(`leçon "${lesson.id}" : le terme "${vocab.term}" apparaît deux fois`)
    seen.add(key)

    // Une carte « motif → motif » n'enseigne rien, et l'association afficherait
    // le même mot dans les deux colonnes. Défendable pour un grand débutant,
    // douteux au-delà : on signale sans bloquer.
    if (vocab.term.trim().toLowerCase() === vocab.translation.trim().toLowerCase()) {
      warn(
        `mot "${vocab.id}"`,
        `traduction identique au terme ("${vocab.term}") ; une traduction qui ` +
          'informe, avec la forme identique dans `alt`, ferait une meilleure carte',
      )
    }

    // L'infinitif anglais s'écrit avec « to » : la convention rend les cartes
    // comparables et guide la forme attendue à la saisie. Elle ne vaut que pour
    // l'anglais — l'infinitif russe (« есть ») ne porte aucune particule.
    if (learning === 'en' && vocab.pos === 'verbe' && !/^to\s/i.test(vocab.term)) {
      warn(`mot "${vocab.id}"`, `verbe noté sans « to » ("${vocab.term}")`)
    }

    if (vocab.example && !findVocabGap(vocab.example.text, vocab.term, vocab.gap)) {
      problems.push(
        `mot "${vocab.id}" : la phrase d'exemple ne contient ni "${vocab.term}" ni sa forme nue ; ` +
          "ajoutez un champ `gap` avec la forme exacte à masquer",
      )
    }
  }

  // Deux mots d'une même leçon qui acceptent la même réponse : la saisie ne
  // peut plus les distinguer, et le couple perd son intérêt.
  const accepted = new Map<string, string>()
  for (const vocab of lesson.vocab) {
    for (const answer of [vocab.translation, ...vocab.alt]) {
      const key = answer.trim().toLowerCase()
      const owner = accepted.get(key)
      if (owner && owner !== vocab.term) {
        warn(`leçon "${lesson.id}"`, `« ${answer} » est accepté pour « ${owner} » et « ${vocab.term} »`)
      }
      accepted.set(key, vocab.term)
    }
  }

  // Le QCM « quel mot convient ici ? » (cue `sentence`, voir exercises.ts)
  // montre la traduction entière de l'exemple et attend un seul mot en
  // retour : ça suppose que l'exemple a été construit pour ce mot-là. Deux
  // mots qui partagent le même exemple — un dialogue à deux répliques recopié
  // sur ses deux locuteurs, par exemple — font alors deviner un mot dont la
  // traduction affichée ne couvre que la moitié du sens.
  const examples = new Map<string, string>()
  for (const vocab of lesson.vocab) {
    if (!vocab.example) continue
    const key = `${vocab.example.text.trim().toLowerCase()} ${vocab.example.translation.trim().toLowerCase()}`
    const owner = examples.get(key)
    if (owner && owner !== vocab.term) {
      problems.push(
        `mot "${vocab.id}" : son exemple est identique à celui de « ${owner} » ; ` +
          'le QCM « quel mot convient ici ? » ne peut plus distinguer lequel des deux la traduction affichée désigne',
      )
    }
    examples.set(key, vocab.term)
  }
}

/**
 * Une forme citée entre accents graves doit tenir sur une seule ligne.
 *
 * Le repli du YAML est recollé pour la prose et les pièges, mais pas à la
 * frontière entre une règle et son exemple indenté : les deux moitiés y
 * deviennent des champs distincts, chacune avec un accent grave orphelin, que
 * l'apprenant voit alors s'afficher tel quel.
 */
function checkNotesMarkup(lessonId: string, notes: string | undefined) {
  if (!notes) return
  for (const block of parseNotes(notes)) {
    if (block.kind !== 'rules') continue
    for (const rule of block.rules) {
      for (const [field, text] of [['règle', rule.body], ['exemple', rule.example]] as const) {
        if (text && (text.match(/`/g)?.length ?? 0) % 2 === 1) {
          warn(
            `leçon "${lessonId}"`,
            `accent grave orphelin dans ${field} « ${text.slice(0, 48)}… » : une forme citée ` +
              "ne doit pas être coupée par un repli de ligne, elle s'afficherait avec ses accents graves",
          )
        }
      }
    }
  }
}

/** Un renvoi `[[id|texte]]` doit viser une unité du même cours (voir `NoteRefSheet`). */
function checkNoteLinks(where: string, text: string | undefined, unitIds: ReadonlySet<string>, problems: string[]) {
  if (!text) return
  for (const target of noteLinkTargets(text)) {
    if (!unitIds.has(target)) problems.push(`${where} : le renvoi [[${target}|…]] vise une unité absente du cours`)
  }
}

function checkGrammarLesson(lesson: GrammarLesson, problems: string[]) {
  // Une leçon de texte joue ses cartes une à une, dans l'ordre (voir
  // `buildPassageSession`) : aucun bloc à remplir, un paragraphe court, une
  // ouverture, peuvent n'en porter qu'une seule.
  if (lesson.points.length < 3 && !lesson.passage && !lesson.diagrams?.length) {
    problems.push(`leçon "${lesson.id}" : ${lesson.points.length} point(s), il en faut au moins 3`)
  }

  for (const point of lesson.points) {
    if (!point.sentence.includes(GAP)) {
      problems.push(`point "${point.id}" : la phrase doit contenir le marqueur ${GAP}`)
    }
    if (point.options.length > 0 && !point.options.includes(point.answer)) {
      problems.push(`point "${point.id}" : la réponse "${point.answer}" ne figure pas dans les options proposées`)
    }
    if (point.options.length === 1) {
      problems.push(`point "${point.id}" : une seule option proposée, il en faut au moins 2 ou aucune`)
    }

    // Un distracteur doit être faux pour la raison qu'enseigne le point ;
    // sinon l'exercice se résout sans la règle (voir difficulty.ts).
    for (const remark of grammarPointRemarks(point)) warn(`leçon "${lesson.id}"`, remark)
  }
  checkTableSettings(lesson)
  checkDiagrams(lesson, problems)
}

/**
 * Les schémas d'une leçon (voir `diagramSchema`) : une image présente sous
 * `public/`, et des points qui ne se superposent pas, sans quoi on ne
 * pourrait pas toucher l'un sans l'autre. Deux points peuvent porter la même
 * étiquette (deux « états de choses ») : à situer, l'un vaut l'autre.
 */
function checkDiagrams(lesson: GrammarLesson, problems: string[]) {
  for (const diagram of lesson.diagrams ?? []) {
    const where = `leçon "${lesson.id}", schéma "${diagram.id}"`
    if (!existsSync(join(root, 'public', diagram.image))) problems.push(`${where} : image introuvable, public/${diagram.image}`)
    diagram.points.forEach((point, index) => {
      for (const other of diagram.points.slice(index + 1)) {
        if (Math.hypot(point.x - other.x, point.y - other.y) < 3) {
          warn(where, `les points "${point.id}" et "${other.id}" se touchent presque`)
        }
      }
    })
  }
}

/**
 * Les exercices choisis pour les tableaux (`tables:`) : un réglage qui ne
 * désigne plus aucun tableau (en-tête changé dans le rappel), ou une colonne
 * qui n'existe pas, est ignoré, et le tableau reprend ses exercices tirés
 * seuls. Une remarque plutôt qu'une erreur : l'éditeur peut laisser un
 * réglage en suspens le temps d'une retouche.
 */
function checkTableSettings(lesson: GrammarLesson) {
  if (!lesson.tables) return
  const tables = noteTables(lesson.notes ?? '')
  const ids = tableIds(lesson.id, tables)
  const keys = ids.map((id) => (id ? tableKey(lesson.id, id) : null))
  const seen = new Set<string>()
  for (const settings of lesson.tables) {
    if (seen.has(settings.table)) warn(`leçon "${lesson.id}"`, `tables : « ${settings.table} » réglé deux fois, seul le premier compte`)
    seen.add(settings.table)
    const index = keys.indexOf(settings.table)
    if (index === -1) {
      warn(
        `leçon "${lesson.id}"`,
        `tables : aucun tableau du rappel n'a pour en-tête « ${settings.table} » (en-têtes : ${
          keys.filter(Boolean).join(', ') || 'aucun'
        }) ; réglage ignoré`,
      )
      continue
    }
    for (const exercise of settings.exercises) {
      if (resolveTableColumn(tables[index]!, exercise.column) === null) {
        warn(`leçon "${lesson.id}"`, `tables « ${settings.table} » : pas de colonne « ${exercise.column} » ; exercice ignoré`)
      }
      if (exercise.row !== undefined && resolveTableRow(tables[index]!, exercise.row) === null) {
        warn(`leçon "${lesson.id}"`, `tables « ${settings.table} » : pas de ligne « ${exercise.row} » ; la case se tire au hasard`)
      }
    }
  }
}

function checkConjugationLesson(lesson: ConjugationLesson, problems: string[], courseLevel: string) {
  const total = lesson.verbs.reduce((count, verb) => count + verb.forms.length, 0)
  if (total < 4) {
    problems.push(`leçon "${lesson.id}" : ${total} forme(s), il en faut au moins 4 pour l'exercice d'association`)
  }

  for (const verb of lesson.verbs) {
    const persons = new Set<string>()
    for (const form of verb.forms) {
      if (persons.has(form.person)) {
        problems.push(`verbe "${verb.verb}" (${verb.tense}) : la personne "${form.person}" apparaît deux fois`)
      }
      persons.add(form.person)
    }

    // Deux formes qu'un seul mot sépare font une paire d'association triviale.
    for (const remark of conjugationVerbRemarks(verb, courseLevel)) warn(`leçon "${lesson.id}"`, remark)
  }
}

/**
 * Ce qu'un cours ne peut pas voir seul : les phrases qu'un niveau reprend au
 * niveau voisin. Un cours archivé sert de référence historique et n'entre pas
 * dans la comparaison.
 */
function checkAcrossCourses(courses: readonly Course[]) {
  const sentences: { courseId: string; where: string; sentence: string }[] = []

  for (const course of courses) {
    if (course.status === 'archived') continue
    for (const { lesson } of lessonsOf(course)) {
      if (lesson.kind === 'grammar') {
        for (const point of lesson.points) {
          sentences.push({ courseId: course.id, where: point.id, sentence: point.sentence })
        }
      }
      // Les exemples des cartes de cours se recopient aussi d'un niveau à l'autre.
      for (const line of (lesson.notes ?? '').split('\n')) {
        const trimmed = line.trim().replace(/^[—!]\s*/, '')
        if (/^[A-Z][^.!?]*[.!?]$/.test(trimmed) && !/[àâçéèêëîïôûùü«»]/i.test(trimmed)) {
          sentences.push({ courseId: course.id, where: `${lesson.id} (carte)`, sentence: trimmed })
        }
      }
    }
  }

  for (const remark of duplicateAcrossCourses(sentences)) warn('entre cours', remark)
}

function main() {
  if (!existsSync(contentDir)) {
    console.error(`Aucun contenu trouvé dans ${contentDir}`)
    process.exit(1)
  }

  const courseIds = readdirSync(contentDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

  const courses: Course[] = []
  const errors: string[] = []

  for (const id of courseIds) {
    try {
      courses.push(buildCourse(id))
    } catch (error) {
      if (error instanceof ContentError) errors.push(error.message)
      else throw error
    }
  }

  if (errors.length) {
    console.error(`\n✗ Contenu invalide (${errors.length} cours en erreur) :\n`)
    for (const message of errors) console.error(`  ${message}\n`)
    process.exit(1)
  }

  checkAcrossCourses(courses)

  if (courses.every((course) => course.status === 'archived')) {
    console.error('\n✗ Tous les cours sont archivés : l\'application n\'aurait rien à proposer.')
    process.exit(1)
  }

  const manifest: Manifest = {
    generatedAt: new Date().toISOString(),
    courses: courses.map((course) => ({
      id: course.id,
      name: course.name,
      learning: course.learning,
      known: course.known,
      flag: course.flag,
      level: course.level,
      tagline: course.tagline,
      layout: course.layout,
      status: course.status,
      default: course.default,
      version: course.version,
      file: `${course.id}.json`,
      itemCount: itemsOfCourse(course).length,
      lessonCount: lessonsOf(course).length,
    })),
  }

  for (const entry of manifest.courses) {
    const badge = entry.status === 'archived' ? ' (archivé)' : ''
    console.log(
      `  ✓ ${entry.id}  v${entry.version}  ${entry.layout}  ${entry.lessonCount} leçons, ${entry.itemCount} éléments${badge}`,
    )
  }

  if (checkOnly) {
    reportWarnings()
    console.log('\nContenu valide.')
    return
  }

  mkdirSync(outDir, { recursive: true })
  for (const course of courses) {
    writeFileSync(join(outDir, `${course.id}.json`), JSON.stringify(course), 'utf8')
  }
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8')
  reportWarnings()
  console.log(`\nÉcrit dans public/content/`)
}

main()
