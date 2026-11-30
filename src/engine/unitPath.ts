import type { ItemLocation } from '@/content/course'
import { itemsOfLesson, itemsOfUnit, lessonCountLabel } from '@/content/course'
import type { Lesson, PracticeItem, Unit } from '@/content/schema'
import { createCard, dueCards, isFragile, type CardState } from './srs'
import { levelOf, type LessonProgressMap } from './progress'

/**
 * Parcours d'une unité.
 *
 * Les unités restent en accès libre — c'est l'apprenant qui choisit par quoi
 * commencer. Mais une fois dans une unité, l'ordre compte : on découvre, on
 * consolide, on approfondit, et on va régulièrement travailler ses points
 * faibles, y compris ceux venus d'autres unités. Ce fichier décrit cette
 * suite et ce qui alimente chaque étape.
 */

export type UnitStepKind = 'review' | 'drill' | 'workout' | 'catchup' | 'final'
export type UnitNodeKind = 'lesson' | UnitStepKind
export type UnitNodeStatus = 'done' | 'available' | 'locked'

export interface UnitPathNode {
  /** Stable : sert d'URL et de clé de persistance pour les étapes. */
  id: string
  kind: UnitNodeKind
  /** Renseignée pour les nœuds `lesson`, nulle pour les étapes. */
  lesson: Lesson | null
  title: string
  subtitle: string
  status: UnitNodeStatus
  /**
   * Bloc auquel le nœud appartient : une leçon et sa pratique portent le même
   * numéro, la séance finale a le sien. L'écran s'en sert pour séparer
   * visuellement les blocs — sans ça, le parcours n'est qu'une chaîne de dix
   * pastilles où rien ne dit que la structure se répète.
   */
  cycle: number
}

const STEP_LABELS: Record<UnitStepKind, { title: string; subtitle: string }> = {
  review: { title: 'Révision', subtitle: "Reprendre ce qui vient d'être vu" },
  drill: { title: 'Approfondissement', subtitle: 'Produire de mémoire, sans aide' },
  workout: { title: 'Entraînement', subtitle: 'Vos points les plus fragiles' },
  catchup: { title: 'Rattrapage', subtitle: 'Les cartes remises à plus tard' },
  final: { title: 'Séance finale', subtitle: "Bilan complet de l'unité" },
}

/** Clé de persistance d'une étape : l'identifiant du nœud, préfixé par l'unité. */
export function stepKey(unitId: string, nodeId: string): string {
  return `${unitId}:${nodeId}`
}

/** Une révision toutes les `REVIEW_EVERY` leçons. */
const REVIEW_EVERY = 2
/** Une consolidation (entraînement ou approfondissement) toutes les `CONSOLIDATE_EVERY` leçons. */
const CONSOLIDATE_EVERY = 4

/**
 * Suite des nœuds d'une unité, avant calcul des états.
 *
 * Les leçons vont par deux : chaque paire est suivie d'une révision, et une
 * paire sur deux, en plus, d'une consolidation, qui alterne entraînement
 * (points fragiles, dans et hors de l'unité) et approfondissement
 * (production sur l'unité seule), en commençant par l'entraînement. L'unité
 * se clôt par une séance finale unique, bilan complet une fois toutes les
 * leçons vues : une dernière leçon restée seule y est donc reprise d'office.
 *
 * Un cycle révision + consolidation après *chaque* leçon a d'abord été la
 * règle : rien n'avait le temps de s'oublier, mais les étapes de pratique
 * pesaient deux fois plus que les leçons elles-mêmes (vingt-huit étapes pour
 * une unité de neuf leçons), et la révision espacée, qui fait déjà revenir
 * les cartes échues, rendait ce rythme redondant.
 *
 * Les identifiants restent ceux de l'ancien découpage (`review-<rang de la
 * leçon qui précède>`, `consolidate-<rang>`) : une étape qui existait déjà au
 * même endroit reste reconnue comme faite.
 */
function layout(
  unit: Unit,
  deferred: number,
): { id: string; kind: UnitNodeKind; lesson: Lesson | null; cycle: number }[] {
  const nodes: { id: string; kind: UnitNodeKind; lesson: Lesson | null; cycle: number }[] = []

  unit.lessons.forEach((lesson, index) => {
    const cycle = Math.floor(index / REVIEW_EVERY)
    nodes.push({ id: lesson.id, kind: 'lesson', lesson, cycle })
    if ((index + 1) % REVIEW_EVERY === 0) {
      nodes.push({ id: `review-${index}`, kind: 'review', lesson: null, cycle })
    }
    if ((index + 1) % CONSOLIDATE_EVERY === 0) {
      const rank = (index + 1) / CONSOLIDATE_EVERY - 1
      nodes.push({ id: `consolidate-${index}`, kind: rank % 2 === 0 ? 'workout' : 'drill', lesson: null, cycle })
    }
  })
  const last = Math.ceil(unit.lessons.length / REVIEW_EVERY)
  // Le rattrapage n'existe que tant que des cartes de l'unité attendent
  // (voir `CATCHUP_ID`) ; il précède le bilan, qui reprend alors aussi ce
  // qu'il a fait rechuter.
  if (deferred > 0) nodes.push({ id: CATCHUP_ID, kind: 'catchup', lesson: null, cycle: last })
  nodes.push({ id: 'final', kind: 'final', lesson: null, cycle: last })
  return nodes
}

