import { describe, expect, it } from 'vitest'
import { buildLessonSession } from '@/engine/exercises'
import { tidyText } from '../../tools/content/tidy'
import { citationCardFromSelection } from '@/screens/editor/textUnit'
import {
  brokenHighlight,
  highlightBand,
  highlightExcerpts,
  isHighlighted,
  passageParagraphs,
  passageWords,
  setHighlight,
  spanOfWords,
  strippedOffset,
  stripHighlights,
} from './highlights'
import type { GrammarLesson, NoteColor } from './schema'

/** Surligne du mot `first` au mot `last`, tels qu'ils se lisent à l'écran. */
function mark(text: string, first: string, last = first, color: NoteColor | null = 'amber'): string {
  const paragraphs = passageParagraphs(text)
  const words = passageWords(paragraphs)
  const shown = words.map((word) =>
    paragraphs[word.paragraph]!.map((run) => run.text)
      .join('')
      .slice(word.from, word.to),
  )
  return setHighlight(text, spanOfWords(words, shown.indexOf(first), shown.indexOf(last)), color)
}

const TEXT = "C'est par pure ignorance que les disciples expliquent Hegel."

describe('surlignage d’un texte cité', () => {
  it('pose le marqueur de couleur des rappels autour des mots', () => {
    expect(mark(TEXT, 'pure', 'ignorance')).toBe(
      "C'est par {amber}pure ignorance{/amber} que les disciples expliquent Hegel.",
    )
  })

  it('surligne un mot sans son élision', () => {
    expect(mark("Contre l'accommodement.", 'accommodement.')).toBe("Contre l'{amber}accommodement.{/amber}")
  })

  it('joint deux mots surlignés côte à côte en un seul trait', () => {
    expect(mark(mark(TEXT, 'pure'), 'ignorance')).toBe(mark(TEXT, 'pure', 'ignorance'))
  })

  it('efface tout ou partie d’un trait, sans laisser d’espace surlignée au bord', () => {
    const marked = mark(TEXT, 'par', 'ignorance')
    expect(mark(marked, 'par', 'ignorance', null)).toBe(TEXT)
    expect(mark(marked, 'pure', 'pure', null)).toBe(
      "C'est {amber}par{/amber} pure {amber}ignorance{/amber} que les disciples expliquent Hegel.",
    )
  })

  it('change la couleur d’une partie d’un trait', () => {
    expect(mark(mark(TEXT, 'pure', 'ignorance'), 'ignorance', 'ignorance', 'sky')).toBe(
      "C'est par {amber}pure{/amber} {sky}ignorance{/sky} que les disciples expliquent Hegel.",
    )
  })

  it('garde l’italique emboîté, même coupé par le trait', () => {
    const text = 'Dans *Le Capital* il écrit.'
    const marked = mark(text, 'Capital', 'il')
    expect(brokenHighlight(marked)).toBeNull()
    expect(stripHighlights(marked)).not.toContain('{')
    expect(passageParagraphs(marked)[0]!.map((run) => run.text).join('')).toBe('Dans Le Capital il écrit.')
    expect(mark(marked, 'Capital', 'il', null)).toBe(text)
    // La mise en forme automatique de l'enregistrement ne le défait pas.
    expect(brokenHighlight(tidyText(marked))).toBeNull()
    expect(tidyText(tidyText(marked))).toBe(tidyText(marked))
  })

  it('ne traverse jamais un alinéa', () => {
    const marked = mark('Un premier alinéa.\n\nUn second alinéa.', 'premier', 'second')
    expect(marked).toBe('Un {amber}premier alinéa.{/amber}\n\n{amber}Un second{/amber} alinéa.')
    expect(brokenHighlight(marked)).toBeNull()
  })

  it('retrouve le trait entier sous un mot, et dit si une plage est déjà surlignée', () => {
    const paragraphs = passageParagraphs(mark(TEXT, 'pure', 'que'))
    const words = passageWords(paragraphs)
    const band = highlightBand(paragraphs, words[3]!)!
    expect(band).toEqual(spanOfWords(words, 3, 5))
    expect(highlightBand(paragraphs, words[0]!)).toBeNull()
    expect(isHighlighted(paragraphs, band, 'amber')).toBe(true)
    expect(isHighlighted(paragraphs, band, 'sky')).toBe(false)
    expect(isHighlighted(paragraphs, spanOfWords(words, 2, 4), 'amber')).toBe(false)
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
