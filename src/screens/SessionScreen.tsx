import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Exercise, TreatiseGhostExercise } from '@/engine/exercises'
import { isCitationExercise, isExplanationOnly, isNonLocating, isPresentation, itemIdsOf, retryIndex } from '@/engine/exercises'
import { lessonsOf, textReference } from '@/content/course'
import { Rich } from '@/components/session/RuleNote'
import { holdComposite, membersOfCourse, withComposites } from '@/engine/cascade'
import { ratingFromAnswer, type Rating } from '@/engine/srs'
import { useCourse } from '@/content/CourseProvider'
import { useProgress } from '@/store/progressStore'
import type { SessionSnapshot } from '@/lib/sessionResume'
import { Flashcard } from '@/components/session/Flashcard'
import { ChoiceQuestion } from '@/components/session/ChoiceQuestion'
import { MatchPairs } from '@/components/session/MatchPairs'
import { TreatiseChoice } from '@/components/session/TreatiseChoice'
import { TreatiseType } from '@/components/session/TreatiseType'
import { TreatiseMatch } from '@/components/session/TreatiseMatch'
import { ClozeSentence } from '@/components/session/ClozeSentence'
import { TypeAnswer } from '@/components/session/TypeAnswer'
import { VocabIntro } from '@/components/session/VocabIntro'
import { RuleNote } from '@/components/session/RuleNote'
import { RappelSheet } from '@/components/session/RappelSheet'
import { lessonFiches } from '@/engine/fiches'
import { GrammarGap } from '@/components/session/GrammarGap'
import { GrammarSentenceChoice } from '@/components/session/GrammarSentenceChoice'
import { PassageCard } from '@/components/session/PassageCard'
import { SessionPause } from '@/components/session/SessionPause'
import { ConjugationAnswer } from '@/components/session/ConjugationAnswer'
import { TableBank, TableCell, TableOrder } from '@/components/session/TableExercise'
import { DiagramLocate, DiagramName, DiagramStudy } from '@/components/session/DiagramExercise'
import { ConjugationChoice } from '@/components/session/ConjugationChoice'
import { ConjugationMatch } from '@/components/session/ConjugationMatch'
import { WorkLocate } from '@/components/work/WorkLocate'
import { WorkOrder } from '@/components/work/WorkOrder'
import { WorkMatch } from '@/components/work/WorkMatch'
import {
  SessionHapticsProvider,
  useHaptics,
  type SessionHaptics,
} from '@/components/session/useSessionHaptics'
import { BookIcon, ChestIcon, ChevronLeftIcon, ClockIcon, CloseIcon, FlagIcon, RefreshIcon, StarIcon } from '@/components/icons'
import type { SessionOutcome } from '@/engine/progress'
import type { UnitNodeKind } from '@/engine/unitPath'

/**
 * Déroulé d'une session.
 *
 * Un exercice raté repart en fin de file : la session ne se termine pas tant
 * qu'il n'a pas été réussi. Seule la première tentative compte dans le score,
 * pour que le taux de réussite reflète ce qui était su au départ.
 */

interface SessionScreenProps {
  /**
   * Nature de la séance — leçon, révision, approfondissement, entraînement,
   * bilan final (voir `UnitNodeKind`). Se lit sur un petit repère dans
   * l'en-tête (voir `SessionKindBadge`) : depuis l'archivage du parcours
   * visuel, une leçon enchaîne directement sur la suivante, sa révision ou
   * sa consolidation sans jamais repasser par un écran de parcours qui le
   * disait — sans ce repère, rien à l'écran ne distingue plus les deux.
   */
  kind: UnitNodeKind
  /** Faux pour une séance qui n'a pas besoin du repère de nature (le repérage général). */
  showKind?: boolean
  exercises: Exercise[]
  /**
   * Forme, au moment de l'ouvrir, un exercice réservé d'avance (voir
   * `TreatiseGhostExercise`) : il reçoit l'identifiant du fantôme, pour que la
   * séance le suive comme n'importe quel autre.
   */
  materialize?: (ghost: TreatiseGhostExercise) => Exercise
  onQuit: () => void
  /** Session reprise là où elle a été quittée (voir `lib/sessionResume`). */
  restored?: Omit<SessionSnapshot, 'seed' | 'level'>
  /** Appelé à chaque pas de la session, pour qu'elle puisse être reprise. */
  onSnapshot?: (snapshot: Omit<SessionSnapshot, 'seed' | 'level'>) => void
  /**
   * `deferred` : cartes remises à plus tard pendant la séance.
   */
  onFinish: (outcome: SessionOutcome, deferred: number) => void
  /**
   * Leçon d'une parenthèse (voir `asideFrom`) : remet à plus tard la
   * parenthèse entière, de cette leçon à sa fin (bouton « Sauter la
   * parenthèse », à côté de « Revoir plus tard »).
   */
  onSkipAside?: () => void
  /** Leçon : efface ce qui en est appris et la rejoue depuis le début (après confirmation). */
  onReset?: () => void
}