export function buildUnitPath(
  unit: Unit,
  progress: LessonProgressMap,
  steps: Record<string, number>,
  /** Cartes de l'unité remises à plus tard (voir `deferredOfUnit`). */
  deferred = 0,
): UnitPathNode[] {
  let reached = false

  return layout(unit, deferred).map(({ id, kind, lesson, cycle }) => {
    // Le rattrapage n'est jamais fait tant qu'il existe : il disparaît du
    // parcours dès qu'il ne reste plus rien à rattraper.
    const done =
      kind === 'catchup'
        ? false
        : lesson
          ? levelOf(progress, lesson.id) >= 1
          : (steps[stepKey(unit.id, id)] ?? 0) >= 1

    // Le premier nœud non fait est l'étape courante ; tout ce qui suit attend.
    // Un nœud déjà fait reste jouable : on peut toujours revenir en arrière.
    // Le rattrapage, lui, s'ouvre à tout moment (c'est ainsi qu'on lève un
    // report avant la fin de l'unité), mais bloque toujours ce qui le suit :
    // l'unité ne se clôt pas sur des cartes laissées de côté.
    let status: UnitNodeStatus = 'done'
    if (!done) {
      status = reached && kind !== 'catchup' ? 'locked' : 'available'
      reached = true
    }

    return {
      id,
      kind,
      lesson,
      title: lesson ? lesson.title : STEP_LABELS[kind as UnitStepKind].title,
      subtitle: lesson ? lessonCountLabel(lesson) : STEP_LABELS[kind as UnitStepKind].subtitle,
      status,
      cycle,
    }
  })
}

/**
 * Identifiant du nœud de rattrapage d'une unité : les cartes que
 * l'apprenant a remises à plus tard en cours de séance (bouton « Plus
 * tard », voir `SessionScreen`), réunies à la fin du parcours, juste avant
 * la séance finale. Elles y reviennent après tout le reste de l'unité, assez
 * tard pour ne pas gêner ce qui a été jugé plus important, assez tôt pour
 * que l'unité ne se termine pas sans elles.
 */
export const CATCHUP_ID = 'catchup'

/** Éléments d'une unité remis à plus tard, dans l'ordre de l'unité. */
export function deferredOfUnit(unit: Unit, deferred: Record<string, number>): string[] {
  if (Object.keys(deferred).length === 0) return []
  return itemsOfUnit(unit)
    .map((item) => item.id)
    .filter((id) => id in deferred)
}

/** Nœud suivant à faire après celui-ci, pour enchaîner en fin de session. */
export function nextNodeAfter(path: readonly UnitPathNode[], nodeId: string): UnitPathNode | null {
  const index = path.findIndex((node) => node.id === nodeId)
  if (index === -1) return null
  return path.slice(index + 1).find((node) => node.status !== 'locked') ?? path[index + 1] ?? null
}

/** Où ouvrir une unité : la leçon d'un cours, ou l'étape d'un parcours (voir `stepKey`). */
export type UnitDestination = { lessonId: string } | { unitId: string; stepId: string }

/**
 * Où envoyer l'apprenant qui ouvre une unité : son étape courante, plutôt
 * qu'un écran de parcours qu'il faudrait traverser pour la retrouver. Sans
 * étape courante (unité entièrement faite), la dernière sert de repère —
 * rouvrir l'unité vaut mieux que ne rien proposer.
 */
export function currentDestination(unitId: string, path: readonly UnitPathNode[]): UnitDestination | null {
  const node = path.find((candidate) => candidate.status === 'available') ?? path[path.length - 1]
  if (!node) return null
  return node.lesson ? { lessonId: node.lesson.id } : { unitId, stepId: node.id }
}

/**
 * Rang d'une leçon dans son unité : zéro pour la première.
 *
 * C'est la mesure d'avancement dont les manches d'association tirent leur
 * difficulté (voir `buildLessonSession`) : elles grandissent au fil de
 * l'unité, une leçon connaissant mieux son terrain que la précédente.
 *
 * Zéro pour une leçon étrangère à l'unité : c'est le plancher, donc le repli
 * le plus doux qu'un appel malformé puisse recevoir.
 */
export function sectionRank(unit: Unit, lessonId: string): number {
  const rank = unit.lessons.findIndex((lesson) => lesson.id === lessonId)
  return rank === -1 ? 0 : rank
}

export interface ConsolidationEntry {
  card: CardState
  item: PracticeItem
}

/**
 * Solidité d'une carte : plus le nombre est bas, plus elle est fragile.
 *
 * Une carte encore en apprentissage vaut zéro — rien n'est acquis tant qu'elle
 * n'a pas gradué. Au-delà, c'est l'intervalle qui mesure la solidité, divisé
 * par les rechutes : un mot repris trois fois n'est pas au même niveau qu'un
 * mot su du premier coup, même intervalle affiché. Tant qu'elle est fragile
 * seulement (voir `isFragile`) : une fois sa maîtrise confirmée par les
 * révisions tardives, ses anciennes rechutes ne la retiennent plus.
 */
