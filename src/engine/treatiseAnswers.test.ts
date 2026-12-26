import { describe, expect, it } from 'vitest'
import { isNumberingCorrect, isPassageCorrect, isTermCorrect, isTitleCorrect, parseNumbering } from './treatiseAnswers'

describe('numérotation tapée', () => {
  it('lit le rang, l’Ennéade et la place', () => {
    expect(parseNumbering('53 [I, 1]')).toEqual({ chrono: 53, ennead: 1, place: 1 })
    expect(parseNumbering('9 [VI, 9]')).toEqual({ chrono: 9, ennead: 6, place: 9 })
    expect(parseNumbering('rien')).toBeNull()
    expect(parseNumbering('53')).toBeNull()
  })

  it('accepte les écritures voisines', () => {
    for (const typed of ['53 [I, 1]', '53 I 1', '53, I, 1', 'I, 1 (53)', '53 [i,1]', '[I,1] 53']) {
      expect(isNumberingCorrect('53 [I, 1]', typed)).toBe(true)
    }
  })

  it('distingue le rang chronologique de la place chez Porphyre', () => {
    expect(isNumberingCorrect('1 [I, 6]', '6 [I, 1]')).toBe(false)
    expect(isNumberingCorrect('1 [I, 6]', '1 [I, 6]')).toBe(true)
    expect(isNumberingCorrect('27 [IV, 3]', '27 [III, 4]')).toBe(false)
    expect(isNumberingCorrect('27 [IV, 3]', '27 [IV, 4]')).toBe(false)
  })
})

describe('titre tapé', () => {
  const title = 'Sur la raison pour laquelle l’être, un et identique, est partout tout entier I'

  it('ignore la casse, les accents et la ponctuation', () => {
    expect(isTitleCorrect('Sur l’immortalité de l’âme', 'sur l\'immortalite de l\'ame')).toBe(true)
    expect(isTitleCorrect(title, title.toLowerCase())).toBe(true)
  })

  it('pardonne une faute de frappe', () => {
    expect(isTitleCorrect('Sur la providence I', 'Sur la providance I')).toBe(true)
    expect(isTitleCorrect('Sur la providence I', 'Sur le destin')).toBe(false)
  })

  it('ne confond pas deux traités qui ne diffèrent que par leur numéro', () => {
    expect(isTitleCorrect('Sur la providence I', 'Sur la providence II')).toBe(false)
    expect(isTitleCorrect('Sur la providence II', 'Sur la providence II')).toBe(true)
    expect(isTitleCorrect('Sur la providence I', 'Sur la providence')).toBe(false)
    expect(isTitleCorrect('Sur les genres de l’être III', 'sur les genres de l’être ii')).toBe(false)
  })

  it('accepte un titre sans ce qui est entre parenthèses, ou sans son second titre', () => {
    const long =
      'Comment l’on dit que l’âme est intermédiaire entre la réalité indivisible et la réalité divisible (Sur la réalité de l’âme II)'
    expect(isTitleCorrect(long, long)).toBe(true)
    expect(
      isTitleCorrect(long, 'Comment l’on dit que l’âme est intermédiaire entre la réalité indivisible et la réalité divisible'),
    ).toBe(true)
    const double = 'Sur les difficultés relatives à l’âme III, ou Sur la vue'
    expect(isTitleCorrect(double, 'Sur les difficultés relatives à l’âme III')).toBe(true)
    expect(isTitleCorrect(double, 'Sur les difficultés relatives à l’âme II')).toBe(false)
  })

  it('refuse une réponse vide', () => {
    expect(isTitleCorrect('Sur le beau', '')).toBe(false)
    expect(isTitleCorrect('Sur le beau', '   ')).toBe(false)
  })
})

describe('isTermCorrect', () => {
  it('accepte une notion ou un terme grec sans accents, majuscules ni article', () => {
    expect(isTermCorrect('zôê', 'zoe')).toBe(true)
    expect(isTermCorrect('Âme', "l'âme")).toBe(true)
    expect(isTermCorrect('Raison séminale', 'raison seminal')).toBe(true)
    expect(isTermCorrect('Un', 'une')).toBe(false)
    expect(isTermCorrect('hulê', 'hylè')).toBe(true)
    expect(isTermCorrect('hulê', 'hulo')).toBe(false)
  })
})

describe('passage tapé d’un texte', () => {
  it('compare les nombres, dans l’ordre', () => {
    for (const typed of ['Traité 53, chap. 7-8', '53, 7-8', 'traité 53 chapitres 7 à 8', '53 7 8']) {
      expect(isPassageCorrect('Traité 53, chap. 7-8', typed)).toBe(true)
    }
    expect(isPassageCorrect('Traité 53, chap. 7-8', 'Traité 53, chap. 7')).toBe(false)
    expect(isPassageCorrect('Traité 53, chap. 7-8', 'Traité 7, chap. 53-8')).toBe(false)
    expect(isPassageCorrect('Traité 53, chap. 7-8', 'je ne sais pas')).toBe(false)
  })

  it('reconnaît une œuvre et un lieu, quelle que soit leur écriture', () => {
    const ok: [string, string][] = [
      ['Le Capital, livre I, chapitre 1, section 4, §114-119', 'capital I, 1, 4, 114 à 119'],
      ['Le Capital, livre I, chapitre XIII, section 10', 'Capital livre 1 chapitre 13 section 10'],
      ['Manuscrits de 1844, troisième manuscrit, « Propriété privée et communisme »', 'Manuscrits de 1844, 3e manuscrit, propriété privée et comunisme'],
      ['Manifeste du Parti communiste, I, « Bourgeois et prolétaires », fin', 'Manifeste, I, bourgeois et prolétaires'],
      ['Contribution à la critique de la philosophie du droit de Hegel, Introduction, §22 à §29', 'Introduction à la critique de la philosophie du droit, 22-29'],
      ['Chapitre VI. Résultats du procès de production immédiat, §103', 'Chapitre VI, §103'],
      ['Chapitre VI. Résultats du procès de production immédiat, §103', 'Résultats du procès de production, 103'],
      ['Thèse de doctorat, Ire partie, chapitre 4, note 2', 'thèse, première partie, chap. IV, note 2'],
      ['Grundrisse, cahier III, pages 9 et 10', 'Grundrisse III, 9-10'],
    ]
    for (const [expected, typed] of ok) {
      expect(isPassageCorrect(expected, expected), expected).toBe(true)
      expect(isPassageCorrect(expected, typed), typed).toBe(true)
    }
    const no: [string, string][] = [
      ['Le Capital, livre I, chapitre 1, section 4, §114-119', 'Capital, I, 1, 4, 120-122'],
      ['Le Capital, livre I, chapitre 1, section 4, §114-119', 'I, 1, 4, 114-119'],
      ['Manuscrits de 1844, troisième manuscrit, « Propriété privée et communisme »', 'Manuscrits de 1844, premier manuscrit, propriété privée et communisme'],
      ['Manuscrits de 1844, troisième manuscrit, « Propriété privée et communisme »', 'Manuscrits de 1844, troisième manuscrit'],
      ['Manifeste du Parti communiste, II, « Prolétaires et communistes »', 'Manifeste, II, Bourgeois et prolétaires'],
      ['Manifeste du Parti communiste, préambule et I, « Bourgeois et prolétaires »', 'Manifeste, I, Bourgeois et prolétaires'],
    ]
    for (const [expected, typed] of no) expect(isPassageCorrect(expected, typed), typed).toBe(false)
  })
})
