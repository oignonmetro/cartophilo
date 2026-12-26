import { describe, expect, it } from 'vitest'
import type { TermEntry, TextEntry, TreatiseEntry } from '@/content/schema'
import type { Exercise } from './exercises'
import {
  ACTIVE_COUNT,
  LINKS,
  STAGES,
  activeTreatises,
  isAcquired,
  isStageDone,
  isValidated,
  learningOrder,
  linksOf,
  materializeTreatise,
  numberingOf,
  reviewTreatises,
  stageOf,
  treatiseGhosts,
  type TreatiseProgress,
  type TreatiseStage,
} from './treatises'

// 54 traités : 6 Ennéades de 9, rang chronologique en boucle (pas celui de Plotin, peu importe ici).
// Les index 3, 12, 30 et 41 sont en gras, les index 3, 12 et 30 ont des thèses (trois chacun), les index 3, 12 et 20 des exemples (deux chacun).
const ENTRIES: TreatiseEntry[] = Array.from({ length: 54 }, (_, index) => {
  const entry: TreatiseEntry = {
    id: `t-${Math.floor(index / 9) + 1}-${(index % 9) + 1}`,
    title: `Traité numéro ${index + 1}`,
    ennead: Math.floor(index / 9) + 1,
    numberInEnnead: (index % 9) + 1,
    chrono: ((index * 7) % 54) + 1,
  }
  if ([3, 12, 30, 41].includes(index)) entry.highlight = true
  if ([3, 12, 30].includes(index)) entry.theses = [`Thèse A du ${index}`, `Thèse B du ${index}`, `Thèse C du ${index}`]
  if ([3, 12, 20].includes(index)) entry.examples = [`Exemple A du ${index}`, `Exemple B du ${index}`]
  return entry
})

const right = { right: 1, wrong: 0 }
/** Tout ce qu'une étape demande : la numérotation, chacune des thèses et chacun des exemples. */
const stageDone = (entry: TreatiseEntry) => ({
  number: right,
  theses: Object.fromEntries((entry.theses ?? []).map((_, index) => [index, right])),
  examples: Object.fromEntries((entry.examples ?? []).map((_, index) => [index, right])),
})
/** Un traité dont les étapes données sont faites. */
const doneAt = (entry: TreatiseEntry, ...stages: TreatiseStage[]): TreatiseProgress[string] => ({
  stages: Object.fromEntries(stages.map((stage) => [stage, stageDone(entry)])),
})
/** Un traité maîtrisé : les trois étapes. */
const done = (entry: TreatiseEntry) => doneAt(entry, ...STAGES)
const masterAll = (...ids: string[]): TreatiseProgress =>
  Object.fromEntries(ids.map((id) => [id, done(ENTRIES.find((entry) => entry.id === id)!)]))

const idsOf = (exercise: Exercise): string[] =>
  exercise.kind === 'treatise-match'
    ? exercise.pairs.map((pair) => pair.id)
    : exercise.kind === 'treatise-choice' || exercise.kind === 'treatise-type'
      ? [exercise.entryId]
      : []

