/**
 * Guillemets tapés au clavier : `"` (ou “ ” „) devient « » à la frappe, avec
 * leur espace, comme dans les réponses attendues. Un clavier n'offre en
 * général que les guillemets droits, qui feraient échouer une recopie pourtant
 * juste.
 */

/** Contenu d'un trou vide : des espaces insécables, qui lui donnent sa largeur sans en faire un bloc. */
export const EMPTY_GAP = '\u00a0'.repeat(14)

const OTHER_QUOTES = /["“”„]/

function opensQuote(before: string): boolean {
  // Un guillemet ouvert et pas encore refermé : celui-ci le referme.
  if (before.split('«').length > before.split('»').length) return false
  // Sinon il ouvre, sauf collé à un mot : il referme alors une citation
  // commencée hors du champ (recopie de la seule fin d'une réponse).
  return before === '' || /[\s([{'’—–-]$/.test(before)
}

/**
 * Texte du champ après une frappe ou un collage : seuls les caractères
 * insérés sont convertis, pour qu'effacer reste possible. `caret` : place du
 * curseur après l'insertion.
 */
export function frenchQuotes(previous: string, next: string): { value: string; caret: number } {
  const shortest = Math.min(previous.length, next.length)
  let start = 0
  while (start < shortest && previous[start] === next[start]) start++
  let end = 0
  while (end < shortest - start && previous[previous.length - 1 - end] === next[next.length - 1 - end]) end++

  let head = next.slice(0, start)
  let tail = next.slice(next.length - end)
  for (const char of next.slice(start, next.length - end)) {
    if (OTHER_QUOTES.test(char)) {
      head = opensQuote(head) ? `${head}« ` : `${head.replace(/\s+$/, '')} »`
    } else if (!(/\s/.test(char) && /«\s$/.test(head))) {
      // L'espace tapée après « est déjà là.
      head += char
    }
  }
  // Une espace attendait déjà après le guillemet ouvrant.
  if (/«\s$/.test(head)) tail = tail.replace(/^\s/, '')
  return { value: head + tail, caret: head.length }
}

/** À brancher sur `onChange` : corrige le champ sur place, curseur compris, et rend son texte. */
export function withFrenchQuotes(field: HTMLInputElement | HTMLTextAreaElement, previous: string): string {
  const { value, caret } = frenchQuotes(previous, field.value)
  if (value !== field.value) {
    field.value = value
    field.setSelectionRange(caret, caret)
  }
  return value
}

/**
 * Forme comparable d'un texte recopié : une seule sorte de guillemets et
 * d'apostrophes, une seule façon de les espacer.
 */
export function unifyQuotes(text: string): string {
  return frenchQuotes('', text)
    .value.replace(/[‘’]/g, "'")
    .replace(/\s/g, ' ')
    .replace(/« */g, '« ')
    .replace(/ *»/g, ' »')
}

/** Les espaces déjà écrites à l'intérieur des guillemets, rendues insécables : la longueur ne change pas. */
export function glueQuotes(text: string): string {
  return text.replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»')
}

/**
 * Texte à afficher : une espace insécable à l'intérieur de chaque guillemet,
 * ajoutée au besoin, pour qu'aucun ne reste seul au bord d'une ligne.
 */
export function keepQuotes(text: string): string {
  return text.replace(/«(?: +|(?![\s]))/g, '«\u00a0').replace(/(?: +|(?<![\s]))»/g, '\u00a0»')
}
