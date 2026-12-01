import { describe, expect, it } from 'vitest'
import type { Lesson, LibraryCourse, Unit, Vocab } from './schema'
import { asideFrom, citationsOnlyLesson, courseLabel, findUnit, groupCoursesByLanguage, groupParts, lessonCountLabel, orderTrackUnits, titleYear, unitLetters } from './course'
import type { ManifestEntry } from './schema'

function vocab(id: string): Vocab {
  return { id, term: id, translation: id, alt: [] }
}

function lesson(id: string) {
  return { kind: 'vocab' as const, id, title: id, vocab: [vocab(`${id}-w`)] }
}

function unit(id: string, lessonIds: string[]): Unit {
  return { id, title: id, icon: 'book', color: 'teal', kind: 'vocab', lessons: lessonIds.map(lesson) }
}

const COURSE: LibraryCourse = {
  id: 'c',
  name: 'Cours',
  learning: 'en',
  known: 'fr',
  flag: '🇬🇧',
  status: 'available',
  default: false,
  version: 1,
  layout: 'library',
  tracks: [
    {
      id: 'vocabulaire',
      title: 'Vocabulaire',
      kind: 'vocab',
      color: 'teal',
      icon: 'book',
      dividerBefore: false,
      units: [unit('v1', ['v1-l1', 'v1-l2']), unit('v2', ['v2-l1'])],
    },
    {
      id: 'grammaire',
      title: 'Grammaire',
      kind: 'vocab',
      color: 'violet',
      icon: 'compass',
      dividerBefore: false,
      units: [unit('g1', ['g1-l1'])],
    },
  ],
}

describe('recherche d’unité', () => {
  it('retrouve une unité de n’importe quelle piste', () => {
    expect(findUnit(COURSE, 'g1')?.title).toBe('g1')
    expect(findUnit(COURSE, 'v2')?.title).toBe('v2')
  })

  it('renvoie null pour une unité inconnue', () => {
    expect(findUnit(COURSE, 'inexistante')).toBeNull()
  })
})

function entry(partial: Partial<ManifestEntry> & Pick<ManifestEntry, 'id' | 'learning'>): ManifestEntry {
  return {
    name: 'Anglais',
    known: 'fr',
    flag: '🇬🇧',
    layout: 'library',
    status: 'available',
    default: false,
    version: 1,
    file: `${partial.id}.json`,
    itemCount: 0,
    lessonCount: 0,
    ...partial,
  }
}

describe('courseLabel', () => {
  it('compose la langue et le niveau', () => {
    expect(courseLabel({ name: 'Anglais', level: 'B1' })).toBe('Anglais B1')
  })

  it('se rabat sur la langue seule sans niveau', () => {
    expect(courseLabel({ name: 'Anglais' })).toBe('Anglais')
  })
})

describe('groupCoursesByLanguage', () => {
  it('regroupe les niveaux d’une même langue, dans l’ordre du manifeste', () => {
    const groups = groupCoursesByLanguage([
      entry({ id: 'fr-en-b1', learning: 'en', level: 'B1' }),
      entry({ id: 'fr-en-b2', learning: 'en', level: 'B2' }),
      entry({ id: 'fr-ru-a1', learning: 'ru', name: 'Russe', flag: '🇷🇺', level: 'A1' }),
    ])
    expect(groups).toHaveLength(2)
    expect(groups[0]).toMatchObject({ learning: 'en', name: 'Anglais', flag: '🇬🇧' })
    expect(groups[0].courses.map((c) => c.id)).toEqual(['fr-en-b1', 'fr-en-b2'])
    expect(groups[1]).toMatchObject({ learning: 'ru', name: 'Russe', flag: '🇷🇺' })
    expect(groups[1].courses.map((c) => c.id)).toEqual(['fr-ru-a1'])
  })

  it('place un groupe à la position de son premier cours, même entrelacé', () => {
    const groups = groupCoursesByLanguage([
      entry({ id: 'fr-en-b1', learning: 'en', level: 'B1' }),
      entry({ id: 'fr-ru-a1', learning: 'ru', name: 'Russe', flag: '🇷🇺', level: 'A1' }),
      entry({ id: 'fr-en-b2', learning: 'en', level: 'B2' }),
    ])
    expect(groups.map((g) => g.learning)).toEqual(['en', 'ru'])
    expect(groups[0].courses.map((c) => c.id)).toEqual(['fr-en-b1', 'fr-en-b2'])
  })

  it('renvoie un groupe par cours pour une seule langue', () => {
    const groups = groupCoursesByLanguage([entry({ id: 'fr-en-b1', learning: 'en', level: 'B1' })])
    expect(groups).toHaveLength(1)
    expect(groups[0].courses).toHaveLength(1)
  })

  it('ne casse rien sur une liste vide', () => {
    expect(groupCoursesByLanguage([])).toEqual([])
  })
})

