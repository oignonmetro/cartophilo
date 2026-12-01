import { describe, expect, it } from 'vitest'
import type { Track, Unit } from '@/content/schema'
import { recentUnits, sinceLabel } from './recentUnits'

const unit = (id: string, lessonIds: string[]) =>
  ({ id, title: id, lessons: lessonIds.map((lessonId) => ({ id: lessonId })) }) as unknown as Unit
const track = (id: string, units: Unit[]) => ({ id, title: id, units }) as unknown as Track
const progress = (lastAt: number) => ({ level: 1, completions: 1, lastAt, bestAccuracy: 1 })

describe('recentUnits', () => {
  const tracks = [
    track('a', [unit('u1', ['l1', 'l2']), unit('u2', ['l3'])]),
    track('b', [unit('u3', ['l4']), unit('u4', ['l5'])]),
  ]

  it('classe par dernière leçon terminée, la plus récente d\'abord', () => {
    const lessons = { l1: progress(100), l2: progress(300), l3: progress(200), l4: progress(250) }
    expect(recentUnits(tracks, lessons).map((entry) => entry.unit.id)).toEqual(['u1', 'u3', 'u2'])
  })

  it('ignore les leçons sautées et les unités jamais touchées', () => {
    const lessons = { l3: progress(0) }
    expect(recentUnits(tracks, lessons)).toEqual([])
  })

  it('retire les unités terminées et respecte la limite', () => {
    const lessons = { l1: progress(1), l3: progress(2), l4: progress(3) }
    expect(recentUnits(tracks, lessons, (candidate) => candidate.id === 'u3').map((entry) => entry.unit.id)).toEqual(['u2', 'u1'])
    expect(recentUnits(tracks, lessons, () => false, 1)).toHaveLength(1)
  })
})

describe('sinceLabel', () => {
  const now = new Date(2026, 11, 1, 15).getTime()
  it('nomme le jour, puis compte', () => {
    expect(sinceLabel(new Date(2026, 11, 1, 8).getTime(), now)).toBe("aujourd'hui")
    expect(sinceLabel(new Date(2026, 10, 30, 23).getTime(), now)).toBe('hier')
    expect(sinceLabel(new Date(2026, 10, 28).getTime(), now)).toBe('il y a 3 jours')
    expect(sinceLabel(new Date(2026, 10, 10).getTime(), now)).toBe('il y a 3 semaines')
  })
})
