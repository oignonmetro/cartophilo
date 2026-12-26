/**
 * Comparer ce qu'on tape à l'écrit de repérage (voir `TreatiseTypeExercise`) :
 * la numérotation d'un traité (« 53 [I, 1] ») ou son titre.
 */

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 }

/** Rang chronologique, Ennéade (1 à 6) et place dans l'Ennéade, lus dans « 53 [I, 1] » (ou « 53 I 1 », « I, 1 (53) »…). */
export function parseNumbering(text: string): { chrono: number; ennead: number; place: number } | null {
  const tokens = text.toLowerCase().match(/\d+|[ivx]+/g) ?? []
  const roman = tokens.findIndex((token) => /^[ivx]+$/.test(token))
  if (roman < 0 || ROMAN[tokens[roman]!] === undefined) return null
  const digits = tokens.map((token, index) => ({ token, index })).filter(({ token }) => /^\d+$/.test(token))
  if (digits.length !== 2) return null
  // La place est le nombre qui suit le chiffre romain ; l'autre est le rang chronologique.
  const place = digits.find(({ index }) => index > roman)
  if (!place) return null
  const chrono = digits.find((digit) => digit !== place)!
  return { chrono: Number(chrono.token), ennead: ROMAN[tokens[roman]!]!, place: Number(place.token) }
}

/**
 * Le passage d'un texte (« Traité 53, chap. 7-8 ») : les mêmes nombres, dans le
 * même ordre. « 53, 7-8 », « traité 53 chapitres 7 à 8 » valent la réponse.
 */
export function isPassageCorrect(expected: string, typed: string): boolean {
  if (!/^Traité \d/.test(expected)) return isPlaceCorrect(expected, typed)
  const numbers = (text: string) => text.match(/\d+/g)?.map(Number) ?? []
  const a = numbers(expected)
  const b = numbers(typed)
  return a.length > 0 && a.length === b.length && a.every((value, index) => value === b[index])
}

const ORDINALS: Record<string, number> = {
  premier: 1, premiere: 1, deuxieme: 2, second: 2, seconde: 2, troisieme: 3, quatrieme: 4, cinquieme: 5,
  sixieme: 6, septieme: 7, huitieme: 8, neuvieme: 9, dixieme: 10,
}
const ROMAN_DIGITS: Record<string, number> = { i: 1, v: 5, x: 10 }

/** Le nombre que dit un mot : « 22 », « XIII », « Ire », « 3e », « troisième » ; `null` pour tout autre mot (« vie » en est un). */
function numberIn(word: string): number | null {
  if (word in ORDINALS) return ORDINALS[word]!
  const match = /^(\d+|[ivx]+)(?:er|ere|re|e|eme|ieme)?$/.exec(word)
  if (!match || word === 'vie') return null
  if (/^\d/.test(match[1]!)) return Number(match[1])
  const digits = [...match[1]!].map((letter) => ROMAN_DIGITS[letter]!)
  return digits.reduce((sum, digit, index) => sum + (digit < (digits[index + 1] ?? 0) ? -digit : digit), 0)
}

/** Les mots qui nomment un genre de repère, ou qui lient : ils n'ont pas à être tapés. */
const LINK_WORDS = new Set(
  'le la les l un une de du des d a au aux et en sur fin debut livre livres chapitre chapitres chap section sections partie parties cahier cahiers page pages p paragraphe paragraphes note notes manuscrit manuscrits'.split(' '),
)

/** Les nombres d'un lieu, dans l'ordre ; une année (« Manuscrits de 1844 ») n'en est pas un. */
function placeNumbers(text: string): number[] {
  return normalize(text)
    .split(' ')
    .flatMap((word) => numberIn(word) ?? [])
    .filter((value) => value < 1000)
}

/**
 * Le passage d'un texte hors de Plotin : une œuvre, puis un lieu (« Le Capital,
 * livre I, chapitre 1, section 4, §114-119 »). Il est juste quand l'œuvre est
 * reconnaissable (son premier mot, « Manifeste », ou la moitié de ses mots), que
 * les nombres sont ceux du lieu, dans l'ordre, quelle que soit leur écriture
 * (« I », « 1 », « premier »), et que les intitulés de section sont là, à un
 * petit mot ou une faute de frappe près.
 */
