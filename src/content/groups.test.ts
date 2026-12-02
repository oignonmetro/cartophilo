import { describe, expect, it } from 'vitest'
import { assignGroup, foldUnits, pruneFolds, renameGroup, renameSupergroup, shortGroupTitle } from './groups'

const units = [
  { id: 'a', group: 'Aristote : l’acte' },
  { id: 'b', group: 'Aristote : l’acte' },
  { id: 'c', group: 'Platon' },
  { id: 'd', group: 'Platon' },
  { id: 'e', group: 'La biologie d’Aristote' },
  { id: 'f' },
]
const supergroups = [{ title: 'Aristote', groups: ['Aristote : l’acte', 'La biologie d’Aristote'] }]

describe('replis d’une piste', () => {
  it('rassemble les groupes d’un grand groupe à la place du premier', () => {
    const entries = foldUnits(units, supergroups)
    expect(entries.map((entry) => entry.kind)).toEqual(['supergroup', 'group', 'unit'])
    expect(entries[0]).toMatchObject({ title: 'Aristote', units: [{ id: 'a' }, { id: 'b' }, { id: 'e' }] })
  })

  it('défait les replis d’une seule entrée', () => {
    const entries = pruneFolds(foldUnits(units, [{ title: 'Seul', groups: ['Platon'] }]))
    expect(entries.map((entry) => entry.kind)).toEqual(['group', 'group', 'unit', 'unit'])
  })

  it('tait l’auteur déjà dit par le grand groupe', () => {
    expect(shortGroupTitle('Aristote : l’acte', 'Aristote')).toBe('L’acte')
    expect(shortGroupTitle('La biologie d’Aristote', 'Aristote')).toBe('La biologie d’Aristote')
  })

  it('range, sort et renomme', () => {
    expect(assignGroup(supergroups, 'Platon', 'Aristote')[0]!.groups).toContain('Platon')
    expect(assignGroup([{ title: 'X', groups: ['g'] }], 'g', null)).toEqual([])
    expect(renameSupergroup(supergroups, 'Aristote', 'Stagirite')[0]!.title).toBe('Stagirite')
    expect(renameSupergroup(supergroups, 'Aristote', null)).toEqual([])
    expect(renameGroup(supergroups, 'La biologie d’Aristote', 'Biologie')[0]!.groups).toEqual(['Aristote : l’acte', 'Biologie'])
  })
})
