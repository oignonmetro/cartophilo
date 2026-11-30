import {
  markupFromRuns,
  mergeRuns,
  runsFromMarkup,
  sameMarks,
  sliceRuns,
  withMark,
  type Run,
} from '../screens/editor/richNotes.ts'
import { noteColorSchema, type NoteColor } from './schema.ts'

/**
 * Le surlignage d'un texte étudié (`passage.text`, voir content/textes.md).
 *
 * Pas de second système : un surlignage s'écrit avec le marqueur de couleur des
 * rappels, `{amber}…{/amber}` ; dans un texte cité, il se lit comme un coup de
 * surligneur (voir `PassageText`) au lieu de teinter les lettres. Il ne
 * traverse jamais un alinéa. Les fonctions d'ici travaillent sur le texte
 * visible, découpé en segments comme dans l'éditeur des rappels (voir
 * `richNotes.ts`), pour que les autres mises en forme (italique, gras…)
 * restent toujours bien emboîtées.
 */

const TAG_SOURCE = `\\{\\/?(?:${noteColorSchema.options.join('|')})\\}`
const tags = () => new RegExp(TAG_SOURCE, 'g')
const PARAGRAPH_BREAK = /(\n\s*\n)/

export const hasHighlights = (text: string): boolean => new RegExp(TAG_SOURCE).test(text)

/** Le texte sans ses surlignages : ce que citent les cartes. */
export const stripHighlights = (text: string): string => text.replace(tags(), '')

/** La position, dans le texte sans surlignages, d'une position du texte écrit. */
export function strippedOffset(text: string, offset: number): number {
  let removed = 0
  for (const match of text.matchAll(tags())) {
    if (match.index >= offset) break
    removed += Math.min(match[0].length, offset - match.index)
  }
  return offset - removed
}

/** Une position dans le texte visible : l'alinéa, puis le rang du caractère. */
export interface Spot {
  paragraph: number
  offset: number
}

/** Une plage du texte visible, fin exclue. */
export interface Span {
  start: Spot
  end: Spot
}

/** Un mot qu'on peut surligner. */
export interface Word {
  paragraph: number
  from: number
  to: number
}

/** Les alinéas d'un texte, en segments ; mêmes coupes que `PassageText`. */
export function passageParagraphs(text: string): Run[][] {
  return text.split(PARAGRAPH_BREAK).flatMap((chunk, index) => (index % 2 === 0 ? [runsFromMarkup(chunk)] : []))
}

const visible = (runs: Run[]) => runs.map((run) => run.text).join('')

/**
 * Les mots d'un texte, dans l'ordre. Une élision (« l' », « qu' ») en est un à
 * elle seule : on surligne « accommodement » sans son article.
 */
export function passageWords(paragraphs: Run[][]): Word[] {
  return paragraphs.flatMap((runs, paragraph) =>
    [...visible(runs).matchAll(/[^\s'’]*['’]|[^\s'’]+/g)].map((match) => ({
      paragraph,
      from: match.index,
      to: match.index + match[0].length,
    })),
  )
}

/** La plage qui va d'un mot à un autre, dans quelque sens qu'on les donne. */
export function spanOfWords(words: readonly Word[], a: number, b: number): Span {
  const first = words[Math.min(a, b)]!
  const last = words[Math.max(a, b)]!
  return { start: { paragraph: first.paragraph, offset: first.from }, end: { paragraph: last.paragraph, offset: last.to } }
}

/** La couleur de chaque caractère visible d'un alinéa. */
export function colorsOf(runs: Run[]): (NoteColor | undefined)[] {
  return runs.flatMap((run) => Array.from({ length: run.text.length }, () => run.marks.color))
}

/** Les bornes d'une plage dans l'alinéa `paragraph`. */
function boundsIn(span: Span, paragraph: number, length: number): [number, number] {
  return [
    paragraph === span.start.paragraph ? span.start.offset : 0,
    paragraph === span.end.paragraph ? span.end.offset : length,
  ]
}

/** Toute la plage porte-t-elle déjà cette couleur ? Les espaces ne comptent pas. */
export function isHighlighted(paragraphs: Run[][], span: Span, color: NoteColor): boolean {
  let seen = false
  for (let p = span.start.paragraph; p <= span.end.paragraph; p++) {
    const runs = paragraphs[p] ?? []
    const text = visible(runs)
    const colors = colorsOf(runs)
    const [from, to] = boundsIn(span, p, text.length)
    for (let i = from; i < to; i++) {
      if (/\s/.test(text[i]!)) continue
      if (colors[i] !== color) return false
      seen = true
    }
  }
  return seen
}

/**
 * Le surlignage d'un seul tenant qui touche ce mot, tout entier : ce qu'un
 * simple appui retire. `null` si le mot n'est pas surligné.
 */
export function highlightBand(paragraphs: Run[][], word: Word): Span | null {
  const colors = colorsOf(paragraphs[word.paragraph] ?? [])
  let from = word.from
  while (from < word.to && !colors[from]) from++
  if (from === word.to) return null
  const color = colors[from]
  let to = from + 1
  while (from > 0 && colors[from - 1] === color) from--
  while (to < colors.length && colors[to] === color) to++
  return { start: { paragraph: word.paragraph, offset: from }, end: { paragraph: word.paragraph, offset: to } }
}

