import { describe, expect, it } from 'vitest'
import type { ConjugationLesson, GrammarLesson, PracticeItem, Vocab, VocabLesson } from '@/content/schema'
import {
  buildCatchupSession,
  buildLessonSession,
  buildPracticeSession,
  buildReviewSession,
  choiceAnswer,
  fillGap,
  isAnswerCorrect,
  isExplanationOnly,
  isPresentation,
  itemIdsOf,
  lessonProgress,
  matchesAnswer,
  normalizeAnswer,
  retryIndex,
  RETRY_GAP,
  splitGap,
  splitGaps,
  typedGaps,
  compareKeys,
  locationKey,
  sameLocationStart,
  tableCellText,
  tableExercises,
  tableRowText,
  tableStructure,
  type Exercise,
} from './exercises'
import { createRng, seedFrom } from './rng'
import { itemsOfLesson, lessonTables } from '@/content/course'
import { createCard, review, type CardState } from './srs'

/** Emballe une liste de mots dans une leçon de vocabulaire. */
function lessonOf(id: string, vocab: Vocab[]): VocabLesson {
  return { kind: 'vocab', id, title: id, vocab }
}

const T0 = Date.UTC(2026, 0, 1)

function word(id: string, term: string, translation: string, example?: string, alt: string[] = []): Vocab {
  return {
    id,
    term,
    translation,
    alt,
    example: example ? { text: example, translation: '…' } : undefined,
  }
}

const LESSON: Vocab[] = [
  word('hello', 'hello', 'bonjour', 'Hello, my name is Anna.'),
  word('thank-you', 'thank you', 'merci', 'Thank you for your help.'),
  word('sorry', 'sorry', 'désolé', 'Sorry, I am late.', ['pardon']),
  word('please', 'please', "s'il vous plaît", 'A coffee, please.'),
  word('yes', 'yes', 'oui', 'Yes, I understand.'),
  word('no', 'no', 'non', 'No, thank you.'),
]

function kinds(session: Exercise[]): string[] {
  return session.map((exercise) => exercise.kind)
}

describe('session de leçon', () => {
  it('ne construit jamais d’écran de présentation à part (`intro`)', () => {
    // Un mot n'a plus de flashcard séparée où s'auto-évaluer avant tout test
    // réel : sa première rencontre se fait déjà dans un exercice qui compte
    // (association, QCM, phrase à trou).
    for (const seed of [1, 2, 3, 4, 5]) {
      const session = buildLessonSession(lessonOf('u1-l1', LESSON), 0, seed)
      expect(kinds(session)).not.toContain('intro')
    }
  })

  it('répartit un rappel à plusieurs sections avant chaque bloc plutôt que tout dire au début', () => {
    // Douze mots (`blocksOf(12, 4)`) donnent trois blocs de quatre : un
    // rappel coupé en trois sections sur des lignes `===` doit donc
    // apparaître trois fois, chacune devant le bloc qu'elle introduit — pas
    // les trois d'affilée avant le premier exercice.
    const big = [...LESSON, ...LESSON.map((w) => ({ ...w, id: `${w.id}-2` }))]
    const withNotes: VocabLesson = {
      kind: 'vocab',
      id: 'big',
      title: 'Grande leçon',
      vocab: big,
      notes: 'Premier rappel.\n===\nDeuxième rappel.\n===\nTroisième rappel.',
    }
    const session = buildLessonSession(withNotes, 0)
    const rules = session.filter((exercise) => exercise.kind === 'rule')
    expect(rules.map((rule) => rule.notes)).toEqual(['Premier rappel.', 'Deuxième rappel.', 'Troisième rappel.'])

    const ruleIndexes = session.map((exercise, index) => (exercise.kind === 'rule' ? index : -1)).filter((i) => i !== -1)
    expect(ruleIndexes[1]! - ruleIndexes[0]!).toBeGreaterThan(1)
    expect(ruleIndexes[2]! - ruleIndexes[1]!).toBeGreaterThan(1)
  })

  it('propose des manches d’association, des QCM puis des phrases à trou', () => {
    const session = kinds(buildLessonSession(lessonOf('u1-l1', LESSON), 0))
    expect(session).toContain('match')
    expect(session).toContain('choice')
    expect(session).toContain('cloze')
  })

  it('propose un thème vers la langue apprise après avoir fait reconnaître le mot', () => {
    // Sans lui, la leçon ne teste que la reconnaissance — associer, QCM,
    // phrase à trou en banque — jamais écrire le mot de mémoire. Pour une
    // écriture non latine (l'alphabet russe), lire sans jamais tracer laisse
    // la moitié du travail non fait.
    for (const seed of [1, 2, 3, 4, 5]) {
      const session = buildLessonSession(lessonOf('u1-l1', LESSON), 0, seed, true)
      const themes = session.filter((exercise) => exercise.kind === 'type')
      expect(themes.length).toBeGreaterThan(0)
      expect(themes.every((exercise) => exercise.direction === 'to-learning')).toBe(true)

      // Jamais sur un mot que ce même bloc n'a pas déjà fait reconnaître :
      // écrire de mémoire un mot tout juste découvert ne testerait rien.
      const recognized = new Set(
        session.filter((exercise) => exercise.kind === 'choice' || exercise.kind === 'cloze').flatMap(itemIdsOf),
      )
      for (const theme of themes) expect(recognized.has(theme.vocab.id)).toBe(true)
    }
  })

  it('propose aussi le thème en dictée quand l’appareil sait parler', () => {
    // Sans elle, le mot à écrire est toujours donné par son sens — jamais
    // par son seul son, la moitié de ce que l'oreille doit apprendre à
    // transcrire dans un alphabet nouveau.
    const cues = new Set<string>()
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const session = buildLessonSession(lessonOf('u1-l1', LESSON), 0, seed, true)
      for (const exercise of session.filter((e) => e.kind === 'type')) cues.add(exercise.cue)
    }
    expect(cues).toEqual(new Set(['text', 'audio']))
  })

  it('ne propose jamais de dictée sans synthèse vocale', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const session = buildLessonSession(lessonOf('u1-l1', LESSON), 0, seed, false)
      expect(session.filter((e) => e.kind === 'type').every((e) => e.cue === 'text')).toBe(true)
    }
  })

  it('propose aussi des manches d’association à l’audio quand l’appareil sait parler', () => {
    // Sans elle, l'association ne teste jamais l'oreille : toujours la
    // lecture, quel que soit le nombre de manches sur toute une leçon.
    const cues = new Set<string>()
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const session = buildLessonSession(lessonOf('u1-l1', LESSON), 0, seed, true)
      for (const exercise of session.filter((e) => e.kind === 'match')) cues.add(exercise.cue)
    }
    expect(cues).toEqual(new Set(['text', 'audio']))
  })

  it('ne propose jamais de manche d’association à l’audio sans synthèse vocale', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const session = buildLessonSession(lessonOf('u1-l1', LESSON), 0, seed, false)
      expect(session.filter((e) => e.kind === 'match').every((e) => e.cue === 'text')).toBe(true)
    }
  })

  it('ouvre la session par un rappel quand la leçon en porte un', () => {
    // Le seul endroit où le vocabulaire a besoin d'expliquer une règle plutôt
    // que de la laisser se déduire des mots : l'accord numéral-nom du russe,
    // par exemple, change la forme du nom compté sans qu'aucun mot pris
    // isolément ne le montre.
    const withNotes: VocabLesson = { kind: 'vocab', id: 'u1-l1', title: 'Les chiffres', vocab: LESSON, notes: 'Le nom compté change de forme selon le nombre.' }
    const [first] = buildLessonSession(withNotes, 0)
    expect(first).toMatchObject({ kind: 'rule', topic: 'vocab', title: 'Les chiffres' })
    expect(isPresentation(first!)).toBe(true)
  })

  it('ne rajoute rien sans rappel à afficher', () => {
    const session = buildLessonSession(lessonOf('u1-l1', LESSON), 0)
    expect(session.some((exercise) => exercise.kind === 'rule')).toBe(false)
  })

  it('propose toujours une banque de mots pour les phrases à trou', () => {
    const session = buildLessonSession(lessonOf('u1-l1', LESSON), 0).filter((e) => e.kind === 'cloze')
    expect(session.length).toBeGreaterThan(0)
    // La banque doit contenir une case qui vaut réellement la réponse, au
    // sens où l'écran la valide — pas seulement le terme de dictionnaire.
    expect(
      session.every(
        (e) => e.bank !== null && e.bank.some((w) => normalizeAnswer(w) === normalizeAnswer(e.sentence.match)),
      ),
    ).toBe(true)
  })

  it('remplit la banque d’une phrase à trou même tôt dans une petite leçon', () => {
    // Régression : la banque piochait ses leurres dans les seuls mots déjà
    // présentés (le bloc en cours), pas dans toute la leçon — un bloc de
    // trois mots ne pouvait alors rendre que trois cases sur quatre, une
    // grille à deux colonnes avec une rangée à moitié vide.
    for (const seed of [1, 2, 3, 4, 5]) {
      const session = buildLessonSession(lessonOf('u1-l1', LESSON), 0, seed).filter((e) => e.kind === 'cloze')
      expect(session.length).toBeGreaterThan(0)
      for (const exercise of session) {
        expect(exercise.bank).toHaveLength(4)
      }
    }
  })

  it('propose au moins deux options distinctes à chaque QCM, dont la bonne réponse', () => {
    // Toutes graines et tous énoncés confondus : la réponse attendue dépend de
    // l'énoncé (le sens quand on montre le mot, la forme sinon), et une option
    // qui vaudrait la réponse offrirait deux bonnes cases.
    for (const seed of [1, 2, 3, 4, 5]) {
      const choices = buildLessonSession(lessonOf('u1-l1', LESSON), 0, seed, true).filter(
        (e) => e.kind === 'choice',
      )
      expect(choices.length).toBeGreaterThan(0)
      for (const exercise of choices) {
        const answer = choiceAnswer(exercise.vocab, exercise.cue)
        expect(exercise.options.length).toBeGreaterThanOrEqual(2)
        expect(new Set(exercise.options.map(normalizeAnswer)).size).toBe(exercise.options.length)
        expect(exercise.options.some((option) => normalizeAnswer(option) === normalizeAnswer(answer))).toBe(true)
      }
    }
  })

  it('propose la forme fléchie, pas l’infinitif, quand le mot est irrégulier', () => {
    // Régression : la banque offrait « to fall out » alors que la phrase
    // attend « fell out », ce qui rendait l'exercice impossible à réussir.
    const irregular: Vocab[] = [
      { ...word('fall-out', 'to fall out', 'se brouiller', 'The brothers fell out over money.'), gap: 'fell out' },
      { ...word('book', 'to book', 'réserver', 'We booked a room online.'), gap: 'booked' },
      word('landlord', 'landlord', 'propriétaire', 'The landlord raised the rent.'),
      word('rent', 'rent', 'loyer', 'The rent is due today.'),
      word('cosy', 'cosy', 'douillet', 'The room is small but cosy.'),
    ]
    const guided = buildLessonSession(lessonOf('u2-l1', irregular), 0).filter((e) => e.kind === 'cloze')
    expect(guided.length).toBeGreaterThan(0)
    for (const exercise of guided) {
      expect(exercise.bank).not.toBeNull()
      expect(exercise.bank!.some((w) => normalizeAnswer(w) === normalizeAnswer(exercise.sentence.match))).toBe(true)
      // et une seule case doit être correcte
      const correct = exercise.bank!.filter((w) => normalizeAnswer(w) === normalizeAnswer(exercise.sentence.match))
      expect(correct).toHaveLength(1)
    }
  })

  it('est déterministe à graine égale, différente d’une tentative à l’autre', () => {
    expect(buildLessonSession(lessonOf('u1-l1', LESSON), 0, 1)).toEqual(buildLessonSession(lessonOf('u1-l1', LESSON), 0, 1))
    expect(buildLessonSession(lessonOf('u1-l1', LESSON), 0, 1)).not.toEqual(buildLessonSession(lessonOf('u1-l1', LESSON), 0, 2))
  })

  it('n’enchaîne pas deux exercices sur le même mot', () => {
    const session = buildLessonSession(lessonOf('u1-l1', LESSON), 0)
    for (let i = 1; i < session.length; i++) {
      const previous = new Set(itemIdsOf(session[i - 1]))
      const repeated = itemIdsOf(session[i]).filter((id) => previous.has(id))
      // Une manche d'association peut reprendre un mot déjà vu ; les autres non.
      if (session[i].kind !== 'match' && session[i - 1].kind !== 'match') {
        expect(repeated).toHaveLength(0)
      }
    }
  })

  it('ignore les mots sans phrase d’exemple exploitable', () => {
    const vocab = [
      word('a', 'apple', 'pomme'),
      word('b', 'bread', 'pain', 'Une phrase sans le mot attendu.'),
      word('c', 'cheese', 'fromage', 'This cheese is good.'),
      word('d', 'milk', 'lait', 'There is no milk left.'),
    ]
    const clozes = buildLessonSession(lessonOf('x', vocab), 0).filter((e) => e.kind === 'cloze')
    expect(clozes.every((e) => e.vocab.id === 'c' || e.vocab.id === 'd')).toBe(true)
  })

  it('n’ajoute pas de manche d’association sous quatre mots', () => {
    const tiny = LESSON.slice(0, 3)
    expect(kinds(buildLessonSession(lessonOf('x', tiny), 0))).not.toContain('match')
  })

})

