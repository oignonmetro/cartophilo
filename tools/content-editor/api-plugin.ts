import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ServerResponse } from 'node:http'
import type { Plugin, Connect } from 'vite'
import { parseDocument, Document, Pair, Scalar, YAMLSeq, YAMLMap, isMap, isScalar } from 'yaml'
import { importQuizletRows, importTextUnitRows } from '../content/quizletImport.ts'
import { pointProblems, tidyLine, tidyPoint, tidyText } from '../content/tidy.ts'
import { ALPHABETICAL_TRACKS, asideKey, orderTrackUnits } from '../../src/content/course.ts'

/**
 * API de développement pour l'éditeur de contenu : lit et réécrit les
 * fichiers `content/courses/**` du dépôt directement, en préservant leur
 * mise en forme YAML (commentaires, style bloc des `notes:`) grâce à
 * l'API Document de `yaml` plutôt qu'un aller-retour parse/stringify naïf,
 * qui perdrait tout ça.
 *
 * N'existe qu'en `vite dev` (jamais bundlé, jamais exposé en prod) : c'est
 * un outil local, pas une fonctionnalité de l'app.
 */

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const contentDir = join(root, 'content', 'courses')

interface TreeLesson {
  id: string
  title: string
  /** Repère d'une leçon de texte (« §1 », « Introduction ») ; `null` ailleurs. */
  label: string | null
  /** Clé de la parenthèse dont la leçon fait partie (voir `aside` dans `lessonSchema`). */
  aside: string | null
}

interface TreeUnit {
  id: string
  title: string
  group: string | null
  /** Unité de texte : au moins une de ses leçons porte un `passage`. */
  isText: boolean
  lessons: TreeLesson[]
}

interface TreeTrack {
  id: string
  title: string
  kind: string
  units: TreeUnit[]
  supergroups: { title: string; groups: string[] }[]
  sorted: boolean
}

interface TreeCourse {
  id: string
  name: string
  tracks: TreeTrack[]
}

/**
 * Un point de grammaire tel que renvoyé/reçu par l'API — mêmes champs que
 * `grammarPointSchema` (`src/content/schema.ts`), sans `options` ni
 * `translation` : l'éditeur ne les touche jamais, voir `content/philosophie.md`
 * (jamais renseignés sur un point de grammaire philosophique).
 */
interface PointDTO {
  id: string
  sentence: string
  answer: string
  alt: string[]
  explanation?: string
  /** Repère de fragment d'une carte-citation (« 1/3 »), leçons de texte seulement. */
  fragment?: string
  /** Genre de la carte quand la phrase ne le dit pas (voir `isCitation`) : carte-citation ou carte-explication. */
  citation?: boolean
}

/** Le paragraphe cité d'une leçon de texte ; `text` vide pour une introduction. */
interface PassageDTO {
  label: string
  text: string
  /** L'ouvrage cité, seulement utile dans une unité qui en articule plusieurs (voir `passageSchema.source`). */
  source?: string
  /** Intitulé de la partie d'un paragraphe découpé en parties (voir `passageSchema.part`). */
  part?: string
}

/** Une leçon à créer d'un coup, avec son contenu (voir `POST /api/lessons`). */
interface NewLessonDTO {
  title: string
  notes?: string
  passage?: PassageDTO
  points: Omit<PointDTO, 'id'>[]
}

function readYamlDoc(path: string): Document {
  return parseDocument(readFileSync(path, 'utf8'))
}

/**
 * Réécrit un document YAML entier (pas seulement le nœud modifié : `toString`
 * régénère tout le fichier) avec le style déjà en usage dans le contenu du
 * dépôt : jamais d'espace dans un tableau en flux (`alt: ["a", "b"]`), jamais
 * de retour à la ligne forcé (`lineWidth: 0`, une leçon existante pliée à la
 * main resterait sinon coincée sur une seule longue ligne dès son premier
 * passage par l'éditeur).
 *
 * `indentSeq` diffère selon le fichier, et il faut le préciser au bon
 * endroit plutôt que de le fixer une bonne fois ici : un fichier d'unité
 * écrit ses listes (`lessons:`, `points:`…) sans indentation propre
 * (`lessons:\n- id: …`, le défaut ici), alors que chaque `course.yaml`
 * indente les siennes (`tracks:\n  - id: …`, le défaut de la bibliothèque
 * `yaml`, à demander explicitement). Se tromper de style reformate tout le
 * fichier au passage, pour un seul champ changé.
 */
function writeYamlDoc(path: string, doc: Document, opts: { indentSeq?: boolean } = {}): void {
  const indentSeq = opts.indentSeq ?? false
  writeFileSync(path, doc.toString({ lineWidth: 0, flowCollectionPadding: false, indentSeq }), 'utf8')
}

