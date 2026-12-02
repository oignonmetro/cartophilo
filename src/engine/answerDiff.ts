import { normalizeForm } from './exercises'

/** Un morceau d'une réponse, tel qu'il s'affiche : un mot, ou le blanc qui le sépare du suivant. */
export interface DiffSegment {
  text: string
  /** Position du morceau dans la réponse. */
  at: number
  /** Dans la réponse tapée : en trop ou faux. Dans l'attendue : manqué. */
  wrong: boolean
}

export interface AnswerDiff {
  typed: DiffSegment[]
  expected: DiffSegment[]
  /** Vrai dès qu'un mot au moins se retrouve des deux côtés. */
  shared: boolean
}

interface Word {
  segment: DiffSegment
  /** Forme comparée ; vide pour un blanc ou une ponctuation seule. */
  key: string
  /** Entre parenthèses dans la réponse attendue : facultatif, jamais compté manqué. */
  optional: boolean
}

// Une élision se compare à part : dans « l'âme », seul « âme » peut être faux.
const PIECES = /\s+|[^\s'’‘]*['’‘]|[^\s'’‘]+/g

function wordsOf(value: string): Word[] {
  let depth = 0
  return [...value.matchAll(PIECES)].map((match) => {
    const text = match[0]
    const opens = text.split('(').length - 1
    const closes = text.split(')').length - 1
    const optional = depth + opens > 0
    depth = Math.max(depth + opens - closes, 0)
    return {
      segment: { text, at: match.index, wrong: false },
      key: normalizeForm(text.replace(/[«»…]/g, '')),
      optional,
    }
  })
}

/**
 * Compare mot à mot une réponse tapée à la réponse attendue, avec la même
 * tolérance que la correction (casse, accents, ponctuation : `normalizeForm`).
 *
 * Plus longue sous-suite commune, pesée par la longueur des mots : un « de »
 * retrouvé par hasard ne doit pas l'emporter sur le mot plein qui ancre
 * vraiment l'alignement. Tout ce qui reste en dehors est faux d'un côté,
 * manqué de l'autre.
 */
export function diffAnswer(typed: string, expected: string): AnswerDiff {
  const typedWords = wordsOf(typed.trim())
  const expectedWords = wordsOf(expected)
  const a = typedWords.filter((word) => word.key)
  const b = expectedWords.filter((word) => word.key)
  const weight = (i: number, j: number) => (a[i]!.key === b[j]!.key ? a[i]!.key.length + 1 : 0)

  // score[i][j] : meilleur alignement de a[i…] avec b[j…].
  const score = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const matched = weight(i, j) ? weight(i, j) + score[i + 1]![j + 1]! : 0
      score[i]![j] = Math.max(matched, score[i + 1]![j]!, score[i]![j + 1]!)
    }
  }

  for (const word of a) word.segment.wrong = true
  for (const word of b) word.segment.wrong = !word.optional
  let shared = false
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (weight(i, j) && score[i]![j] === weight(i, j) + score[i + 1]![j + 1]!) {
      a[i]!.segment.wrong = false
      b[j]!.segment.wrong = false
      shared = true
      i++
      j++
    } else if (score[i]![j] === score[i + 1]![j]!) i++
    else j++
  }

  return { typed: joinWrong(typedWords), expected: joinWrong(expectedWords), shared }
}

/** Des mots faux qui se suivent ne font qu'un passage, blancs compris : une seule mise en valeur. */
function joinWrong(words: readonly Word[]): DiffSegment[] {
  const joined: DiffSegment[] = []
  // Blancs et ponctuations seules en attente de savoir ce qui les suit.
  let gap: DiffSegment[] = []
  for (const { segment, key } of words) {
    if (!key) {
      gap.push(segment)
      continue
    }
    const last = joined[joined.length - 1]
    if (segment.wrong && last?.wrong) last.text += [...gap, segment].map((part) => part.text).join('')
    else joined.push(...gap, { ...segment })
    gap = []
  }
  return [...joined, ...gap]
}
