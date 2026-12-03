import { describe, expect, it } from 'vitest'
import { cellMarkup, cellRuns, cellFormat, insertMarkup, paintCell, quoteCell, tidyField, toggleCellMark } from './cellEdit'
import { cleanCell } from './tableGrid'

const state = (markup: string, from = 0, to = from) => ({ runs: cellRuns(markup), from, to })

describe('cases de tableau', () => {
  it('pose et retire le gras sur la sélection, sans marqueur dans le texte', () => {
    const bold = toggleCellMark(state("L'espace n'est", 2, 8), 'strong')
    expect(cellMarkup(bold.runs)).toBe("L'**espace** n'est")
    expect(cellMarkup(toggleCellMark(bold, 'strong').runs)).toBe("L'espace n'est")
  })

  it('colore toute la case sans sélection', () => {
    expect(cellMarkup(paintCell(state('un **mot**', 1), 'teal').runs)).toBe('{teal}un **mot**{/teal}')
  })

  it('relit les marqueurs tapés', () => {
    const typed = tidyField({ runs: [{ text: 'un **mot**', marks: {} }], from: 10, to: 10 }, cellFormat)
    expect(typed.runs.map((run) => run.text)).toEqual(['un ', 'mot'])
    expect(typed.from).toBe(6)
  })

  it('garde la barre d’un renvoi, remplace les autres', () => {
    expect(cleanCell('a | [[g-vie|Vie]]')).toBe('a / [[g-vie|Vie]]')
    expect(cellMarkup(insertMarkup(state(''), 'voir [[g-vie|Vie]]\n| ici').runs)).toBe('voir [[g-vie|Vie]] / ici')
  })

  it('écrit des guillemets français autour de la sélection', () => {
    expect(cellMarkup(quoteCell(state('le mot', 3, 6)).runs)).toBe('le « mot »')
  })
})