describe('ordre et lots d’apprentissage', () => {
  it('apprend par lots de six traités', () => {
    expect(ACTIVE_COUNT).toBe(6)
    expect(activeTreatises(ENTRIES, {})).toHaveLength(6)
  })

  it('commence par ceux qui ont un rang, dans l’ordre de ce rang, puis ceux en gras', () => {
    const ranked = ENTRIES.map((entry, index) =>
      index === 40 ? { ...entry, priority: 1 } : index === 20 ? { ...entry, priority: 2 } : entry,
    )
    const order = learningOrder(ranked)
    expect(order.slice(0, 2).map((entry) => entry.id)).toEqual([ENTRIES[40]!.id, ENTRIES[20]!.id])
    expect(new Set(order.map((entry) => entry.id)).size).toBe(ENTRIES.length)
    expect(order[2]!.highlight).toBe(true)
  })

  it('remplace un traité maîtrisé par le suivant, sans jamais en avoir plus ni moins de six', () => {
    const before = activeTreatises(ENTRIES, {})
    const after = activeTreatises(ENTRIES, masterAll(before[0]!.id))
    expect(after).toHaveLength(6)
    expect(after.map((entry) => entry.id)).not.toContain(before[0]!.id)
    expect(after.slice(0, 5).map((entry) => entry.id)).toEqual(before.slice(1).map((entry) => entry.id))
  })

  it('n’en propose plus que ce qui reste à la fin', () => {
    const order = learningOrder(ENTRIES)
    expect(activeTreatises(ENTRIES, masterAll(...order.slice(0, 50).map((entry) => entry.id)))).toHaveLength(4)
    expect(activeTreatises(ENTRIES, masterAll(...order.map((entry) => entry.id)))).toHaveLength(0)
  })
})

describe('maîtrise étape par étape', () => {
  const withTheses = ENTRIES[3]!
  const plain = ENTRIES[0]!

  it('un traité à thèses et à exemples a trois liens à réussir, les autres moins', () => {
    expect(linksOf(withTheses)).toEqual([...LINKS])
    expect(linksOf(plain)).toEqual(['title-number'])
    expect(linksOf(ENTRIES[30]!)).toEqual(['title-number', 'title-thesis'])
    expect(linksOf(ENTRIES[20]!)).toEqual(['title-number', 'title-example'])
  })

  it('un exemple non réussi à une étape la laisse ouverte', () => {
    const entry = ENTRIES[20]!
    const partial = { stages: { match: { number: right, examples: { 0: right } } } }
    expect(isStageDone(entry, partial, 'match')).toBe(false)
    expect(isStageDone(entry, doneAt(entry, 'match'), 'match')).toBe(true)
  })

  it('a trois étapes, de l’association à l’écrit, et chacune ouvre la suivante', () => {
    expect(STAGES).toEqual(['match', 'choice', 'type'])
    expect(stageOf(plain, undefined)).toBe('match')
    expect(stageOf(plain, doneAt(plain, 'match'))).toBe('choice')
    expect(stageOf(plain, doneAt(plain, 'match', 'choice'))).toBe('type')
    expect(stageOf(plain, done(plain))).toBeNull()
  })

  it('n’est maîtrisé que quand les trois étapes sont faites', () => {
    expect(isValidated(plain, doneAt(plain, 'match'))).toBe(false)
    expect(isValidated(plain, doneAt(plain, 'match', 'choice'))).toBe(false)
    expect(isValidated(plain, done(plain))).toBe(true)
    // Une étape ne remplace pas les autres : l'écrit seul ne vaut pas l'association.
    expect(isValidated(plain, doneAt(plain, 'type'))).toBe(false)
    expect(isStageDone(plain, doneAt(plain, 'type'), 'match')).toBe(false)
  })

  it('à chaque étape, toutes les thèses comptent, pas l’une des trois', () => {
    const numberOnly = { stages: { match: { number: right } } }
    expect(isStageDone(withTheses, numberOnly, 'match')).toBe(false)
    expect(
      isStageDone(
        withTheses,
        { stages: { match: { number: right, theses: { 0: { right: 2, wrong: 0 } } } } },
        'match',
      ),
    ).toBe(false)
    expect(isStageDone(withTheses, doneAt(withTheses, 'match'), 'match')).toBe(true)
    expect(isValidated(withTheses, done(withTheses))).toBe(true)
  })

  it('reprend les comptes d’avant les étapes comme ceux de l’association', () => {
    expect(isStageDone(plain, { right: 1 }, 'match')).toBe(true)
    expect(isStageDone(plain, { links: { 'title-number': right } }, 'match')).toBe(true)
    expect(isStageDone(plain, { right: 1 }, 'choice')).toBe(false)
    const legacy = { links: { 'title-number': right }, theses: { 0: right, 1: right, 2: right } }
    // Les exemples sont venus après : un traité qui en a n'a, dans une sauvegarde ancienne, aucun exemple réussi.
    expect(stageOf(ENTRIES[30]!, legacy)).toBe('choice')
    expect(stageOf(withTheses, legacy)).toBe('match')
  })

  it('distingue les traités : réussir un traité n’en valide pas un autre', () => {
    const [first, second] = activeTreatises(ENTRIES, {})
    const progress: TreatiseProgress = { [first!.id]: done(first!) }
    expect(isValidated(first!, progress[first!.id])).toBe(true)
    expect(isValidated(second!, progress[second!.id])).toBe(false)
  })
})