describe('taille des manches d’association', () => {
  const BIG_LESSON: Vocab[] = Array.from({ length: 10 }, (_, i) =>
    word(`w${i}`, `word${i}`, `mot${i}`, `Example ${i}.`),
  )

  const matchSizes = (lesson: Vocab[], seed: number, rank = 0, id = 'big') =>
    buildLessonSession(lessonOf(id, lesson), 0, seed, true, rank)
      .filter((e) => e.kind === 'match')
      .map((e) => e.pairs.length)

  it('monte d’une paire à la fois et ne redescend jamais', () => {
    // Régression : la taille était tirée au sort à chaque manche, si bien que
    // la difficulté sautait dans les deux sens d'une grille à l'autre.
    for (let seed = 0; seed < 20; seed++) {
      const sizes = matchSizes(BIG_LESSON, seed)
      for (let i = 1; i < sizes.length; i++) {
        expect(sizes[i]! - sizes[i - 1]!).toBeGreaterThanOrEqual(0)
        expect(sizes[i]! - sizes[i - 1]!).toBeLessThanOrEqual(1)
      }
    }
  })

  it('repart du plancher quand une nouvelle section commence', () => {
    // C'est le rang zéro qui porte la remise à zéro : la leçon qui ouvre une
    // section enseigne des lettres neuves, et relier six paires d'un coup
    // dessus punirait le passage au lieu de l'accompagner.
    for (let seed = 0; seed < 20; seed++) {
      expect(matchSizes(BIG_LESSON, seed, 0)[0]).toBe(4)
    }
  })

  it('grandit à mesure qu’on avance dans la section', () => {
    // Comparer deux sessions terme à terme supposerait qu'elles restent
    // alignées manche pour manche d'un rang à l'autre — or la taille tirée
    // influence le nombre de tentatives avant une composition inédite (voir
    // `matchRounds`), donc le flux aléatoire diverge dès la première manche
    // où le bassin dépasse le plancher. La moyenne sur toute la session
    // n'a pas ce défaut : un rang plus élevé part plus haut et atteint le
    // plafond plus tôt, ce qui la tire vers le haut quelle que soit l'issue
    // de chaque tentative individuelle.
    const mean = (sizes: number[]) => sizes.reduce((sum, size) => sum + size, 0) / sizes.length
    let total = 0
    for (let seed = 0; seed < 20; seed++) {
      const early = mean(matchSizes(BIG_LESSON, seed, 0))
      const late = mean(matchSizes(BIG_LESSON, seed, 2))
      expect(late).toBeGreaterThanOrEqual(early)
      total += late - early
    }
    expect(total).toBeGreaterThan(0)
  })

  it('atteint six paires au fil d’une section de deux leçons', () => {
    // Les sections de « Lire le russe » n'ont que deux leçons de six mots :
    // sans la rampe qui continue de manche en manche à l'intérieur d'une
    // leçon, le rang seul plafonnerait à cinq et la grille de six ne se
    // verrait jamais.
    const section = new Set<number>()
    for (let seed = 0; seed < 20; seed++) {
      for (const rank of [0, 1]) for (const size of matchSizes(LESSON, seed, rank, `l${rank}`)) section.add(size)
    }
    expect(section.has(6)).toBe(true)
  })

  it('ne dépasse jamais six paires', () => {
    for (let seed = 0; seed < 20; seed++) {
      for (const size of matchSizes(BIG_LESSON, seed, 5)) expect(size).toBeLessThanOrEqual(6)
    }
  })

  it('reste au minimum quand le bassin n’offre rien de plus', () => {
    const sizes = matchSizes(LESSON.slice(0, 4), 1, 3, 'u1-l1')
    expect(sizes.length).toBeGreaterThan(0)
    expect(sizes.every((size) => size === 4)).toBe(true)
  })
})

describe('variété des exercices de vocabulaire', () => {
  /** Signature d'un exercice ciblé : le mot ET la question posée. */
  function signature(exercise: Exercise): string {
    const cue = 'cue' in exercise ? `:${exercise.cue}` : ''
    return `${exercise.kind}${cue}:${itemIdsOf(exercise).join()}`
  }

  const targeted = (session: Exercise[]) => session.filter((e) => e.kind === 'choice' || e.kind === 'cloze')

  it('ne pose jamais deux fois la même question sur le même mot', () => {
    // Régression : la phrase à trou d'un mot pouvait revenir au bloc suivant —
    // même phrase, même trou — parce que chaque bloc repiochait dans tout le
    // bassin sans mémoire de ce qui avait déjà été servi.
    for (const seed of [1, 2, 3, 4, 5]) {
      const session = buildLessonSession(lessonOf('u1-l1', LESSON), 0, seed, true)
      const sigs = targeted(session).map(signature)
      expect(new Set(sigs).size).toBe(sigs.length)
    }
  })

  it('interroge chaque mot au moins une fois hors des manches d’association', () => {
    // Régression : un tirage uniforme laissait des mots sans le moindre
    // exercice ciblé — vus à la présentation, noyés ensuite dans les paires.
    for (const seed of [1, 2, 3, 4, 5]) {
      const session = buildLessonSession(lessonOf('u1-l1', LESSON), 0, seed, true)
      const touched = new Set(targeted(session).flatMap(itemIdsOf))
      expect(touched.size).toBe(LESSON.length)
    }
  })

  it('varie l’énoncé des QCM au lieu de toujours demander la forme anglaise', () => {
    const cues = new Set<string>()
    for (const seed of [1, 2, 3, 4, 5]) {
      for (const exercise of buildLessonSession(lessonOf('u1-l1', LESSON), 0, seed, true)) {
        if (exercise.kind === 'choice') cues.add(exercise.cue)
      }
    }
    expect(cues.size).toBeGreaterThanOrEqual(3)
  })

  it('n’enchaîne pas des manches d’association identiques', () => {
    // Régression : au premier bloc le bassin fait exactement MATCH_SIZE, si
    // bien que trois manches d'affilée portaient les mêmes quatre mots.
    for (const seed of [1, 2, 3, 4, 5]) {
      const rounds = buildLessonSession(lessonOf('u1-l1', LESSON), 0, seed, true)
        .filter((e) => e.kind === 'match')
        .map((e) => e.pairs.map((p) => p.id).sort().join())
      expect(new Set(rounds).size).toBe(rounds.length)
    }
  })

  it('ne demande le mot à l’oreille que si l’appareil sait prononcer', () => {
    const silent = buildLessonSession(lessonOf('u1-l1', LESSON), 0, 1, false)
    expect(silent.some((e) => e.kind === 'choice' && e.cue === 'audio')).toBe(false)
  })

})