export function solidity(card: CardState): number {
  const base = card.step === null ? Math.max(card.interval, 1) : 0
  return base / (1 + (isFragile(card) ? card.lapses : 0))
}

/**
 * Éléments d'une étape de consolidation.
 *
 * D'abord ce qui est échu — c'est la révision espacée qui décide de l'urgence,
 * et ce sont naturellement les autres unités déjà travaillées qui remontent
 * ici avec le temps. Puis, pour compléter, les cartes les plus fragiles : au
 * tout début, quand rien d'extérieur n'est encore échu, une étape
 * d'entraînement porte donc sur l'unité en cours et ses points faibles, ce
 * qui est exactement ce qu'on veut à ce moment-là.
 */
export function consolidationEntries(
  cards: Record<string, CardState>,
  itemsById: Map<string, ItemLocation>,
  options: { scope: 'unit' | 'course'; unitItemIds: readonly string[]; now: number; limit: number },
): ConsolidationEntry[] {
  const inUnit = new Set(options.unitItemIds)

  const pool = Object.values(cards).filter((card) => {
    if (!itemsById.has(card.itemId)) return false
    // Jamais répondu : il n'y a rien à consolider, seulement à découvrir.
    if (card.lastReviewed === null) return false
    return options.scope === 'course' || inUnit.has(card.itemId)
  })

  const due = dueCards(pool, options.now)
  const dueIds = new Set(due.map((card) => card.itemId))
  const rest = pool
    .filter((card) => !dueIds.has(card.itemId))
    .sort((a, b) => solidity(a) - solidity(b))

  return [...due, ...rest]
    .slice(0, options.limit)
    .map((card) => ({ card, item: itemsById.get(card.itemId)!.item }))
}

/**
 * Éléments d'une unité dont le savoir n'a jamais été testé (aucune réponse,
 * juste ou fausse), pris dans les leçons déjà faites : le plus souvent des
 * cartes ajoutées par une mise à jour après le passage de leur leçon. Les
 * étapes de l'unité (révision, entraînement, approfondissement, séance finale)
 * les servent avant tout le reste, sans quoi rien ne les ferait revenir : la
 * révision espacée ne connaît que les cartes déjà répondues.
 *
 * Une leçon pas encore faite garde ses cartes, elle les fera découvrir ; un
 * élément remis à plus tard attend son rattrapage. Dans l'ordre de l'unité.
 */
export function untestedEntries(
  unit: Unit,
  progress: LessonProgressMap,
  cards: Record<string, CardState>,
  deferred: Record<string, number>,
  now: number,
): ConsolidationEntry[] {
  return unit.lessons
    .filter((lesson) => levelOf(progress, lesson.id) >= 1)
    .flatMap((lesson) => itemsOfLesson(lesson, unit))
    .filter((item) => !(item.id in deferred) && (cards[item.id]?.lastReviewed ?? null) === null)
    .map((item) => ({ card: createCard(item.id, now), item }))
}

/** Nombre de rechutes à partir duquel une carte entre dans la séance finale. */
export const FINAL_MIN_LAPSES = 2
/**
 * Plafond de la séance finale. Les rechutes comptant désormais dès
 * l'apprentissage, une grande unité peut en accumuler beaucoup : au-delà, les
 * moins fragiles attendent, et la révision espacée les reprendra de toute façon.
 */
export const FINAL_LIMIT = 20

/**
 * Éléments de la séance finale : seulement les cartes de l'unité qui ont
 * rechuté au moins `FINAL_MIN_LAPSES` fois (une seule mauvaise réponse, ou
 * aucune, ne suffit pas : ce qui a été su ou presque n'a pas besoin du bilan)
 * et restent fragiles (une maîtrise confirmée n'a pas besoin du bilan non
 * plus), `FINAL_LIMIT` au plus.
 *
 * Les plus fragiles passent en premier : le plus de rechutes d'abord, puis, à
 * nombre égal, la rechute la plus récente. Une carte sans date de dernière
 * rechute (enregistrée avant que `lastLapse` existe) vient après les autres à
 * nombre égal.
 */
export function finalEntries(
  cards: Record<string, CardState>,
  itemsById: Map<string, ItemLocation>,
  unitItemIds: readonly string[],
): ConsolidationEntry[] {
  const inUnit = new Set(unitItemIds)
  return Object.values(cards)
    .filter(
      (card) =>
        inUnit.has(card.itemId) && itemsById.has(card.itemId) && card.lapses >= FINAL_MIN_LAPSES && isFragile(card),
    )
    .sort((a, b) => b.lapses - a.lapses || (b.lastLapse ?? 0) - (a.lastLapse ?? 0))
    .slice(0, FINAL_LIMIT)
    .map((card) => ({ card, item: itemsById.get(card.itemId)!.item }))
}