function isPlaceCorrect(expected: string, typed: string): boolean {
  const cut = expected.indexOf(',')
  const work = cut < 0 ? expected : expected.slice(0, cut)
  const place = cut < 0 ? '' : expected.slice(cut + 1)
  const given = normalize(typed).split(' ')
  const has = (word: string) => given.some((other) => editDistance(word, other) <= (word.length > 5 ? 1 : 0))

  const small = (word: string) => word.length < 3 || /^\d+$/.test(word) || ['les', 'des', 'aux'].includes(word)
  const workWords = normalize(work).split(' ').filter((word) => !small(word))
  if (!has(workWords[0]!) && workWords.filter(has).length * 2 < workWords.length) return false

  // Le numéro que porte le nom de l'œuvre (« Chapitre VI ») se tape ou non.
  const numbers = placeNumbers(typed).join(' ')
  const wanted = placeNumbers(place)
  if (numbers !== wanted.join(' ') && numbers !== [...placeNumbers(work), ...wanted].join(' ')) return false

  const quoted = [...place.matchAll(/«([^»]*)»/g)].map((match) => match[1]!)
  const bare = place.replace(/«[^»]*»/g, ' ')
  const content = (text: string) =>
    normalize(text)
      .split(' ')
      .filter((word) => word && !LINK_WORDS.has(word) && numberIn(word) === null)
  return (
    content(bare).every(has) &&
    quoted.every((heading) => {
      const words = content(heading)
      return words.filter(has).length * 2 > words.length
    })
  )
}

export function isNumberingCorrect(expected: string, typed: string): boolean {
  const a = parseNumbering(expected)
  const b = parseNumbering(typed)
  return a !== null && b !== null && a.chrono === b.chrono && a.ennead === b.ennead && a.place === b.place
}

/** Minuscules, sans accents ni ponctuation : « Sur l’âme » et « sur l'ame » sont le même titre. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(previous[j]! + 1, row[j - 1]! + 1, previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    previous = row
  }
  return previous[b.length]!
}

/** Les formes acceptées d'un titre : entier, sans ce qui est entre parenthèses, ou avant « , ou » (« … III, ou Sur la vue »). */
function titleForms(title: string): string[] {
  const forms = new Set([title])
  forms.add(title.replace(/\s*\([^)]*\)\s*/g, ' ').trim())
  const before = title.split(/,\s+ou\s+/)[0]
  if (before) forms.add(before)
  return [...forms]
}

/** Les numéros romains d'un titre (« I », « II »…) : s'y tromper, c'est donner un autre traité. */
function numeralsOf(normalized: string): string[] {
  return normalized.split(' ').filter((word) => word in ROMAN)
}

/**
 * Un titre est juste quand ses numéros romains sont exacts (« … I » n'est pas
 * « … II ») et que le reste, sans accents ni ponctuation, ne s'écarte que d'une
 * faute de frappe ou deux.
 */
export function isTitleCorrect(expected: string, typed: string): boolean {
  const given = normalize(typed)
  if (given.length === 0) return false
  const givenNumerals = numeralsOf(given).join(' ')
  const givenWords = given
    .split(' ')
    .filter((word) => !(word in ROMAN))
    .join(' ')
  return titleForms(expected).some((form) => {
    const target = normalize(form)
    if (numeralsOf(target).join(' ') !== givenNumerals) return false
    const words = target
      .split(' ')
      .filter((word) => !(word in ROMAN))
      .join(' ')
    return editDistance(words, givenWords) <= Math.max(2, Math.floor(words.length * 0.08))
  })
}

/**
 * Une notion du glossaire ou son terme grec : sans accents, majuscules ni
 * article (« l'Âme » vaut « ame », « zôê » vaut « zoe », « hylè » vaut « hulê ») ; une faute de frappe
 * tolérée au-delà de cinq lettres, aucune en deçà, où une lettre change le mot.
 */
export function isTermCorrect(expected: string, typed: string): boolean {
  // « y » et « u » rendent le même upsilon : « physis » vaut « phusis ».
  const bare = (text: string) =>
    normalize(text)
      .replace(/^(le|la|les|l|un|une) (?=.)/, '')
      .replace(/y/g, 'u')
  const given = bare(typed)
  const target = bare(expected)
  if (given.length === 0) return false
  return editDistance(target, given) <= (target.length > 5 ? 1 : 0)
}

/** Réponse tapée d'un exercice écrit de repérage : la numérotation ou le titre, selon ce qu'on cherche ; pour le glossaire, la notion ou son terme grec. */
export function isTreatiseAnswerCorrect(
  to: 'number' | 'title' | string,
  expected: string,
  typed: string,
  domain: 'treatises' | 'terms' | 'texts' = 'treatises',
): boolean {
  if (domain === 'terms') return isTermCorrect(expected, typed)
  if (domain === 'texts') return isPassageCorrect(expected, typed)
  return to === 'number' ? isNumberingCorrect(expected, typed) : isTitleCorrect(expected, typed)
}