describe('ne pas retomber sur les mêmes exercices', () => {
  const item = (index: number): PracticeItem => ({
    kind: 'vocab',
    id: LESSON[index].id,
    vocab: LESSON[index],
  })

  /** Ce qu'une carte reçoit à sa `n`-ième révision, tout étant réussi. */
  const overReviews = (base: Partial<CardState>, count: number): string[] =>
    Array.from({ length: count }, (_, reps) => {
      const entries = LESSON.map((_word, index) => ({
        card: { ...createCard(LESSON[index].id, T0), ...base, reps },
        item: item(index),
      }))
      const session = buildReviewSession(entries, undefined, true)
      return session.find((exercise) => itemIdsOf(exercise).includes(LESSON[0].id))!.id
    })

  it('ne sert jamais deux fois de suite le même exercice sur une carte mûre', () => {
    // Régression : la forme se tirait au sort à chaque révision, sans mémoire
    // de la précédente. Sur une carte en production — deux formes possibles —
    // le même exercice revenait jusqu'à treize fois d'affilée.
    const seen = overReviews({ step: null, interval: 40 }, 12)
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1])
  })

  it('ne sert jamais deux fois de suite le même exercice sur une carte jeune', () => {
    const seen = overReviews({ step: 0 }, 12)
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1])
  })

  it('fait le tour des énoncés disponibles plutôt que d’en privilégier un', () => {
    // Une carte en apprentissage a une phrase à trou et trois énoncés de QCM.
    expect(new Set(overReviews({ step: 0 }, 10)).size).toBe(4)
  })

  it('ne redonne pas la même session quand les cartes ont avancé', () => {
    const sessionAt = (reps: number) =>
      buildReviewSession(
        LESSON.map((_word, index) => ({
          card: { ...createCard(LESSON[index].id, T0), reps },
          item: item(index),
        })),
        undefined,
        true,
      )
        .map((exercise) => exercise.id)
        .join('|')

    // Régression : la graine par défaut ne tenait qu'au nombre de cartes et à
    // la première d'entre elles — deux choses qui se répètent d'un jour à
    // l'autre, les cartes échues ensemble revenant ensemble.
    expect(new Set([0, 1, 2, 3].map(sessionAt)).size).toBe(4)
  })

  it('redonne la même session tant que rien n’a été répondu', () => {
    // La contrepartie : une session interrompue se reprend à l'identique.
    const entries = LESSON.map((_word, index) => ({
      card: createCard(LESSON[index].id, T0),
      item: item(index),
    }))
    expect(buildReviewSession(entries, undefined, true).map((e) => e.id)).toEqual(
      buildReviewSession(entries, undefined, true).map((e) => e.id),
    )
  })

  it('ne redonne pas la même leçon quand on la rejoue', () => {
    // Régression : la graine d'une leçon tenait au seul compteur de
    // tentatives, qui ne bouge qu'avec « Recommencer » — rouvrir la leçon
    // repartait donc de zéro et rejouait la même session. Et l'avancement des
    // cartes ne suffit pas à lui seul : `srs.review` laisse volontairement où
    // elle est une carte revue le jour même.
    const lesson = lessonOf('u1-l1', LESSON)
    const cards: Record<string, CardState> = {}
    const sessions: string[] = []
    let now = T0

    for (let pass = 0; pass < 4; pass++) {
      const seed = seedFrom(lesson.id, 0, 0, lessonProgress(lesson, cards))
      sessions.push(
        buildLessonSession(lesson, 0, seed, true)
          .map((exercise) => exercise.id)
          .join('|'),
      )
      for (const vocab of LESSON) {
        now += 30_000
        cards[vocab.id] = review(cards[vocab.id] ?? createCard(vocab.id, now), 'good', now)
      }
    }
    expect(new Set(sessions).size).toBe(4)
  })

  it('redonne la même leçon tant que rien n’a été répondu', () => {
    const lesson = lessonOf('u1-l1', LESSON)
    const cards: Record<string, CardState> = Object.fromEntries(
      LESSON.map((vocab) => [vocab.id, createCard(vocab.id, T0)]),
    )
    const build = () =>
      buildLessonSession(lesson, 0, seedFrom(lesson.id, 0, 0, lessonProgress(lesson, cards)), true)
        .map((exercise) => exercise.id)
        .join('|')
    expect(build()).toBe(build())
  })

  it('ne sert pas le même exercice à la révision et à l’entraînement du jour', () => {
    // Les deux étapes se suivent sur le parcours : tomber sur le même
    // exercice à quelques minutes d'intervalle ne teste rien de plus.
    const entries = LESSON.map((_word, index) => ({
      card: { ...createCard(LESSON[index].id, T0), step: null, interval: 40, reps: 3 },
      item: item(index),
    }))
    const target = (session: Exercise[]) =>
      session.find((exercise) => itemIdsOf(exercise).includes(LESSON[0].id))!.id
    expect(target(buildPracticeSession(entries, undefined, true))).not.toBe(
      target(buildReviewSession(entries, undefined, true)),
    )
  })
})

describe('session de révision', () => {
  const entries = (states: Partial<CardState>[]): { card: CardState; item: PracticeItem }[] =>
    states.map((state, index) => ({
      card: { ...createCard(LESSON[index].id, T0), ...state },
      item: { kind: 'vocab', id: LESSON[index].id, vocab: LESSON[index] },
    }))

  it('est vide sans carte échue', () => {
    expect(buildReviewSession([])).toEqual([])
  })

  it('teste chaque carte au moins une fois', () => {
    const session = buildReviewSession(entries([{}, {}, {}, {}]))
    const covered = new Set(session.flatMap((exercise) => itemIdsOf(exercise)))
    expect(covered.size).toBeGreaterThanOrEqual(4)
  })

  it('ouvre la séance sur les cartes jamais testées', () => {
    const mixed = entries([{ lastReviewed: T0 }, {}, { lastReviewed: T0 }, {}])
    const untested = [LESSON[1].id, LESSON[3].id]
    for (let seed = 0; seed < 10; seed += 1) {
      const first = buildReviewSession(mixed, seed).slice(0, 2)
      expect(first.flatMap((exercise) => itemIdsOf(exercise)).sort()).toEqual([...untested].sort())
    }
  })

  it('demande la production libre sur les cartes solides', () => {
    const solid = entries([
      { step: null, interval: 40 },
      { step: null, interval: 60 },
      { step: null, interval: 90 },
      { step: null, interval: 120 },
    ])
    const session = buildReviewSession(solid).filter((e) => e.kind !== 'match')
    expect(session.every((e) => e.kind === 'type' || e.kind === 'cloze')).toBe(true)
    expect(session.every((e) => e.kind !== 'type' || e.direction === 'to-learning')).toBe(true)
  })

  it('reste en reconnaissance sur les cartes fragiles', () => {
    const fragile = entries([{ step: 0 }, { step: 0 }, { step: 1 }, { step: 0 }])
    const session = buildReviewSession(fragile).filter((e) => e.kind !== 'match')
    expect(
      session.every(
        (e) => e.kind === 'flashcard' || e.kind === 'choice' || (e.kind === 'cloze' && e.bank !== null),
      ),
    ).toBe(true)
  })

  it('varie la reconnaissance entre QCM et phrase à trou', () => {
    // Régression : la carte encore en apprentissage ne recevait jamais de QCM
    // en révision, alors que la leçon d'origine en proposait déjà plusieurs.
    // La variété se prend d'une révision à l'autre, pas d'une graine à
    // l'autre : c'est le nombre de répétitions qui fait tourner les formes.
    const kinds = new Set<string>()
    for (let reps = 0; reps < 6; reps++) {
      const fragile = entries([{ step: 0, reps }, { step: 0, reps }, { step: 1, reps }, { step: 0, reps }])
      for (const e of buildReviewSession(fragile)) kinds.add(e.kind)
    }
    expect(kinds).toContain('choice')
    expect(kinds).toContain('cloze')
  })

  it('ne redemande pas l’auto-évaluation de la flashcard quand un test est possible', () => {
    // Le mot l'a déjà reçue une fois à sa présentation (voir VocabIntro) :
    // avec un bassin fourni (QCM possible) et un exemple (phrase à trou
    // possible), la flashcard ne doit plus jamais réapparaître en révision.
    const kinds = new Set<string>()
    for (let seed = 0; seed < 20; seed++) {
      const fragile = entries([{ step: 0 }, { step: 0 }, { step: 1 }, { step: 0 }])
      for (const e of buildReviewSession(fragile, seed)) kinds.add(e.kind)
    }
    expect(kinds).not.toContain('flashcard')
  })

  it('retombe sur la flashcard en dernier ressort, sans QCM ni phrase à trou possibles', () => {
    // Une seule carte en session (aucun leurre pour un QCM) et un mot sans
    // exemple (pas de phrase à trou) : plus aucun test n'est constructible,
    // l'auto-évaluation reste alors le seul moyen de faire avancer la carte.
    const bare = word('bare', 'bare', 'nu')
    const session = buildReviewSession([{ card: createCard('bare', T0), item: { kind: 'vocab', id: 'bare', vocab: bare } }])
    expect(session.map((e) => e.kind)).toEqual(['flashcard'])
  })

  it('fait traduire vers le français avant d’exiger le mot anglais', () => {
    // Après une première révision réussie l'intervalle vaut 3 jours : la carte
    // sort de la reconnaissance, mais le mot anglais n'est pas encore
    // récupérable page blanche. On retire les aides sans changer de sens :
    // la réponse se donne en français, ou dans une phrase qui porte le mot.
    const early = entries([
      { step: null, interval: 3 },
      { step: null, interval: 3 },
      { step: null, interval: 3 },
      { step: null, interval: 3 },
    ])
    const session = buildReviewSession(early).filter((e) => e.kind !== 'match')
    expect(session.length).toBeGreaterThan(0)
    expect(session.every((e) => e.kind === 'type' || (e.kind === 'cloze' && e.bank === null))).toBe(true)
    expect(session.every((e) => e.kind !== 'type' || e.direction === 'to-known')).toBe(true)
  })
})

describe('session d’entraînement', () => {
  const entries = (states: Partial<CardState>[]): { card: CardState; item: PracticeItem }[] =>
    states.map((state, index) => ({
      card: { ...createCard(LESSON[index].id, T0), ...state },
      item: { kind: 'vocab', id: LESSON[index].id, vocab: LESSON[index] },
    }))

  it('est vide sans élément déjà rencontré', () => {
    expect(buildPracticeSession([])).toEqual([])
  })

  it('n’exige jamais le mot anglais d’une carte encore en apprentissage', () => {
    // Régression : l'entraînement forçait la production libre sur toutes ses
    // cartes, y compris des mots présentés quelques minutes plus tôt dans la
    // leçon qui précède l'étape. On réclamait un rappel que la mémoire ne
    // pouvait pas encore fournir — la banque de mots reste, elle aussi.
    const fragile = entries([{ step: 0 }, { step: 0 }, { step: 1 }, { step: 0 }])
    const session = buildPracticeSession(fragile).filter((e) => e.kind !== 'match')
    expect(session.length).toBeGreaterThan(0)
    expect(session.some((e) => e.kind === 'type' && e.direction === 'to-learning')).toBe(false)
    expect(session.every((e) => e.kind !== 'cloze' || e.bank !== null)).toBe(true)
  })

  it('retire les aides sur les cartes mûres', () => {
    // L'exigence de l'entraînement porte là : plus de banque de mots, plus
    // d'auto-évaluation, et le mot se produit en anglais.
    const solid = entries([
      { step: null, interval: 40 },
      { step: null, interval: 60 },
      { step: null, interval: 90 },
      { step: null, interval: 120 },
    ])
    const session = buildPracticeSession(solid).filter((e) => e.kind !== 'match')
    expect(session.length).toBeGreaterThan(0)
    expect(
      session.every(
        (e) => (e.kind === 'cloze' && e.bank === null) || (e.kind === 'type' && e.direction === 'to-learning'),
      ),
    ).toBe(true)
  })

  it('couvre chaque élément fourni', () => {
    const session = buildPracticeSession(entries([{}, {}, {}, {}]))
    const covered = new Set(session.flatMap((exercise) => itemIdsOf(exercise)))
    expect(covered.size).toBeGreaterThanOrEqual(4)
  })
})

