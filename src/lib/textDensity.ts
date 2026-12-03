const TEXT_SIZE_LADDER = ['text-sm', 'text-base', 'text-lg', 'text-xl', 'text-2xl', 'text-3xl'] as const

type TextSize = (typeof TEXT_SIZE_LADDER)[number]

/** Classe `md:` compagne de `sentenceTextSize` : un cran plus grand à partir d'un écran de bureau, où la carte a plus de place qu'un téléphone. */
const MD_TEXT_SIZE: Record<TextSize, string> = {
  'text-sm': 'md:text-base',
  'text-base': 'md:text-lg',
  'text-lg': 'md:text-xl',
  'text-xl': 'md:text-2xl',
  'text-2xl': 'md:text-3xl',
  'text-3xl': 'md:text-4xl',
}

export function sentenceTextSizeMd(size: TextSize): string {
  return MD_TEXT_SIZE[size]
}

/**
 * Taille de police d'une phrase à trou.
 *
 * Une longue phrase garde sa taille : la carte s'étire vers le bas, et défile
 * au besoin. Seul le clavier virtuel ouvert la fait réduire selon sa
 * longueur : il ne reste alors aucune place à gagner vers le bas, et une
 * citation philosophique peut dépasser 500 caractères.
 */
export function sentenceTextSize(base: TextSize, length: number, keyboardOpen: boolean): TextSize {
  if (!keyboardOpen) return base
  const baseIndex = TEXT_SIZE_LADDER.indexOf(base)
  const steps = length > 480 ? 3 : length > 320 ? 2 : length > 180 ? 1 : 0
  return TEXT_SIZE_LADDER[Math.max(0, baseIndex - steps)]!
}
