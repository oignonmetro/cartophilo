import type { Track, Unit } from '@/content/schema'
import type { LessonProgressMap } from '@/engine/progress'

export interface RecentUnit {
  unit: Unit
  track: Track
  /** Dernière leçon terminée de l'unité, en millisecondes. */
  at: number
}

/**
 * Les unités auxquelles on a touché en dernier, la plus récente d'abord.
 *
 * La date d'une unité est celle de sa dernière leçon terminée (`lastAt`) : les
 * étapes de parcours ne portent pas de date, et une leçon sautée (`lastAt` à
 * zéro) n'est pas du travail fait. Une unité terminée n'est plus « en cours » :
 * c'est à l'appelant de la retirer (`isFinished`), faute de connaître ici le
 * parcours complet de l'unité.
 */
export function recentUnits(
  tracks: readonly Track[],
  lessons: LessonProgressMap,
  isFinished: (unit: Unit) => boolean = () => false,
  limit = 8,
): RecentUnit[] {
  const found: RecentUnit[] = []
  for (const track of tracks) {
    for (const unit of track.units) {
      let at = 0
      for (const lesson of unit.lessons) at = Math.max(at, lessons[lesson.id]?.lastAt ?? 0)
      if (at > 0 && !isFinished(unit)) found.push({ unit, track, at })
    }
  }
  return found.sort((a, b) => b.at - a.at).slice(0, limit)
}

const DAY = 24 * 60 * 60 * 1000

/** « aujourd'hui », « hier », « il y a 3 jours »… ; au-delà de deux mois, le mois entier. */
export function sinceLabel(at: number, now: number): string {
  const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0)
  const days = Math.round((startOfDay(now) - startOfDay(at)) / DAY)
  if (days <= 0) return "aujourd'hui"
  if (days === 1) return 'hier'
  if (days < 14) return `il y a ${days} jours`
  if (days < 60) return `il y a ${Math.round(days / 7)} semaines`
  return `il y a ${Math.round(days / 30)} mois`
}