/**
 * Repose les couleurs d'un alinéa, caractère par caractère. Une suite
 * d'espaces prend la couleur de ses deux voisins s'ils ont la même (deux mots
 * surlignés côte à côte ne font qu'un trait), et reste nue sinon : un
 * surlignage commence et finit toujours sur un mot.
 */
function paint(runs: Run[], colors: (NoteColor | undefined)[]): Run[] {
  const text = visible(runs)
  const wanted = [...colors]
  for (const gap of text.matchAll(/\s+/g)) {
    const before = wanted[gap.index - 1]
    const after = wanted[gap.index + gap[0].length]
    for (let i = gap.index; i < gap.index + gap[0].length; i++) wanted[i] = before === after ? before : undefined
  }
  const out: Run[] = []
  let at = 0
  for (let i = 1; i <= text.length; i++) {
    if (i < text.length && wanted[i] === wanted[at]) continue
    const color = wanted[at]
    for (const run of sliceRuns(runs, at, i)) {
      out.push({ text: run.text, marks: withMark(run.marks, 'color', Boolean(color), color) })
    }
    at = i
  }
  return mergeRuns(out)
}

const sameRuns = (a: Run[], b: Run[]) =>
  a.length === b.length && a.every((run, i) => run.text === b[i]!.text && sameMarks(run.marks, b[i]!.marks))

/**
 * Surligne une plage (`color`), ou y efface tout surlignage (`null`). Seuls
 * les alinéas touchés se réécrivent ; un alinéa qui ne se relirait pas à
 * l'identique est laissé tel quel.
 */
export function setHighlight(text: string, span: Span, color: NoteColor | null): string {
  const chunks = text.split(PARAGRAPH_BREAK)
  for (let p = span.start.paragraph; p <= span.end.paragraph; p++) {
    const chunk = chunks[p * 2]
    if (chunk === undefined) continue
    const runs = runsFromMarkup(chunk)
    const colors = colorsOf(runs)
    const [from, to] = boundsIn(span, p, colors.length)
    for (let i = from; i < to; i++) colors[i] = color ?? undefined
    const next = paint(runs, colors)
    if (sameRuns(runs, next)) continue
    const written = markupFromRuns(next)
    if (sameRuns(runsFromMarkup(written), next)) chunks[p * 2] = written
  }
  return chunks.join('')
}

/* ——— Un extrait cité ailleurs que dans son paragraphe ——— */

/** Les caractères qui comptent pour reconnaître un extrait : ni espaces, ni variantes de guillemets et d'apostrophes. */
function letters(runs: Run[]): { letters: string; at: number[] } {
  const text = visible(runs)
  const at: number[] = []
  let out = ''
  for (let i = 0; i < text.length; i++) {
    if (/\s/.test(text[i]!)) continue
    out += text[i]!.replace(/[’‘]/, "'").replace(/[«»“”]/, '"')
    at.push(i)
  }
  return { letters: out, at }
}

/** L'extrait avec les surlignages qu'il a dans le paragraphe ; `null` s'il ne s'y retrouve pas. */
function carried(passage: string, excerpt: string): string | null {
  const paragraphs = passageParagraphs(passage)
  const source = paragraphs.map((runs) => {
    const found = letters(runs)
    const colors = colorsOf(runs)
    return { letters: found.letters, colors: found.at.map((i) => colors[i]) }
  })
  const whole = source.map((part) => part.letters).join('')
  const runs = runsFromMarkup(excerpt)
  const target = letters(runs)
  const from = target.letters ? whole.indexOf(target.letters) : -1
  if (from === -1) return null
  const sourceColors = source.flatMap((part) => part.colors)
  const colors = colorsOf(runs)
  target.at.forEach((i, rank) => (colors[i] = sourceColors[from + rank]))
  return markupFromRuns(paint(runs, colors))
}

/**
 * Les extraits d'un paragraphe, mis bout à bout, avec ses surlignages : le
 * texte d'une section « === k » se reconstitue depuis les cartes-citation, qui
 * n'en portent pas (voir `buildPassageSession`).
 */
export function highlightExcerpts(passage: string | undefined, excerpts: string[]): string {
  const joined = excerpts.join(' ')
  if (!passage || !hasHighlights(passage)) return joined
  return carried(passage, joined) ?? excerpts.map((excerpt) => carried(passage, excerpt) ?? excerpt).join(' ')
}

/* ——— Contrôle (voir `content:check`) ——— */

/**
 * Le premier alinéa dont la mise en forme se perdrait : un marqueur de couleur
 * resté à l'écran (jamais fermé, ou à cheval sur deux alinéas), ou un alinéa
 * que le surligneur ne saurait pas réécrire. `null` si tout se retrouve.
 */
export function brokenHighlight(text: string): string | null {
  for (const chunk of text.split(PARAGRAPH_BREAK)) {
    const runs = runsFromMarkup(chunk)
    if (hasHighlights(visible(runs)) || !sameRuns(runsFromMarkup(markupFromRuns(runs)), runs)) return chunk.trim()
  }
  return null
}
