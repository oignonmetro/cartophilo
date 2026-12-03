import type { NoteColor } from '@/content/schema'
import {
  hasMark,
  insertRuns,
  markupFromRuns,
  marksAt,
  mergeRuns,
  restyle,
  runsFromMarkup,
  runsLength,
  runsText,
  sliceRuns,
  withMark,
  type MarkKey,
  type Marks,
  type Run,
} from './richNotes'
import { cleanCell } from './tableGrid'

/**
 * Les retouches d'un champ écrit sur place (case de tableau, texte cité), sur
 * ses segments : les mêmes que celles d'un bloc du rappel, sans tout ce qui
 * touche aux blocs.
 */

export interface CellState {
  runs: Run[]
  from: number
  to: number
}

const NBSP = ' '

/** La case telle qu'elle s'écrit dans sa rangée. */
export const cellMarkup = (runs: Run[]): string => cleanCell(markupFromRuns(runs))

export const cellRuns = (markup: string): Run[] => runsFromMarkup(markup)

/** Comment un champ lit et écrit son contenu. */
export interface FieldFormat {
  parse(markup: string): Run[]
  /** `previous` : ce que le champ disait avant, pour ne pas réécrire ce qu'on n'a pas touché. */
  serialize(runs: Run[], previous?: string): string
  /** Le texte reçu est-il celui que le champ vient d'écrire ? */
  same(emitted: string, received: string): boolean
  /** Le champ a-t-il plusieurs lignes ? */
  breaks?: boolean
  /** Une couleur y est-elle un surlignage ? */
  highlight?: boolean
}

/** Une case telle qu'elle revient de sa rangée : sans sa marge de tête, et rien si elle n'a que des espaces. */
const asWritten = (markup: string) => (markup.trim() ? markup.trimStart() : '')

export const cellFormat: FieldFormat = {
  parse: cellRuns,
  serialize: (runs) => cellMarkup(runs),
  same: (a, b) => asWritten(a) === asWritten(b),
}

/**
 * Des marqueurs tapés tels quels deviennent leur mise en forme (et, dans une
 * case, les barres qui couperaient la rangée des « / ») ; le curseur garde sa
 * distance à la fin.
 */
export function tidyField({ runs, from, to }: CellState, format: FieldFormat): CellState {
  const merged = mergeRuns(runs)
  const reread = format.parse(format.serialize(merged))
  if (runsText(reread) === runsText(merged)) return { runs: merged, from, to }
  const before = runsLength(merged)
  const after = runsLength(reread)
  const move = (pos: number) => Math.max(0, Math.min(after, after - (before - pos)))
  return { runs: reread, from: move(from), to: move(to) }
}

export function insertText({ runs, from, to }: CellState, text: string, pending?: Marks | null): CellState {
  const cut = mergeRuns([...sliceRuns(runs, 0, from), ...sliceRuns(runs, to)])
  const marks = pending ?? marksAt(cut, from)
  const at = from + text.length
  return { runs: insertRuns(cut, from, [{ text, marks }]), from: at, to: at }
}

/** Collage : le texte au format du contenu se relit comme tel. */
export function insertMarkup({ runs, from, to }: CellState, markup: string, format: FieldFormat = cellFormat): CellState {
  const text = markup.replace(/\r\n?/g, '\n')
  const pasted = format.parse(format.breaks ? text : cleanCell(text))
  const at = from + runsLength(pasted)
  return { runs: mergeRuns([...sliceRuns(runs, 0, from), ...pasted, ...sliceRuns(runs, to)]), from: at, to: at }
}

/**
 * Pose ou retire une mise en forme sur la sélection (non vide) : les espaces de
 * ses bords restent dehors, un marqueur collé à une espace ne s'appliquant pas.
 */
export function toggleCellMark({ runs, from, to }: CellState, key: MarkKey, color?: NoteColor): CellState {
  const selected = runsText(runs).slice(from, to)
  const start = from + selected.length - selected.trimStart().length
  const end = to - (selected.length - selected.trimEnd().length)
  if (end <= start) return { runs, from, to }
  // Déjà posée si chaque mot la porte : l'espace entre deux alinéas n'en porte jamais.
  const words = [...runsText(runs).slice(start, end).matchAll(/\S+/g)]
  const active = words.every((word) => hasMark(runs, start + word.index, start + word.index + word[0].length, key, color))
  return { runs: restyle(runs, start, end, (marks) => withMark(marks, key, !active, color)), from, to }
}

/**
 * La palette sous le tableau : la sélection, ou toute la case à défaut. La
 * sélection reste telle qu'elle était, pour essayer une autre couleur.
 */
export function paintCell(state: CellState, color: NoteColor): CellState {
  const whole = state.from === state.to
  const painted = toggleCellMark(whole ? { ...state, from: 0, to: runsLength(state.runs) } : state, 'color', color)
  return { ...painted, from: state.from, to: state.to }
}

/** La couleur que porte toute la sélection (toute la case à défaut), s'il y en a une. */
export function cellStateColor({ runs, from, to }: CellState): NoteColor | undefined {
  const slice = from === to ? runs : sliceRuns(runs, from, to)
  const first = slice[0]?.marks.color
  return first && slice.every((run) => run.marks.color === first) ? first : undefined
}

/** La mise en forme que la barre d'outils doit montrer allumée. */
export function cellStateMarks(state: CellState): Marks {
  const { runs, from, to } = state
  if (from === to) return marksAt(runs, from)
  const marks: Marks = {}
  for (const key of ['strong', 'em', 'underline', 'form'] as const) if (hasMark(runs, from, to, key)) marks[key] = true
  const first = sliceRuns(runs, from, to)[0]?.marks
  if (first?.link && hasMark(runs, from, to, 'link', first.link)) marks.link = first.link
  if (first?.color && hasMark(runs, from, to, 'color', first.color)) marks.color = first.color
  return marks
}

/** La touche `"` : guillemets français, dans le bon sens, ou autour de la sélection. */
export function quoteCell(state: CellState): CellState {
  const { runs, from, to } = state
  if (from !== to) {
    let next = insertRuns(runs, to, [{ text: `${NBSP}»`, marks: marksAt(runs, to) }])
    next = insertRuns(next, from, [{ text: `«${NBSP}`, marks: marksAt(runs, from + 1) }])
    return { runs: next, from: from + 2, to: to + 2 }
  }
  const before = runsText(runs).slice(0, from)
  if (before === '' || /[\s([{«‹⁠]$/.test(before)) return insertText(state, `«${NBSP}`)
  // Une espace déjà tapée avant le guillemet fermant devient l'insécable.
  const start = /[  ]$/.test(before) ? from - 1 : from
  return insertText({ runs, from: start, to: from }, `${NBSP}»`)
}