describe('correction des réponses saisies', () => {
  const sorry = LESSON[2]

  it('accepte la traduction attendue', () => {
    expect(isAnswerCorrect(sorry, 'to-known', 'désolé')).toBe(true)
  })

  it('accepte les variantes déclarées', () => {
    expect(isAnswerCorrect(sorry, 'to-known', 'pardon')).toBe(true)
  })

  it('tolère accents, casse, espaces et ponctuation', () => {
    expect(isAnswerCorrect(sorry, 'to-known', '  Desole. ')).toBe(true)
  })

  it('tolère un article ou un « to » en tête', () => {
    const toGo = word('to-go', 'to go', 'aller')
    expect(isAnswerCorrect(toGo, 'to-learning', 'go')).toBe(true)
    const bread = word('bread', 'bread', 'pain')
    expect(isAnswerCorrect(bread, 'to-known', 'le pain')).toBe(true)
  })

  it('refuse une réponse vide ou fausse', () => {
    expect(isAnswerCorrect(sorry, 'to-known', '')).toBe(false)
    expect(isAnswerCorrect(sorry, 'to-known', '   ')).toBe(false)
    expect(isAnswerCorrect(sorry, 'to-known', 'merci')).toBe(false)
  })

  it('vérifie le mot anglais dans l’autre sens', () => {
    expect(isAnswerCorrect(sorry, 'to-learning', 'sorry')).toBe(true)
    expect(isAnswerCorrect(sorry, 'to-learning', 'désolé')).toBe(false)
  })

  it('ignore apostrophes droites, typographiques et accents', () => {
    expect(normalizeAnswer("S’il vous plaît !")).toBe(normalizeAnswer('sil vous plait'))
    expect(isAnswerCorrect(LESSON[3], 'to-known', "s’il vous plait")).toBe(true)
  })
})

// --- Grammaire et conjugaison -------------------------------------------

const GRAMMAR: GrammarLesson = {
  kind: 'grammar',
  id: 'g1-l1',
  title: 'Le conditionnel mixte',
  notes: 'Une hypothèse passée, une conséquence présente.',
  points: [
    { id: 'p1', sentence: 'If I had known, I ___ there.', answer: 'would be', alt: [], options: ['would be', 'would have been', 'will be'], translation: 'Si j’avais su, je serais là.' },
    // p2 est le point volontairement pauvre : pas de formes proposées, donc ni
    // QCM ni banque de mots — il ne peut se travailler qu'au clavier.
    { id: 'p2', sentence: 'She ___ that message.', answer: 'would not have sent', alt: ["wouldn't have sent"], options: [], translation: 'Elle n’aurait pas envoyé ce message.' },
    { id: 'p3', sentence: 'We ___ stuck now.', answer: 'would not be', alt: [], options: ['would not be', 'had not been'], translation: 'Nous ne serions pas coincés maintenant.' },
  ],
}

const CONJUGATION: ConjugationLesson = {
  kind: 'conjugation',
  id: 'c1-l1',
  title: 'Present perfect',
  notes: 'have / has + participe passé.',
  verbs: [
    {
      verb: 'to see',
      translation: 'voir',
      tense: 'present perfect',
      forms: [
        { id: 'f1', person: 'I / you / we / they', answer: 'have seen', alt: [] },
        { id: 'f2', person: 'he / she / it', answer: 'has seen', alt: [] },
      ],
    },
    {
      verb: 'to go',
      translation: 'aller',
      tense: 'present perfect',
      forms: [
        { id: 'f3', person: 'I / you / we / they', answer: 'have gone', alt: [] },
        { id: 'f4', person: 'he / she / it', answer: 'has gone', alt: [] },
      ],
    },
  ],
}

describe('session de grammaire', () => {
  it('ouvre sur le rappel de cours à la découverte, plus après', () => {
    expect(kinds(buildLessonSession(GRAMMAR, 0))[0]).toBe('rule')
    expect(kinds(buildLessonSession(GRAMMAR, 1))).not.toContain('rule')
  })

  it('présente les points dans l’ordre de la leçon, quelle que soit la graine', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const firsts: string[] = []
      for (const id of buildLessonSession(GRAMMAR, 0, seed).flatMap(itemIdsOf)) {
        if (!firsts.includes(id)) firsts.push(id)
      }
      expect(firsts).toEqual(['p1', 'p2', 'p3'])
    }
  })

  it('teste chaque point de la leçon', () => {
    const points = buildLessonSession(GRAMMAR, 1).flatMap(itemIdsOf)
    expect(new Set(points)).toEqual(new Set(['p1', 'p2', 'p3']))
  })

  it('propose les formes à la découverte, les retire ensuite', () => {
    const guided = buildLessonSession(GRAMMAR, 0).filter((e) => e.kind === 'grammar-gap')
    const free = buildLessonSession(GRAMMAR, 2).filter((e) => e.kind === 'grammar-gap')
    // p2 n'a pas d'options : il reste au clavier même à la découverte.
    expect(guided.find((e) => e.point.id === 'p1')?.bank).toContain('would be')
    expect(guided.find((e) => e.point.id === 'p2')?.bank).toBeNull()
    expect(free.every((e) => e.bank === null)).toBe(true)
  })

  it('n’ajoute pas de rappel quand la leçon n’en déclare pas', () => {
    const { notes: _notes, ...bare } = GRAMMAR
    expect(kinds(buildLessonSession(bare as GrammarLesson, 0))).not.toContain('rule')
  })

  it('propose aussi le QCM de phrase à l’audio quand l’appareil sait parler, mais rarement', () => {
    // Même raisonnement que la conjugaison : sans cette variante, choisir la
    // phrase entière ne se jouait jamais qu'à la lecture, alors que les
    // options ne diffèrent que par une terminaison — exactement ce qui
    // s'entend à l'oreille. Mais l'audio y donne à entendre la phrase déjà
    // juste, pas l'énoncé (voir `GrammarChoiceCue`) : un entraînement de
    // l'oreille annexe à la règle elle-même, d'où une fréquence bien plus
    // basse qu'au vocabulaire — beaucoup de graines pour l'observer au moins
    // une fois sans que le test devienne hasardeux.
    const cues = new Set<string>()
    for (let seed = 1; seed <= 25; seed++) {
      const session = buildLessonSession(GRAMMAR, 0, seed, true).filter((e) => e.kind === 'grammar-choice')
      for (const exercise of session) cues.add(exercise.cue)
    }
    expect(cues).toContain('audio')
    expect(cues).toContain('translation')
  })

  it('ne propose jamais le QCM de phrase à l’audio sans synthèse vocale', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const session = buildLessonSession(GRAMMAR, 0, seed).filter((e) => e.kind === 'grammar-choice')
      expect(session.every((e) => e.cue !== 'audio')).toBe(true)
    }
  })
})

describe('session de conjugaison', () => {
  it('relie les paradigmes avant de faire produire', () => {
    const session = kinds(buildLessonSession(CONJUGATION, 0))
    expect(session[0]).toBe('rule')
    expect(session.indexOf('conjugation-match')).toBeLessThan(session.indexOf('conjugation'))
  })

  it('ne demande plus que la production au dernier niveau', () => {
    const session = kinds(buildLessonSession(CONJUGATION, 2))
    expect(session.every((kind) => kind === 'conjugation')).toBe(true)
  })

  it('couvre toutes les formes déclarées', () => {
    const typed = buildLessonSession(CONJUGATION, 2).filter((e) => e.kind === 'conjugation')
    expect(new Set(typed.map((e) => e.form.id))).toEqual(new Set(['f1', 'f2', 'f3', 'f4']))
  })

  it('note les formes, pas les verbes', () => {
    const match = buildLessonSession(CONJUGATION, 0).find((e) => e.kind === 'conjugation-match')!
    expect(itemIdsOf(match).sort()).toEqual(['f1', 'f2'])
  })

  it('présente chaque verbe isolément à la découverte', () => {
    const matches = buildLessonSession(CONJUGATION, 0).filter((e) => e.kind === 'conjugation-match')
    // Deux verbes dans la leçon : mélanger dès la présentation escamoterait
    // le tableau du second avant qu'il ait été montré seul.
    expect(matches).toHaveLength(2)
    expect(matches.every((e) => e.verbs.length === 1)).toBe(true)
  })

  it('mélange les verbes du bloc dans le rappel du second passage', () => {
    // Régression : le rappel ne reprenait qu'un verbe tiré au hasard, un
    // second passage sur exactement la même petite manche à deux paires que
    // la présentation venait de montrer.
    const matches = buildLessonSession(CONJUGATION, 1).filter((e) => e.kind === 'conjugation-match')
    expect(matches).toHaveLength(1)
    expect(matches[0]!.verbs.length).toBeGreaterThan(1)
    expect(itemIdsOf(matches[0]!).sort()).toEqual(['f1', 'f2', 'f3', 'f4'])
  })

  it('va chercher un partenaire ailleurs pour le verbe qui reste seul dans son bloc', () => {
    // Régression : un nombre impair de verbes (fréquent en contenu réel — B1
    // en a onze leçons sur onze) laisse le dernier bloc à un seul verbe, sans
    // partenaire dans son propre bloc. Sans correctif, il restait condamné à
    // une manche solitaire pour toute la leçon, jamais mélangé.
    const three: ConjugationLesson = {
      ...CONJUGATION,
      verbs: [
        ...CONJUGATION.verbs,
        {
          verb: 'to eat',
          translation: 'manger',
          tense: 'present perfect',
          forms: [
            { id: 'f5', person: 'I / you / we / they', answer: 'have eaten', alt: [] },
            { id: 'f6', person: 'he / she / it', answer: 'has eaten', alt: [] },
          ],
        },
      ],
    }
    for (const seed of [1, 2, 3, 4, 5]) {
      const matches = buildLessonSession(three, 1, seed).filter((e) => e.kind === 'conjugation-match')
      expect(matches.every((e) => e.verbs.length > 1)).toBe(true)
    }
  })

  it('propose aussi la reconnaissance à l’audio quand l’appareil sait parler', () => {
    // Sans elle, la conjugaison restait la seule piste à ne jamais faire
    // travailler l'oreille, alors que le vocabulaire l'a déjà en QCM, thème
    // et association.
    const cues = new Set<string>()
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const session = buildLessonSession(CONJUGATION, 0, seed, true).filter((e) => e.kind === 'conjugation-choice')
      for (const exercise of session) cues.add(exercise.cue)
    }
    expect(cues).toContain('audio')
  })

  it('ne propose jamais la reconnaissance à l’audio sans synthèse vocale', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const session = buildLessonSession(CONJUGATION, 0, seed).filter((e) => e.kind === 'conjugation-choice')
      expect(session.every((e) => e.cue !== 'audio')).toBe(true)
    }
  })
})