describe('consolidation', () => {
  const entry = ENTRIES[3]!

  it('un traité maîtrisé n’est acquis qu’après une réussite dans une autre séance', () => {
    expect(isAcquired(entry, done(entry))).toBe(false)
    expect(isAcquired(entry, { ...done(entry), session: 'a', sessions: 1 })).toBe(false)
    expect(isAcquired(entry, { ...done(entry), session: 'b', sessions: 2 })).toBe(true)
    expect(isAcquired(entry, { session: 'b', sessions: 2 })).toBe(false)
  })

  it('un traité maîtrisé revient dans les séances suivantes, pas dans la sienne', () => {
    const progress: TreatiseProgress = { [entry.id]: { ...done(entry), session: 'a', sessions: 1 } }
    expect(reviewTreatises(ENTRIES, progress, 'a')).toHaveLength(0)
    expect(reviewTreatises(ENTRIES, progress, 'b').map((item) => item.id)).toEqual([entry.id])
    expect(reviewTreatises(ENTRIES, { [entry.id]: { ...done(entry), sessions: 2 } }, 'b')).toHaveLength(0)
  })

  it('une thèse déjà réussie cède la place aux thèses pas encore vues', () => {
    // L'association est faite ; au QCM, la numérotation et la thèse 0 le sont.
    const progress: TreatiseProgress = {
      [entry.id]: {
        stages: { ...doneAt(entry, 'match').stages, choice: { number: right, theses: { 0: right } } },
      },
    }
    let seen = 0
    let total = 0
    for (let seed = 0; seed < 200; seed++) {
      const exercise = materializeTreatise(treatiseGhosts(2)[1]!, ENTRIES, progress, seed)
      if (exercise.kind !== 'treatise-choice' || exercise.entryId !== entry.id || exercise.thesis === undefined) continue
      total++
      if (exercise.thesis !== 0) seen++
    }
    expect(total).toBeGreaterThan(0)
    expect(seen / total).toBeGreaterThan(0.8)
  })
})

