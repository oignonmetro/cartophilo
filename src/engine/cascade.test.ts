import { describe, expect, it } from 'vitest'
import type { GrammarPoint } from '@/content/schema'
import { compositeMembers, holdComposite, withComposites } from './cascade'
import type { Exercise } from './exercises'

const TEXT = 'Le feu reste du feu, et la chaleur naît du feu.'
const card = (id: string, answer: string, sentence = `« ${TEXT.replace(answer, '___')} »`) =>
  ({ id, fragment: '1/1', sentence, answer, alt: [], options: [] }) as unknown as GrammarPoint

const exercise = (point: GrammarPoint): Exercise => ({
  kind: 'passage',
  id: `passage:${point.id}`,
  point,
  passage: { label: '§1', heading: 'Le feu' },
})

describe('citations en cascade', () => {
  const points = [
    card('word', 'chaleur'),
    card('part', 'la chaleur naît'),
    card('first', 'feu'),
    card('whole', TEXT, '« ___ »'),
  ]

  it('lit les membres à leur place dans la citation', () => {
    const members = compositeMembers(points)
    expect(members.get('part')).toEqual(['word'])
    expect(members.get('whole')).toEqual(['word', 'part', 'first'])
    expect(members.has('word')).toBe(false)
  })

  it("ne lie pas le même mot pris ailleurs, ni deux fragments", () => {
    const elsewhere = card('last', 'du feu.', '« Le feu reste du feu, et la chaleur naît ___ »')
    expect(compositeMembers([card('first', 'feu'), elsewhere]).size).toBe(0)
    expect(compositeMembers([card('word', 'chaleur'), { ...points[1]!, fragment: '2/2' }]).size).toBe(0)
  })

  it('fait passer la carte composée derrière un membre manqué', () => {
    const members = compositeMembers(points)
    const word = exercise(points[0]!)
    const part = exercise(points[1]!)
    const other = exercise(points[2]!)
    const queue = [word, part, other, word]
    const next = holdComposite(queue, 1, members, new Set([word.id]), new Set())
    expect(next?.map((e) => e.id)).toEqual([word.id, other.id, word.id, part.id])
    expect(holdComposite(next!, 3, members, new Set([word.id]), new Set([word.id]))).toBeNull()
  })

  it('laisse jouer la carte composée dont les membres sont réussis', () => {
    const queue = [exercise(points[0]!), exercise(points[1]!)]
    const done = new Set([queue[0]!.id])
    expect(holdComposite(queue, 1, compositeMembers(points), done, done)).toBeNull()
  })

  it('reporte les cartes composées avec leur membre', () => {
    expect(withComposites(['word'], compositeMembers(points))).toEqual(['word', 'part', 'whole'])
  })
})