describe('révision toutes natures confondues', () => {
  it('rend à chaque élément son exercice propre', () => {
    const items: { card: CardState; item: PracticeItem }[] = [
      { card: createCard('p1', T0), item: { kind: 'grammar', id: 'p1', point: GRAMMAR.points[0] } },
      { card: createCard('f1', T0), item: { kind: 'conjugation', id: 'f1', form: CONJUGATION.verbs[0].forms[0], verb: CONJUGATION.verbs[0] } },
      { card: createCard(LESSON[0].id, T0), item: { kind: 'vocab', id: LESSON[0].id, vocab: LESSON[0] } },
    ]
    const session = buildReviewSession(items)
    // Carte de grammaire encore jeune : phrase à trou ou QCM, les deux sont
    // de la reconnaissance — voir « varie la reconnaissance… » plus haut.
    expect(session.some((e) => e.kind === 'grammar-gap' || e.kind === 'grammar-choice')).toBe(true)
    // Carte de conjugaison encore en apprentissage : on la reconnaît.
    expect(session.some((e) => e.kind === 'conjugation-choice')).toBe(true)
  })

  it('ne réclame la forme conjuguée de mémoire qu’une fois la carte mûre', () => {
    const fresh = createCard('f1', T0)
    const item: PracticeItem = {
      kind: 'conjugation',
      id: 'f1',
      form: CONJUGATION.verbs[0].forms[0],
      verb: CONJUGATION.verbs[0],
    }
    // Régression : la révision réclamait d'écrire « have seen » de mémoire dès
    // le jour de la découverte, ce qui n'enseigne que l'échec.
    expect(buildReviewSession([{ card: fresh, item }])[0]!.kind).toBe('conjugation-choice')

    const mature: CardState = { ...fresh, step: null, interval: 10 }
    expect(buildReviewSession([{ card: mature, item }])[0]!.kind).toBe('conjugation')
  })

  it('retire la traduction française des phrases de grammaire à l’entraînement', () => {
    const item: PracticeItem = { kind: 'grammar', id: 'p1', point: GRAMMAR.points[0] }
    const card = createCard('p1', T0)
    // L'entraînement est toujours en production, jamais en QCM : pas de repli
    // vers le plus facile une fois que l'étape en réclame la production.
    for (let seed = 0; seed < 20; seed++) {
      expect(buildPracticeSession([{ card, item }], seed)[0]).toMatchObject({
        kind: 'grammar-gap',
        cue: 'sentence',
      })
    }
    // La révision, elle, reconnaît d'abord : QCM ou phrase à trou avec sa
    // traduction — jamais la phrase à trou nue, réservée aux cartes mûres. Les
    // deux se relaient d'une révision à la suivante.
    const kinds = new Set<string>()
    for (let reps = 0; reps < 4; reps++) {
      const [review] = buildReviewSession([{ card: { ...card, reps }, item }])
      kinds.add(review!.kind)
      if (review!.kind === 'grammar-gap') expect(review).toMatchObject({ cue: 'translation' })
    }
    expect(kinds).toEqual(new Set(['grammar-gap', 'grammar-choice']))
  })

  it('propose parfois le QCM de grammaire à l’audio en révision, mais en rotation plus rare', () => {
    const item: PracticeItem = { kind: 'grammar', id: 'p1', point: GRAMMAR.points[0] }
    const fresh = createCard('p1', T0)
    const cues = new Set<string>()
    // `GRAMMAR_CHOICE_CUES` ne met l'audio qu'une fois sur cinq dans la
    // rotation : plus de passages qu'à la conjugaison pour être sûr de la
    // croiser, la rotation étant déterministe et non plus tirée au sort.
    for (let reps = 0; reps < 20; reps++) {
      const [exercise] = buildReviewSession([{ card: { ...fresh, reps }, item }], undefined, true)
      if (exercise!.kind === 'grammar-choice') cues.add(exercise.cue)
    }
    expect(cues).toContain('audio')
    expect(cues).toContain('translation')
  })

  it('propose parfois la révision de conjugaison à l’audio', () => {
    const item: PracticeItem = {
      kind: 'conjugation',
      id: 'f1',
      form: CONJUGATION.verbs[0].forms[0],
      verb: CONJUGATION.verbs[0],
    }
    const fresh = createCard('f1', T0)
    const cues = new Set<string>()
    for (let reps = 0; reps < 8; reps++) {
      const [exercise] = buildReviewSession([{ card: { ...fresh, reps }, item }], undefined, true)
      if (exercise!.kind === 'conjugation-choice') cues.add(exercise.cue)
    }
    expect(cues).toContain('audio')
  })

  it('fait parfois partir la conjugaison du français sur une carte mûre', () => {
    // Le rappel réellement utile pour parler : personne ne part en
    // conversation d'un infinitif anglais déjà trouvé.
    const item: PracticeItem = {
      kind: 'conjugation',
      id: 'f1',
      form: CONJUGATION.verbs[0].forms[0],
      verb: CONJUGATION.verbs[0],
    }
    const mature: CardState = { ...createCard('f1', T0), step: null, interval: 10 }
    const cues = new Set<string>()
    for (let reps = 0; reps < 4; reps++) {
      const [exercise] = buildReviewSession([{ card: { ...mature, reps }, item }])
      expect(exercise!.kind).toBe('conjugation')
      if (exercise!.kind === 'conjugation') cues.add(exercise.cue)
    }
    expect(cues).toEqual(new Set(['verb', 'translation']))
  })
})

describe('variété des exercices de grammaire et de conjugaison', () => {
  /** Signature d'un exercice ciblé : l'élément ET la question posée. */
  function signature(exercise: Exercise): string {
    const cue = 'cue' in exercise ? `:${exercise.cue}` : ''
    const bank = 'bank' in exercise ? (exercise.bank ? ':banque' : ':clavier') : ''
    return `${exercise.kind}${cue}${bank}:${itemIdsOf(exercise).join()}`
  }

  const SEEDS = [1, 2, 3, 4, 5]
  const LEVELS = [0, 1, 2]

  it('ne pose jamais deux fois la même question sur le même point', () => {
    // Régression : la leçon ne posait qu'une phrase à trou par point, toujours
    // la même, si bien que six points faisaient six exercices d'un seul gabarit.
    for (const level of LEVELS) {
      for (const seed of SEEDS) {
        const sigs = buildLessonSession(GRAMMAR, level, seed)
          .filter((e) => e.kind !== 'rule')
          .map(signature)
        expect(new Set(sigs).size).toBe(sigs.length)
      }
    }
  })

  it('ne pose jamais deux fois la même question sur la même forme', () => {
    for (const level of LEVELS) {
      for (const seed of SEEDS) {
        const sigs = buildLessonSession(CONJUGATION, level, seed)
          .filter((e) => e.kind !== 'rule' && e.kind !== 'conjugation-match')
          .map(signature)
        expect(new Set(sigs).size).toBe(sigs.length)
      }
    }
  })

  it('interroge chaque point et chaque forme au moins deux fois', () => {
    // Un seul exercice par élément, c'était le fond du problème : le passage
    // suivant ne pouvait que reposer la même question.
    for (const level of LEVELS) {
      for (const seed of SEEDS) {
        for (const point of GRAMMAR.points) {
          const asked = buildLessonSession(GRAMMAR, level, seed).filter((e) =>
            itemIdsOf(e).includes(point.id),
          )
          expect(asked.length).toBeGreaterThanOrEqual(2)
        }
        const forms = CONJUGATION.verbs.flatMap((verb) => verb.forms)
        for (const form of forms) {
          const asked = buildLessonSession(CONJUGATION, level, seed).filter(
            (e) => e.kind !== 'conjugation-match' && itemIdsOf(e).includes(form.id),
          )
          expect(asked.length).toBeGreaterThanOrEqual(2)
        }
      }
    }
  })

  it('fait monter l’exigence avec la maîtrise', () => {
    const stages = (lesson: GrammarLesson | ConjugationLesson, level: number) =>
      new Set(SEEDS.flatMap((seed) => buildLessonSession(lesson, level, seed)).map((e) => e.kind))

    // À la découverte on reconnaît la phrase, on ne l'écrit pas ; une fois la
    // leçon sue, le QCM disparaît et il ne reste que la production.
    expect(stages(GRAMMAR, 0)).toContain('grammar-choice')
    expect(stages(GRAMMAR, 2)).not.toContain('grammar-choice')
    expect(stages(CONJUGATION, 0)).toContain('conjugation-choice')
    expect(stages(CONJUGATION, 2)).not.toContain('conjugation-choice')
  })

  it('demande parfois la forme à partir du français seul', () => {
    // Le rappel réellement utile pour parler : personne ne part de l'infinitif
    // anglais déjà trouvé.
    const cues = new Set(
      SEEDS.flatMap((seed) => buildLessonSession(CONJUGATION, 2, seed))
        .filter((e) => e.kind === 'conjugation')
        .map((e) => e.cue),
    )
    expect(cues).toEqual(new Set(['verb', 'translation']))
  })

  it('ne part du français que si le verbe en a une traduction', () => {
    const bare: ConjugationLesson = {
      ...CONJUGATION,
      verbs: CONJUGATION.verbs.map(({ translation: _translation, ...rest }) => rest),
    }
    for (const level of LEVELS) {
      for (const seed of SEEDS) {
        const session = buildLessonSession(bare, level, seed)
        expect(session.some((e) => 'cue' in e && e.cue === 'translation')).toBe(false)
      }
    }
  })

  it('propose des phrases entières distinctes, dont la bonne', () => {
    const choices = SEEDS.flatMap((seed) => buildLessonSession(GRAMMAR, 0, seed)).filter(
      (e) => e.kind === 'grammar-choice',
    )
    expect(choices.length).toBeGreaterThan(0)
    for (const choice of choices) {
      expect(new Set(choice.options).size).toBe(choice.options.length)
      expect(choice.options).toContain(fillGap(choice.point.sentence, choice.point.answer))
      // p2 n'a pas d'options : il ne peut pas produire de QCM du tout.
      expect(choice.point.id).not.toBe('p2')
    }
  })

  it('oppose d’abord les autres personnes du même verbe', () => {
    // « have seen » contre « has seen » : c'est là que la confusion se joue,
    // pas entre deux verbes sans rapport.
    const choices = SEEDS.flatMap((seed) => buildLessonSession(CONJUGATION, 0, seed)).filter(
      (e) => e.kind === 'conjugation-choice',
    )
    expect(choices.length).toBeGreaterThan(0)
    for (const choice of choices) {
      const siblings = choice.verb.forms.filter((form) => form.id !== choice.form.id)
      expect(choice.options).toContain(choice.form.answer)
      expect(choice.options.some((option) => siblings.some((form) => form.answer === option))).toBe(true)
    }
  })
})

describe('correction grammaire et conjugaison', () => {
  it('découpe la phrase autour du marqueur', () => {
    expect(splitGap('If I ___ there.')).toEqual({ before: 'If I ', after: ' there.' })
  })

  it('renvoie la phrase entière sans marqueur', () => {
    expect(splitGap('Pas de trou ici.')).toEqual({ before: 'Pas de trou ici.', after: '' })
  })

  it('accepte la réponse attendue et ses variantes', () => {
    expect(matchesAnswer('would not have sent', ["wouldn't have sent"], "wouldn't have sent")).toBe(true)
    expect(matchesAnswer('has seen', [], 'HAS SEEN')).toBe(true)
    expect(matchesAnswer('has seen', [], 'have seen')).toBe(false)
    expect(matchesAnswer('has seen', [], '')).toBe(false)
  })

  it('distingue l’article et le « to », qui font l’objet de l’exercice', () => {
    // Régression : la comparaison lâche du vocabulaire retirait l'article et
    // le « to », si bien qu'une leçon sur « little » vs « a little » acceptait
    // les deux, et qu'un leurre comme « the shorter » passait pour correct.
    expect(matchesAnswer('little', [], 'a little')).toBe(false)
    expect(matchesAnswer('shorter', [], 'the shorter')).toBe(false)
    expect(matchesAnswer('to postpone', [], 'postpone')).toBe(false)
    // Une variante réellement acceptable reste déclarée par l'auteur.
    expect(matchesAnswer('boils', ['boiled'], 'boiled')).toBe(true)
  })

  it('reste souple sur l’article pour le vocabulaire', () => {
    const vocab: Vocab = { id: 'w', term: 'to tackle', translation: "s'attaquer à", alt: [] }
    expect(isAnswerCorrect(vocab, 'to-learning', 'tackle')).toBe(true)
    expect(isAnswerCorrect(vocab, 'to-learning', 'to tackle')).toBe(true)
  })
})

