import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { motion } from 'framer-motion'
import { diffAnswer } from '@/engine/answerDiff'
import { learningLanguage } from '@/lib/speech'
import { useProgress } from '@/store/progressStore'
import { divergenceAt } from './ExpectedAnswer'

/** Au-delà de ce nombre de caractères, la réponse à recopier passe en bloc. */
const LONG_ANSWER = 32

/** Au-delà, la recopie peut se passer : une phrase entière s'apprend d'abord par ses morceaux. */
const SKIPPABLE_ANSWER = 60

/**
 * Réponse attendue, mise en valeur, avec en dessous une invite à la
 * réécrire — recopier grave mieux que lire, mais ce n'est plus un test : la
 * réponse reste affichée pendant qu'on la retape.
 *
 * Par défaut, le mot se réécrit en entier, quel que soit l'endroit où
 * l'erreur s'est produite : réécrire tout ancre mieux l'orthographe correcte
 * qu'une correction partielle, et évite d'avoir à repérer soi-même où ça a
 * dérapé. Le réglage « Auto-correction ciblée » (profil) restaure l'ancien
 * comportement, plus fin : seule la partie qui diverge de ce qui a été tapé
 * reste à corriger, le reste s'affichant déjà en place — c'est le même
 * découpage préfixe/reste qu'`ExpectedAnswer` (`divergenceAt`), simplement
 * réduit à un préfixe vide quand le réglage est éteint.
 *
 * Une première version cachait la partie manquante et la faisait deviner :
 * sur un mot que l'apprenant ne connaît simplement pas du tout (`typed` sans
 * aucun rapport avec `expected`), le trou couvrait le mot entier et devenait
 * un pur devinage à l'aveugle, sans la moindre information pour s'en sortir
 * — exactement ce qu'un exercice de correction ne doit jamais être : on ne
 * peut pas corriger ce qu'on n'a jamais su. La réponse s'affiche donc
 * toujours, et recopier n'est qu'un renfort — sans échappatoire, puisqu'il
 * n'y a plus rien à deviner. Seule exception, les longues phrases
 * (`SKIPPABLE_ANSWER`) : tant que leurs composés ne sont pas appris par les
 * cartes qui les précèdent, « Passer la réécriture », ou Entrée sur le champ
 * encore vide, passe directement à l'exercice suivant ; la réponse reste
 * comptée fausse.
 */