describe('lessonCountLabel', () => {
  const letters = (ids: string[]): Vocab[] =>
    ids.map((id) => ({ id, term: id, translation: id, alt: [], pos: 'lettre' as const }))

  it('compte en lettres une leçon qui n’enseigne que des lettres', () => {
    const alphabet = { kind: 'vocab' as const, id: 'l', title: 'l', vocab: letters(['а', 'к', 'м']) }
    expect(lessonCountLabel(alphabet)).toBe('3 lettres')
  })

  it('accorde le singulier', () => {
    const one = { kind: 'vocab' as const, id: 'l', title: 'l', vocab: letters(['а']) }
    expect(lessonCountLabel(one)).toBe('1 lettre')
  })

  it('compte en mots dès qu’un mot se mêle aux lettres', () => {
    const mixed = {
      kind: 'vocab' as const,
      id: 'l',
      title: 'l',
      vocab: [...letters(['а', 'к']), vocab('мак')],
    }
    expect(lessonCountLabel(mixed)).toBe('3 mots')
  })

  it('laisse les autres natures à leur libellé', () => {
    const words = { kind: 'vocab' as const, id: 'l', title: 'l', vocab: [vocab('a'), vocab('b')] }
    expect(lessonCountLabel(words)).toBe('2 mots')
  })
})

describe('unitLetters', () => {
  const letters = (ids: string[]): Vocab[] =>
    ids.map((id) => ({ id, term: id, translation: id, alt: [], pos: 'lettre' as const }))

  it('joint les lettres enseignées, dans l’ordre des leçons', () => {
    const alphabet: Unit = {
      id: 'u',
      title: 'u',
      icon: 'book',
      color: 'teal',
      kind: 'vocab',
      lessons: [
        { kind: 'vocab', id: 'l1', title: 'l1', vocab: letters(['а', 'к']) },
        { kind: 'vocab', id: 'l2', title: 'l2', vocab: [vocab('мак')] },
      ],
    }
    expect(unitLetters(alphabet)).toBe('а к')
  })

  it('ne renvoie rien pour une unité qui n’enseigne aucune lettre', () => {
    expect(unitLetters(unit('v1', ['v1-l1']))).toBeNull()
  })
})

describe('citationsOnlyLesson', () => {
  const point = (id: string, sentence: string, fragment?: string) => ({ id, sentence, answer: 'x', alt: [], options: [], fragment })
  const text = (points: ReturnType<typeof point>[], label = '§1') => ({
    kind: 'grammar' as const,
    id: 'p1',
    title: 'Paragraphe',
    notes: 'Explication.',
    passage: { label, text: 'Il était beau.' },
    points,
  })

  it('garde les seules cartes-citation, et le paragraphe sans son explication', () => {
    const reduced = citationsOnlyLesson(
      text([
        point('a', '« Il était ___. »'),
        point('b', 'La thèse est ___.'),
        point('c', 'Il ___ beau.', '1/2'),
        point('d', '« Beau » veut dire ___ ici.'),
      ]),
    )
    expect(reduced?.notes).toBeUndefined()
    expect(reduced && 'points' in reduced ? reduced.points.map((p) => p.id) : null).toEqual(['a', 'c'])
    expect(reduced && 'passage' in reduced ? reduced.passage?.text : null).toBe('Il était beau.')
  })

  it('réduit aussi une leçon classique à ses cartes marquées `citation`', () => {
    const reduced = citationsOnlyLesson({
      kind: 'grammar' as const,
      id: 'l1',
      title: 'Leçon',
      notes: 'Rappel.',
      points: [
        { ...point('a', '« Le travail ___. » (premier manuscrit)'), citation: true },
        point('b', 'La thèse est ___.'),
        { ...point('c', '« Il était ___. »'), citation: false },
      ],
    })
    expect(reduced && 'points' in reduced ? reduced.points.map((p) => p.id) : null).toEqual(['a'])
  })

  it("laisse entière une leçon sans carte-citation, et ce qui n'est pas une leçon de grammaire", () => {
    expect(citationsOnlyLesson(text([point('b', 'La thèse est ___.')], 'Introduction'))).toBeNull()
    expect(citationsOnlyLesson(lesson('v1-l1'))).toBeNull()
  })
})

