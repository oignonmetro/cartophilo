import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useCourse } from '@/content/CourseProvider'
import { findUnit, itemsOfUnit } from '@/content/course'
import {
  buildCatchupSession,
  buildPracticeSession,
  buildReviewSession,
  workOrder,
  type Exercise,
} from '@/engine/exercises'
import { membersOfCourse, withUnknownMembers } from '@/engine/cascade'
import { createRng, seedFrom } from '@/engine/rng'
import { withoutDeferred, type SessionOutcome } from '@/engine/progress'
import {
  buildUnitPath,
  consolidationEntries,
  deferredOfUnit,
  finalEntries,
  FINAL_LIMIT,
  nextNodeAfter,
  stepKey,
  untestedEntries,
  type ConsolidationEntry,
  type UnitStepKind,
} from '@/engine/unitPath'
import { useProgress } from '@/store/progressStore'
import { SessionScreen } from './SessionScreen'
import { SessionResult } from './SessionResult'
import { Button } from '@/components/Button'

/**
 * Sessions courtes : une étape de parcours reprend l'essentiel, la révision
 * espacée se charge du reste. Quinze cartes à l'origine, ramenées à dix
 * quand les étapes sont devenues plus rares (voir `layout`, unitPath.ts),
 * remontées à quinze le 2026-11-07 pour s'aligner sur la révision générale
 * (`REVIEW_LIMIT`, ReviewRoute.tsx).
 */
const STEP_LIMIT = 15

/**
 * Étape de parcours qui n'est pas une leçon : révision de l'unité,
 * approfondissement, ou entraînement sur les points fragiles.
 */
export function StepRoute() {
  const { unitId = '', stepId = '' } = useParams()
  return <StepSession key={`${unitId}/${stepId}`} unitId={unitId} stepId={stepId} />
}