describe('leçon de texte', () => {
  const text: GrammarLesson = {
    kind: 'grammar',
    id: 'n-p1',
    title: 'Contre l’explication morale',
    notes: '',
    passage: { label: '§1', text: 'C’est par pure ignorance que les disciples de Hegel…' },
    points: [
      { id: 'n-p1-1', fragment: '1/3', sentence: '« C’est par ___ que… »', answer: 'pure ignorance', alt: [], options: [] },
      { id: 'n-p1-2', fragment: '1/3', sentence: '« par ___, en un mot : ___. »', answer: 'l’accommodement ; moralement', alt: [], options: [] },
      { id: 'n-p1-3', sentence: 'Marx vise une méthode d’explication par la ___.', answer: 'convenance', alt: [], options: [] },
    ],
  }

  it('lit le paragraphe, puis joue chaque carte une fois, dans l’ordre écrit', () => {
    const session = buildLessonSession(text, 0, 42, false, 0, 'Une introduction.')
    expect(session[0]).toMatchObject({ kind: 'rule', passage: text.passage, intro: 'Une introduction.' })
    expect(session.slice(1).map((exercise) => exercise.kind)).toEqual(['passage', 'passage', 'passage'])
    expect(session.slice(1).flatMap(itemIdsOf)).toEqual(['n-p1-1', 'n-p1-2', 'n-p1-3'])
  })

  it('se joue sans rappel : le paragraphe s’affiche seul, puis les cartes-citation', () => {
    const bare: GrammarLesson = { ...text, notes: undefined }
    const session = buildLessonSession(bare, 0, 42)
    expect(session[0]).toMatchObject({ kind: 'rule', notes: '', passage: text.passage })
    expect(session.slice(1).map((exercise) => exercise.kind)).toEqual(['passage', 'passage', 'passage'])
  })

  it('n’ouvre sur aucun écran vide une leçon sans rappel, sans paragraphe ni introduction', () => {
    const bare: GrammarLesson = { ...text, notes: undefined, passage: { label: '§1' } }
    const session = buildLessonSession(bare, 0, 42)
    expect(session.map((exercise) => exercise.kind)).toEqual(['passage', 'passage', 'passage'])
  })

  it('explique fragment par fragment un rappel coupé par ===, chaque section avant les cartes de son fragment', () => {
    const cut: GrammarLesson = {
      ...text,
      notes: 'Premier fragment.\n\n===\n\nSecond fragment.',
      passage: { label: '§1', text: 'Il était grand. Il était beau.' },
      points: [
        { id: 'c-1', fragment: '1/2', sentence: '« Il était ___. »', answer: 'grand', alt: [], options: [] },
        { id: 'c-2', sentence: 'Explication du premier : ___.', answer: 'x', alt: [], options: [] },
        { id: 'c-3', fragment: '2/2', sentence: '« Il était ___. »', answer: 'beau', alt: [], options: [] },
        { id: 'c-4', fragment: '2/2', sentence: '« Il ___ beau. »', answer: 'était', alt: [], options: [] },
      ],
    }
    const session = buildLessonSession(cut, 0, 1)
    expect(session.map((exercise) => exercise.kind)).toEqual(['rule', 'passage', 'passage', 'rule', 'passage', 'passage'])
    expect(session[0]).toMatchObject({ notes: 'Premier fragment.', passage: cut.passage })
    expect(session[3]).toMatchObject({ notes: 'Second fragment.', passage: { label: '§1 · 2/2', text: 'Il était beau.' } })
    // Rejouée, la leçon ne relit ni le texte ni ses explications.
    expect(buildLessonSession(cut, 1, 1).some((exercise) => exercise.kind === 'rule')).toBe(false)
    // En mode « citations seules », restent le paragraphe et les cartes-citation.
    expect(session.filter((exercise) => !isExplanationOnly(exercise)).map((exercise) => exercise.id)).toEqual([
      'rule:n-p1',
      'passage:c-1',
      'passage:c-3',
      'passage:c-4',
    ])
  })

  it('reprend une carte-citation ratée après les cartes qui citent le même fragment', () => {
    const cascade: GrammarLesson = {
      ...text,
      points: [
        { id: 'r-1', fragment: '1/2', sentence: '« Il était ___. »', answer: 'grand', alt: [], options: [] },
        ...['a', 'b', 'c', 'd', 'e'].map((k) => ({
          id: `r-1${k}`,
          fragment: '1/2',
          sentence: `« Il ___ grand ${k}. »`,
          answer: 'était',
          alt: [],
          options: [],
        })),
        { id: 'r-2', fragment: '2/2', sentence: '« Il était ___. »', answer: 'beau', alt: [], options: [] },
        { id: 'r-3', sentence: 'Explication : ___.', answer: 'x', alt: [], options: [] },
      ],
    }
    const queue = buildLessonSession(cascade, 1, 1)
    expect(queue.map((exercise) => exercise.id)[0]).toBe('passage:r-1')
    // Les cinq cartes suivantes affichent « grand » : la reprise passe après elles.
    expect(retryIndex(queue, 0)).toBe(6)
    // Une carte-explication ratée revient simplement quelques places plus loin.
    expect(retryIndex([...queue, ...queue], 7)).toBe(7 + RETRY_GAP)
  })

  it('ouvre une section par un numéro de fragment, et lui montre tout le texte qu’elle couvre', () => {
    const numbered: GrammarLesson = {
      ...text,
      notes: 'Le mouvement.\n\n=== 1\n\nLe premier extrait.\n\n=== 2 Le second\n\nLe second, en deux fragments.',
      passage: { label: '§2', text: 'A un. B deux. C trois.' },
      points: [
        { id: 'd-1', fragment: '1/3', sentence: '« A ___. »', answer: 'un', alt: [], options: [] },
        { id: 'd-2', fragment: '2/3', sentence: '« B ___. »', answer: 'deux', alt: [], options: [] },
        { id: 'd-3', fragment: '3/3', sentence: '« C ___. »', answer: 'trois', alt: [], options: [] },
        { id: 'd-4', sentence: 'Explication : ___.', answer: 'x', alt: [], options: [] },
      ],
    }
    const session = buildLessonSession(numbered, 0, 1)
    expect(session.map((exercise) => exercise.id)).toEqual([
      'rule:n-p1',
      'rule:n-p1:1',
      'passage:d-1',
      'rule:n-p1:2',
      'passage:d-2',
      'passage:d-3',
      'passage:d-4',
    ])
    expect(session[0]).toMatchObject({ notes: 'Le mouvement.', passage: numbered.passage })
    expect(session[1]).toMatchObject({ notes: 'Le premier extrait.', passage: { label: '§2 · 1/3', text: 'A un.' } })
    expect(session[1]).toMatchObject({ title: text.title })
    expect(session[3]).toMatchObject({
      title: 'Le second',
      passage: { label: '§2 · 2-3/3', text: 'B deux. C trois.' },
      fragment: '2-3/3',
    })
  })

  it('garde le même ordre quelle que soit la graine, et ne relit plus le texte une fois la leçon sue', () => {
    const order = (seed: number) => buildLessonSession(text, 1, seed).flatMap(itemIdsOf)
    expect(order(1)).toEqual(order(99))
    expect(buildLessonSession(text, 1, 1).some((exercise) => exercise.kind === 'rule')).toBe(false)
  })

  it('revient en révision avec l’en-tête de son paragraphe', () => {
    const item: PracticeItem = { kind: 'grammar', id: 'n-p1-3', point: text.points[2]!, passage: { label: '§1', heading: text.title } }
    const [exercise] = buildReviewSession([{ card: createCard('n-p1-3', T0), item }], 7)
    expect(exercise).toMatchObject({ kind: 'passage', passage: { label: '§1', heading: text.title } })
  })

  it('répartit les réponses d’une carte à plusieurs trous, séparées par « ; »', () => {
    expect(splitGaps('par ___, en un mot : ___.', 'l’accommodement ; moralement').fills).toEqual([
      'l’accommodement',
      'moralement',
    ])
    // Compte faux : la réponse entière au premier trou plutôt qu'un trou vide.
    expect(splitGaps('a ___ b ___', 'x').fills).toEqual(['x', ''])
    // Un seul trou : un « ; » éventuel reste dans la réponse.
    expect(splitGaps('a ___', 'x ; y').fills).toEqual(['x ; y'])
  })

  it('répartit la frappe entre les trous à mesure des « ; »', () => {
    expect(typedGaps('vie', 3)).toEqual(['vie', '', ''])
    expect(typedGaps('vie ; lib', 3)).toEqual(['vie', 'lib', ''])
    expect(typedGaps('a ; b ; c ; d', 3)).toEqual(['a', 'b', 'c ; d'])
  })

  it('accepte la réponse saisie d’une carte à plusieurs trous, séparateur compris ou non', () => {
    expect(matchesAnswer('l’accommodement ; moralement', [], 'l’accommodement ; moralement')).toBe(true)
    expect(matchesAnswer('l’accommodement ; moralement', [], 'l’accommodement moralement')).toBe(true)
  })
})

describe('réponses en lettres grecques', () => {
  it('accepte la lettre, son nom ou sa forme accentuée, avec ou sans espace', () => {
    for (const typed of ['Θ10', 'θ10', 'theta10', 'Theta 10', 'thêta 10']) {
      expect(matchesAnswer('Θ10', [], typed)).toBe(true)
    }
    expect(matchesAnswer('Λ4-5', [], 'lambda 4-5')).toBe(true)
  })

  it('confond la lettre grecque et sa jumelle latine', () => {
    expect(matchesAnswer('E4', [], 'Ε4')).toBe(true)
    expect(matchesAnswer('E4', [], 'epsilon 4')).toBe(true)
    expect(matchesAnswer('Θ10', [], 'E10')).toBe(false)
    expect(matchesAnswer('Θ10', [], 'Θ9')).toBe(false)
  })
})

