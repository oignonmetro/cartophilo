import { Rich } from '@/components/session/RuleNote'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCourse } from '@/content/CourseProvider'
import { courseLabel } from '@/content/course'
import { availableCourses, resolveCourse } from '@/content/loader'
import type { Course, LibraryCourse, Unit } from '@/content/schema'
import { buildUnitPath, currentDestination, deferredOfUnit } from '@/engine/unitPath'
import { recentUnits, sinceLabel, type RecentUnit } from '@/lib/recentUnits'
import { EMPTY_DEFERRED, EMPTY_LESSON_PROGRESS, EMPTY_STEPS, useProgress } from '@/store/progressStore'
import { WithSidebar } from '@/components/Sidebar'
import { TRACK_TONES } from '@/components/trackTones'
import { UnitIcon } from '@/components/icons'

/** Combien d'unités l'historique garde, tous cours confondus. */
const LIMIT = 12

interface Entry extends RecentUnit {
  course: LibraryCourse
  done: number
  total: number
}

/**
 * Accueil : l'historique des dernières unités en cours d'apprentissage, tous
 * cours confondus. Il ne relève d'aucun cours ni d'aucune piste, il les
 * surplombe : chaque entrée dit de quel cours et de quelle piste elle vient,
 * et s'ouvre là où l'on s'était arrêté, en changeant de cours au besoin.
 */
export function RecentScreen() {
  const navigate = useNavigate()
  const { manifest, switchCourse } = useCourse()
  const lessons = useProgress((state) => state.lessons)
  const steps = useProgress((state) => state.steps)
  const deferred = useProgress((state) => state.deferred)
  const [courses, setCourses] = useState<Record<string, Course>>({})
  const [opening, setOpening] = useState<string | null>(null)

  // Seuls les cours où l'on a déjà travaillé se chargent : les autres n'ont
  // rien à dire ici.
  const worked = useMemo(
    () =>
      availableCourses(manifest)
        .map((entry) => entry.id)
        .filter((id) => Object.values(lessons[id] ?? EMPTY_LESSON_PROGRESS).some((progress) => progress.lastAt > 0)),
    [manifest, lessons],
  )
  useEffect(() => {
    let live = true
    for (const id of worked) {
      if (courses[id]) continue
      resolveCourse(id)
        .then((loaded) => live && setCourses((current) => ({ ...current, [id]: loaded })))
        .catch(() => undefined)
    }
    return () => {
      live = false
    }
  }, [worked, courses])
  const loading = worked.some((id) => !courses[id])

  const entries = useMemo(() => {
    const all: Entry[] = []
    for (const id of worked) {
      const course = courses[id]
      if (!course || course.layout !== 'library') continue
      const pathOf = (unit: Unit) =>
        buildUnitPath(
          unit,
          lessons[id] ?? EMPTY_LESSON_PROGRESS,
          steps[id] ?? EMPTY_STEPS,
          deferredOfUnit(unit, deferred[id] ?? EMPTY_DEFERRED).length,
        )
      const finished = (unit: Unit) => {
        const path = pathOf(unit)
        return path.length > 0 && path.every((node) => node.status === 'done')
      }
      for (const recent of recentUnits(course.tracks, lessons[id] ?? EMPTY_LESSON_PROGRESS, finished, LIMIT)) {
        const path = pathOf(recent.unit)
        all.push({
          ...recent,
          course,
          done: path.filter((node) => node.status === 'done').length,
          total: path.length,
        })
      }
    }
    return all.sort((a, b) => b.at - a.at).slice(0, LIMIT)
  }, [worked, courses, lessons, steps, deferred])

  async function open(entry: Entry) {
    if (opening) return
    setOpening(entry.unit.id)
    try {
      await switchCourse(entry.course.id)
    } catch {
      setOpening(null)
      return
    }
    const path = buildUnitPath(
      entry.unit,
      lessons[entry.course.id] ?? EMPTY_LESSON_PROGRESS,
      steps[entry.course.id] ?? EMPTY_STEPS,
      deferredOfUnit(entry.unit, deferred[entry.course.id] ?? EMPTY_DEFERRED).length,
    )
    const destination = currentDestination(entry.unit.id, path)
    if (!destination) {
      setOpening(null)
      return
    }
    navigate(
      'lessonId' in destination
        ? `/lecon/${destination.lessonId}`
        : `/etape/${destination.unitId}/${destination.stepId}`,
    )
  }

  const now = Date.now()
  return (
    <WithSidebar>
      <div className="mx-auto flex h-full w-full max-w-md min-w-0 flex-col overflow-hidden md:max-w-3xl lg:max-w-none lg:flex-1">
        <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-4 pb-16 [&>*]:shrink-0 md:px-2 lg:gap-4 lg:px-8 lg:pt-6 lg:pb-28">
          <h1 className="px-1 text-lg font-extrabold text-ink lg:text-2xl">Accueil</h1>
          <p className="px-1 text-sm text-ink-soft">
            {entries.length > 0
              ? 'Vos dernières unités en cours, de la plus récente à la plus ancienne.'
              : loading
                ? 'Chargement…'
                : 'Rien en cours pour le moment : les unités que vous commencerez apparaîtront ici.'}
          </p>
          <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] lg:gap-4">
            {entries.map((entry) => {
              const tone = TRACK_TONES[entry.track.color] ?? TRACK_TONES.teal
              const ratio = entry.total > 0 ? entry.done / entry.total : 0
              return (
                <button
                  key={`${entry.course.id}/${entry.unit.id}`}
                  type="button"
                  onClick={() => open(entry)}
                  disabled={opening !== null}
                  className={`flex flex-col gap-2 rounded-2xl border-2 ${tone.border} ${tone.soft} px-4 py-3 text-left transition-opacity disabled:opacity-60`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-ink-faint">
                    <span className={tone.text}>
                      <UnitIcon name={entry.track.icon} size={14} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {courseLabel(entry.course)} · {entry.track.title}
                    </span>
                    <span className="shrink-0">{sinceLabel(entry.at, now)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className={`flex w-6 justify-center ${tone.text}`}>
                      <UnitIcon name={entry.unit.icon} size={22} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-extrabold text-ink">{entry.unit.title}</span>
                      {entry.unit.subtitle && (
                        <span className="block truncate text-xs text-ink-soft">
                          <Rich text={entry.unit.subtitle} />
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                      <span
                        className={`block h-full rounded-full ${tone.bg}`}
                        style={{ width: `${Math.round(ratio * 100)}%` }}
                      />
                    </span>
                    <span className="text-xs font-extrabold text-ink-faint">
                      {entry.done}/{entry.total}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </main>
      </div>
    </WithSidebar>
  )
}