function courseIds(): string[] {
  return readdirSync(contentDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
}

function buildTree(): TreeCourse[] {
  const courses: TreeCourse[] = []

  for (const courseId of courseIds()) {
    const courseFile = join(contentDir, courseId, 'course.yaml')
    let courseDoc: Document
    try {
      courseDoc = readYamlDoc(courseFile)
    } catch {
      continue
    }
    // `Document.get` renvoie le nœud `yaml` (YAMLSeq/YAMLMap), pas un
    // tableau/objet JS : `.toJS()` convertit tout le document d'un coup, ce
    // qui suffit pour la simple lecture de l'arborescence (la préservation
    // du style ne compte que pour l'écriture, voir le PUT plus bas).
    const courseData = courseDoc.toJS() as Record<string, unknown>
    const name = String(courseData.name ?? courseId)
    if (courseData.layout !== 'library') continue // les sections `path` n'ont pas encore de contenu réel

    const tracksData = Array.isArray(courseData.tracks) ? (courseData.tracks as Record<string, unknown>[]) : []
    const tracks: TreeTrack[] = []
    for (const t of tracksData) {
      const unitIds = Array.isArray(t.units) ? (t.units as string[]) : []
      const units: TreeUnit[] = []
      for (const unitId of unitIds) {
        const unitFile = join(contentDir, courseId, 'units', `${unitId}.yaml`)
        let unitData: Record<string, unknown>
        try {
          unitData = readYamlDoc(unitFile).toJS() as Record<string, unknown>
        } catch {
          continue
        }
        const lessonsData = Array.isArray(unitData.lessons) ? (unitData.lessons as Record<string, unknown>[]) : []
        const lessons: TreeLesson[] = lessonsData.map((l) => ({
          id: String(l.id),
          title: String(l.title ?? l.id),
          label: l.passage ? String((l.passage as Record<string, unknown>).label ?? '') : null,
          aside: asideKey(
            l.passage ? String((l.passage as Record<string, unknown>).label ?? '') : null,
            l.aside ? String(l.aside) : null,
            String(l.title ?? ''),
          ),
        }))
        units.push({
          id: unitId,
          title: String(unitData.title ?? unitId),
          group: unitData.group ? String(unitData.group) : null,
          isText: lessonsData.some((l) => Boolean(l.passage)),
          lessons,
        })
      }
      const id = String(t.id)
      // Même ordre que dans l'app : le glossaire par titre, une piste
      // `order: chronological` par la date des titres (voir `orderTrackUnits`).
      tracks.push({
        id,
        title: String(t.title ?? t.id),
        kind: String(t.kind ?? 'grammar'),
        units: orderTrackUnits(id, t.order === 'chronological' ? 'chronological' : undefined, units),
        supergroups: (t.supergroups ?? []) as TreeTrack['supergroups'],
        sorted: ALPHABETICAL_TRACKS.has(id) || t.order === 'chronological',
      })
    }
    courses.push({ id: courseId, name, tracks })
  }

  return courses
}

/** Trouve l'index d'une leçon dans le tableau `lessons` d'un document d'unité. */
function findLessonIndex(unitDoc: Document, lessonId: string): number {
  const lessons = (unitDoc.toJS() as Record<string, unknown>).lessons
  if (!Array.isArray(lessons)) return -1
  return (lessons as Record<string, unknown>[]).findIndex((lesson) => lesson.id === lessonId)
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

/** Chaîne entre guillemets doubles, le style déjà en usage dans tout le contenu. */
function dq(value: string): Scalar {
  const scalar = new Scalar(value)
  scalar.type = Scalar.QUOTE_DOUBLE
  return scalar
}

/** `alt: ["…", "…"]` en flux sur une ligne, ou `alt: []` si vide — jamais en bloc. */
function altSeq(values: string[]): YAMLSeq {
  const seq = new YAMLSeq()
  seq.flow = true
  for (const value of values) seq.items.push(dq(value))
  return seq
}

/** Construit le nœud d'un point tout neuf, avec le style de guillemets déjà en usage. */
function buildPointNode(point: PointDTO): YAMLMap {
  const map = new YAMLMap()
  map.set('id', point.id)
  if (point.fragment) map.set('fragment', dq(point.fragment))
  map.set('sentence', dq(point.sentence))
  map.set('answer', dq(point.answer))
  map.set('alt', altSeq(point.alt))
  if (point.explanation) map.set('explanation', dq(point.explanation))
  if (point.citation !== undefined) map.set('citation', point.citation)
  return map
}

/**
 * Applique la liste de points reçue à la `YAMLSeq` existante : un point dont
 * l'id existe déjà voit ses champs mis à jour en place (ce qui préserve le
 * style du nœud existant, comme pour `notes` plus bas) ; un id absent du
 * document est un point tout neuf, créé avec le style de guillemets déjà en
 * usage ; un id présent dans le document mais absent de la liste reçue a été
 * supprimé côté éditeur. L'ordre final suit celui de la liste reçue — un
 * simple réordonnancement ne recrée donc aucun nœud, il ne fait que
 * réordonner les mêmes.
 */
function syncPoints(seq: YAMLSeq, points: PointDTO[]): void {
  const existingById = new Map<string, unknown>()
  for (const item of seq.items) {
    if (isMap(item)) existingById.set(String(item.get('id')), item)
  }

  seq.items = points.map((point) => {
    const existing = existingById.get(point.id)
    if (existing && isMap(existing)) {
      setScalar(existing, 'sentence', point.sentence)
      setScalar(existing, 'answer', point.answer)
      existing.set('alt', altSeq(point.alt))
      if (point.explanation) setScalar(existing, 'explanation', point.explanation)
      else existing.delete('explanation')
      if (point.fragment) setScalar(existing, 'fragment', point.fragment)
      else existing.delete('fragment')
      if (point.citation !== undefined) existing.set('citation', point.citation)
      else existing.delete('citation')
      return existing
    }
    return buildPointNode(point)
  })
}

/**
 * Pose ou retire le `group` d'une unité. Un groupe neuf se range juste après
 * le sous-titre (ou le titre), là où les unités écrites à la main le portent,
 * plutôt qu'en fin de fichier, après les leçons. Renvoie vrai si le fichier
 * a changé.
 */
function setUnitGroup(root: YAMLMap, group: string | null): boolean {
  const current = root.get('group')
  const now = current == null ? null : String(current)
  if (now === group) return false
  if (group === null) {
    root.delete('group')
    return true
  }
  if (root.has('group')) {
    setScalar(root, 'group', group)
    return true
  }
  const after = ['subtitle', 'title', 'id']
    .map((key) => root.items.findIndex((pair) => isScalar(pair.key) && pair.key.value === key))
    .find((index) => index !== -1)
  root.items.splice((after ?? -1) + 1, 0, new Pair(new Scalar('group'), dq(group)))
  return true
}

/** Modifie la valeur d'un scalaire existant en place, plutôt que de le remplacer. */
/**
 * Met la leçon entre parenthèses (`aside: <clé>`, juste après son titre) ou
 * l'en sort (`null` retire la clef).
 */
function setAside(doc: Document, lessonIdx: number, aside: string | null): void {
  const lesson = doc.getIn(['lessons', lessonIdx], true)
  if (!isMap(lesson)) return
  lesson.delete('aside')
  if (!aside) return
  const titleIdx = lesson.items.findIndex((pair) => String((pair.key as Scalar | string)?.toString()) === 'title')
  const pair = doc.createPair('aside', aside)
  if (titleIdx === -1) lesson.items.push(pair)
  else lesson.items.splice(titleIdx + 1, 0, pair)
}

function setScalar(map: YAMLMap, key: string, value: string): void {
  const node = map.get(key, true) as { value: unknown } | undefined
  if (node && typeof node === 'object' && 'value' in node) node.value = value
  else map.set(key, dq(value))
}

/**
 * Écrit `notes`, en choisissant le style bloc (`|`) dès que le texte tient
 * sur plusieurs lignes — celui qu'un rappel écrit à la main prend toujours,
 * et le seul lisible une fois relu tel quel. Sans ce choix explicite, une
 * leçon créée depuis l'éditeur (voir `buildNewLessonNode`) démarre avec un
 * `notes: ''` en guillemets, et le premier rappel un peu long qu'on y tape
 * resterait figé dans ce même style — une longue ligne entre guillemets,
 * les retours à la ligne échappés en `\n`, illisible à la main.
 */
function setNotes(doc: Document, lessonIdx: number, notes: string): void {
  const wantsBlock = notes.includes('\n')
  const existing = doc.getIn(['lessons', lessonIdx, 'notes'], true)
  if (existing instanceof Scalar) {
    existing.value = notes
    existing.type = wantsBlock ? Scalar.BLOCK_LITERAL : undefined
    return
  }
  const scalar = new Scalar(notes)
  if (wantsBlock) scalar.type = Scalar.BLOCK_LITERAL
  doc.setIn(['lessons', lessonIdx, 'notes'], scalar)
}

/**
 * Écrit le `passage` d'une leçon de texte : son repère, et son texte s'il y
 * en a un (une leçon d'introduction n'en a pas, voir `passageSchema`). Le
 * texte passe en style bloc dès qu'il compte plusieurs alinéas, comme
 * `notes` (voir `setNotes`).
 */
function passageNode(passage: PassageDTO): YAMLMap {
  const map = new YAMLMap()
  map.set('label', dq(passage.label))
  const text = passage.text.trim()
  if (text) {
    const scalar = new Scalar(text)
    scalar.type = text.includes('\n') ? Scalar.BLOCK_LITERAL : Scalar.QUOTE_DOUBLE
    map.set('text', scalar)
  }
  if (passage.source?.trim()) map.set('source', dq(passage.source.trim()))
  if (passage.part?.trim()) map.set('part', dq(passage.part.trim()))
  return map
}

function setPassage(doc: Document, lessonIdx: number, passage: PassageDTO): void {
  const lesson = doc.getIn(['lessons', lessonIdx], true)
  if (!isMap(lesson)) return
  // Remis à sa place habituelle, juste avant `points`, pour que le fichier
  // reste lisible à la main dans l'ordre titre, rappel, texte, cartes.
  lesson.delete('passage')
  const node = passageNode(passage)
  const pointsIdx = lesson.items.findIndex((pair) => String((pair.key as Scalar | string)?.toString()) === 'points')
  const pair = doc.createPair('passage', node)
  if (pointsIdx === -1) lesson.items.push(pair)
  else lesson.items.splice(pointsIdx, 0, pair)
}

/** Les exercices choisis pour un tableau du rappel (voir `lessonTableSchema`). */
interface LessonTableDTO {
  table: string
  exercises: { kind: 'order' | 'bank' | 'cell'; column: string | number; row?: string | number }[]
}

/**
 * Écrit `tables:` juste après `notes`, dont il règle les tableaux ; un
 * exercice par ligne (`{ kind: bank, column: Lieu }`), pour que la liste se
 * relise d'un coup d'œil. Une liste vide retire la clef : les tableaux
 * reprennent leurs exercices tirés seuls.
 */
function setTables(doc: Document, lessonIdx: number, tables: LessonTableDTO[]): void {
  const lesson = doc.getIn(['lessons', lessonIdx], true)
  if (!isMap(lesson)) return
  lesson.delete('tables')
  if (tables.length === 0) return
  const node = doc.createNode(tables) as YAMLSeq
  for (const entry of node.items) {
    const exercises = isMap(entry) ? entry.get('exercises', true) : null
    if (exercises instanceof YAMLSeq) for (const item of exercises.items) if (isMap(item)) item.flow = true
  }
  const notesIdx = lesson.items.findIndex((pair) => String((pair.key as Scalar | string)?.toString()) === 'notes')
  const pair = doc.createPair('tables', node)
  if (notesIdx === -1) lesson.items.push(pair)
  else lesson.items.splice(notesIdx + 1, 0, pair)
}

const slugPattern = /^[a-z0-9][a-z0-9-]*$/

/**
 * Dérive un identifiant d'unité à partir de son titre : minuscules, accents
 * retirés, tout ce qui n'est pas `a-z0-9` réduit à un tiret unique, jamais de
 * tiret en tête ni en queue — le format qu'exige `slugPattern`. Un titre qui
 * ne laisserait aucun caractère exploitable (uniquement des accents ou de la
 * ponctuation) retombe sur `unite` plutôt que de produire un identifiant vide.
 */
function slugify(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slugPattern.test(slug) ? slug : 'unite'
}

/**
 * Un identifiant d'unité unique dans le cours, dérivé du titre par `slugify`
 * : ajoute `-2`, `-3`… au premier qui entrerait en collision, avec une unité
 * déjà référencée dans `course.yaml` ou un fichier déjà présent sur disque
 * (une unité retirée de `course.yaml` sans que son fichier soit supprimé,
 * par exemple).
 */
function uniqueUnitId(course: string, title: string, tracksData: Record<string, unknown>[]): string {
  const used = new Set<string>()
  for (const t of tracksData) {
    for (const unitId of Array.isArray(t.units) ? (t.units as string[]) : []) used.add(unitId)
  }
  const base = slugify(title)
  let id = base
  let n = 2
  while (used.has(id) || existsSync(join(contentDir, course, 'units', `${id}.yaml`))) {
    id = `${base}-${n}`
    n++
  }
  return id
}

/** Le champ qui porte le contenu d'une leçon, selon la nature héritée de sa piste. */
function lessonContentKey(kind: string): 'vocab' | 'verbs' | 'points' {
  if (kind === 'vocab') return 'vocab'
  if (kind === 'conjugation') return 'verbs'
  return 'points'
}

/**
 * Nature (`vocab`/`grammar`/`conjugation`) de la piste qui référence cette
 * unité dans `course.yaml` — une leçon en hérite pour savoir sous quel champ
 * ranger son contenu (voir `lessonContentKey`). `grammar` par défaut si la
 * piste reste introuvable : c'est la nature de tout le contenu philosophique
 * actif (voir `content/philosophie.md`).
 */
function findTrackKindForUnit(courseId: string, unitId: string): string {
  try {
    const tracks = (readYamlDoc(join(contentDir, courseId, 'course.yaml')).toJS() as Record<string, unknown>).tracks
    if (Array.isArray(tracks)) {
      for (const track of tracks as Record<string, unknown>[]) {
        const units = Array.isArray(track.units) ? (track.units as string[]) : []
        if (units.includes(unitId)) return String(track.kind ?? 'grammar')
      }
    }
  } catch {
    // Fichier illisible ou absent : retombe sur le défaut ci-dessous.
  }
  return 'grammar'
}

/**
 * Id de la prochaine leçon d'une unité, sur le même gabarit que celles déjà
 * en place (`<unité>-l<n>`) — même principe que `nextPointId` côté client,
 * appliqué ici aux leçons.
 */
function nextLessonId(unitId: string, existingIds: string[]): string {
  const prefix = `${unitId}-l`
  let max = 0
  for (const id of existingIds) {
    if (!id.startsWith(prefix)) continue
    const n = Number(id.slice(prefix.length))
    if (Number.isFinite(n)) max = Math.max(max, n)
  }
  return `${prefix}${max + 1}`
}

/**
 * Nœud d'une leçon toute neuve : titre donné, rappel vide, et un tableau de
 * contenu vide (`points`/`vocab`/`verbs` selon `kind`) — vide, donc
 * momentanément en dessous du minimum que `content:check` exige (trois
 * points, voir `content/philosophie.md`) : la leçon existe pour qu'on la
 * remplisse depuis l'éditeur, pas pour rester telle quelle.
 */
function buildNewLessonNode(
  id: string,
  title: string,
  kind: string,
  content: { notes?: string; passage?: PassageDTO; points?: Omit<PointDTO, 'id'>[] } = {},
): YAMLMap {
  const map = new YAMLMap()
  map.set('id', id)
  map.set('title', dq(title))
  const notes = content.notes ?? ''
  const notesScalar = new Scalar(notes)
  if (notes.includes('\n')) notesScalar.type = Scalar.BLOCK_LITERAL
  map.set('notes', notesScalar)
  if (content.passage) map.set('passage', passageNode(content.passage))
  const seq = new YAMLSeq()
  const points = content.points ?? []
  if (points.length === 0) seq.flow = true
  points.forEach((point, index) => seq.items.push(buildPointNode({ ...point, id: `${id}-p${index + 1}` })))
  map.set(lessonContentKey(kind), seq)
  return map
}

/**
 * Ajoute plusieurs leçons neuves d'un coup à `lessonsSeq`, en leur attribuant
 * des id séquentiels (`nextLessonId`) — partagé entre `POST /api/lessons`
 * (une unité déjà là) et `POST /api/unit` (import dès la création d'une
 * unité, voir `ImportSplitDialog` en mode « nouvelle unité ») pour ne pas
 * dupliquer cette boucle.
 */
function appendLessons(
  lessonsSeq: YAMLSeq,
  unitId: string,
  kind: string,
  lessons: NewLessonDTO[],
  existingIds: string[],
): { id: string; title: string }[] {
  const created: { id: string; title: string }[] = []
  for (const lesson of lessons) {
    const title = lesson.title.trim() || 'Leçon sans titre'
    const id = nextLessonId(unitId, [...existingIds, ...created.map((c) => c.id)])
    lessonsSeq.items.push(buildNewLessonNode(id, title, kind, lesson))
    created.push({ id, title })
  }
  return created
}

/** Une unité est-elle une unité de texte ? Au moins une leçon porte un `passage`. */
function isTextUnitDoc(doc: Document): boolean {
  const lessons = (doc.toJS() as Record<string, unknown>).lessons
  return Array.isArray(lessons) && (lessons as Record<string, unknown>[]).some((lesson) => Boolean(lesson.passage))
}

function readBody(req: Connect.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (chunk) => (data += chunk))
    req.on('end', () => resolve(data))
    req.on('error', reject)
  })
}