describe('exercices formés à l’instant', () => {
  it('réserve des places, rien de plus : une manche, un QCM, un écrit', () => {
    const ghosts = treatiseGhosts(12)
    expect(ghosts).toHaveLength(12)
    expect(new Set(ghosts.map((ghost) => ghost.id)).size).toBe(12)
    expect(ghosts.filter((ghost) => ghost.shape === 'match')).toHaveLength(4)
    expect(ghosts.filter((ghost) => ghost.shape === 'choice')).toHaveLength(4)
    expect(ghosts.filter((ghost) => ghost.shape === 'type')).toHaveLength(4)
    expect(ghosts.every((ghost) => ghost.kind === 'treatise-ghost')).toBe(true)
  })

  it('forme les exercices sur les traités en cours seulement', () => {
    const active = new Set(activeTreatises(ENTRIES, {}).map((entry) => entry.id))
    for (const ghost of treatiseGhosts(12)) {
      const ids = idsOf(materializeTreatise(ghost, ENTRIES, {}, 11))
      expect(ids.length).toBeGreaterThan(0)
      for (const id of ids) expect(active.has(id)).toBe(true)
    }
  })

  it('ne met jamais deux fois le même traité dans une manche, et une seule thèse par traité', () => {
    for (let seed = 0; seed < 40; seed++) {
      const exercise = materializeTreatise(treatiseGhosts(1)[0]!, ENTRIES, {}, seed)
      if (exercise.kind !== 'treatise-match') continue
      const ids = exercise.pairs.map((pair) => pair.id)
      expect(new Set(ids).size).toBe(ids.length)
      const [left, right] = exercise.columns
      for (const pair of exercise.pairs) {
        const entry = ENTRIES.find((candidate) => candidate.id === pair.id)!
        if (left === 'thesis') expect(entry.theses).toContain(pair.left)
        if (right === 'thesis') expect(entry.theses).toContain(pair.right)
      }
    }
  })

  it('associe chaque paire à son traité, dans le bon lien', () => {
    for (let seed = 0; seed < 40; seed++) {
      const exercise = materializeTreatise(treatiseGhosts(1)[0]!, ENTRIES, {}, seed)
      if (exercise.kind !== 'treatise-match') continue
      for (const pair of exercise.pairs) {
        const entry = ENTRIES.find((candidate) => candidate.id === pair.id)!
        expect(linksOf(entry)).toContain(exercise.link)
        const checks = [
          [exercise.columns[0], pair.left],
          [exercise.columns[1], pair.right],
        ] as const
        for (const [column, value] of checks) {
          if (column === 'title') expect(value).toBe(entry.title)
          if (column === 'number') expect(value).toBe(numberingOf(entry))
        }
      }
    }
  })

  it('propose de vrais choix : la bonne réponse une fois, parmi des leurres distincts', () => {
    const matched: TreatiseProgress = Object.fromEntries(
      activeTreatises(ENTRIES, {}).map((entry) => [entry.id, doneAt(entry, 'match')]),
    )
    for (let seed = 0; seed < 40; seed++) {
      const exercise = materializeTreatise(treatiseGhosts(2)[1]!, ENTRIES, matched, seed)
      expect(exercise.kind).toBe('treatise-choice')
      if (exercise.kind !== 'treatise-choice') continue
      expect(new Set(exercise.options).size).toBe(exercise.options.length)
      expect(exercise.options.length).toBeGreaterThanOrEqual(3)
      expect(exercise.options.filter((option) => option === exercise.answer)).toHaveLength(1)
    }
  })

  it('fait passer d’abord le lien pas encore réussi', () => {
    // L'association est faite pour tous ; au QCM, tout l'est sauf « titre ↔ thèse ».
    const progress: TreatiseProgress = Object.fromEntries(
      ENTRIES.map((entry) => [
        entry.id,
        { stages: { ...doneAt(entry, 'match').stages, choice: { number: right } } },
      ]),
    )
    let hits = 0
    let total = 0
    for (let seed = 0; seed < 80; seed++) {
      const exercise = materializeTreatise(treatiseGhosts(2)[1]!, ENTRIES, progress, seed)
      if (exercise.kind !== 'treatise-choice' || !ENTRIES.find((e) => e.id === exercise.entryId)!.theses || ENTRIES.find((e) => e.id === exercise.entryId)!.examples) continue
      total++
      if (exercise.link === 'title-thesis') hits++
    }
    expect(total).toBeGreaterThan(0)
    expect(hits / total).toBeGreaterThan(0.9)
  })

  it('introduit aussitôt un nouveau traité quand un autre est maîtrisé', () => {
    const before = activeTreatises(ENTRIES, {})
    // Maîtrisé et déjà consolidé : il ne revient plus, sa place est prise.
    const progress: TreatiseProgress = {
      ...Object.fromEntries(before.map((entry) => [entry.id, doneAt(entry, 'match')])),
      [before[0]!.id]: { ...done(before[0]!), sessions: 2 },
    }
    for (let seed = 0; seed < 20; seed++) {
      // Un QCM ne reprend pas ce traité ; seule une manche en manque de paires peut le prendre pour la compléter.
      expect(idsOf(materializeTreatise(treatiseGhosts(2)[1]!, ENTRIES, progress, seed))).not.toContain(before[0]!.id)
    }
  })

  it('reprend des traités au hasard, sans rien noter, quand tout est maîtrisé', () => {
    const progress: TreatiseProgress = Object.fromEntries(
      ENTRIES.map((entry) => [entry.id, { ...done(entry), sessions: 2 }]),
    )
    for (const ghost of treatiseGhosts(3)) {
      const exercise = materializeTreatise(ghost, ENTRIES, progress, 3)
      expect('practice' in exercise && exercise.practice).toBe(true)
    }
  })
})

