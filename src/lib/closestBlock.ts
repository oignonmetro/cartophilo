/**
 * Le passage d'un rappel d'où sort une carte : parmi les blocs de texte affichés
 * (paragraphes, règles, lignes de tableau), celui qui partage le plus de mots
 * rares avec la carte, réponse comprise (voir `RappelSheet`, qui l'amène à
 * l'écran). Une simple ressemblance de vocabulaire : `null` quand elle est trop
 * faible pour désigner un endroit sans se tromper.
 */
export function closestBlock(blocks: readonly string[], sentence: string, answer: string): number | null {
  const words = blocks.map((block) => new Set(wordsOf(block)))
  const asked = new Set(wordsOf(sentence))
  const answered = new Set(wordsOf(answer))
  const expected = ` ${wordsOf(answer).join(' ')} `

  // Un mot présent partout ne désigne aucun bloc : son poids tombe avec le
  // nombre de blocs qui le portent.
  const weight = (word: string) => Math.log(1 + blocks.length / words.filter((set) => set.has(word)).length)

  let best: number | null = null
  let bestScore = 0
  words.forEach((set, index) => {
    let shared = 0
    let score = 0
    for (const word of new Set([...asked, ...answered])) {
      if (!set.has(word)) continue
      shared++
      // La réponse est ce que la carte fait retenir : elle compte double.
      score += weight(word) * (answered.has(word) ? 2 : 1)
    }
    if (shared < 2) return
    // La réponse écrite telle quelle dans le bloc.
    if (expected.trim() && ` ${wordsOf(blocks[index]!).join(' ')} `.includes(expected)) score *= 1.5
    // Un long bloc partage plus de mots par le seul effet de sa longueur.
    score /= Math.log(8 + set.size)
    if (score > bestScore) {
      best = index
      bestScore = score
    }
  })
  return best
}

/** Mots d'au moins quatre lettres, sans accents ni casse. */
function wordsOf(text: string): string[] {
  return (
    text
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .match(/[\p{L}\p{N}]{4,}/gu) ?? []
  )
}
