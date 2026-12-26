import { plainInline } from './notes'
import type { TermEntry, TextEntry, Unit } from './schema'

/**
 * Les définitions du glossaire (voir `termEntrySchema`) : écrites à part, dans
 * `content/courses/<id>/definitions.yaml`, une par entrée, sous l'identifiant
 * de son unité :
 *
 *     g-vie: l'activité d'une réalité, plus ou moins claire selon son degré
 *     g-un:
 *       def: le principe premier, sans parties ni forme, …
 *       grec: to hen          # quand le titre n'en porte pas, ou pour l'y corriger
 *
 * La notion et le terme grec se lisent dans le titre de l'entrée
 * (« Vie (`zôê`) ») : ils ne s'écrivent qu'une fois.
 */
export type DefinitionSource = string | { def: string; grec?: string; notion?: string }

/** La langue du terme lu dans les titres du glossaire d'un cours, pour les consignes du grand exercice. */
export function termLanguage(courseId: string): string {
  return courseId === 'marx' ? 'allemand' : 'grec'
}

/** « Vie (`zôê`) » → la notion « Vie » et le terme grec « zôê » ; un titre sans grec n'a que sa notion. */
export function splitTermTitle(title: string): { title: string; greek?: string } {
  const match = /^(.*?)\s*\(`([^`]+)`\)\s*$/.exec(title)
  if (!match) return { title: title.trim() }
  return { title: match[1]!.trim(), greek: match[2]!.trim() }
}

/** `[def]` cite la définition de l'entrée même ; `[def:g-un]`, celle d'une autre. */
const DEF = /\[def(?::([a-z0-9-]+))?\]/g

/** Les définitions qu'un texte cite (`null` pour `[def]`, celle de l'entrée même). */
export function definitionRefs(text: string): (string | null)[] {
  return [...text.matchAll(DEF)].map((match) => match[1] ?? null)
}

/**
 * Remplace chaque `[def]` par la définition qu'il cite. `own` est l'entrée du
 * texte (pour `[def]` seul) ; une définition introuvable est laissée telle
 * quelle, `content:check` la signale.
 */
export function expandDefinitions(text: string, own: string | undefined, definitions: ReadonlyMap<string, string>): string {
  return text.replace(DEF, (whole, id: string | undefined) => {
    const target = id ?? own
    return (target && definitions.get(target)) ?? whole
  })
}

/** Le texte de la définition, quelle que soit la forme où elle est écrite. */
export function definitionText(source: DefinitionSource): string {
  return typeof source === 'string' ? source : source.def
}

/**
 * Les notions d'un glossaire, dans l'ordre de ses entrées : celles qui ont
 * leur définition, réduite au texte (sans balisage ni renvoi). Deux
 * notions qui partagent un même terme grec (« Un » et « Unité », tous deux
 * *hen*) le perdent toutes deux : le grand exercice ne saurait laquelle est
 * la bonne.
 */
export function termsOf(units: readonly Unit[], sources: ReadonlyMap<string, DefinitionSource>): TermEntry[] {
  const terms = units.flatMap((unit) => {
    const source = sources.get(unit.id)
    if (source === undefined) return []
    const parsed = splitTermTitle(unit.title)
    const greek = (typeof source === 'object' && source.grec) || parsed.greek
    const title = (typeof source === 'object' && source.notion) || parsed.title
    return [{ id: unit.id, title, ...(greek ? { greek } : {}), definition: plainInline(definitionText(source).trim()) }]
  })
  const shared = new Set(
    terms
      .map((term) => term.greek)
      .filter((greek, index, all) => greek !== undefined && all.indexOf(greek) !== index),
  )
  return terms.map((term, order) => {
    const { greek, ...rest } = term
    return greek !== undefined && !shared.has(greek) ? { ...rest, greek, order } : { ...rest, order }
  })
}

/**
 * Le passage qu'une unité-texte porte dans son titre (Plotin) ou dans son
 * sous-titre (Marx), et le titre sans cette mention ; `null` si rien ne s'y lit.
 *
 *   - « … (traité N, chap. X) » : le passage est « Traité N, chap. X » ;
 *   - « … (1844) » : un texte daté, dont le sous-titre donne la référence. On
 *     n'en garde que le lieu : ni la glose qui suit un deux-points (« … : le
 *     travail face au capital »), ni le rang de l'unité parmi celles qui se
 *     partagent une section (« 2 / 5 »), qui n'est pas un repère du texte.
 */
export function textPassage(unit: Pick<Unit, 'title' | 'subtitle'>): { title: string; passage: string; rank?: number } | null {
  const plotin = /^(.*?)\s*\(traité (\d+), chap\. ([\d-]+)\)\s*$/.exec(unit.title)
  if (plotin) {
    const [, title, treatise, chapters] = plotin
    const rank = Number(treatise) * 1000 + Number(chapters!.split('-')[0])
    return { title: title!, passage: `Traité ${treatise}, chap. ${chapters}`, rank }
  }
  const dated = /^(.*?)\s*\(\d{4}(?:-\d{4})?\)\s*$/.exec(unit.title)
  if (!dated || !unit.subtitle) return null
  const passage = plainInline(unit.subtitle)
    .replace(/\s+:\s.*$/, '')
    .replace(/,\s*\d+\s*\/\s*\d+\s*$/, '')
    // Un guillemet ne reste pas seul en bout de ligne.
    .replace(/«\s+/g, '«\u00a0')
    .replace(/\s+»/g, '\u00a0»')
    .trim()
  return passage ? { title: dated[1]!, passage } : null
}

/**
 * Les unités-textes d'une piste dont le passage se lit (voir `textPassage`),
 * dans l'ordre chronologique : traité puis chapitre chez Plotin ; sinon
 * l'ordre reçu, celui de la piste, déjà rangée par date. Tout se déduit des
 * unités : une unité ajoutée entre d'elle-même dans l'exercice.
 */
export function textsOf(units: readonly Unit[]): TextEntry[] {
  const found = units.flatMap((unit) => {
    const read = textPassage(unit)
    return read ? [{ id: unit.id, ...read }] : []
  })
  return found
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    .map(({ rank: _rank, ...entry }, order) => ({ ...entry, order }))
}

/** La consigne qui demande le passage d'un texte, et l'invite du champ où le taper, dans les mots du cours. */
export function passagePrompt(courseId: string): { question: string; placeholder: string } {
  return courseId === 'plotin'
    ? { question: 'Dans quel traité, quel chapitre, se trouve ce texte ?', placeholder: 'Traité, chapitre…' }
    : { question: 'Dans quelle œuvre, à quel endroit, se trouve ce texte ?', placeholder: 'Œuvre, partie, section…' }
}
