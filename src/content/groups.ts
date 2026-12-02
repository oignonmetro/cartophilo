import type { Supergroup } from './schema.ts'

/**
 * Les replis d'une piste : les unités consécutives de même `group`, puis les
 * groupes qu'un grand groupe de la piste réunit (voir `supergroupSchema`).
 * Partagé par la bibliothèque et l'arborescence de l'éditeur.
 */

export interface UnitEntry<U> {
  kind: 'unit'
  unit: U
}
export interface GroupEntry<U> {
  kind: 'group'
  group: string
  units: U[]
}
export interface SupergroupEntry<U> {
  kind: 'supergroup'
  title: string
  entries: (UnitEntry<U> | GroupEntry<U>)[]
  units: U[]
}
export type TrackEntry<U> = UnitEntry<U> | GroupEntry<U> | SupergroupEntry<U>

type Grouped = { group?: string | null }

/**
 * Seules les unités *consécutives* de même `group` se replient ensemble ; les
 * groupes d'un grand groupe, eux, se rassemblent à la place du premier, qu'ils
 * se suivent ou non, et dans l'ordre de la piste.
 */
export function foldUnits<U extends Grouped>(units: readonly U[], supergroups: readonly Supergroup[] = []): TrackEntry<U>[] {
  const runs: (UnitEntry<U> | GroupEntry<U>)[] = []
  for (const unit of units) {
    const last = runs[runs.length - 1]
    if (unit.group && last?.kind === 'group' && last.group === unit.group) last.units.push(unit)
    else if (unit.group) runs.push({ kind: 'group', group: unit.group, units: [unit] })
    else runs.push({ kind: 'unit', unit })
  }

  const result: TrackEntry<U>[] = []
  const placed = new Map<string, SupergroupEntry<U>>()
  for (const run of runs) {
    const title = run.kind === 'group' ? supergroupOf(supergroups, run.group) : null
    if (run.kind !== 'group' || title === null) {
      result.push(run)
      continue
    }
    let parent = placed.get(title)
    if (!parent) {
      parent = { kind: 'supergroup', title, entries: [], units: [] }
      placed.set(title, parent)
      result.push(parent)
    }
    const same = parent.entries.find((entry): entry is GroupEntry<U> => entry.kind === 'group' && entry.group === run.group)
    if (same) same.units.push(...run.units)
    else parent.entries.push({ ...run, units: [...run.units] })
    parent.units.push(...run.units)
  }
  return result
}

/**
 * Retire les replis qui n'ont rien à distinguer : un groupe d'une seule unité
 * redevient cette unité, un grand groupe d'une seule entrée, cette entrée.
 */
export function pruneFolds<U>(entries: readonly TrackEntry<U>[]): TrackEntry<U>[] {
  const single = (entry: UnitEntry<U> | GroupEntry<U>): UnitEntry<U> | GroupEntry<U> =>
    entry.kind === 'group' && entry.units.length === 1 ? { kind: 'unit', unit: entry.units[0]! } : entry
  return entries.map((entry) => {
    if (entry.kind !== 'supergroup') return single(entry)
    if (entry.entries.length === 1) return single(entry.entries[0]!)
    return { ...entry, entries: entry.entries.map(single) }
  })
}

/** Le grand groupe qui réunit ce groupe, s'il y en a un. */
export function supergroupOf(supergroups: readonly Supergroup[], group: string): string | null {
  return supergroups.find((each) => each.groups.includes(group))?.title ?? null
}

/**
 * Sous un grand groupe « Aristote », « Aristote : la puissance et l'acte » se
 * lit « La puissance et l'acte » : l'auteur est déjà dit.
 */
export function shortGroupTitle(group: string, supergroup: string): string {
  const prefix = `${supergroup} : `
  if (!group.startsWith(prefix)) return group
  const rest = group.slice(prefix.length)
  return rest.charAt(0).toUpperCase() + rest.slice(1)
}

/** Range un groupe dans le grand groupe `title`, ou l'en sort (`null`) ; un grand groupe vidé disparaît. */
export function assignGroup(supergroups: readonly Supergroup[], group: string, title: string | null): Supergroup[] {
  if (title === supergroupOf(supergroups, group)) return [...supergroups]
  const next = supergroups.map((each) => ({ ...each, groups: each.groups.filter((name) => name !== group) }))
  if (title !== null) {
    const target = next.find((each) => each.title === title)
    if (target) target.groups.push(group)
    else next.push({ title, groups: [group] })
  }
  return next.filter((each) => each.groups.length > 0)
}

/** Renomme un grand groupe (le fond dans celui qui porte déjà ce nom), ou le défait (`null`). */
export function renameSupergroup(supergroups: readonly Supergroup[], from: string, to: string | null): Supergroup[] {
  const moved = supergroups.find((each) => each.title === from)?.groups ?? []
  return moved.reduce((list, group) => assignGroup(list, group, to), [...supergroups])
}

/** Suit le renommage d'un groupe (`to`), ou sa disparition (`null`). */
export function renameGroup(supergroups: readonly Supergroup[], from: string, to: string | null): Supergroup[] {
  const title = supergroupOf(supergroups, from)
  if (title === null) return [...supergroups]
  const without = assignGroup(supergroups, from, null)
  return to === null ? without : assignGroup(without, to, title)
}