/**
 * Icône, libellé et teinte de chaque nature de séance — mêmes intitulés que
 * `STEP_LABELS` dans `unitPath.ts`, « Leçon » en plus pour le seul nœud que
 * ce fichier-là ne nomme pas lui-même (`lesson.title` y tient déjà lieu de
 * titre). La teinte reprend des couleurs déjà en usage ailleurs plutôt que
 * d'en inventer : `teal` porte déjà le vocabulaire (voir `RuleNote`),
 * `amber` la récompense de fin d'unité (voir `ChestNode`, `PathScreen`) — la
 * séance finale en hérite tout naturellement.
 *
 * Les classes de teinte sont écrites en toutes lettres plutôt qu'assemblées
 * par gabarit (`bg-${tone}/15`) : Tailwind ne génère que les classes qu'il
 * peut lire littéralement dans le source, un nom composé à l'exécution ne
 * produirait rien.
 */
const SESSION_KIND: Record<UnitNodeKind, { label: string; Icon: typeof BookIcon; tone: string; bubble: string }> = {
  lesson: { label: 'Leçon', Icon: BookIcon, tone: 'bg-teal/15 text-teal', bubble: 'bg-teal' },
  review: { label: 'Révision', Icon: RefreshIcon, tone: 'bg-sky/15 text-sky', bubble: 'bg-sky' },
  drill: { label: 'Approfondissement', Icon: StarIcon, tone: 'bg-violet/15 text-violet', bubble: 'bg-violet' },
  workout: { label: 'Entraînement', Icon: FlagIcon, tone: 'bg-coral/15 text-coral', bubble: 'bg-coral' },
  catchup: { label: 'Rattrapage', Icon: ClockIcon, tone: 'bg-blue/15 text-blue', bubble: 'bg-blue' },
  final: { label: 'Séance finale', Icon: ChestIcon, tone: 'bg-amber/15 text-amber', bubble: 'bg-amber' },
}

/** Combien de temps le rappel du badge reste affiché avant de s'effacer seul. */
const KIND_HINT_MS = 2600

/**
 * Taille d'un lot d'exercices avant la pause (voir `SessionPause`).
 *
 * Une leçon garde tous ses exercices — ce plafond ne touche ni au contenu
 * ni au calcul de réussite, seulement au rythme d'affichage : la file
 * entière continue de tourner en mémoire, la pause ne fait qu'interrompre
 * son rendu à intervalles réguliers plutôt que d'enchaîner vingt exercices
 * d'un bloc.
 */
const BATCH_SIZE = 10

/**
 * L'icône de nature de séance (leçon, révision…) ne porte son intitulé qu'en
 * `title`, un attribut que le tactile ne révèle jamais : sur mobile, elle
 * reste muette tant que personne ne l'a expliquée une fois. Une bulle sous
 * l'icône répète donc le même intitulé au premier affichage de la séance,
 * puis s'efface d'elle-même — un rappel, pas un élément permanent de
 * l'interface (minuteur `setTimeout` et sortie en fondu).
 */
/**
 * Interrupteur d'un mode de séance, dans l'en-tête : « citations seules »
 * dans une leçon de texte, « repérage seul » dans une séance d'unité-œuvre.
 * C'est là qu'on décide, en cours de route, de ne plus faire qu'un type
 * d'exercice. Réglage global, retenu pour les séances suivantes.
 */
function ModeSwitch({
  on,
  onToggle,
  glyph,
  label,
  titleOn,
  titleOff,
}: {
  on: boolean
  onToggle: () => void
  glyph: string
  label: string
  titleOn: string
  titleOff: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      title={on ? titleOn : titleOff}
      className={`flex shrink-0 items-center gap-1.5 rounded-full border-2 px-2 py-1 text-xs font-extrabold transition-colors ${
        on ? 'border-violet bg-violet text-white' : 'border-line text-ink-faint hover:text-ink-soft'
      }`}
    >
      <span aria-hidden className="font-black">
        {glyph}
      </span>
      {label}
    </button>
  )
}

