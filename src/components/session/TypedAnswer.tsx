import { diffAnswer } from '@/engine/answerDiff'
import { glueQuotes } from '@/lib/frenchQuotes'

/**
 * Une réponse fausse telle qu'elle a été tapée, restée dans son trou : ses
 * mots faux ou en trop y sont barrés (voir `diffAnswer`). La bonne réponse se
 * lit en dessous, dans la correction (`CorrectionGap`).
 */
export function TypedAnswer({ typed, expected }: { typed: string; expected: string }) {
  return diffAnswer(glueQuotes(typed), expected).typed.map((segment) =>
    segment.wrong ? (
      <mark key={segment.at} className="rounded bg-error/20 px-0.5 text-error line-through">
        {segment.text}
      </mark>
    ) : (
      segment.text
    ),
  )
}
