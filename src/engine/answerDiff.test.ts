import { describe, expect, it } from 'vitest'
import { diffAnswer, type DiffSegment } from './answerDiff'

const wrong = (segments: DiffSegment[]) => segments.filter((segment) => segment.wrong).map((segment) => segment.text)

describe('diffAnswer', () => {
  it('désigne le mot faux et celui qu’il fallait écrire', () => {
    const diff = diffAnswer('la vie est une puissance de l’âme', 'la vie est une activité de l’âme')
    expect(wrong(diff.typed)).toEqual(['puissance'])
    expect(wrong(diff.expected)).toEqual(['activité'])
    expect(diff.shared).toBe(true)
  })

  it('désigne un mot oublié ou ajouté', () => {
    expect(wrong(diffAnswer('la fin dernière', 'la fin la dernière').expected)).toEqual(['la'])
    expect(wrong(diffAnswer('la fin toute dernière', 'la fin dernière').typed)).toEqual(['toute'])
  })

  it('ignore casse, accents et ponctuation, comme la correction', () => {
    const diff = diffAnswer('LAME, principe', 'l’âme : principe vital')
    expect(wrong(diffAnswer('L’ame principe', 'l’âme : principe vital').typed)).toEqual([])
    expect(wrong(diff.expected)).toContain('vital')
  })

  it('ne compte pas manqué ce qui est entre parenthèses', () => {
    expect(wrong(diffAnswer('les lois', 'les Lois (οἱ Νόμοι) d’Athènes').expected)).toEqual(['d’Athènes'])
  })

  it('ancre l’alignement sur les mots pleins', () => {
    expect(wrong(diffAnswer('activité de', 'de la même activité').typed)).toEqual(['de'])
  })

  it('signale qu’aucun mot n’est commun', () => {
    expect(diffAnswer('matière', 'forme').shared).toBe(false)
  })

  it('reconstitue la réponse à l’identique', () => {
    const expected = 'un  corps, l’âme ; le tout'
    expect(diffAnswer('x', expected).expected.map((segment) => segment.text).join('')).toBe(expected)
  })
})