describe('groupParts', () => {
  const part = (id: string, label: string, text: string, partTitle?: string, source?: string) => ({
    kind: 'grammar' as const,
    id,
    title: `Leçon ${id}`,
    passage: { label, text, part: partTitle, source },
    points: [],
  })

  it("met bout à bout les portions consécutives d'une même partie, sous son intitulé", () => {
    const sections = groupParts([
      part('a', '§103 (1)', 'Première phrase.', 'Le renversement'),
      part('b', '§103 (1)', 'Deuxième phrase.', 'Le renversement'),
      part('c', '§103 (2)', 'Troisième phrase.', 'La nécessité'),
    ])
    expect(sections.map((s) => [s.label, s.title, s.text])).toEqual([
      ['§103 (1)', 'Le renversement', 'Première phrase. Deuxième phrase.'],
      ['§103 (2)', 'La nécessité', 'Troisième phrase.'],
    ])
  })

  it('laisse séparées les leçons sans partie, et ne fusionne pas deux ouvrages', () => {
    const sections = groupParts([
      part('a', '§1', 'Un.'),
      part('b', '§1', 'Deux.'),
      part('c', '§1 (1)', 'Trois.', 'P', 'A'),
      part('d', '§1 (1)', 'Quatre.', 'P', 'B'),
    ])
    expect(sections.map((s) => s.title)).toEqual(['Leçon a', 'Leçon b', 'P', 'P'])
  })
})

describe('ordre chronologique des pistes', () => {
  it("lit l'année dans la dernière parenthèse du titre", () => {
    expect(titleYear('Le travail aliéné (1844)')).toBe(1844)
    expect(titleYear('Le travail (salarié) comme non-capital (1857-1858)')).toBe(1857)
    expect(titleYear('Le capital (livre I)')).toBeNull()
    expect(titleYear('Sans date')).toBeNull()
  })

  it('range par date, en gardant l’ordre déclaré à date égale', () => {
    const units = [
      { id: 'a', title: 'Fétiche (1867)' },
      { id: 'b', title: 'Capital personnifié (1864)' },
      { id: 'c', title: 'Religion (1844)' },
      { id: 'd', title: 'Prolétariat (1844)' },
    ]
    expect(orderTrackUnits('textes', 'chronological', units).map((u) => u.id)).toEqual(['c', 'd', 'b', 'a'])
    expect(orderTrackUnits('textes', undefined, units).map((u) => u.id)).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('asideFrom', () => {
  const aside = (id: string, key?: string) => ({ ...lesson(id), ...(key ? { aside: key } : {}) })
  const u: Unit = {
    ...unit('u', []),
    lessons: [aside('a'), aside('p1', 'p'), aside('p2', 'p'), aside('p3', 'p'), aside('b'), aside('q1', 'q')],
  }

  it('rend la parenthèse de la leçon à sa fin', () => {
    expect(asideFrom(u, 'p1').map((l) => l.id)).toEqual(['p1', 'p2', 'p3'])
    expect(asideFrom(u, 'p2').map((l) => l.id)).toEqual(['p2', 'p3'])
  })

  it('ne rend rien hors parenthèse', () => {
    expect(asideFrom(u, 'a')).toEqual([])
    expect(asideFrom(u, 'inconnue')).toEqual([])
  })

  it("s'arrête à la première leçon d'une autre clé", () => {
    expect(asideFrom(u, 'q1').map((l) => l.id)).toEqual(['q1'])
  })

  it("met d'office entre parenthèses les introductions d'une unité de texte", () => {
    const passage = (id: string, label: string, key?: string): Lesson => ({
      ...aside(id, key),
      kind: 'grammar',
      points: [],
      passage: { label },
    })
    const text: Unit = {
      ...unit('t', []),
      lessons: [passage('i1', 'Introduction', 'i1'), passage('i2', 'Introduction'), passage('l1', '§1')],
    }
    expect(asideFrom(text, 'i1').map((l) => l.id)).toEqual(['i1', 'i2'])
    expect(asideFrom(text, 'i2').map((l) => l.id)).toEqual(['i2'])
    expect(asideFrom(text, 'l1')).toEqual([])
  })

  it("met d'office entre parenthèses les leçons de repérage", () => {
    const titled = (id: string, title: string): Lesson => ({ ...aside(id), title, kind: 'grammar', points: [] })
    const w: Unit = {
      ...unit('w', []),
      lessons: [titled('r1', 'Repérage : le plan du traité 6'), titled('a', 'Une leçon'), titled('r2', 'Repérage : le plan')],
    }
    expect(asideFrom(w, 'r1').map((l) => l.id)).toEqual(['r1'])
    expect(asideFrom(w, 'a')).toEqual([])
    expect(asideFrom(w, 'r2').map((l) => l.id)).toEqual(['r2'])
  })
})