function SessionKindBadge({ kind }: { kind: UnitNodeKind }) {
  const { label, Icon, tone, bubble } = SESSION_KIND[kind]
  const [hint, setHint] = useState(true)

  useEffect(() => {
    const timeout = setTimeout(() => setHint(false), KIND_HINT_MS)
    return () => clearTimeout(timeout)
  }, [])

  return (
    <span className="relative flex shrink-0">
      <span
        role="img"
        aria-label={label}
        title={label}
        className={`flex shrink-0 items-center justify-center rounded-full p-2 ${tone}`}
      >
        <Icon size={18} />
      </span>
      <AnimatePresence>
        {hint && (
          <motion.span
            initial={{ opacity: 0, y: -4, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className={`pointer-events-none absolute top-full left-0 z-20 mt-2 rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap text-white shadow-lg ${bubble}`}
          >
            <span className={`absolute -top-1 left-3 h-2 w-2 rotate-45 ${bubble}`} />
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}

interface Attempt {
  /** Exercices déjà tentés une fois : le premier essai seul compte pour la réussite. */
  seen: Set<string>
  /** Exercices réussis au moins une fois : ce que la barre de progression mesure. */
  passed: Set<string>
  /** Réponses données, reprises comprises : ce qui rythme les pauses. */
  answers: number
  correct: number
  total: number
}

/**
 * Ne fait qu'ouvrir la session au retour haptique : le suiveur de série doit
 * être créé au-dessus du déroulé pour que les exercices y accèdent par le
 * contexte (voir `useSessionHaptics`), et `SessionRunner` ne peut pas à la
 * fois fournir un contexte et le lire.
 */
export function SessionScreen(props: SessionScreenProps) {
  const { haptics } = useHaptics()
  return (
    <SessionHapticsProvider value={haptics}>
      <SessionRunner {...props} haptics={haptics} />
    </SessionHapticsProvider>
  )
}

function SessionRunner({
  kind,
  showKind = true,
  exercises,
  materialize,
  onQuit,
  restored: resume0,
  onSnapshot,
  onFinish,
  onSkipAside,
  onReset,
  haptics,
}: SessionScreenProps & { haptics: SessionHaptics }) {
  const { course, itemsById } = useCourse()
  const gradeItem = useProgress((state) => state.gradeItem)
  const gradeTreatises = useProgress((state) => state.gradeTreatises)
  const deferItems = useProgress((state) => state.deferItems)
  const [queue, setQueue] = useState<Exercise[]>(() => {
    if (!resume0) return exercises
    const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]))
    return resume0.queue.map((id) => byId.get(id)!)
  })
  const [position, setPosition] = useState(resume0?.position ?? 0)
  const [attempt, setAttempt] = useState<Attempt>(() => ({
    seen: new Set(resume0?.seen),
    passed: new Set(resume0?.passed),
    answers: resume0?.answers ?? 0,
    correct: resume0?.correct ?? 0,
    total: resume0?.total ?? 0,
  }))
  // Nombre d'exercices déjà faits au début du lot courant : la pause suivante
  // tombe dix exercices plus loin, pas au premier multiple de dix atteint
  // dans l'absolu (sans quoi reprendre juste après une pause en déclencherait
  // aussitôt une autre au dixième exercice de la leçon, pas au vingtième).
  const [batchStart, setBatchStart] = useState(resume0?.batchStart ?? 0)
  const [paused, setPaused] = useState(false)
  // Éléments remis à plus tard pendant cette séance (bouton « Plus tard ») :
  // leurs exercices quittent la file et le décompte. Le report lui-même est
  // enregistré dans le store (voir `deferItems`) ; ce relevé local ne sert
  // qu'à la séance, et se reprend avec elle.
  const [deferredHere, setDeferredHere] = useState<ReadonlySet<string>>(() => new Set(resume0?.deferred))

  // Mode « citations seules » (voir `citationsOnly` dans le store) : proposé
  // dans toute séance, leçon ou révision, qui a des cartes-citation (leçon de
  // texte, ou citation marquée dans une leçon classique, voir `isCitation`).
  // Il agit en direct : allumé, il saute ce qui reste de cartes-explication et
  // de rappels (voir `isExplanationOnly`), et les rend si on l'éteint. La file
  // reste entière, seul le parcours l'enjambe : une carte sautée en révision
  // reste due.
  const citationsOnly = useProgress((state) => state.citationsOnly)
  const setCitationsOnly = useProgress((state) => state.setCitationsOnly)
  const hasCitations = useMemo(() => exercises.some(isCitationExercise), [exercises])
  const skipping = hasCitations && citationsOnly

  // Mode « repérage seul » (voir `locateOnly` dans le store) : proposé dès
  // qu'une séance, leçon ou révision, a des exercices d'unité-œuvre qui ne
  // font pas associer une idée à une référence (voir `isNonLocating`) ; même
  // mécanique, en direct.
  const locateOnly = useProgress((state) => state.locateOnly)
  const setLocateOnly = useProgress((state) => state.setLocateOnly)
  const hasNonLocating = useMemo(() => exercises.some(isNonLocating), [exercises])
  const locating = hasNonLocating && locateOnly

  const skips = useCallback(
    (exercise: Exercise) => (skipping && isExplanationOnly(exercise)) || (locating && isNonLocating(exercise)),
    [skipping, locating],
  )

  // Un fantôme se forme à son tour, d'après ce qui s'est passé avant lui ; le
  // résultat est retenu pour que l'exercice reste le même tant qu'il est à
  // l'écran (et quand il revient après une erreur).
  const formed = useRef(new Map<string, Exercise>())
  const queued = queue[position]
  let current: Exercise | undefined = queued
  if (queued?.kind === 'treatise-ghost') {
    let made = formed.current.get(queued.id)
    if (!made && materialize) {
      made = { ...materialize(queued), id: queued.id } as Exercise
      formed.current.set(queued.id, made)
    }
    current = made
  }
  // Instantané de la session, pour la reprendre si on la quitte (leçons
  // seulement : `onSnapshot` n'est passé que par `LessonRoute`).
  useEffect(() => {
    if (!onSnapshot || !current || attempt.answers === 0) return
    onSnapshot({
      queue: queue.map((exercise) => exercise.id),
      position,
      seen: [...attempt.seen],
      passed: [...attempt.passed],
      answers: attempt.answers,
      correct: attempt.correct,
      total: attempt.total,
      batchStart,
      deferred: [...deferredHere],
    })
  }, [onSnapshot, queue, position, attempt, batchStart, current, deferredHere])

  const skipped = current !== undefined && skips(current)

  // Une carte-citation composée attend que ses membres soient réussis (voir
  // `holdComposite`) : elle passe derrière eux avant de s'afficher.
  const members = useMemo(() => membersOfCourse(course), [course])
  const reordered = useMemo(
    () => (skipped ? null : holdComposite(queue, position, members, attempt.seen, attempt.passed)),
    [skipped, queue, position, members, attempt.seen, attempt.passed],
  )
  useEffect(() => {
    if (reordered) setQueue(reordered)
  }, [reordered])

  // Hors leçon (révision, entraînement…), les exercices se mélangent : le titre
  // de la leçon d'où vient celui-ci dit sur quoi l'on est interrogé.
  const lessonsById = useMemo(() => new Map(lessonsOf(course).map((entry) => [entry.lesson.id, entry])), [course])
  const origin = useMemo(() => {
    if (kind === 'lesson' || !current) return null
    for (const itemId of itemIdsOf(current)) {
      const located = itemsById.get(itemId)
      const entry = located && lessonsById.get(located.lessonId)
      if (entry) return { lesson: entry.lesson.title, unit: entry.unit.title }
    }
    return null
  }, [kind, current, itemsById, lessonsById])

  // La référence du texte, toujours affichée sur les exercices d'une unité de
  // texte (un rappel n'a pas d'élément : sa leçon se lit dans son identifiant).
  const reference = useMemo(() => {
    if (!current) return null
    const lessonIds =
      current.kind === 'rule' ? [current.id.split(':')[1]] : itemIdsOf(current).map((id) => itemsById.get(id)?.lessonId)
    const found = new Set(
      lessonIds.map((id) => {
        const entry = id ? lessonsById.get(id) : undefined
        return entry ? textReference(entry.unit, entry.lesson) : null
      }),
    )
    const [only] = found
    return found.size === 1 ? (only ?? null) : null
  }, [current, itemsById, lessonsById])

  // Le rappel de la leçon d'où sort l'exercice, à rouvrir en cours de route
  // (voir `RappelSheet`). Rien pour un rappel lui-même, ni pour une manche qui
  // mêle plusieurs leçons.
  const rappel = useMemo(() => {
    if (!current || current.kind === 'rule') return null
    const lessonIds = new Set(itemIdsOf(current).map((id) => itemsById.get(id)?.lessonId))
    const [lessonId] = lessonIds
    const entry = lessonIds.size === 1 && lessonId ? lessonsById.get(lessonId) : undefined
    if (!entry) return null
    const fiches = lessonFiches(entry.unit, entry.lesson.id)
    if (fiches.length === 0) return null
    const card = 'point' in current && 'sentence' in current.point ? { sentence: current.point.sentence, answer: current.point.answer } : null
    return { fiches, card }
  }, [current, itemsById, lessonsById])
  // Ouvert pour un exercice donné : passer au suivant referme la feuille.
  const [rappelFor, setRappelFor] = useState<string | null>(null)
  const closeRappel = useCallback(() => setRappelFor(null), [])
  useEffect(() => {
    if (skipped) setPosition((index) => index + 1)
  }, [skipped, position])

  // Les exercices sautés ne comptent pas, sauf ceux déjà faits avant
  // d'allumer le mode ; les exercices remis à plus tard non plus, sauf ceux
  // déjà réussis avant le report.
  const graded = useMemo(
    () =>
      exercises.filter(
        (exercise) =>
          !isPresentation(exercise) &&
          (!skips(exercise) || attempt.seen.has(exercise.id)) &&
          (attempt.passed.has(exercise.id) || !itemIdsOf(exercise).some((id) => deferredHere.has(id))),
      ).length,
    [exercises, skips, attempt.seen, attempt.passed, deferredHere],
  )
  // La progression compte les exercices réussis, non les exercices vus : un
  // exercice raté revient dans la file (voir `answer`) tant qu'il n'a pas
  // reçu une bonne réponse, comme le mode « Apprendre » de Quizlet.
  const progress = graded === 0 ? 1 : Math.min(1, attempt.passed.size / graded)

  // Coupe la session toutes les `BATCH_SIZE` réponses, reprises comprises,
  // réussies ou non. Pas de pause si la file est déjà vide : la session se
  // termine alors normalement (voir l'effet de clôture plus bas), une pause
  // n'y ajouterait qu'un écran de plus avant l'écran de fin.
  useEffect(() => {
    if (paused || !current) return
    if (attempt.answers - batchStart < BATCH_SIZE) return
    setPaused(true)
  }, [attempt.answers, batchStart, current, paused])

  const resume = useCallback(() => {
    setBatchStart(attempt.answers)
    setPaused(false)
  }, [attempt.answers])

  /** Avance dans la file, en réinsérant l'exercice raté un peu plus loin. */
  const advance = useCallback(
    (requeue: boolean) => {
      setQueue((current_) => {
        if (!requeue) return current_
        const exercise = current_[position]
        const next = current_.slice()
        // Assez loin pour ne pas répondre de mémoire, ni en recopiant une
        // carte voisine qui cite le même texte (voir `retryIndex`).
        next.splice(retryIndex(current_, position), 0, exercise)
        return next
      })
      setPosition((index) => index + 1)
    },
    [position],
  )

  /**
   * Note une réponse. La réussite affichée à la fin ne retient que le premier
   * essai de chaque exercice (c'est lui qui dit ce qui était su) ; la
   * progression, elle, avance dès qu'un exercice a été réussi, au premier
   * essai ou à une reprise.
   */
  const record = useCallback((exercise: Exercise, correct: boolean, passed = correct) => {
    setAttempt((state) => {
      const first = !state.seen.has(exercise.id)
      return {
        seen: first ? new Set(state.seen).add(exercise.id) : state.seen,
        passed: passed && !state.passed.has(exercise.id) ? new Set(state.passed).add(exercise.id) : state.passed,
        answers: state.answers + 1,
        correct: state.correct + (first && correct ? 1 : 0),
        total: state.total + (first ? 1 : 0),
      }
    })
  }, [])

  const answer = useCallback(
    (exercise: Exercise, correct: boolean, rating?: Rating) => {
      const firstTry = !attempt.seen.has(exercise.id)
      for (const itemId of itemIdsOf(exercise)) {
        gradeItem(course.id, itemId, rating ?? ratingFromAnswer(correct, firstTry))
      }
      // Un lien d'un traité n'est réussi que par une bonne réponse du premier
      // coup ; une reprise réussie ne le valide pas, une erreur le note toujours.
      if (
        (exercise.kind === 'treatise-choice' || exercise.kind === 'treatise-type') &&
        !exercise.practice &&
        (!correct || firstTry)
      ) {
        gradeTreatises(course.id, [
          {
            id: exercise.entryId,
            stage: exercise.kind === 'treatise-choice' ? 'choice' : 'type',
            link: exercise.link,
            correct,
            thesis: exercise.thesis,
            example: exercise.example,
            session: exercise.session,
          },
        ])
      }
      // Pas de son ici : il a déjà sonné dans l'exercice, à la validation
      // de la réponse (voir `useSessionSounds`). `answer` n'est appelé qu'à
      // l'appui sur « Continuer », une ou deux secondes plus tard.
      if (!isPresentation(exercise)) record(exercise, correct)
      // Tant qu'un exercice n'a pas reçu une bonne réponse, il revient un peu
      // plus loin dans la file, auto-évaluation comprise (« À revoir » sur
      // une carte révélée) : la session ne s'achève que tout réussi. Seules
      // les présentations (rappel, découverte d'un mot) ne reviennent pas :
      // il n'y a rien à y réussir. La fragilité, elle, est déjà notée : le
      // premier échec a marqué la carte pour la révision espacée.
      advance(!correct && !isPresentation(exercise))
    },
    [advance, attempt.seen, course.id, gradeItem, gradeTreatises, record],
  )

  const answerMatch = useCallback(
    (exercise: Exercise, missedItemIds: string[]) => {
      const missed = new Set(missedItemIds)
      const firstTry = !attempt.seen.has(exercise.id)
      for (const itemId of itemIdsOf(exercise)) {
        gradeItem(course.id, itemId, missed.has(itemId) ? 'again' : ratingFromAnswer(true, firstTry))
      }
      if (exercise.kind === 'treatise-match' && !exercise.practice) {
        gradeTreatises(
          course.id,
          exercise.pairs
            .filter((pair) => missed.has(pair.id) || firstTry)
            .map((pair) => ({
              id: pair.id,
              stage: 'match' as const,
              link: exercise.link,
              correct: !missed.has(pair.id),
              thesis: pair.thesis,
              example: pair.example,
              session: exercise.session,
            })),
        )
      }
      // Pas de son ici : chaque paire a déjà sonné en se résolvant (voir
      // `PairBoard`), et la dernière est la fin de la manche. En rejouer un
      // par-dessus doublerait la note d'arrivée.
      //
      // La vibration, elle, se déclenche bien ici, et une seule fois pour
      // toute la manche : la dernière paire trouvée *est* la fin de
      // l'exercice, il n'y a pas de « Continuer » qui retarderait la
      // sensation. Vibrer à chaque paire aurait fait exactement le bruit
      // que la parcimonie cherche à éviter.
      haptics.answered(exercise, missed.size === 0)
      // Toutes les paires finissent trouvées : la manche est menée à son terme
      // (la progression avance), mais une erreur en chemin la marque comme
      // échouée, au premier essai comme pour tout autre exercice.
      record(exercise, missed.size === 0, true)
      // Comme un exercice simple raté, la manche à erreurs revient un peu plus
      // loin dans la file : la session ne s'achève que tout réussi sans faute.
      advance(missed.size > 0)
    },
    [advance, attempt.seen, course.id, gradeItem, gradeTreatises, haptics, record],
  )

  /**
   * Remet à plus tard l'élément de l'exercice affiché : il n'est pas noté,
   * ses exercices restants quittent la file (rappels exceptés), et il
   * attendra le rattrapage de son unité (voir `CATCHUP_ID`). La progression
   * affichée n'en profite pas : rien n'est réussi, l'exercice sort seulement
   * du décompte.
   */
  const defer = useCallback(
    (exercise: Exercise) => {
      // Les cartes composées qui le contiennent attendent avec lui, sauf
      // celles déjà réussies.
      const own = itemIdsOf(exercise)
      const done = new Set(queue.filter((candidate) => attempt.passed.has(candidate.id)).flatMap(itemIdsOf))
      const ids = withComposites(own, members).filter((id) => own.includes(id) || !done.has(id))
      deferItems(course.id, ids)
      setDeferredHere((state) => new Set([...state, ...ids]))
      setQueue((current_) =>
        current_.filter((candidate, index) => index < position || !itemIdsOf(candidate).some((id) => ids.includes(id))),
      )
    },
    [course.id, deferItems, position, queue, attempt.passed, members],
  )
  // Un seul élément par exercice : reporter une association reporterait du
  // même coup toutes ses paires. Pas de report au rattrapage, qui est
  // précisément le moment de les reprendre.
  const deferrable =
    kind !== 'catchup' && current !== undefined && !isPresentation(current) && itemIdsOf(current).length === 1

  // La file est vide : la session est terminée. Le drapeau évite que le rendu
  // suivant ne déclenche une seconde clôture.
  const finished = useRef(false)
  useEffect(() => {
    if (current || finished.current) return
    finished.current = true
    const outcome = { correct: attempt.correct, total: attempt.total }
    haptics.finished(outcome)
    onFinish(outcome, deferredHere.size)
  }, [attempt.correct, attempt.total, current, haptics, onFinish, deferredHere])

  if (!current || skipped || reordered) return null

  if (paused) {
    return (
      <div
        className="mx-auto flex w-full max-w-md flex-col overflow-hidden md:max-w-3xl lg:max-w-[42.4rem] xl:max-w-[52.35rem] 2xl:max-w-[58.65rem]"
        style={{ height: 'var(--app-vh, 100dvh)' }}
      >
        <SessionPause
          passed={attempt.passed.size}
          attempted={attempt.seen.size}
          graded={graded}
          onContinue={resume}
          onQuit={onQuit}
        />
      </div>
    )
  }

  return (
    // Pas `h-full` : `#root` ne porte qu'un `min-height` (voir
    // `CourseProvider`), donc un pourcentage ne résout contre rien et la
    // div reprenait la hauteur de son seul contenu — sans jamais vraiment
    // remplir l'écran, ni donc avoir quoi que ce soit à couper avec
    // `overflow-hidden`. `height: var(--app-vh, 100dvh)` (voir
    // `ViewportHeightEffect`) se mesure contre le viewport directement, pas
    // contre le parent, et surtout reste juste quand le clavier virtuel
    // s'ouvre sur un navigateur où `100dvh` seul ne suit pas. Une leçon ne
    // doit jamais pouvoir défiler, le contenu est conçu pour tenir dans
    // l'écran — d'où `overflow-hidden` plutôt qu'une hauteur minimale, qui
    // laisserait grandir au lieu de couper.
    //
    // `mx-auto w-full max-w-md`, comme tous les autres écrans (voir
    // `LibraryScreen`, `ProfileScreen`…) : sans lui, une fenêtre de bureau
    // large étirait l'en-tête et les cartes sur toute sa largeur au lieu de
    // garder une colonne centrée. `md:max-w-3xl` élargit cette colonne à
    // partir d'un écran de bureau plutôt que de garder la largeur pensée
    // pour un téléphone : le clavier virtuel qui motive tout le reste de ce
    // fichier (voir `useKeyboardOpen`, plus bas) n'existe simplement pas
    // sur un ordinateur, la carte peut y respirer.
    <div
      className="mx-auto flex w-full max-w-md flex-col overflow-hidden md:max-w-3xl lg:max-w-[42.4rem] xl:max-w-[52.35rem] 2xl:max-w-[58.65rem]"
      style={{ height: 'var(--app-vh, 100dvh)' }}
    >
      <header className="flex items-center gap-3 px-4 py-3 lg:py-2">
        <button
          type="button"
          onClick={onQuit}
          aria-label="Quitter la session"
          className="rounded-full p-2 text-ink-faint transition-colors hover:text-ink"
        >
          <CloseIcon size={22} />
        </button>
        {showKind && <SessionKindBadge kind={kind} />}
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-line md:h-5">
          <motion.div
            className="h-full rounded-full bg-teal"
            animate={{ width: `${progress * 100}%` }}
            transition={{ type: 'spring', stiffness: 200, damping: 26 }}
          />
        </div>
        <span className="w-12 text-right text-sm font-extrabold text-ink-faint">
          {attempt.passed.size}/{graded}
        </span>
        {hasCitations && (
          <ModeSwitch
            on={citationsOnly}
            onToggle={() => setCitationsOnly(!citationsOnly)}
            glyph="«__»"
            label="Citations"
            titleOn="Citations seules : les cartes-explication et les rappels sont sautés"
            titleOff="Ne jouer que les cartes-citation"
          />
        )}
        {hasNonLocating && (
          <ModeSwitch
            on={locateOnly}
            onToggle={() => setLocateOnly(!locateOnly)}
            glyph="→"
            label="Repérage"
            titleOn="Repérage seul : remise en ordre et phrases à trou sautées"
            titleOff="Ne faire que localiser et associer"
          />
        )}
      </header>

      {/* `min-h-0` : sans lui, un enfant flex-1 en colonne se voit imposer une
          hauteur minimale égale à son contenu, ce qui neutralise
          `overflow-y-auto` juste en dessous — le classique piège flexbox.
          Filet de sécurité, pas le comportement voulu : un rappel de
          grammaire trop long pour l'écran doit rester lisible en entier
          plutôt que couper son bouton, même si l'intention reste que rien
          n'ait normalement besoin de défiler ici. */}
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-6 md:pb-10 lg:pb-4">
        {/* Sur ordinateur, la référence et les boutons partagent une ligne :
            chaque ligne d'en-tête est prise au texte. */}
        <div className="shrink-0 lg:flex lg:items-center lg:justify-between lg:gap-4">
        {reference && (
          <p className="mb-2 shrink-0 text-center text-xs leading-snug font-bold text-ink-soft lg:mb-1 lg:min-w-0 lg:flex-1 lg:shrink lg:text-left">
            <Rich text={reference} />
          </p>
        )}
        {(origin || rappel || deferrable || onSkipAside || onReset) && (
          <div className="mb-2 flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 lg:mb-1 lg:ml-auto lg:max-w-[60%]">
            {rappel && (
              <button
                type="button"
                // Le champ de saisie garde le focus, que la feuille lui rendra ;
                // le bouton ne le prend pas, sans quoi Entrée la rouvrirait.
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.currentTarget.blur()
                  setRappelFor(current.id)
                }}
                title="Rouvrir le rappel de la leçon, au passage d'où sort cette carte"
                className="flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold text-ink-faint transition-colors hover:bg-ink/5 hover:text-ink-soft"
              >
                <BookIcon size={14} />
                Voir le rappel
              </button>
            )}
            {origin && (
              <p
                // Sous les boutons, qui gardent ainsi leur place.
                className="order-last min-w-0 basis-full truncate text-xs font-bold text-ink-faint"
                title={`${origin.unit} · ${origin.lesson}`}
              >
                {origin.unit !== origin.lesson ? `${origin.unit} · ${origin.lesson}` : origin.lesson}
              </p>
            )}
            {deferrable && (
              <button
                type="button"
                onClick={() => defer(current)}
                title="Revoir plus tard : cette carte attendra le rattrapage, à la fin de l'unité"
                className={`ml-auto flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold text-ink-faint transition-colors hover:bg-ink/5 hover:text-ink-soft`}
              >
                <ClockIcon size={14} />
                Revoir plus tard
              </button>
            )}
            {onSkipAside && (
              <button
                type="button"
                onClick={onSkipAside}
                title="Revoir plus tard toute la parenthèse : ses leçons, de celle-ci à la dernière, attendront le rattrapage, à la fin de l'unité"
                className={`${deferrable ? '' : 'ml-auto '}flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold text-ink-faint transition-colors hover:bg-ink/5 hover:text-ink-soft`}
              >
                <span className="inline-flex rotate-180">
                  <ChevronLeftIcon size={14} />
                </span>
                Voir plus tard
              </button>
            )}
            {onReset && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("Réinitialiser l'apprentissage de cette unité ? Les cartes et l'avancement de toutes ses leçons seront effacés.")) onReset()
                }}
                title="Effacer ce qui est appris dans toute l'unité et la reprendre depuis le début"
                className={`${deferrable || onSkipAside ? '' : 'ml-auto '}flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold text-ink-faint transition-colors hover:bg-ink/5 hover:text-ink-soft`}
              >
                <RefreshIcon size={14} />
                Réinitialiser l'unité
              </button>
            )}
          </div>
        )}
        </div>
        <AnimatePresence mode="wait">
          <motion.div
            key={`${current.id}:${position}`}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.18 }}
            className="flex min-h-0 flex-1 flex-col"
          >
            {current.kind === 'intro' && (
              <VocabIntro exercise={current} onRate={(rating) => answer(current, rating !== 'again', rating)} />
            )}
            {current.kind === 'flashcard' && (
              <Flashcard
                exercise={current}
                onRate={(rating) => answer(current, rating !== 'again', rating)}
              />
            )}
            {current.kind === 'match' && (
              <MatchPairs exercise={current} onDone={({ missedIds }) => answerMatch(current, missedIds)} />
            )}
            {current.kind === 'choice' && (
              <ChoiceQuestion exercise={current} onAnswer={(correct) => answer(current, correct)} />
            )}
            {current.kind === 'rule' && (
              <RuleNote exercise={current} hideNotes={skipping} onNext={() => advance(false)} />
            )}
            {current.kind === 'treatise-match' && (
              <TreatiseMatch exercise={current} onDone={({ missedIds }) => answerMatch(current, missedIds)} />
            )}
            {current.kind === 'treatise-choice' && (
              <TreatiseChoice exercise={current} onAnswer={(correct) => answer(current, correct)} />
            )}
            {current.kind === 'treatise-type' && (
              <TreatiseType exercise={current} onAnswer={(correct, rating) => answer(current, correct, rating)} />
            )}
            {current.kind === 'work-locate' && (
              <WorkLocate exercise={current} onAnswer={(correct) => answer(current, correct)} />
            )}
            {current.kind === 'work-match' && (
              <WorkMatch exercise={current} onDone={({ missedIds }) => answerMatch(current, missedIds)} />
            )}
            {current.kind === 'work-order' && (
              <WorkOrder exercise={current} onDone={({ missedIds }) => answerMatch(current, missedIds)} />
            )}
            {current.kind === 'grammar-gap' && (
              <GrammarGap exercise={current} onAnswer={(correct, rating) => answer(current, correct, rating)} />
            )}
            {current.kind === 'grammar-choice' && (
              <GrammarSentenceChoice exercise={current} onAnswer={(correct) => answer(current, correct)} />
            )}
            {current.kind === 'passage' && (
              <PassageCard exercise={current} onAnswer={(correct, rating) => answer(current, correct, rating)} />
            )}
            {current.kind === 'table-bank' && (
              // Comme une manche d'association : tout finit replacé, une erreur en
              // chemin compte pour le tableau au premier essai (voir `answerMatch`).
              <TableBank
                exercise={current}
                onDone={(clean) => answerMatch(current, clean ? [] : [current.itemId])}
              />
            )}
            {current.kind === 'table-order' && (
              <TableOrder
                exercise={current}
                onDone={(clean) => answerMatch(current, clean ? [] : [current.itemId])}
              />
            )}
            {current.kind === 'table-cell' && (
              <TableCell exercise={current} onAnswer={(correct, rating) => answer(current, correct, rating)} />
            )}
            {current.kind === 'diagram-study' && <DiagramStudy exercise={current} onNext={() => advance(false)} />}
            {current.kind === 'diagram-locate' && (
              <DiagramLocate exercise={current} onAnswer={(correct) => answer(current, correct)} />
            )}
            {current.kind === 'diagram-name' && (
              <DiagramName exercise={current} onAnswer={(correct, rating) => answer(current, correct, rating)} />
            )}
            {current.kind === 'conjugation' && (
              <ConjugationAnswer exercise={current} onAnswer={(correct) => answer(current, correct)} />
            )}
            {current.kind === 'conjugation-choice' && (
              <ConjugationChoice exercise={current} onAnswer={(correct) => answer(current, correct)} />
            )}
            {current.kind === 'conjugation-match' && (
              <ConjugationMatch exercise={current} onDone={({ missedIds }) => answerMatch(current, missedIds)} />
            )}
            {current.kind === 'cloze' && (
              <ClozeSentence exercise={current} onAnswer={(correct) => answer(current, correct)} />
            )}
            {current.kind === 'type' && (
              <TypeAnswer exercise={current} onAnswer={(correct) => answer(current, correct)} />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {rappel && rappelFor === current.id && (
          <RappelSheet fiches={rappel.fiches} card={rappel.card} onClose={closeRappel} />
        )}
      </AnimatePresence>
    </div>
  )
}