export function contentEditorApi(): Plugin {
  return {
    name: 'content-editor-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/tree', (_req, res) => {
        sendJson(res, 200, buildTree())
      })

      // Ordre et groupes des unités d'une piste, après un glisser-déposer
      // dans l'arborescence : l'ordre s'écrit dans `course.yaml` (sauf pour
      // une piste triée d'office, voir `orderTrackUnits`), le groupe dans le
      // fichier de chaque unité dont il change. Les unités envoyées doivent
      // être exactement celles de la piste.
      server.middlewares.use('/api/track-units', async (req, res) => {
        if (req.method !== 'PUT') {
          sendJson(res, 405, { error: 'méthode non supportée' })
          return
        }
        const url = new URL(req.url ?? '', 'http://localhost')
        const course = url.searchParams.get('course')
        const track = url.searchParams.get('track')
        if (!course || !track) {
          sendJson(res, 400, { error: 'course et track sont requis' })
          return
        }
        try {
          const body = JSON.parse(await readBody(req)) as { units?: { id?: string; group?: string | null }[] }
          const wanted = (body.units ?? []).map((unit) => ({
            id: String(unit.id ?? ''),
            group: unit.group?.trim() ? unit.group.trim() : null,
          }))
          const courseFile = join(contentDir, course, 'course.yaml')
          const courseDoc = readYamlDoc(courseFile)
          const tracksData = ((courseDoc.toJS() as Record<string, unknown>).tracks ?? []) as Record<string, unknown>[]
          const trackIdx = tracksData.findIndex((t) => t.id === track)
          if (trackIdx === -1) {
            sendJson(res, 404, { error: `piste "${track}" introuvable` })
            return
          }
          const unitsSeq = courseDoc.getIn(['tracks', trackIdx, 'units'])
          if (!(unitsSeq instanceof YAMLSeq)) throw new Error(`piste "${track}" sans tableau units`)
          const nodes = new Map(unitsSeq.items.map((node) => [String(isScalar(node) ? node.value : node), node]))
          if (wanted.length !== nodes.size || !wanted.every((unit) => nodes.has(unit.id))) {
            sendJson(res, 409, { error: "les unités envoyées ne sont plus celles de la piste : recharge l'éditeur" })
            return
          }

          const sorted = ALPHABETICAL_TRACKS.has(track) || tracksData[trackIdx]!.order === 'chronological'
          if (!sorted) {
            const order = wanted.map((unit) => unit.id)
            if (order.join() !== [...nodes.keys()].join()) {
              unitsSeq.items = order.map((id) => nodes.get(id)!)
              writeYamlDoc(courseFile, courseDoc, { indentSeq: true })
            }
          }
          for (const unit of wanted) {
            const unitFile = join(contentDir, course, 'units', `${unit.id}.yaml`)
            const doc = readYamlDoc(unitFile)
            if (!isMap(doc.contents)) continue
            if (setUnitGroup(doc.contents, unit.group)) writeYamlDoc(unitFile, doc)
          }
          sendJson(res, 200, { ok: true })
        } catch (error) {
          sendJson(res, 500, { error: String((error as Error).message) })
        }
      })

      // Les grands groupes d'une piste, remplacés d'un bloc : le calcul se
      // fait dans l'éditeur (voir `src/content/groups.ts`).
      server.middlewares.use('/api/supergroups', async (req, res) => {
        if (req.method !== 'PUT') {
          sendJson(res, 405, { error: 'méthode non supportée' })
          return
        }
        const url = new URL(req.url ?? '', 'http://localhost')
        const course = url.searchParams.get('course')
        const track = url.searchParams.get('track')
        if (!course || !track) {
          sendJson(res, 400, { error: 'course et track sont requis' })
          return
        }
        try {
          const body = JSON.parse(await readBody(req)) as { supergroups?: TreeTrack['supergroups'] }
          const wanted = (body.supergroups ?? []).filter((each) => each.title.trim() && each.groups.length > 0)
          const courseFile = join(contentDir, course, 'course.yaml')
          const courseDoc = readYamlDoc(courseFile)
          const tracksData = ((courseDoc.toJS() as Record<string, unknown>).tracks ?? []) as Record<string, unknown>[]
          const trackIdx = tracksData.findIndex((t) => t.id === track)
          const node = trackIdx === -1 ? null : courseDoc.getIn(['tracks', trackIdx])
          if (!isMap(node)) {
            sendJson(res, 404, { error: `piste "${track}" introuvable` })
            return
          }
          if (wanted.length === 0) node.delete('supergroups')
          else {
            const seq = new YAMLSeq()
            for (const each of wanted) {
              const map = new YAMLMap()
              map.set('title', dq(each.title.trim()))
              const groups = new YAMLSeq()
              for (const group of each.groups) groups.items.push(dq(group))
              map.set('groups', groups)
              seq.items.push(map)
            }
            if (node.has('supergroups')) node.set('supergroups', seq)
            else {
              // Juste avant les unités, qu'ils rangent.
              const at = node.items.findIndex((pair) => isScalar(pair.key) && pair.key.value === 'units')
              node.items.splice(at === -1 ? node.items.length : at, 0, new Pair(new Scalar('supergroups'), seq))
            }
          }
          writeYamlDoc(courseFile, courseDoc, { indentSeq: true })
          sendJson(res, 200, { ok: true })
        } catch (error) {
          sendJson(res, 500, { error: String((error as Error).message) })
        }
      })

      // Même conversion que `tools/content/from-quizlet.ts`, mais qui rend
      // directement des points exploitables par `PointsEditor` au lieu
      // d'écrire un bassin YAML à recopier à la main (voir `quizletImport.ts`).
      server.middlewares.use('/api/import-points', async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'méthode non supportée' })
          return
        }
        try {
          const body = JSON.parse(await readBody(req)) as { text: string; termSep?: string; rowSep?: string }
          if (!body.text || !body.text.trim()) {
            sendJson(res, 400, { error: 'texte vide' })
            return
          }
          const result = importQuizletRows(body.text, { termSep: body.termSep, rowSep: body.rowSep })
          sendJson(res, 200, result)
        } catch (error) {
          sendJson(res, 500, { error: String((error as Error).message) })
        }
      })

      // Lecture d'une longue liste de cartes pour la découper ensuite en
      // leçons dans l'éditeur (voir `ImportSplitDialog`) : les cartes à
      // plusieurs trous y restent entières, et les préfixes « §n, titre : »
      // et « (k/n) » sont reconnus (voir `importTextUnitRows`).
      server.middlewares.use('/api/import-text-cards', async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'méthode non supportée' })
          return
        }
        try {
          const body = JSON.parse(await readBody(req)) as { text: string }
          if (!body.text || !body.text.trim()) {
            sendJson(res, 400, { error: 'texte vide' })
            return
          }
          sendJson(res, 200, importTextUnitRows(body.text))
        } catch (error) {
          sendJson(res, 500, { error: String((error as Error).message) })
        }
      })

      // Plusieurs leçons d'un coup, ajoutées à la fin d'une unité, avec leur
      // contenu : c'est la dernière étape du découpage d'une liste importée.
      // Les identifiants (leçons, cartes) sont attribués ici, jamais par le
      // client.
      server.middlewares.use('/api/lessons', async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'méthode non supportée' })
          return
        }
        const url = new URL(req.url ?? '', 'http://localhost')
        const course = url.searchParams.get('course')
        const unit = url.searchParams.get('unit')
        if (!course || !unit) {
          sendJson(res, 400, { error: 'course et unit sont requis' })
          return
        }
        try {
          const body = JSON.parse(await readBody(req)) as { lessons: NewLessonDTO[] }
          if (!Array.isArray(body.lessons) || body.lessons.length === 0) {
            sendJson(res, 400, { error: 'aucune leçon à créer' })
            return
          }
          const unitFile = join(contentDir, course, 'units', `${unit}.yaml`)
          const doc = readYamlDoc(unitFile)
          const lessonsSeq = doc.getIn(['lessons'])
          if (!(lessonsSeq instanceof YAMLSeq)) throw new Error(`"${unit}" n'a pas de tableau lessons`)
          const existingIds = (((doc.toJS() as Record<string, unknown>).lessons as Record<string, unknown>[]) ?? []).map(
            (l) => String(l.id),
          )
          const kind = findTrackKindForUnit(course, unit)
          const created = appendLessons(lessonsSeq, unit, kind, body.lessons, existingIds)
          writeYamlDoc(unitFile, doc)
          sendJson(res, 200, { ok: true, lessons: created })
        } catch (error) {
          sendJson(res, 500, { error: String((error as Error).message) })
        }
      })

      server.middlewares.use('/api/lesson', async (req, res) => {
        const url = new URL(req.url ?? '', 'http://localhost')
        const course = url.searchParams.get('course')
        const unit = url.searchParams.get('unit')
        const lesson = url.searchParams.get('lesson')

        if (!course || !unit) {
          sendJson(res, 400, { error: 'course et unit sont requis' })
          return
        }
        const unitFile = join(contentDir, course, 'units', `${unit}.yaml`)

        // Pas de `lesson` : création d'une leçon toute neuve dans cette unité,
        // plutôt que d'en modifier une qui existe déjà (voir GET/PUT plus bas).
        if (req.method === 'POST') {
          try {
            const body = JSON.parse(await readBody(req)) as { title?: string; label?: string }
            const title = body.title?.trim()
            if (!title) {
              sendJson(res, 400, { error: 'titre requis' })
              return
            }
            const doc = readYamlDoc(unitFile)
            // Dans une unité de texte, toute leçon neuve a son repère, même
            // vide : c'est ce qui la fait jouer comme une leçon de texte.
            const passage = isTextUnitDoc(doc) ? { label: body.label?.trim() ?? '', text: '' } : undefined
            const existingIds = ((doc.toJS() as Record<string, unknown>).lessons as Record<string, unknown>[] | undefined ?? []).map(
              (l) => String(l.id),
            )
            const id = nextLessonId(unit, existingIds)
            const kind = findTrackKindForUnit(course, unit)
            const lessonsSeq = doc.getIn(['lessons'])
            if (!(lessonsSeq instanceof YAMLSeq)) throw new Error(`"${unit}" n'a pas de tableau lessons`)
            lessonsSeq.items.push(buildNewLessonNode(id, title, kind, { passage }))
            writeYamlDoc(unitFile, doc)
            sendJson(res, 200, { ok: true, lesson: { id, title } })
          } catch (error) {
            sendJson(res, 500, { error: String((error as Error).message) })
          }
          return
        }

        if (!lesson) {
          sendJson(res, 400, { error: 'lesson est requis' })
          return
        }

        if (req.method === 'GET') {
          try {
            const doc = readYamlDoc(unitFile)
            const idx = findLessonIndex(doc, lesson)
            if (idx === -1) {
              sendJson(res, 404, { error: `leçon "${lesson}" introuvable dans ${unit}` })
              return
            }
            const lessons = (doc.toJS() as Record<string, unknown>).lessons as Record<string, unknown>[]
            const lessonData = lessons[idx]
            const kind = String(lessonData.kind ?? 'grammar')
            const points = kind === 'grammar' ? (lessonData.points as PointDTO[] | undefined) : undefined
            const passage = lessonData.passage as Record<string, unknown> | undefined
            sendJson(res, 200, {
              title: String(lessonData.title ?? lesson),
              aside: lessonData.aside ? String(lessonData.aside) : null,
              notes: String(lessonData.notes ?? ''),
              tables: (lessonData.tables as LessonTableDTO[] | undefined) ?? [],
              passage: passage
                ? {
                    label: String(passage.label ?? ''),
                    text: String(passage.text ?? ''),
                    source: passage.source ? String(passage.source) : undefined,
                    part: passage.part ? String(passage.part) : undefined,
                  }
                : null,
              kind,
              // `alt` est optionnel dans le contenu (beaucoup de points n'en ont
              // jamais eu besoin, voir content/courses/hors-programme) mais pas
              // dans le DTO envoyé au client, qui suppose un tableau toujours
              // présent (`point.alt.join(...)` dans `PointsEditor`) : sans ce
              // filet, une leçon dont aucun point ne porte `alt` fait planter
              // l'onglet Exercices dès l'ouverture.
              points: points ? points.map((point) => ({ ...point, alt: point.alt ?? [] })) : null,
            })
          } catch (error) {
            sendJson(res, 500, { error: String((error as Error).message) })
          }
          return
        }

        if (req.method === 'PUT') {
          try {
            const body = JSON.parse(await readBody(req)) as {
              title?: string
              /** Clé de parenthèse ; `null` sort la leçon de sa parenthèse, absent n'y touche pas. */
              aside?: string | null
              notes: string
              points?: PointDTO[]
              passage?: PassageDTO | null
              tables?: LessonTableDTO[]
            }
            const doc = readYamlDoc(unitFile)
            const idx = findLessonIndex(doc, lesson)
            if (idx === -1) {
              sendJson(res, 404, { error: `leçon "${lesson}" introuvable dans ${unit}` })
              return
            }
            // Mise en forme automatique (voir `tools/content/tidy.ts`) : ce
            // qui se corrige sans jugement l'est avant écriture, et renvoyé à
            // l'éditeur pour qu'il affiche la version enregistrée ; ce qui
            // demande un choix (une carte sans trou) est seulement signalé.
            if (body.title !== undefined) body.title = tidyLine(body.title)
            body.notes = tidyText(body.notes)
            if (body.passage) body.passage = { ...body.passage, text: tidyText(body.passage.text) }
            if (body.points) body.points = body.points.map((point) => tidyPoint(point))
            const problems = (body.points ?? []).flatMap((point, i) =>
              pointProblems(point).map((problem) => `carte ${i + 1} : ${problem}`),
            )
            if (body.title !== undefined) {
              const title = body.title.trim()
              if (!title) {
                sendJson(res, 400, { error: 'titre requis' })
                return
              }
              const lessonNode = doc.getIn(['lessons', idx])
              if (isMap(lessonNode)) setScalar(lessonNode, 'title', title)
            }
            if (body.aside !== undefined) {
              const aside = body.aside?.trim() || null
              if (aside && !slugPattern.test(aside)) {
                sendJson(res, 400, { error: `clé de parenthèse invalide : « ${aside} »` })
                return
              }
              setAside(doc, idx, aside)
            }
            setNotes(doc, idx, body.notes)
            if (body.tables) setTables(doc, idx, body.tables)
            if (body.passage) setPassage(doc, idx, body.passage)
            if (body.points) {
              const pointsSeq = doc.getIn(['lessons', idx, 'points'])
              if (pointsSeq instanceof YAMLSeq) syncPoints(pointsSeq, body.points)
              else doc.setIn(['lessons', idx, 'points'], body.points.map(buildPointNode))
            }
            writeYamlDoc(unitFile, doc)
            sendJson(res, 200, {
              ok: true,
              title: body.title,
              notes: body.notes,
              points: body.points,
              passage: body.passage,
              problems,
            })
          } catch (error) {
            sendJson(res, 500, { error: String((error as Error).message) })
          }
          return
        }

        // Déplacement d'une leçon : `to` est sa nouvelle position, dans son
        // unité ou, si `toUnit` est donné, dans une autre unité du même cours.
        if (req.method === 'PATCH') {
          try {
            const body = JSON.parse(await readBody(req)) as { to?: number; toUnit?: string }
            const doc = readYamlDoc(unitFile)
            const idx = findLessonIndex(doc, lesson)
            if (idx === -1) {
              sendJson(res, 404, { error: `leçon "${lesson}" introuvable dans ${unit}` })
              return
            }
            const lessonsSeq = doc.getIn(['lessons'])
            if (!(lessonsSeq instanceof YAMLSeq)) throw new Error(`"${unit}" n'a pas de tableau lessons`)

            if (body.toUnit && body.toUnit !== unit) {
              const targetFile = join(contentDir, course, 'units', `${body.toUnit}.yaml`)
              if (!existsSync(targetFile)) {
                sendJson(res, 404, { error: `unité "${body.toUnit}" introuvable` })
                return
              }
              if (findTrackKindForUnit(course, unit) !== findTrackKindForUnit(course, body.toUnit)) {
                sendJson(res, 400, { error: 'les deux unités ne sont pas de la même nature' })
                return
              }
              if (lessonsSeq.items.length <= 1) {
                sendJson(res, 400, {
                  error: "impossible de retirer la dernière leçon d'une unité : supprimez l'unité entière",
                })
                return
              }
              const targetDoc = readYamlDoc(targetFile)
              const targetSeq = targetDoc.getIn(['lessons'])
              if (!(targetSeq instanceof YAMLSeq)) throw new Error(`"${body.toUnit}" n'a pas de tableau lessons`)
              const targetIds = targetSeq.items.map((item) => (isMap(item) ? String(item.get('id')) : ''))
              const to = Number.isInteger(Number(body.to)) ? Math.min(Math.max(Number(body.to), 0), targetSeq.items.length) : targetSeq.items.length
              const [moved] = lessonsSeq.items.splice(idx, 1)
              // Un id déjà pris dans l'unité d'arrivée : la leçon en reçoit un neuf, et ses points avec.
              if (isMap(moved) && targetIds.includes(lesson)) {
                const newId = nextLessonId(body.toUnit, targetIds)
                moved.set('id', newId)
                for (const key of ['points', 'vocab', 'verbs']) {
                  const items = moved.get(key)
                  if (!(items instanceof YAMLSeq)) continue
                  for (const item of items.items) {
                    if (!isMap(item)) continue
                    const pid = String(item.get('id') ?? '')
                    if (pid.startsWith(`${lesson}-`)) item.set('id', newId + pid.slice(lesson.length))
                  }
                }
              }
              targetSeq.items.splice(to, 0, moved)
              // Le fichier d'arrivée d'abord : en cas d'échec, la leçon n'est pas perdue.
              writeYamlDoc(targetFile, targetDoc)
              writeYamlDoc(unitFile, doc)
              sendJson(res, 200, { ok: true })
              return
            }

            const to = Number(body.to)
            if (!Number.isInteger(to) || to < 0 || to >= lessonsSeq.items.length) {
              sendJson(res, 400, { error: 'position invalide' })
              return
            }
            const [moved] = lessonsSeq.items.splice(idx, 1)
            lessonsSeq.items.splice(to, 0, moved)
            writeYamlDoc(unitFile, doc)
            sendJson(res, 200, { ok: true })
          } catch (error) {
            sendJson(res, 500, { error: String((error as Error).message) })
          }
          return
        }

        if (req.method === 'DELETE') {
          try {
            const doc = readYamlDoc(unitFile)
            const idx = findLessonIndex(doc, lesson)
            if (idx === -1) {
              sendJson(res, 404, { error: `leçon "${lesson}" introuvable dans ${unit}` })
              return
            }
            const lessonsSeq = doc.getIn(['lessons'])
            if (!(lessonsSeq instanceof YAMLSeq)) throw new Error(`"${unit}" n'a pas de tableau lessons`)
            // `unitSchema.lessons` exige au moins une leçon (voir
            // `src/content/schema.ts`) : retirer la dernière laisserait
            // l'unité invalide, pas seulement momentanément vide.
            if (lessonsSeq.items.length <= 1) {
              sendJson(res, 400, {
                error: "impossible de supprimer la dernière leçon d'une unité : supprimez l'unité entière",
              })
              return
            }
            lessonsSeq.items.splice(idx, 1)
            writeYamlDoc(unitFile, doc)
            sendJson(res, 200, { ok: true })
          } catch (error) {
            sendJson(res, 500, { error: String((error as Error).message) })
          }
          return
        }

        sendJson(res, 405, { error: 'méthode non supportée' })
      })

      // La liste des sujets de La vie (`sujets.yaml`, voir `subjectGroupSchema`) :
      // lue en JSON, réécrite en entier (ajouts, suppressions, imports faits
      // dans l'éditeur). Un sujet traité garde son `unit`.
      server.middlewares.use('/api/sujets', async (req, res) => {
        const file = join(contentDir, 'la-vie', 'sujets.yaml')
        try {
          if (req.method === 'GET') {
            sendJson(res, 200, existsSync(file) ? (readYamlDoc(file).toJS() ?? []) : [])
            return
          }
          if (req.method === 'PUT') {
            const body = JSON.parse(await readBody(req)) as {
              groups?: { title?: string; note?: string; subjects?: { title?: string; unit?: string }[] }[]
            }
            if (!Array.isArray(body.groups)) {
              sendJson(res, 400, { error: 'groupes manquants' })
              return
            }
            const doc = readYamlDoc(file)
            const quoted = (text: string) => {
              const node = new Scalar(text)
              node.type = 'QUOTE_DOUBLE'
              return node
            }
            const seen = new Set<string>()
            const groups = new YAMLSeq()
            for (const group of body.groups) {
              const title = tidyLine(String(group.title ?? '')).trim()
              const subjects = new YAMLSeq()
              for (const subject of group.subjects ?? []) {
                const text = tidyLine(String(subject.title ?? '')).trim()
                if (!text || seen.has(text)) continue
                seen.add(text)
                if (subject.unit) {
                  const map = new YAMLMap()
                  map.set('title', quoted(text))
                  map.set('unit', subject.unit)
                  map.flow = true
                  subjects.add(map)
                } else subjects.add(quoted(text))
              }
              if (!title || subjects.items.length === 0) continue
              const map = new YAMLMap()
              map.set('group', quoted(title))
              const note = tidyLine(String(group.note ?? '')).trim()
              if (note) map.set('note', quoted(note))
              map.set('subjects', subjects)
              if (groups.items.length > 0) map.spaceBefore = true
              groups.add(map)
            }
            doc.contents = groups
            writeYamlDoc(file, doc, { indentSeq: true })
            sendJson(res, 200, doc.toJS())
            return
          }
          sendJson(res, 405, { error: 'méthode non supportée' })
        } catch (error) {
          sendJson(res, 500, { error: String((error as Error).message) })
        }
      })

      // Les définitions du glossaire d'un cours (`definitions.yaml`, voir
      // `src/content/definitions.ts`) : lues pour afficher les `[def]` d'un
      // rappel à leur place, réécrites quand on les retouche là.
      server.middlewares.use('/api/definitions', async (req, res) => {
        const url = new URL(req.url ?? '', 'http://localhost')
        const course = url.searchParams.get('course') ?? ''
        if (!/^[a-z0-9-]+$/.test(course)) {
          sendJson(res, 400, { error: 'course invalide' })
          return
        }
        const file = join(contentDir, course, 'definitions.yaml')
        try {
          if (req.method === 'GET') {
            if (!existsSync(file)) {
              sendJson(res, 200, {})
              return
            }
            const raw = (readYamlDoc(file).toJS() ?? {}) as Record<string, unknown>
            const defs: Record<string, string> = {}
            for (const [id, source] of Object.entries(raw)) {
              const text = typeof source === 'string' ? source : (source as { def?: unknown } | null)?.def
              if (typeof text === 'string') defs[id] = text
            }
            sendJson(res, 200, defs)
            return
          }
          if (req.method === 'PUT') {
            const body = JSON.parse(await readBody(req)) as { defs?: Record<string, string> }
            if (!existsSync(file) || !body.defs) {
              sendJson(res, 400, { error: 'définitions introuvables' })
              return
            }
            const doc = readYamlDoc(file)
            for (const [id, raw] of Object.entries(body.defs)) {
              const text = tidyLine(String(raw)).trim()
              if (!text) continue
              const node = doc.get(id, true)
              if (isMap(node)) setScalar(node, 'def', text)
              else if (node && typeof node === 'object' && 'value' in node) (node as { value: unknown }).value = text
              else doc.set(id, new Scalar(text))
            }
            writeYamlDoc(file, doc)
            sendJson(res, 200, { ok: true })
            return
          }
          sendJson(res, 405, { error: 'méthode non supportée' })
        } catch (error) {
          sendJson(res, 500, { error: String((error as Error).message) })
        }
      })

      // Une unité toute neuve, dans une piste existante. `unitSchema.lessons`
      // exige au moins une leçon (voir `src/content/schema.ts`) : la
      // création groupe donc toujours l'unité et sa première leçon, jamais
      // l'une sans l'autre — sans quoi le fichier écrit serait invalide dès
      // sa naissance, pas seulement momentanément le temps de le remplir.
      server.middlewares.use('/api/unit', async (req, res) => {
        const url = new URL(req.url ?? '', 'http://localhost')
        const course = url.searchParams.get('course')

        // Réglages d'une unité déjà là (voir `UnitSettingsDialog`).
        if (req.method === 'GET') {
          const unit = url.searchParams.get('unit')
          if (!course || !unit) {
            sendJson(res, 400, { error: 'course et unit sont requis' })
            return
          }
          try {
            const doc = readYamlDoc(join(contentDir, course, 'units', `${unit}.yaml`))
            const data = doc.toJS() as Record<string, unknown>
            sendJson(res, 200, {
              title: String(data.title ?? unit),
              subtitle: String(data.subtitle ?? ''),
              group: String(data.group ?? ''),
              intro: String(data.intro ?? ''),
              isText: isTextUnitDoc(doc),
            })
          } catch (error) {
            sendJson(res, 500, { error: String((error as Error).message) })
          }
          return
        }

        // Modifie les réglages d'une unité déjà là : titre (requis),
        // sous-titre, groupe, présentation. Un champ absent du corps n'est pas
        // touché ; un champ vide est retiré du fichier. Jamais l'id ni les
        // leçons.
        if (req.method === 'PUT') {
          const unit = url.searchParams.get('unit')
          if (!course || !unit) {
            sendJson(res, 400, { error: 'course et unit sont requis' })
            return
          }
          try {
            const body = JSON.parse(await readBody(req)) as {
              title?: string
              subtitle?: string
              group?: string
              intro?: string
            }
            const title = body.title?.trim()
            if (!title) {
              sendJson(res, 400, { error: 'titre requis' })
              return
            }
            const unitFile = join(contentDir, course, 'units', `${unit}.yaml`)
            const doc = readYamlDoc(unitFile)
            const root = doc.contents
            if (!isMap(root)) throw new Error(`"${unit}" n'a pas de nœud racine exploitable`)
            setScalar(root, 'title', title)
            for (const key of ['subtitle', 'group'] as const) {
              const value = body[key]
              if (value === undefined) continue
              if (value.trim()) setScalar(root, key, value.trim())
              else root.delete(key)
            }
            if (body.intro !== undefined) {
              const intro = body.intro.trim()
              if (!intro) root.delete('intro')
              else {
                const scalar = new Scalar(intro)
                scalar.type = Scalar.BLOCK_LITERAL
                root.set('intro', scalar)
              }
            }
            writeYamlDoc(unitFile, doc)
            sendJson(res, 200, { ok: true, unit: { id: unit, title } })
          } catch (error) {
            sendJson(res, 500, { error: String((error as Error).message) })
          }
          return
        }

        // Supprime une unité déjà là : la retire de la piste qui la
        // référence dans course.yaml, puis efface son fichier. Contrairement
        // à une leçon (voir DELETE /api/lesson), une piste peut toujours
        // redescendre à zéro unité (voir content/README.md « Publier le
        // squelette d'un niveau »).
        if (req.method === 'DELETE') {
          const unit = url.searchParams.get('unit')
          if (!course || !unit) {
            sendJson(res, 400, { error: 'course et unit sont requis' })
            return
          }
          try {
            const courseFile = join(contentDir, course, 'course.yaml')
            const courseDoc = readYamlDoc(courseFile)
            const courseData = courseDoc.toJS() as Record<string, unknown>
            const tracksData = Array.isArray(courseData.tracks) ? (courseData.tracks as Record<string, unknown>[]) : []
            const trackIdx = tracksData.findIndex((t) =>
              (Array.isArray(t.units) ? (t.units as string[]) : []).includes(unit),
            )
            if (trackIdx === -1) {
              sendJson(res, 404, { error: `unité "${unit}" introuvable dans ce cours` })
              return
            }
            const units = tracksData[trackIdx]!.units as string[]
            const itemIdx = units.indexOf(unit)
            const unitsSeq = courseDoc.getIn(['tracks', trackIdx, 'units'])
            if (!(unitsSeq instanceof YAMLSeq)) throw new Error(`piste "${tracksData[trackIdx]!.id}" sans tableau units`)
            unitsSeq.items.splice(itemIdx, 1)
            writeYamlDoc(courseFile, courseDoc, { indentSeq: true })

            const unitFile = join(contentDir, course, 'units', `${unit}.yaml`)
            if (existsSync(unitFile)) unlinkSync(unitFile)

            sendJson(res, 200, { ok: true })
          } catch (error) {
            sendJson(res, 500, { error: String((error as Error).message) })
          }
          return
        }

        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'méthode non supportée' })
          return
        }
        const track = url.searchParams.get('track')
        if (!course || !track) {
          sendJson(res, 400, { error: 'course et track sont requis' })
          return
        }
        try {
          const body = JSON.parse(await readBody(req)) as {
            title?: string
            firstLessonTitle?: string
            /** `text` : unité de texte (voir content/textes.md) ; `classic` par défaut. */
            type?: 'classic' | 'text'
            subtitle?: string
            group?: string
            intro?: string
            /** Repère de la première leçon d'une unité de texte (« §1 », « Introduction »). */
            firstLessonLabel?: string
            /**
             * Alternative à `firstLessonTitle` : une unité créée directement
             * depuis une liste importée (voir `ImportSplitDialog` en mode
             * « nouvelle unité »), sans leçon écrite à la main au passage —
             * ces leçons-là sont ses seules leçons, dans l'ordre donné.
             */
            lessons?: NewLessonDTO[]
          }
          const title = body.title?.trim()
          const firstLessonTitle = body.firstLessonTitle?.trim()
          const importedLessons = body.lessons?.filter((l) => l.title?.trim())
          if (!title || (!firstLessonTitle && !importedLessons?.length)) {
            sendJson(res, 400, { error: 'titre requis, et une première leçon (écrite ou importée)' })
            return
          }

          const courseFile = join(contentDir, course, 'course.yaml')
          const courseDoc = readYamlDoc(courseFile)
          const courseData = courseDoc.toJS() as Record<string, unknown>
          const tracksData = Array.isArray(courseData.tracks) ? (courseData.tracks as Record<string, unknown>[]) : []
          const trackIdx = tracksData.findIndex((t) => t.id === track)
          if (trackIdx === -1) {
            sendJson(res, 404, { error: `piste "${track}" introuvable` })
            return
          }
          // Dérivé du titre plutôt que demandé à part : voir `uniqueUnitId`
          // pour la déduplication (le titre seul ne garantit rien).
          const id = uniqueUnitId(course, title, tracksData)
          const unitFile = join(contentDir, course, 'units', `${id}.yaml`)

          const kind = String(tracksData[trackIdx]!.kind ?? 'grammar')

          const isText = body.type === 'text'
          const unitMap = new YAMLMap()
          unitMap.set('id', id)
          unitMap.set('title', dq(title))
          if (body.subtitle?.trim()) unitMap.set('subtitle', dq(body.subtitle.trim()))
          // Une unité de texte porte l'icône de la feuille et la couleur de
          // sa piste, comme celles déjà écrites (voir content/textes.md).
          if (isText) {
            unitMap.set('icon', 'page')
            unitMap.set('color', String(tracksData[trackIdx]!.color ?? 'coral'))
          }
          if (body.group?.trim()) unitMap.set('group', dq(body.group.trim()))
          if (body.intro?.trim()) {
            const intro = new Scalar(body.intro.trim())
            intro.type = Scalar.BLOCK_LITERAL
            unitMap.set('intro', intro)
          }
          const lessonsSeq = new YAMLSeq()
          // Soit une première leçon écrite à la main, soit toutes celles
          // d'une liste importée : jamais les deux (voir `importedLessons`
          // ci-dessus).
          const created = importedLessons?.length
            ? appendLessons(lessonsSeq, id, kind, importedLessons, [])
            : appendLessons(
                lessonsSeq,
                id,
                kind,
                [{ title: firstLessonTitle!, passage: isText ? { label: body.firstLessonLabel?.trim() ?? '', text: '' } : undefined, points: [] }],
                [],
              )
          unitMap.set('lessons', lessonsSeq)
          const unitDoc = new Document(unitMap)
          writeYamlDoc(unitFile, unitDoc)

          const unitsSeq = courseDoc.getIn(['tracks', trackIdx, 'units'])
          if (unitsSeq instanceof YAMLSeq) unitsSeq.items.push(id)
          else courseDoc.setIn(['tracks', trackIdx, 'units'], [id])
          writeYamlDoc(courseFile, courseDoc, { indentSeq: true })

          // `lesson` (le premier) reste pour l'appelant qui n'a besoin que
          // d'ouvrir une leçon ; `lessons` porte le lot complet, utile côté
          // import pour afficher le nombre créé.
          sendJson(res, 200, { ok: true, unit: { id, title }, lesson: created[0]!, lessons: created })
        } catch (error) {
          sendJson(res, 500, { error: String((error as Error).message) })
        }
      })
    },
  }
}
