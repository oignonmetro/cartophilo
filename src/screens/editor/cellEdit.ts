import type { NoteColor } from '@/content/schema'
import {
  hasMark,
  insertRuns,
  markupFromRuns,
  marksAt,
  mergeRuns,
  reparseRuns,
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
 * Les retouches d'une case de tableau, sur ses segments : les mêmes que celles
 * d'un bloc du rappel, sans tout ce qui touche aux blocs (une case n'en est
 * qu'un, d'une seule ligne).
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

/**
 * Des marqueurs tapés tels quels deviennent leur mise en forme, et les barres
 * (qui couperaient la rangée) des « / » ; le curseur garde sa distance à la fin.
 */
export function tidyCell({ runs, from, to }: CellState): CellState {
  const unbarred = mergeRuns(runs.map((run) => ({ ...run, text: run.text.replace(/\|/g, '/') })))
  const reread = reparseRuns(unbarred)
  if (!reread) return { runs: unbarred, from, to }
  const before = runsLength(unbarred)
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

/** Collage : le texte au format des `notes:` se relit comme tel, sur une seule ligne. */
export function insertMarkup({ runs, from, to }: CellState, markup: string): CellState {
  const pasted = runsFromMarkup(cleanCell(markup.replace(/\r\n?/g, '\n')))
  const at = from + runsLength(pasted)
  return { runs: mergeRuns([...sliceRuns(runs, 0, from), ...pasted, ...sliceRuns(runs, to)]), from: at, to: at }
}

/** Pose ou retire une mise en forme sur la sélection (non vide). */
export function toggleCellMark({ runs, from, to }: CellState, key: MarkKey, color?: NoteColor): CellState {
  const active = hasMark(runs, from, to, key, color)
  return { runs: restyle(runs, from, to, (marks) => withMark(marks, key, !active, color)), from, to }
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