describe('un exercice pour chaque étape', () => {
  const [matchGhost, choiceGhost, typeGhost] = treatiseGhosts(3) as [
    ReturnType<typeof treatiseGhosts>[number],
    ReturnType<typeof treatiseGhosts>[number],
    ReturnType<typeof treatiseGhosts>[number],
  ]
  const active = activeTreatises(ENTRIES, {})
  const atStages = (...stages: TreatiseStage[]): TreatiseProgress =>
    Object.fromEntries(active.map((entry) => [entry.id, doneAt(entry, ...stages)]))

  it('commence par l’association, quelle que soit la place réservée', () => {
    for (const ghost of [matchGhost, choiceGhost, typeGhost]) {
      for (let seed = 0; seed < 10; seed++) {
        expect(materializeTreatise(ghost, ENTRIES, {}, seed).kind).toBe('treatise-match')
      }
    }
  })

  it('passe au QCM quand l’association est faite, puis à l’écrit', () => {
    for (let seed = 0; seed < 10; seed++) {
      for (const ghost of [matchGhost, choiceGhost, typeGhost]) {
        expect(materializeTreatise(ghost, ENTRIES, atStages('match'), seed).kind).toBe('treatise-choice')
        expect(materializeTreatise(ghost, ENTRIES, atStages('match', 'choice'), seed).kind).toBe('treatise-type')
      }
    }
  })

  it('mêle les étapes quand les traités n’en sont pas tous au même point', () => {
    const progress: TreatiseProgress = {
      [active[0]!.id]: doneAt(active[0]!, 'match'),
      [active[1]!.id]: doneAt(active[1]!, 'match', 'choice'),
    }
    const kinds = new Set(
      [matchGhost, choiceGhost, typeGhost].map((ghost) => materializeTreatise(ghost, ENTRIES, progress, 5).kind),
    )
    expect(kinds).toEqual(new Set(['treatise-match', 'treatise-choice', 'treatise-type']))
  })

  it('n’interroge à l’écrit que les traités qui en sont là', () => {
    const progress: TreatiseProgress = {
      [active[0]!.id]: doneAt(active[0]!, 'match', 'choice'),
    }
    for (let seed = 0; seed < 20; seed++) {
      const exercise = materializeTreatise(typeGhost, ENTRIES, progress, seed)
      expect(exercise.kind).toBe('treatise-type')
      expect(idsOf(exercise)).toEqual([active[0]!.id])
    }
  })

  it('l’écrit demande la numérotation d’après le titre, ou le titre d’après une thèse et la numérotation', () => {
    const progress = atStages('match', 'choice')
    const seen = new Set<string>()
    for (let seed = 0; seed < 60; seed++) {
      const exercise = materializeTreatise(typeGhost, ENTRIES, progress, seed)
      if (exercise.kind !== 'treatise-type') continue
      const entry = ENTRIES.find((candidate) => candidate.id === exercise.entryId)!
      seen.add(exercise.link)
      if (exercise.link === 'title-number') {
        expect(exercise.prompt).toBe(entry.title)
        expect(exercise.answer).toBe(numberingOf(entry))
        expect(exercise.given).toBeUndefined()
      } else if (exercise.link === 'title-thesis') {
        expect(entry.theses).toContain(exercise.prompt)
        expect(exercise.given).toBe(numberingOf(entry))
        expect(exercise.answer).toBe(entry.title)
        expect(exercise.thesis).toBe(entry.theses!.indexOf(exercise.prompt))
      } else {
        expect(entry.examples).toContain(exercise.prompt)
        expect(exercise.given).toBe(numberingOf(entry))
        expect(exercise.answer).toBe(entry.title)
        expect(exercise.example).toBe(entry.examples!.indexOf(exercise.prompt))
      }
    }
    expect(seen).toEqual(new Set(LINKS))
  })

  it('un traité ne prend sa place au suivant qu’une fois l’écrit réussi', () => {
    const progress = atStages('match', 'choice')
    expect(activeTreatises(ENTRIES, progress).map((entry) => entry.id)).toEqual(active.map((entry) => entry.id))
    const finished: TreatiseProgress = { ...progress, [active[0]!.id]: done(active[0]!) }
    expect(activeTreatises(ENTRIES, finished).map((entry) => entry.id)).not.toContain(active[0]!.id)
  })
})