describe('tableau à trous', () => {
  const PLAN = [
    'Le plan du dialogue.',
    '',
    '| Moment | Orateur | Contenu |',
    '| introduction | Zénon | l’argument de **Zénon** |',
    '| discours de Socrate | Socrate | la théorie des Idées |',
    '| critiques de Parménide | Parménide | six objections à la théorie |',
    '',
    '! Un piège.',
  ].join('\n')

  const lesson: GrammarLesson = {
    kind: 'grammar',
    id: 'parm-i1',
    title: 'Le dialogue',
    notes: PLAN,
    points: [
      { id: 'q1', sentence: 'Le ___ du dialogue.', answer: 'plan', alt: [], options: [] },
      { id: 'q2', sentence: 'Une ___ objection.', answer: 'première', alt: [], options: [] },
      { id: 'q3', sentence: 'La ___ des Idées.', answer: 'théorie', alt: [], options: [] },
    ],
  }
  const TABLE_ID = 'parm-i1:tableau:moment-orateur-contenu'

  it('fait de chaque tableau un élément, identifié par sa leçon et son en-tête', () => {
    expect(lessonTables(lesson).map((table) => table.id)).toEqual([TABLE_ID])
    expect(itemsOfLesson(lesson).map((item) => item.id)).toEqual(['q1', 'q2', 'q3', TABLE_ID])
    // Ajouter une rangée ne change pas l’identifiant ; un second tableau de même en-tête prend un suffixe.
    const grown = { ...lesson, notes: `${PLAN}\n\n| Moment | Orateur | Contenu |\n| a | b | c |\n| d | e | f |` }
    expect(lessonTables(grown).map((table) => table.id)).toEqual([TABLE_ID, `${TABLE_ID}-2`])
  })

  it('vide une colonne en banque, puis demande une case d’une autre colonne', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const [bank, cell] = tableExercises('T', lessonTables(lesson), createRng(seed))
      if (bank?.kind !== 'table-bank' || cell?.kind !== 'table-cell') throw new Error('deux exercices attendus')
      const column = bank.holes[0]!.column
      expect(bank.holes).toEqual([0, 1, 2].map((row) => ({ row, column })))
      expect([...bank.bank].sort()).toEqual(bank.holes.map((gap) => tableCellText(bank.table, gap)).sort())
      expect(cell.hole.column).not.toBe(column)
    }
  })

  it('ne vide pas une colonne d’une seule case, et ne demande pas seule une case trop longue', () => {
    const notes = '| | A |\n| x | ' + 'mot '.repeat(20).trim() + ' |'
    expect(tableExercises('T', lessonTables({ ...lesson, notes }), createRng(1))).toEqual([
      expect.objectContaining({ kind: 'table-cell', hole: { row: 0, column: 0 } }),
    ])
  })

  it('vient après le rappel et avant les cartes, à la découverte comme ensuite, et note le tableau', () => {
    for (const level of [0, 1, 2]) {
      const session = buildLessonSession(lesson, level)
      const lead = level === 0 ? 1 : 0
      if (level === 0) expect(session[0]!.kind).toBe('rule')
      const tables = session.slice(lead, lead + 2)
      expect(tables.map((exercise) => exercise.kind)).toEqual(['table-bank', 'table-cell'])
      expect(tables.flatMap(itemIdsOf)).toEqual([TABLE_ID, TABLE_ID])
      expect(session.slice(lead + 2).every((exercise) => !exercise.kind.startsWith('table'))).toBe(true)
    }
  })

  it('laisse inchangées les cartes d’une leçon qu’il précède', () => {
    const bare = { ...lesson, notes: 'Le plan du dialogue.' }
    const withTable = buildLessonSession(lesson, 1, 7).filter((e) => !e.kind.startsWith('table'))
    expect(withTable.map((e) => e.id)).toEqual(buildLessonSession(bare, 1, 7).map((e) => e.id))
  })

  it('revient en révision : en banque ou case seule tant qu’il est jeune, case seule une fois mûr', () => {
    const item = itemsOfLesson(lesson).find((entry) => entry.id === TABLE_ID)!
    const young = createCard(TABLE_ID, T0)
    const kindsYoung = [1, 2, 3, 4, 5, 6].map(
      (reps) => buildReviewSession([{ card: { ...young, reps }, item }], 1)[0]!.kind,
    )
    expect(new Set(kindsYoung)).toEqual(new Set(['table-bank', 'table-cell']))
    const mature = { ...young, reps: 6, interval: 60 }
    for (const seed of [1, 2, 3]) {
      expect(buildReviewSession([{ card: mature, item }], seed)[0]).toMatchObject({ kind: 'table-cell', itemId: TABLE_ID })
    }
  })

  it('se saute en mode « citations seules »', () => {
    const [bank] = tableExercises('T', lessonTables(lesson), createRng(1))
    expect(isExplanationOnly(bank!)).toBe(true)
  })
})

describe('tableau de structure', () => {
  const STRUCTURE = [
    '| Moment | Lieu | Contenu |',
    '| introduction | 126a-128e | l’argument de Zénon |',
    '| discours de Socrate | 128e-130a | la théorie des Idées |',
    '| critiques de Parménide | 130a-134e | six objections |',
    '| programme | 134e-137c | un exercice |',
  ].join('\n')
  const lesson: GrammarLesson = {
    kind: 'grammar',
    id: 'parm-i1',
    title: 'Le dialogue',
    notes: STRUCTURE,
    points: [
      { id: 'q1', sentence: 'Le ___ du dialogue.', answer: 'plan', alt: [], options: [] },
      { id: 'q2', sentence: 'Une ___ objection.', answer: 'première', alt: [], options: [] },
      { id: 'q3', sentence: 'La ___ des Idées.', answer: 'théorie', alt: [], options: [] },
    ],
  }
  const [table] = lessonTables(lesson).map((entry) => entry.table)

  it('reconnaît une colonne de repères rangée dans l’ordre du texte', () => {
    expect(tableStructure(table!)).toEqual({ column: 1 })
    expect(locationKey('54d-e')).toEqual([54, 3, 0])
    expect(locationKey('II, 3')).toEqual([2, 3])
    expect(locationKey('§ 2, ouverture')).toEqual([2, 0])
    expect(locationKey('§ 2, première moitié')).toEqual([2, 1])
    expect(locationKey('§ 2, seconde moitié')).toEqual([2, 3])
    expect(locationKey('chap. 1-5')).toEqual([1, 0])
    // La forme des repères des cours de traités : « chap. 5, l. 1-24 ».
    expect(locationKey('chap. 5, l. 1-24')).toEqual([5, 1])
    expect(locationKey('chap. 5, l. 25-37')).toEqual([5, 25])
    expect(locationKey('1094a1-b11')).toEqual([1094, 0, 1])
    // Une énumération n’est pas un repère, ni un texte quelconque.
    expect(locationKey('3')).toBeNull()
    expect(locationKey('II')).toBeNull()
    expect(locationKey('la théorie des Idées')).toBeNull()
    const shuffled = STRUCTURE.replace('| 128e-130a |', '| 140a |')
    expect(tableStructure(lessonTables({ ...lesson, notes: shuffled })[0]!.table)).toBeNull()
  })

  it('range un chapitre à exposant entre son chapitre et le suivant (8, 8¹ à 8⁵, 9)', () => {
    expect(locationKey('chap. 8⁴')).toEqual(locationKey('8^4'))
    expect(locationKey('3, 10-fin')).toEqual([3, 10])
    const keys = ['chap. 8', 'chap. 8¹-8³', 'chap. 8⁴', 'chap. 8⁵', 'chap. 9-12'].map((text) => locationKey(text)!)
    expect(keys.every((key, i) => i === 0 || compareKeys(keys[i - 1]!, key) < 0)).toBe(true)
  })

  it('accepte le début d’un repère tapé, pas un repère plus vague', () => {
    expect(sameLocationStart('chap. 3', '3')).toBe(true)
    expect(sameLocationStart('chap. 3', 'chapitre 3')).toBe(true)
    expect(sameLocationStart('chap. 5-6', '5')).toBe(true)
    expect(sameLocationStart('1, 29-41', '1, 29')).toBe(true)
    expect(sameLocationStart('1, 13-fin', '1, 13')).toBe(true)
    expect(sameLocationStart('chap. 8⁴', '8^4')).toBe(true)
    expect(sameLocationStart('chap. 8⁴', '8⁴')).toBe(true)
    expect(sameLocationStart('1, 29-41', '1')).toBe(false)
    expect(sameLocationStart('chap. 8⁴', '8')).toBe(false)
    expect(sameLocationStart('chap. 3', '4')).toBe(false)
  })

  it('devient un repérage : les moments dans l’ordre, puis leurs repères, puis un repère seul', () => {
    for (const seed of [1, 2, 3]) {
      const [order, bank, cell] = tableExercises('T', lessonTables(lesson), createRng(seed))
      if (order?.kind !== 'table-order' || bank?.kind !== 'table-bank' || cell?.kind !== 'table-cell') {
        throw new Error('trois exercices attendus')
      }
      expect(order.rows).toEqual([0, 1, 2, 3])
      expect([...order.bank].sort()).toEqual([0, 1, 2, 3])
      expect(order.bank).not.toEqual([0, 1, 2, 3])
      // La banque replace des moments, les repères restant affichés : des numéros se rangent sans rien savoir.
      expect(bank).not.toHaveProperty('locate')
      expect(bank).not.toHaveProperty('masked')
      expect(bank.holes.every((gap) => gap.column !== 1)).toBe(true)
      expect(cell).toMatchObject({ locate: true, hole: { column: 1 } })
      expect(tableRowText(table!, 0, 1)).toEqual(['introduction', 'l’argument de Zénon'])
    }
  })

  it('ne laisse jamais voisins d’un trou les repères qui le borneraient', () => {
    const rows = Array.from({ length: 9 }, (_, i) => `| m${i} | ${20 + i}a | c${i} |`).join('\n')
    const [entry] = lessonTables({ ...lesson, notes: `| Moment | Lieu | Contenu |\n${rows}` })
    // Une banque de repères, demandée telle quelle par l'auteur du tableau.
    const long = [{ ...entry!, exercises: [{ kind: 'bank' as const, column: 1 }, { kind: 'cell' as const, column: 1 }] }]
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const [bank, cell] = tableExercises('T', long, createRng(seed))
      if (bank?.kind !== 'table-bank' || cell?.kind !== 'table-cell') throw new Error('banque et case attendues')
      // Des trous écartés d'au moins deux lignes, leurs voisins cachés.
      expect(bank.holes.length).toBeGreaterThanOrEqual(2)
      expect(bank.holes.every((gap, i) => i === 0 || gap.row - bank.holes[i - 1]!.row > 1)).toBe(true)
      for (const gap of bank.holes) {
        for (const near of [gap.row - 1, gap.row + 1]) {
          if (near < 0 || near > 8) continue
          expect(bank.masked?.some((hidden) => hidden.row === near)).toBe(true)
        }
      }
      expect(bank.masked?.some((hidden) => bank.holes.some((gap) => gap.row === hidden.row))).toBe(false)
      for (const near of [cell.hole.row - 1, cell.hole.row + 1]) {
        if (near >= 0 && near <= 8) expect(cell.masked?.some((hidden) => hidden.row === near)).toBe(true)
      }
    }
  })

  it('ne montre pas, dans la remise en ordre, une case qui porte un repère', () => {
    const rows = ['| m0 | 20a | voir 130a-e |', '| m1 | 21a | II, 3 |', '| m2 | 22a | six objections |'].join('\n')
    const [order] = tableExercises('T', lessonTables({ ...lesson, notes: `| Moment | Lieu | Contenu |\n${rows}` }), createRng(1))
    if (order?.kind !== 'table-order') throw new Error('remise en ordre attendue')
    expect(tableRowText(order.table, 0, 1)).toEqual(['m0'])
    expect(tableRowText(order.table, 1, 1)).toEqual(['m1'])
    expect(tableRowText(order.table, 2, 1)).toEqual(['m2', 'six objections'])
  })

  it('tire au plus sept moments d’un long plan, gardés dans leur ordre', () => {
    const rows = Array.from({ length: 12 }, (_, i) => `| m${i} | ${20 + i}a | c${i} |`).join('\n')
    const [order] = tableExercises('T', lessonTables({ ...lesson, notes: `| Moment | Lieu | Contenu |\n${rows}` }), createRng(4))
    if (order?.kind !== 'table-order') throw new Error('remise en ordre attendue')
    expect(order.rows).toHaveLength(7)
    expect([...order.rows].sort((a, b) => a - b)).toEqual(order.rows)
  })

  it('revient en révision sous ses trois formes, et note le tableau', () => {
    const item = itemsOfLesson(lesson).find((entry) => entry.kind === 'table')!
    const young = createCard(item.id, T0)
    const kinds = [1, 2, 3, 4, 5, 6].map((reps) => buildReviewSession([{ card: { ...young, reps }, item }], 1)[0]!)
    expect(new Set(kinds.map((exercise) => exercise.kind))).toEqual(new Set(['table-order', 'table-bank', 'table-cell']))
    expect(kinds.flatMap(itemIdsOf).every((id) => id === item.id)).toBe(true)
  })
})