export function CorrectionGap({
  typed,
  expected,
  compare = false,
  onResolved,
  onSkip,
}: {
  typed: string
  expected: string
  /**
   * Compare mot à mot (cartes à trou, citations surtout) : la réponse tapée
   * se réaffiche, ses mots faux barrés, et ceux qu'il fallait écrire sont
   * surlignés dans la réponse attendue (voir `diffAnswer`).
   */
  compare?: boolean
  onResolved: () => void
  /** Passe à l'exercice suivant sans recopier (longues réponses seulement). */
  onSkip: () => void
}) {
  const targeted = useProgress((state) => state.targetedCorrection)
  const at = targeted ? divergenceAt(typed, expected) : 0
  const prefix = expected.slice(0, at)
  const hole = expected.slice(at)
  const [value, setValue] = useState('')
  const [resolved, setResolved] = useState(false)
  const [shake, setShake] = useState(false)
  const input = useRef<HTMLInputElement & HTMLTextAreaElement>(null)

  useEffect(() => {
    input.current?.focus()
  }, [])

  useEffect(() => {
    if (resolved || value.length < hole.length) return
    if (value.trim().toLowerCase() === hole.toLowerCase()) {
      setResolved(true)
      onResolved()
      return
    }
    // Une coquille en recopiant, pas une mauvaise réponse : la cible reste
    // affichée juste au-dessus, on rejoue simplement l'essai.
    setShake(true)
    const timeout = window.setTimeout(() => {
      setValue('')
      setShake(false)
      input.current?.focus()
    }, 350)
    return () => window.clearTimeout(timeout)
    // Ne dépend que de la frappe : `hole`/`resolved` sont lus à jour dans le
    // corps de l'effet, les y ajouter ne changerait que le moment où l'effet
    // se relance, jamais ce qu'il compare.
  }, [value])

  const width = Math.max(hole.length, 1)
  // Une réponse longue (une phrase citée entière) ne tient ni en grands
  // caractères ni dans un champ d'une ligne : elle se lit et se recopie dans un
  // bloc qui passe à la ligne et s'allonge vers le bas.
  const long = hole.length > LONG_ANSWER
  const skippable = hole.length > SKIPPABLE_ANSWER
  const field = {
    ref: input,
    value,
    animate: shake ? { x: [0, -6, 6, -4, 4, 0] } : {},
    transition: { duration: 0.35 },
    autoCapitalize: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    lang: learningLanguage(),
    'aria-label': 'Recopier la partie manquante',
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return
      // La réponse tient en un paragraphe : Entrée n'y ajoute rien.
      event.preventDefault()
      if (!skippable || value || event.repeat) return
      // La même frappe ne doit pas atteindre les raccourcis de l'exercice suivant.
      event.stopPropagation()
      onSkip()
    },
  }
  const type = (next: string) => setValue(next.slice(0, hole.length))

  // Rien à comparer quand rien n'a été tapé (« Je ne sais pas »).
  const diff = compare && typed.trim() ? diffAnswer(typed, expected) : null

  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-2 text-center">
      {diff && (
        <p className="max-w-full text-base leading-relaxed font-bold break-words whitespace-pre-wrap text-ink-soft">
          <span className="block text-xs font-black tracking-wide text-ink-faint uppercase">Votre réponse</span>
          {diff.typed.map((segment) =>
            segment.wrong ? (
              <mark key={segment.at} className="rounded bg-error/20 px-0.5 font-black text-error line-through">
                {segment.text}
              </mark>
            ) : (
              segment.text
            ),
          )}
        </p>
      )}

      <span className={`max-w-full font-black break-words ${long ? 'text-xl leading-snug' : 'text-4xl'}`}>
        {diff?.shared ? (
          // Les mots retrouvés passent à l'encre : seuls les manqués ressortent.
          <span className="leading-relaxed whitespace-pre-wrap text-ink">
            {diff.expected.map((segment) => {
              const underline = targeted && segment.at >= at ? 'underline decoration-2 underline-offset-4' : ''
              return segment.wrong ? (
                <mark
                  key={segment.at}
                  className="rounded bg-error/20 px-0.5 text-error underline decoration-2 underline-offset-4"
                >
                  {segment.text}
                </mark>
              ) : (
                <span key={segment.at} className={underline}>
                  {segment.text}
                </span>
              )
            })}
          </span>
        ) : (
          <>
            {prefix}
            <span className="underline decoration-2 underline-offset-4">{hole}</span>
          </>
        )}
      </span>

      {resolved ? (
        <p className="text-sm font-bold text-success">Recopiée, bien joué.</p>
      ) : (
        <div className="flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <span className="text-sm font-bold">Réécrivez-la :</span>
          {long ? (
            <motion.textarea
              {...field}
              rows={Math.ceil(hole.length / 45)}
              onChange={(event) => type(event.target.value)}
              className="field-sizing-content w-full resize-none border-b-4 border-ink-faint bg-transparent text-center text-lg font-black outline-none focus:border-teal"
            />
          ) : (
            <motion.input
              {...field}
              onChange={(event) => type(event.target.value)}
              style={{ width: `${width}ch` }}
              className="max-w-full border-b-4 border-ink-faint bg-transparent text-center text-lg font-black outline-none focus:border-teal"
            />
          )}
          {skippable && (
            <button
              type="button"
              onClick={onSkip}
              className="basis-full text-sm font-bold text-ink-faint underline decoration-dotted underline-offset-4 transition-colors hover:text-ink-soft"
            >
              Passer la réécriture
            </button>
          )}
        </div>
      )}
    </div>
  )
}
