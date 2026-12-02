/**
 * Citations en cascade : une carte composée (une proposition, la citation
 * entière) ne s'interroge que lorsque ses membres (les cartes qui n'en trouent
 * qu'un morceau) sont sus. Demander le tout à qui vient de manquer une partie
 * n'apprend rien.
 *
 * La composition se lit sur les cartes elles-mêmes, sans rien à écrire dans le
 * contenu : toute unité à venir en profite.
 */
import { isCitation, lessonsOf, type ItemLocation } from '@/content/course'
import { GAP, type Course, type GrammarPoint, type PracticeItem } from '@/content/schema'
import { itemIdsOf, splitGaps, type Exercise } from './exercises'
import { createCard, type CardState } from './srs'

/** Identifiant d'une carte composée → identifiants de ses membres. */
export type Members = ReadonlyMap<string, readonly string[]>

interface Cited {
  id: string
  fragment: string
  /** Les mots de la citation, trous remplis. */
  words: string[]
  /** Positions des mots demandés par la carte. */
  asked: Set<number>
}

function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
}

function cited(point: GrammarPoint): Cited {
  const { parts, fills } = splitGaps(point.sentence, point.answer)
  const words: string[] = []
  const asked = new Set<number>()
  parts.forEach((part, index) => {
    words.push(...wordsOf(part.replaceAll(GAP, ' ')))
    if (index >= parts.length - 1) return
    for (const word of wordsOf(fills[index] ?? '')) {
      asked.add(words.length)
      words.push(word)
    }
  })
  return { id: point.id, fragment: point.fragment ?? '', words, asked }
}

/** Rang où `part` commence dans `whole`, mot pour mot ; -1 s'il n'y est pas. */
function offsetIn(whole: readonly string[], part: readonly string[]): number {
  for (let start = 0; start + part.length <= whole.length; start++) {
    if (part.every((word, index) => whole[start + index] === word)) return start
  }
  return -1
}

/**
 * `member` est-il un morceau de `whole` ? Les deux cartes citent le même texte
 * (l'une pouvant en citer plus long), et tout ce que la première demande est
 * demandé par la seconde, qui demande davantage. La place compte : le même mot
 * ailleurs dans la citation n'en fait pas un membre.
 */
function isMember(member: Cited, whole: Cited): boolean {
  if (member.fragment !== whole.fragment) return false
  if (member.asked.size === 0 || member.asked.size >= whole.asked.size) return false
  let shift = offsetIn(whole.words, member.words)
  if (shift === -1) {
    const back = offsetIn(member.words, whole.words)
    if (back === -1) return false
    shift = -back
  }
  return [...member.asked].every((position) => whole.asked.has(position + shift))
}

/** Les cartes-citation composées d'une leçon, avec leurs membres. */
export function compositeMembers(points: readonly GrammarPoint[]): Map<string, string[]> {
  const cards = points.filter(isCitation).map(cited)
  const members = new Map<string, string[]>()
  for (const whole of cards) {
    const own = cards.filter((member) => isMember(member, whole)).map((member) => member.id)
    if (own.length > 0) members.set(whole.id, own)
  }
  return members
}

const byCourse = new WeakMap<Course, Members>()

export function membersOfCourse(course: Course): Members {
  let members = byCourse.get(course)
  if (!members) {
    members = new Map(
      lessonsOf(course).flatMap(({ lesson }) => (lesson.kind === 'grammar' ? [...compositeMembers(lesson.points)] : [])),
    )
    byCourse.set(course, members)
  }
  return members
}

/**
 * En séance : la carte composée qui se présente alors qu'un de ses membres
 * reste à réussir plus loin dans la file (manqué et en attente de reprise, ou
 * pas encore posé) passe derrière lui. Renvoie la file réordonnée, `null`
 * quand la carte peut se jouer.
 */
export function holdComposite(
  queue: readonly Exercise[],
  position: number,
  members: Members,
  seen: ReadonlySet<string>,
  passed: ReadonlySet<string>,
): Exercise[] | null {
  const current = queue[position]
  if (!current) return null
  const ids = itemIdsOf(current)
  const own = ids.length === 1 ? members.get(ids[0]!) : undefined
  if (!own) return null
  const known = new Set(queue.filter((exercise) => passed.has(exercise.id)).flatMap(itemIdsOf))
  let last = -1
  for (let index = position + 1; index < queue.length; index++) {
    const exercise = queue[index]!
    const missed = seen.has(exercise.id) && !passed.has(exercise.id)
    if (itemIdsOf(exercise).some((id) => own.includes(id) && (missed || !known.has(id)))) last = index
  }
  if (last === -1) return null
  const next = queue.slice()
  next.splice(position, 1)
  next.splice(last, 0, current)
  return next
}

/** Les éléments remis à plus tard emportent les cartes composées qui les contiennent. */
export function withComposites(ids: readonly string[], members: Members): string[] {
  const wholes = [...members].filter(([, own]) => own.some((id) => ids.includes(id))).map(([id]) => id)
  return [...new Set([...ids, ...wholes])]
}

/**
 * Hors leçon (révision, entraînement…) : une carte composée dont un membre n'est
 * pas su (jamais répondu, ou manqué à la dernière réponse) amène ce membre avec
 * elle, `holdComposite` le faisant passer d'abord. Si un membre attend son
 * rattrapage, elle attend avec lui.
 */
export function withUnknownMembers(
  entries: readonly { card: CardState; item: PracticeItem }[],
  cards: Record<string, CardState>,
  deferred: Record<string, number>,
  itemsById: ReadonlyMap<string, ItemLocation>,
  members: Members,
  now: number,
): { card: CardState; item: PracticeItem }[] {
  const kept = entries.filter((entry) => !members.get(entry.item.id)?.some((id) => id in deferred))
  const present = new Set(kept.map((entry) => entry.item.id))
  const added: { card: CardState; item: PracticeItem }[] = []
  for (const entry of kept) {
    for (const id of members.get(entry.item.id) ?? []) {
      const card = cards[id]
      const located = itemsById.get(id)
      if (present.has(id) || !located || (card && card.lastReviewed !== null && !card.missed)) continue
      present.add(id)
      added.push({ card: card ?? createCard(id, now), item: located.item })
    }
  }
  return [...kept, ...added]
}
