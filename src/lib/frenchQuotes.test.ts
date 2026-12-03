import { describe, expect, it } from 'vitest'
import { matchesAnswer } from '@/engine/exercises'
import { frenchQuotes, glueQuotes, keepQuotes, unifyQuotes } from './frenchQuotes'

/** Frappe un texte caractère par caractère à la fin du champ. */
const type = (text: string) => [...text].reduce((value, char) => frenchQuotes(value, value + char).value, '')

describe('frenchQuotes', () => {
  it('convertit les guillemets droits à la frappe', () => {
    expect(type('"dans son état habituel"')).toBe('« dans son état habituel »')
    expect(type('il demeure "chez lui", dit-il')).toBe('il demeure « chez lui », dit-il')
  })

  it('n’ajoute pas de seconde espace à celle qu’on tape', () => {
    expect(type('" ainsi "')).toBe('« ainsi »')
  })

  it('ferme une citation ouverte hors du champ', () => {
    expect(type('habituel"')).toBe('habituel »')
  })

  it('laisse effacer et place le curseur après l’insertion', () => {
    expect(frenchQuotes('« ', '«').value).toBe('«')
    expect(frenchQuotes('un  mot', 'un " mot')).toEqual({ value: 'un « mot', caret: 5 })
  })

  it('compare sans égard à la forme des guillemets', () => {
    expect(unifyQuotes('«l’un»')).toBe(unifyQuotes('"l\'un"'))
  })

  it('juge une réponse sans tenir compte des guillemets', () => {
    expect(matchesAnswer('« dans son état habituel »', [], 'dans son état habituel')).toBe(true)
    expect(matchesAnswer('« dans son état habituel »', [], type('"dans son état habituel"'))).toBe(true)
  })
})

describe('espaces insécables', () => {
  it('les met à l’intérieur des guillemets, écrites ou non', () => {
    expect(keepQuotes('dit « bonjour » ici')).toBe('dit «\u00a0bonjour\u00a0» ici')
    expect(keepQuotes('«bonjour»')).toBe('«\u00a0bonjour\u00a0»')
    expect(keepQuotes('« ')).toBe('«\u00a0')
    expect(keepQuotes(' »')).toBe('\u00a0»')
    expect(keepQuotes('«\u202fx\u00a0»')).toBe('«\u202fx\u00a0»')
  })

  it('ne change pas la longueur d’une réponse comparée', () => {
    expect(glueQuotes('« x »')).toHaveLength(5)
  })
})