function StepSession({ unitId, stepId }: { unitId: string; stepId: string }) {
  const navigate = useNavigate()
  const { course, itemsById } = useCourse()
  const finishStep = useProgress((state) => state.finishStep)
  const skipTo = useProgress((state) => state.skipTo)
  const releaseItems = useProgress((state) => state.releaseItems)
  const [finished, setFinished] = useState<{
    outcome: SessionOutcome
    xp: number
    deferred: number
  } | null>(null)

  const unit = useMemo(() => findUnit(course, unitId), [course, unitId])
  const node = useMemo(() => {
    if (!unit) return null
    const { lessons, steps, deferred } = useProgress.getState()
    return (
      buildUnitPath(
        unit,
        lessons[course.id] ?? {},
        steps[course.id] ?? {},
        deferredOfUnit(unit, deferred[course.id] ?? {}).length,
      ).find(
        (candidate) => candidate.id === stepId,
      ) ?? null
    )
  }, [unit, stepId, course.id])

  // Figé à l'ouverture : les réponses données pendant la session ne doivent
  // pas remanier la file en cours.
  // Les cartes remises à plus tard attendent le rattrapage : aucune autre
  // étape ne les reprend avant (voir `withoutDeferred`).
  const [catchupIds] = useState<string[]>(() =>
    unit && node?.kind === 'catchup' ? deferredOfUnit(unit, useProgress.getState().deferred[course.id] ?? {}) : [],
  )
  const [{ entries, kind: stepKind }] = useState<{ entries: ConsolidationEntry[]; kind: UnitStepKind | null }>(() => {
    if (!unit || !node || node.kind === 'lesson' || node.kind === 'catchup') return { entries: [], kind: null }
    const unitItemIds = itemsOfUnit(unit).map((item) => item.id)
    const { cards: allCards, deferred, lessons } = useProgress.getState()
    const cards = withoutDeferred(allCards[course.id] ?? {}, deferred[course.id] ?? {})
    const now = Date.now()
    // Ce qui n'a jamais été testé dans l'unité passe avant tout le reste
    // (voir `untestedEntries`).
    const untested = untestedEntries(
      unit,
      lessons[course.id] ?? {},
      allCards[course.id] ?? {},
      deferred[course.id] ?? {},
      now,
    )
    // La séance finale ne complète qu'avec les cartes qui ont rechuté
    // plusieurs fois, les plus fragiles d'abord (voir `finalEntries`).
    if (node.kind === 'final') {
      return { entries: [...untested, ...finalEntries(cards, itemsById, unitItemIds)].slice(0, FINAL_LIMIT), kind: 'final' }
    }
    const tested = consolidationEntries(cards, itemsById, {
      // Seul l'entraînement sort de l'unité : c'est là qu'on va chercher ce
      // qui a été appris ailleurs et qui redemande du travail.
      scope: node.kind === 'workout' ? 'course' : 'unit',
      unitItemIds,
      now,
      limit: STEP_LIMIT,
    })
    const own = [...untested, ...tested].slice(0, STEP_LIMIT)
    // Une révision sans rien à revoir (tout ce qui précède est une parenthèse
    // sautée) devient une séance d'entraînement : points fragiles, dans et
    // hors de l'unité.
    if (node.kind === 'review' && own.length === 0) {
      const fragile = consolidationEntries(cards, itemsById, {
        scope: 'course',
        unitItemIds,
        now,
        limit: STEP_LIMIT,
      })
      if (fragile.length > 0) return { entries: fragile, kind: 'workout' }
    }
    return { entries: own, kind: node.kind }
  })

  // Les membres non sus d'une carte-citation composée viennent avec elle
  // (voir `withUnknownMembers`).
  const [staged] = useState(() => {
    const { cards, deferred } = useProgress.getState()
    return withUnknownMembers(
      entries,
      cards[course.id] ?? {},
      deferred[course.id] ?? {},
      itemsById,
      membersOfCourse(course),
      Date.now(),
    )
  })

  const exercises = useMemo(() => {
    if (!node) return []
    // Le rattrapage rejoue les cartes reportées comme à leur découverte
    // (voir `buildCatchupSession`).
    if (node.kind === 'catchup' && unit) return buildCatchupSession(unit, catchupIds, seedFrom('catchup', unit.id))
    // L'approfondissement et la séance finale forcent la production ; les
    // deux autres suivent l'état réel de chaque carte.
    const session =
      node.kind === 'drill' || node.kind === 'final' ? buildPracticeSession(staged) : buildReviewSession(staged)
    // Une unité-œuvre se clôt en reconstituant son plan, livre par livre :
    // le fil du raisonnement de chacun.
    if (node.kind !== 'final' || !unit?.work) return session
    const work = unit.work
    const rng = createRng(seedFrom('final-plan', unit.id, entries.length))
    const closing = work.parts.flatMap((part): Exercise[] => {
      const order = workOrder(work, part.id, rng)
      return order ? [order] : []
    })
    return [...session, ...closing]
  }, [entries, staged, node, unit, catchupIds])

  if (!unit || !node || node.kind === 'lesson') return <Navigate to="/" replace />

  // Même remarque que `LessonRoute` : revenir en arrière plutôt que de
  // forcer l'accueil, pour retomber sur la page d'où l'étape a été ouverte.
  const backHome = () => navigate(-1)

  if (finished) {
    const { lessons, steps, deferred } = useProgress.getState()
    const next = nextNodeAfter(
      buildUnitPath(
        unit,
        lessons[course.id] ?? {},
        steps[course.id] ?? {},
        deferredOfUnit(unit, deferred[course.id] ?? {}).length,
      ),
      stepId,
    )
    return (
      <SessionResult
        outcome={finished.outcome}
        passed
        xp={finished.xp}
        deferred={finished.deferred}
        onContinue={backHome}
        onNext={
          next && next.status !== 'locked'
            ? () => navigate(next.lesson ? `/lecon/${next.lesson.id}` : `/etape/${unit.id}/${next.id}`, { replace: true })
            : undefined
        }
        onRetry={backHome}
      />
    )
  }

  if (exercises.length === 0) {
    // Une étape peut se retrouver sans rien à réviser (les leçons qui la
    // précèdent n'ont jamais été jouées) : rester bloqué là serait une
    // impasse, d'où l'échappatoire ci-dessous.
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 overflow-y-auto px-8 text-center [&>*]:shrink-0">
        <h1 className="text-2xl font-black">Rien à travailler</h1>
        <p className="max-w-xs text-sm text-ink-soft">
          {node.kind === 'final'
            ? "Aucune carte de cette unité n'attend d'être testée ni n'a rechuté plusieurs fois : il n'y a rien à reprendre dans ce bilan. Vous pouvez le valider."
            : "Cette étape reprend ce que vous avez déjà rencontré. Faites d'abord les leçons qui la précèdent, ou passez cette étape si elles ont été sautées."}
        </p>
        <div className="flex gap-3">
          <Button tone="neutral" onClick={backHome}>
            Retour à l'accueil
          </Button>
          <Button
            onClick={() => {
              skipTo(course.id, [], [stepKey(unit.id, stepId)])
              backHome()
            }}
          >
            {node.kind === 'final' ? 'Valider cette étape' : 'Passer cette étape'}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <SessionScreen
      kind={stepKind ?? node.kind}
      exercises={exercises}
      onQuit={backHome}
      onFinish={(outcome, deferred) => {
        // Chaque carte rattrapée a déjà levé son report à sa première bonne
        // réponse (voir `gradeItem`) ; la séance menée à son terme les lève
        // toutes, par sûreté.
        if (node.kind === 'catchup') releaseItems(course.id, catchupIds)
        setFinished({ outcome, deferred, ...finishStep(course.id, stepKey(unit.id, stepId), outcome) })
      }}
    />
  )
}