describe('l’ordre d’arrivée des traités', () => {
  it('suit l’ordre chronologique de rédaction, non celui de Porphyre', () => {
    const plain = ENTRIES.map(({ highlight: _highlight, priority: _priority, ...entry }) => entry)
    const order = learningOrder(plain)
    expect(order.map((entry) => entry.chrono)).toEqual(plain.map((entry) => entry.chrono).sort((a, b) => a - b))
  })
})

describe('le repérage des unités-textes', () => {
  const TEXTS: TextEntry[] = Array.from({ length: 8 }, (_, index) => ({
    id: `t${index + 1}c1`,
    title: `Texte ${index}`,
    passage: `Traité ${index + 1}, chap. 1`,
    order: index,
  }))

  it('ne travaille que le lien du titre au passage', () => {
    expect(linksOf(TEXTS[0]!)).toEqual(['title-number'])
  })

  it('fait arriver les textes dans l’ordre chronologique de Plotin', () => {
    expect(learningOrder([...TEXTS].reverse()).map((text) => text.id)).toEqual(TEXTS.map((text) => text.id))
  })

  it('forme des exercices du domaine des textes, au passage chronologique', () => {
    const formed = treatiseGhosts().map((ghost) => materializeTreatise(ghost, TEXTS, {}, 11))
    for (const exercise of formed) {
      expect('domain' in exercise && exercise.domain).toBe('texts')
      if (exercise.kind === 'treatise-match') {
        for (const pair of exercise.pairs) {
          const text = TEXTS.find((each) => each.id === pair.id)!
          expect([pair.left, pair.right]).toContain(text.passage)
        }
      }
      if (exercise.kind === 'treatise-choice') {
        const text = TEXTS.find((each) => each.id === exercise.entryId)!
        expect([text.title, text.passage]).toContain(exercise.answer)
        expect(exercise.options).toContain(exercise.answer)
      }
      if (exercise.kind === 'treatise-type') {
        const text = TEXTS.find((each) => each.id === exercise.entryId)!
        expect(exercise.prompt).toBe(text.title)
        expect(exercise.answer).toBe(text.passage)
        expect(exercise.given).toBeUndefined()
      }
    }
  })
})

