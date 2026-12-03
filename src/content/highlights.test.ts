import { describe, expect, it } from 'vitest'
import { buildLessonSession } from '@/engine/exercises'
import { tidyText } from '../../tools/content/tidy'
import { citationCardFromSelection } from '@/screens/editor/textUnit'
import { toggleCellMark } from '@/screens/editor/cellEdit'
import { citationFromRuns, parsePassage, serializePassage } from '@/screens/editor/passageFormat'
import { runsText } from '@/screens/editor/richNotes'
import { brokenHighlight, highlightExcerpts, passageParagraphs, strippedOffset, stripHighlights } from './highlights'
import type { GrammarLesson, NoteColor } from './schema'

/** Surligne dans le champ du texte cité, de `first` à la fin de `last` ; repasser la même couleur l'efface. */
function mark(text: string, first: string, last = first, color: NoteColor = 'amber'): string {
  const runs = parsePassage(text)
  const shown = runsText(runs)
  const state = { runs, from: shown.indexOf(first), to: shown.indexOf(last) + last.length }
  return serializePassage(toggleCellMark(state, 'color', color).runs, text)
}

const TEXT = "C'est par pure ignorance que les disciples expliquent Hegel."

describe('surlignage d’un texte cité', () => {
  it('pose le marqueur de couleur des rappels autour des mots, espaces des bords dehors', () => {
    expect(mark(TEXT, 'pure', 'ignorance ')).toBe(
      "C'est par {amber}pure ignorance{/amber} que les disciples expliquent Hegel.",
    )
  })

  it('efface tout ou partie d’un trait', () => {
    const marked = mark(TEXT, 'par', 'ignorance')
    expect(mark(marked, 'par', 'ignorance')).toBe(TEXT)
    expect(mark(marked, 'pure')).toBe(
      "C'est {amber}par {/amber}pure{amber} ignorance{/amber} que les disciples expliquent Hegel.",
    )
  })

  it('garde l’italique emboîté, même coupé par le trait', () => {
    const text = 'Dans *Le Capital* il écrit.'
    const marked = mark(text, 'Capital', 'il')
    expect(brokenHighlight(marked)).toBeNull()
    expect(passageParagraphs(marked)[0]!.map((run) => run.text).join('')).toBe('Dans Le Capital il écrit.')
    expect(mark(marked, 'Capital', 'il')).toBe(text)
    // La mise en forme automatique de l'enregistrement ne le défait pas.
    expect(brokenHighlight(tidyText(marked))).toBeNull()
    expect(tidyText(tidyText(marked))).toBe(tidyText(marked))
  })

  it('ne traverse jamais un alinéa', () => {
    const text = 'Un premier alinéa.\n\nUn second alinéa.'
    const marked = mark(text, 'premier', 'second')
    expect(marked).toBe('Un {amber}premier alinéa.{/amber}\n\n{amber}Un second{/amber} alinéa.')
    expect(brokenHighlight(marked)).toBeNull()
    expect(mark(marked, 'premier', 'second')).toBe(text)
  })

  it('ne réécrit pas l’alinéa qu’on n’a pas touché', () => {
    const text = 'Un **premier**\nalinéa.\n\nUn second.'
    expect(serializePassage(parsePassage(text), text)).toBe(text)
    expect(mark(text, 'second')).toBe('Un **premier**\nalinéa.\n\nUn {amber}second{/amber}.')
  })

  it('signale un marqueur jamais fermé ou à cheval sur deux alinéas', () => {
    expect(brokenHighlight('Un {amber}mot.')).toBe('Un {amber}mot.')
    expect(brokenHighlight('{amber}Un.\n\nDeux.{/amber}')).toBe('{amber}Un.')
    // Des accolades qui ne nomment pas une couleur sont du texte (une restitution éditoriale).
    expect(brokenHighlight('le {travail} vivant')).toBeNull()
  })
})

describe('surlignage et cartes', () => {
  const marked = 'Il était {amber}grand{/amber}. Il était beau.'

  it('situe une position dans le texte sans ses marqueurs', () => {
    expect(strippedOffset(marked, marked.indexOf('beau'))).toBe(stripHighlights(marked).indexOf('beau'))
    expect(strippedOffset(marked, marked.indexOf('mber'))).toBe(marked.indexOf('{'))
  })

  it('crée une carte-citation sans marqueur, même d’une sélection qui en coupe un', () => {
    const from = marked.indexOf('grand')
    expect(citationCardFromSelection(marked, from, marked.indexOf('.'), 'paragraph')).toEqual({
      sentence: '« Il était ___. Il était beau. »',
      answer: 'grand',
    })
  })

  it('troue la sélection faite dans le texte affiché, sans couper une mise en forme', () => {
    const runs = parsePassage('Il lut **Le {amber}Capital{/amber}** hier. Puis rien.')
    const from = runsText(runs).indexOf('Capital')
    expect(citationFromRuns(runs, from, from + 'Capital '.length, 'sentence')).toEqual({
      sentence: '« Il lut **Le **___ hier. »',
      answer: '**Capital**',
    })
    const hier = runsText(runs).indexOf('hier')
    expect(citationFromRuns(runs, hier, hier + 4, 'sentence')).toEqual({
      sentence: '« Il lut **Le Capital** ___. »',
      answer: 'hier',
    })
  })

  it('reporte le surlignage sur un extrait reconstitué depuis les cartes', () => {
    expect(highlightExcerpts(marked, ['Il était grand.'])).toBe('Il était {amber}grand{/amber}.')
    expect(highlightExcerpts(marked, ['Il était beau.'])).toBe('Il était beau.')
    // Deux extraits qui ne se suivent pas dans le paragraphe gardent chacun le leur.
    expect(highlightExcerpts('{sky}Un.{/sky} Deux. {pink}Trois.{/pink}', ['Un.', 'Trois.'])).toBe(
      '{sky}Un.{/sky} {pink}Trois.{/pink}',
    )
    expect(highlightExcerpts('Sans trait.', ['Autre  chose.'])).toBe('Autre  chose.')
  })

  it('montre le surlignage dans la section d’un fragment', () => {
    const lesson: GrammarLesson = {
      id: 'u-p1',
      title: 'Le titre',
      kind: 'grammar',
      notes: 'Vue d’ensemble.\n\n=== 2\nLe second.',
      passage: { label: '§1', text: 'Il était grand. Il était {amber}beau{/amber}.' },
      points: [
        { id: 'u-p1-1', fragment: '1/2', sentence: '« Il était ___. »', answer: 'grand', alt: [], options: [] },
        { id: 'u-p1-2', fragment: '2/2', sentence: '« Il était ___. »', answer: 'beau', alt: [], options: [] },
      ],
    }
    const rules = buildLessonSession(lesson, 0).filter((exercise) => exercise.kind === 'rule')
    expect(rules[1]).toMatchObject({ passage: { text: 'Il était {amber}beau{/amber}.' } })
  })
})
