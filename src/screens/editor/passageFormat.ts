import type { FieldFormat } from './cellEdit'
import { markupFromRuns, mergeRuns, runsFromMarkup, runsText, sliceRuns, type Run } from './richNotes'
import { citationCardFromSelection } from './textUnit'

/**
 * Le texte cité (`passage.text`) tel qu'on le retouche sur place : les mêmes
 * segments que le rappel, retours à la ligne compris. Chaque alinéa s'écrit à
 * part (aucun marqueur ne traverse une ligne vide), et celui qu'on n'a pas
 * touché garde son écriture exacte.
 */

const BREAK = /(\n\s*\n)/

export function parsePassage(text: string): Run[] {
  return mergeRuns(
    text.split(BREAK).flatMap((chunk, index) => (index % 2 === 0 ? runsFromMarkup(chunk) : [{ text: chunk, marks: {} }])),
  )
}

const keyOf = (runs: Run[]) => JSON.stringify(mergeRuns(runs).map((run) => [run.text, Object.entries(run.marks).sort()]))

export function serializePassage(runs: Run[], previous = ''): string {
  const known = new Map(
    previous
      .split(BREAK)
      .filter((_, index) => index % 2 === 0)
      .map((chunk) => [keyOf(runsFromMarkup(chunk)), chunk]),
  )
  let at = 0
  return runsText(runs)
    .split(BREAK)
    .map((chunk, index) => {
      const from = at
      at += chunk.length
      if (index % 2 === 1) return chunk
      const part = sliceRuns(runs, from, at)
      return known.get(keyOf(part)) ?? markupFromRuns(part)
    })
    .join('')
}

export const passageFormat: FieldFormat = {
  parse: parsePassage,
  serialize: serializePassage,
  same: (a, b) => a === b,
  breaks: true,
  highlight: true,
}

/**
 * Une carte-citation trouée sur la sélection `[from, to)` du texte tel qu'on le
 * voit (voir `citationCardFromSelection`) : le texte est réécrit en trois
 * morceaux, pour qu'aucune mise en forme ne soit coupée par le trou.
 */
export function citationFromRuns(
  runs: Run[],
  from: number,
  to: number,
  scope: 'sentence' | 'paragraph',
): { sentence: string; answer: string } | null {
  const selected = runsText(runs).slice(from, to)
  const start = from + selected.length - selected.trimStart().length
  const end = to - (selected.length - selected.trimEnd().length)
  if (end <= start) return null
  // Les surlignages ne passent pas dans la carte : retirés avant l'écriture, ils n'y coupent aucune autre mise en forme.
  const bare = runs.map(({ text, marks: { color: _color, ...marks } }) => ({ text, marks }))
  const piece = (a: number, b?: number) => serializePassage(sliceRuns(bare, a, b))
  const before = piece(0, start)
  const gap = piece(start, end)
  return citationCardFromSelection(before + gap + piece(end), before.length, before.length + gap.length, scope)
}