describe('exercices choisis pour un tableau', () => {
  const NOTES = [
    '| Moment | Lieu | Contenu |',
    '| introduction | 126a-128e | l’argument de Zénon |',
    '| discours de Socrate | 128e-130a | la théorie des Idées |',
    '| critiques de Parménide | 130a-134e | six objections |',
  ].join('\n')
  const base: GrammarLesson = {
    kind: 'grammar',
    id: 'parm-i1',
    title: 'Le dialogue',
    notes: NOTES,
    points: [
      { id: 'q1', sentence: 'Le ___ du dialogue.', answer: 'plan', alt: [], options: [] },
      { id: 'q2', sentence: 'Une ___ objection.', answer: 'première', alt: [], options: [] },
      { id: 'q3', sentence: 'La ___ des Idées.', answer: 'théorie', alt: [], options: [] },
    ],
  }
  const chosen: GrammarLesson = {
    ...base,
    tables: [
      {
        table: 'moment-lieu-contenu',
        exercises: [
          { kind: 'bank', column: 'Contenu' },
          { kind: 'cell', column: 1 },
          { kind: 'order', column: 'lieu' },
          { kind: 'bank', column: 'Nulle part' },
        ],
      },
    ],
  }

  it('remplace ceux que l’application tire seule, dans l’ordre écrit, colonnes résolues', () => {
    const [entry] = lessonTables(chosen)
    expect(entry!.exercises).toEqual([
      { kind: 'bank', column: 2 },
      { kind: 'cell', column: 0 },
      { kind: 'order', column: 1 },
    ])
    const [bank, cell, order] = tableExercises('T', [entry!], createRng(1))
    expect(bank).toMatchObject({ kind: 'table-bank' })
    expect(bank).not.toHaveProperty('locate')
    expect(bank?.kind === 'table-bank' && bank.holes.every((gap) => gap.column === 2)).toBe(true)
    expect(cell).toMatchObject({ kind: 'table-cell', hole: { column: 0 } })
    expect(order).toMatchObject({ kind: 'table-order', column: 1, locate: true })
  })

  it('une case seule peut être fixée par l’étiquette ou le rang de sa ligne', () => {
    const fixed = (row: string | number) =>
      lessonTables({ ...base, tables: [{ table: 'moment-lieu-contenu', exercises: [{ kind: 'cell', column: 'Lieu', row }] }] })
    for (const seed of [1, 2, 3]) {
      expect(tableExercises('T', fixed('discours de Socrate'), createRng(seed))[0]).toMatchObject({
        kind: 'table-cell',
        hole: { row: 1, column: 1 },
        locate: true,
      })
    }
    expect(fixed(3)[0]!.exercises).toEqual([{ kind: 'cell', column: 1, row: 2 }])
    // Une ligne introuvable : la case se tire de nouveau au hasard.
    expect(fixed('ailleurs')[0]!.exercises).toEqual([{ kind: 'cell', column: 1 }])
  })

  it('une liste vide laisse le tableau hors des exercices et de la révision', () => {
    const none = { ...base, tables: [{ table: 'moment-lieu-contenu', exercises: [] }] }
    expect(lessonTables(none)).toEqual([])
    expect(itemsOfLesson(none).some((item) => item.kind === 'table')).toBe(false)
  })

  it('un réglage qui ne désigne aucun tableau est sans effet', () => {
    const stale = { ...base, tables: [{ table: 'ancien-en-tete', exercises: [{ kind: 'cell' as const, column: 1 }] }] }
    expect(lessonTables(stale)[0]).not.toHaveProperty('exercises')
  })

  it('revient en révision à tour de rôle, sans banque une fois mûr', () => {
    const item = itemsOfLesson(chosen).find((entry) => entry.kind === 'table')!
    const young = createCard(item.id, T0)
    const kinds = [1, 2, 3, 4, 5, 6].map((reps) => buildReviewSession([{ card: { ...young, reps }, item }], 1)[0]!.kind)
    expect(new Set(kinds)).toEqual(new Set(['table-bank', 'table-cell', 'table-order']))
    const mature = { ...young, reps: 8, interval: 60 }
    const late = [8, 9, 10, 11].map((reps) => buildReviewSession([{ card: { ...mature, reps }, item }], 1)[0]!.kind)
    expect(late).not.toContain('table-bank')
  })
})

describe('précisions entre parenthèses', () => {
  it('s’accepte avec ou sans ce qui est entre parenthèses', () => {
    const expected = 'Lois d’Athènes (οἱ Νόμοι)'
    expect(matchesAnswer(expected, [], 'lois d’athènes')).toBe(true)
    expect(matchesAnswer(expected, [], 'Lois d’Athènes (οἱ Νόμοι)')).toBe(true)
    expect(matchesAnswer(expected, [], 'lois d’athenes ( οἱ νόμοι )')).toBe(true)
    expect(matchesAnswer(expected, [], 'Lois de Sparte')).toBe(false)
  })

  it('vaut aussi pour les réponses alternatives, et une réponse tout entre parenthèses reste exigée', () => {
    expect(matchesAnswer('Un', ['Le premier (principe)'], 'le premier')).toBe(true)
    expect(matchesAnswer('(Θ10)', [], 'Θ10')).toBe(true)
    expect(matchesAnswer('(Θ10)', [], '')).toBe(false)
  })
})

// --- Rattrapage des cartes remises à plus tard ---------------------------

describe('session de rattrapage', () => {
  const UNIT = {
    id: 'g1',
    title: 'Unité',
    icon: 'book',
    color: 'teal' as const,
    kind: 'grammar' as const,
    lessons: [GRAMMAR],
  }

  it('ne reprend que les cartes reportées, précédées du rappel de leur leçon', () => {
    const session = buildCatchupSession(UNIT, ['p2'], 1)
    expect(session[0]?.kind).toBe('rule')
    const graded = session.filter((exercise) => exercise.kind !== 'rule')
    expect(graded.length).toBeGreaterThan(0)
    for (const exercise of graded) expect(itemIdsOf(exercise)).toEqual(['p2'])
  })

  it('ne rejoue rien d’une leçon sans carte reportée', () => {
    expect(buildCatchupSession(UNIT, [], 1)).toEqual([])
  })
})

describe('schémas', () => {
  const diagram = {
    id: 'parallelisme',
    image: 'diagrams/test.svg',
    alt: 'Un schéma',
    points: [
      { id: 'd-objet', label: 'Objet', alt: [], x: 10, y: 80 },
      { id: 'd-nom', label: 'Nom', alt: ['noms'], x: 10, y: 20 },
      { id: 'd-etat', label: 'État de choses', alt: [], x: 50, y: 80 },
    ],
  }
  const lesson: GrammarLesson = {
    kind: 'grammar',
    id: 'sch-l1',
    title: 'Le parallélisme',
    notes: 'Rappel.',
    points: [],
    diagrams: [diagram],
  }

  it('fait de chaque point un élément de la révision espacée', () => {
    const items = itemsOfLesson(lesson)
    expect(items.map((item) => item.id)).toEqual(['d-objet', 'd-nom', 'd-etat'])
    expect(items.every((item) => item.kind === 'diagram')).toBe(true)
  })

  it('montre le schéma, fait situer puis nommer chaque point, après le rappel', () => {
    const session = buildLessonSession(lesson, 0, 1)
    expect(session.map((exercise) => exercise.kind)).toEqual([
      'rule',
      'diagram-study',
      'diagram-locate',
      'diagram-locate',
      'diagram-locate',
      'diagram-name',
      'diagram-name',
      'diagram-name',
    ])
    const study = session[1]!
    expect(isPresentation(study)).toBe(true)
    expect(itemIdsOf(study)).toEqual([])
    expect(itemIdsOf(session[2]!)).toHaveLength(1)
    expect(isExplanationOnly(session[2]!)).toBe(true)
  })

  it('au troisième passage, ne fait plus que nommer', () => {
    const kinds = buildLessonSession(lesson, 2, 1).map((exercise) => exercise.kind)
    expect(kinds).not.toContain('diagram-locate')
    expect(kinds.filter((kind) => kind === 'diagram-name')).toHaveLength(3)
  })

  it('revient en révision, nommé une fois mûr', () => {
    const items = itemsOfLesson(lesson).map((item) => ({ item, card: { ...createCard(item.id, T0), interval: 60 } }))
    const session = buildReviewSession(items as never, 1)
    expect(session.every((exercise) => exercise.kind === 'diagram-name')).toBe(true)
  })
})

describe('repères décimaux du Tractatus', () => {
  it('lit « 2-2.225 » comme un repère, dans l’ordre des nombres', () => {
    expect(locationKey('2-2.225')).toEqual([2, 0])
    expect(locationKey('2.01-2.0141')).toEqual([2.01, 0])
    expect(compareKeys(locationKey('2.012')!, locationKey('2.02')!)).toBeLessThan(0)
    expect(compareKeys(locationKey('2.1')!, locationKey('2.02')!)).toBeGreaterThan(0)
    expect(sameLocationStart('4-4.53', '4')).toBe(true)
    expect(locationKey('3')).toBeNull()
  })
})

describe('plan à numéros seuls parmi des repères', () => {
  const plan = (labels: string[]) => ({
    kind: 'table' as const,
    corner: 'Lieu',
    columns: ["Ce qui s'y joue"],
    rows: labels.map((label, index) => ({ label, cells: [`moment ${index}`] })),
  })
  it('admet « 7 » après « 5-5.641 » et « 6-6.54 »', () => {
    expect(tableStructure(plan(['5-5.641', '6-6.54', '7']))).toEqual({ column: 0 })
  })
  it('refuse une simple énumération', () => {
    expect(tableStructure(plan(['1', '2', '3']))).toBeNull()
  })
})