describe('des textes au même passage', () => {
  // Comme chez Marx : plusieurs textes d'une même section, et un « fin » que le passage nu contient.
  const PLACES = ['A, 1', 'A, 2', 'B', 'B', 'B', 'B', 'B', 'B', 'C', 'C, fin', 'D']
  const TEXTS: TextEntry[] = PLACES.map((passage, order) => ({ id: `m${order}`, title: `Texte ${order}`, passage, order }))
  const same = (a: string, b: string) => a === b || a.startsWith(`${b},`) || b.startsWith(`${a},`)

  it('ne proposent jamais deux réponses justes, et s’apprennent tous', () => {
    let progress: TreatiseProgress = {}
    const kinds = new Set<string>()
    for (let round = 0; round < 60; round++) {
      for (const ghost of treatiseGhosts()) {
        const exercise = materializeTreatise(ghost, TEXTS, progress, round)
        kinds.add(exercise.kind)
        const right = (id: string, stage: TreatiseStage) => {
          const record = progress[id] ?? {}
          progress = { ...progress, [id]: { ...record, stages: { ...record.stages, [stage]: { number: { right: 1, wrong: 0 } } } } }
        }
        if (exercise.kind === 'treatise-match') {
          const places = exercise.pairs.map((pair) => TEXTS.find((text) => text.id === pair.id)!.passage)
          places.forEach((a, i) => places.slice(i + 1).forEach((b) => expect(same(a, b)).toBe(false)))
          exercise.pairs.forEach((pair) => right(pair.id, 'match'))
        }
        if (exercise.kind === 'treatise-choice') {
          const target = TEXTS.find((text) => text.id === exercise.entryId)!
          const others = exercise.options.filter((option) => option !== exercise.answer)
          expect(others.length).toBeGreaterThan(0)
          for (const option of others) {
            const passage = exercise.to === 'title' ? TEXTS.find((text) => text.title === option)!.passage : option
            expect(same(passage, target.passage)).toBe(false)
          }
          expect(new Set(exercise.options).size).toBe(exercise.options.length)
          right(exercise.entryId, 'choice')
        }
        if (exercise.kind === 'treatise-type') right(exercise.entryId, 'type')
      }
    }
    expect(kinds.size).toBe(3)
    expect(TEXTS.filter((text) => stageOf(text, progress[text.id]) !== null)).toEqual([])
  })
})

describe('le grand exercice de révision du glossaire', () => {
  const TERMS: TermEntry[] = Array.from({ length: 10 }, (_, index) => ({
    id: `g-notion-${index}`,
    title: `Notion ${index}`,
    ...(index === 9 ? {} : { greek: `grec${index}` }),
    definition: `définition de la notion ${index}`,
    order: index,
  }))

  it('fait travailler la notion avec son terme grec et sa définition, jamais avec un exemple', () => {
    expect(linksOf(TERMS[0]!)).toEqual(['title-number', 'title-thesis'])
    // Une notion sans terme grec ne travaille que sa définition.
    expect(linksOf(TERMS[9]!)).toEqual(['title-thesis'])
  })

  it('fait arriver les notions dans l’ordre du glossaire', () => {
    expect(learningOrder([...TERMS].reverse()).map((term) => term.id)).toEqual(TERMS.map((term) => term.id))
  })

  it('forme des exercices du glossaire, notés comme ceux des traités', () => {
    const formed: Exercise[] = treatiseGhosts().map((ghost) => materializeTreatise(ghost, TERMS, {}, 7))
    for (const exercise of formed) {
      expect('domain' in exercise && exercise.domain).toBe('terms')
      if (exercise.kind === 'treatise-match') {
        for (const pair of exercise.pairs) expect(TERMS.some((term) => term.id === pair.id)).toBe(true)
      }
      if (exercise.kind === 'treatise-choice') {
        const term = TERMS.find((each) => each.id === exercise.entryId)!
        const wanted = { title: term.title, number: term.greek, thesis: term.definition }[exercise.to as 'title' | 'number' | 'thesis']
        expect(exercise.answer).toBe(wanted)
        expect(exercise.options).toContain(exercise.answer)
      }
      if (exercise.kind === 'treatise-type') {
        // Le terme grec trahirait la notion : il n'est jamais donné avec une définition.
        expect(exercise.given).toBeUndefined()
        expect(['number', 'title']).toContain(exercise.to)
      }
    }
    expect(formed.map((exercise) => exercise.kind)).toContain('treatise-match')
  })
})
