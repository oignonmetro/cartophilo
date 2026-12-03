import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { EMPTY_GAP, keepQuotes, withFrenchQuotes } from '@/lib/frenchQuotes'
import type { PassageExercise } from '@/engine/exercises'
import { matchesAnswer, splitGaps } from '@/engine/exercises'
import type { Rating } from '@/engine/srs'
import { Button } from '@/components/Button'
import { sentenceTextSize, sentenceTextSizeMd } from '@/lib/textDensity'
import { useIsDesktop } from '@/lib/useIsDesktop'
import { useKeyboardOpen } from '@/lib/useKeyboardOpen'
import { useProgress, type AnswerMode } from '@/store/progressStore'
import { Rich, RichGaps } from './RuleNote'
import { AnswerModeSwitch } from './AnswerModeSwitch'
import { CorrectionGap } from './CorrectionGap'
import { RATINGS, RevealButtons } from './RevealButtons'
import { TypedAnswer } from './TypedAnswer'
import { useSessionHaptics } from './useSessionHaptics'
import { useSessionSounds } from './useSessionSounds'

/**
 * Carte d'une leçon de texte : un fragment cité à compléter, ou une
 * explication à trou (voir content/textes.md).
 *
 * Deux façons de la jouer, au choix de l'apprenant et retenues ensuite pour
 * toutes, sur ce type d'écran (voir `passageModes`) :
 *
 *   - révéler puis s'auto-évaluer, comme une flashcard. Le défaut : une
 *     réponse de dix mots, exacte à la virgule près, se tape mal sur un
 *     téléphone, et c'est la citation qu'on veut savoir, pas sa frappe ;
 *   - écrire la réponse, jugée comme une phrase à trou. Ce qui manque parfois
 *     à cette comparaison stricte, une variante qu'elle ne connaît pas, se
 *     rattrape par « J'avais bon » plutôt que par une liste d'`alt` qu'aucun
 *     auteur ne tiendra à jour sur des citations entières.
 *
 * Une carte peut porter plusieurs trous : ses réponses les remplissent dans
 * l'ordre, séparées par « ; » (voir `splitGaps`), et se saisissent de même
 * dans un seul champ.
 *
 * Une réponse écrite fausse se recopie avant de continuer, comme dans toute
 * phrase à trou (`GrammarGap`, voir `CorrectionGap`) : sans quoi les cartes
 * d'une unité de texte étaient les seules où l'erreur passait sans
 * réécriture. « J'avais bon » reste possible sans recopier.
 */
export function PassageCard({
  exercise,
  onAnswer,
}: {
  exercise: PassageExercise
  /** `rating` : présent pour une auto-évaluation, absent pour une réponse écrite. */
  onAnswer: (correct: boolean, rating?: Rating) => void
}) {
  const { point, passage } = exercise
  const isDesktop = useIsDesktop()
  // Écrire par défaut sur ordinateur, révéler sur téléphone : un réglage par
  // type d'écran (voir `passageModes`).
  const device = isDesktop ? 'desktop' : 'mobile'
  const mode = useProgress((state) => state.passageModes[device])
  const setPassageMode = useProgress((state) => state.setPassageMode)
  const setMode = (next: AnswerMode) => setPassageMode(device, next)
  const { parts, fills } = useMemo(() => splitGaps(point.sentence, point.answer), [point.sentence, point.answer])
  const gapCount = parts.length - 1
  const keyboardOpen = useKeyboardOpen()
  const textSize = sentenceTextSize('text-lg', point.sentence.length, keyboardOpen)
  const sounds = useSessionSounds()
  const haptics = useSessionHaptics()

  const [revealed, setRevealed] = useState(false)
  const [value, setValue] = useState('')
  const [checked, setChecked] = useState<null | boolean>(null)
  const [gapResolved, setGapResolved] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)

  // Réponse écrite fausse : elle reste dans ses trous, la bonne se lisant dans
  // la correction en dessous. Rien de tapé, les trous montrent la bonne.
  const typedByGap = checked === false && value.trim() ? splitGaps(point.sentence, value.trim()).fills : null
  // Un « ; » oublié ou en trop : tout ce qui est tapé tient dans le premier
  // trou, et se compare alors à la réponse entière.
  const wholeInFirst = typedByGap !== null && gapCount > 1 && typedByGap[0] === value.trim()

  useEffect(() => {
    setRevealed(false)
    setValue('')
    setChecked(null)
    setGapResolved(false)
  }, [exercise.id])

  // La réponse ne se révèle qu'une fois : changer de mode après coup ne doit
  // pas permettre de relire la carte puis de la réécrire.
  const answered = revealed || checked !== null

  useEffect(() => {
    if (mode !== 'write' || answered) return
    const id = window.setTimeout(() => input.current?.focus(), 250)
    return () => window.clearTimeout(id)
  }, [mode, answered, exercise.id])

  function check(candidate: string) {
    const correct = matchesAnswer(point.answer, point.alt, candidate)
    setValue(candidate)
    setChecked(correct)
    setRevealed(true)
    sounds.success(correct)
    haptics.answered(exercise, correct)
  }

  // Raccourcis, réservés à l'ordinateur : Entrée révèle ou vérifie puis fait
  // continuer ; 1, 2, 3 notent une carte révélée, dans l'ordre des boutons.
  useEffect(() => {
    if (!isDesktop) return
    function onKeyDown(event: KeyboardEvent) {
      // Une frappe déjà traitée par le champ (Entrée qui vérifie la réponse)
      // ne doit pas servir une seconde fois : la carte est redessinée avant
      // que la même frappe n'atteigne ce raccourci, qui y verrait alors la
      // réponse corrigée et enchaînerait aussitôt sur « Continuer », sans
      // laisser le temps de lire la correction.
      if (event.defaultPrevented) return
      if (mode === 'reveal' && checked === null) {
        if (!revealed && event.key === 'Enter') {
          event.preventDefault()
          setRevealed(true)
          return
        }
        if (revealed) {
          const match = RATINGS.find((candidate) => candidate.key === event.key)
          if (match) {
            event.preventDefault()
            onAnswer(match.rating === 'good', match.rating)
          }
        }
        return
      }
      if (event.key !== 'Enter' || checked === null) return
      if (!checked && !gapResolved) return // « Continuer » attend la recopie
      event.preventDefault()
      onAnswer(checked)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isDesktop, mode, revealed, checked, gapResolved, onAnswer])

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 items-center justify-between gap-3">
        <PassageHeader label={passage.label} heading={passage.heading} fragment={point.fragment} />
        <AnswerModeSwitch mode={mode} disabled={answered} onChange={setMode} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto md:justify-[safe_center]">
        <div className="card-3d flex shrink-0 flex-col gap-3 px-5 py-6 md:px-10 md:py-10">
          <p className={`${textSize} ${sentenceTextSizeMd(textSize)} text-center leading-relaxed font-semibold`}>
            <RichGaps
              text={point.sentence}
              renderGap={(index) => (
                <Fill
                  text={fills[index] ?? ''}
                  typed={typedByGap?.[index]}
                  expected={wholeInFirst ? point.answer : (fills[index] ?? '')}
                  shown={answered}
                  state={checked}
                />
              )}
            />
          </p>
          {answered && point.explanation && (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm text-ink-soft">
              <Rich text={point.explanation} />
            </motion.p>
          )}
        </div>

        {/* La correction défile avec la carte : sous une longue réponse, figée
            en bas, elle ne laissait à la carte qu'une lucarne. */}
        {checked !== null && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={`flex shrink-0 flex-col items-center gap-1 rounded-2xl border-2 px-4 py-3 text-center text-sm ${
              checked ? 'border-success/40 bg-success/10' : 'border-error/40 bg-error/10'
            }`}
          >
            {checked ? (
              <p className="font-extrabold text-success">Exact.</p>
            ) : (
              <div className="w-full text-error">
                <CorrectionGap
                  typed={value}
                  expected={point.answer}
                  compare
                  onResolved={() => setGapResolved(true)}
                  onSkip={() => onAnswer(false)}
                />
              </div>
            )}
          </motion.div>
        )}
      </div>

      <div className={`flex shrink-0 flex-col ${keyboardOpen ? 'gap-2' : 'gap-3'}`}>
        {mode === 'write' && checked === null && !revealed && (
          <>
            <textarea
              ref={input}
              value={value}
              rows={2}
              onChange={(event) => setValue(withFrenchQuotes(event.target, value))}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.shiftKey) return
                event.preventDefault()
                check(value)
              }}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Réponse"
              placeholder={gapCount > 1 ? 'Séparez les réponses par « ; »' : 'Votre réponse'}
              className="w-full resize-none rounded-2xl border-2 border-line bg-paper px-4 py-3 text-base font-bold outline-none focus:border-violet md:text-lg"
            />
            <Button block tone="violet" disabled={value.trim().length === 0} onClick={() => check(value)}>
              Vérifier
            </Button>
            {!keyboardOpen && (
              <button
                type="button"
                onClick={() => check('')}
                className="self-center text-sm font-bold text-ink-faint underline decoration-dotted underline-offset-4 transition-colors hover:text-ink-soft"
              >
                Je ne sais pas
              </button>
            )}
          </>
        )}

        {checked !== null ? (
          <div className="flex flex-col items-center gap-2">
            <Button
              block
              tone={checked ? 'success' : 'error'}
              disabled={!checked && !gapResolved}
              onClick={() => onAnswer(checked)}
            >
              Continuer
            </Button>
            {!checked && value.trim() && (
              <button
                type="button"
                onClick={() => onAnswer(true)}
                className="text-sm font-bold text-ink-faint underline decoration-dotted underline-offset-4 transition-colors hover:text-ink-soft"
              >
                J'avais bon
              </button>
            )}
          </div>
        ) : mode === 'reveal' && !revealed ? (
          <Button block tone="violet" onClick={() => setRevealed(true)}>
            Révéler
          </Button>
        ) : mode === 'reveal' && revealed ? (
          <RevealButtons isDesktop={isDesktop} onRate={(rating) => onAnswer(rating === 'good', rating)} />
        ) : null}
      </div>
    </div>
  )
}

/**
 * Repère du paragraphe, « §1 · 1/3 », et son intitulé : ce qui situe la carte
 * dans le texte, surtout en révision, où elle revient seule. La référence de
 * l'ouvrage s'affiche au-dessus, sur tout exercice (voir `SessionScreen`).
 */
function PassageHeader({
  label,
  heading,
  fragment,
}: {
  label: string
  heading: string
  fragment?: string
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="text-xs font-black tracking-wide text-violet uppercase">
        {label}
        {fragment && <span className="text-ink-faint"> · {fragment}</span>}
      </span>
      <span className="line-clamp-2 text-sm leading-snug font-bold text-ink-soft" title={heading}>
        {heading}
      </span>
    </div>
  )
}

/** Un trou : vide tant que la réponse n'est pas montrée, rempli ensuite. */
function Fill({
  text,
  typed,
  expected,
  shown,
  state,
}: {
  text: string
  /** Réponse fausse tapée pour ce trou, affichée à la place de la bonne. */
  typed?: string
  expected: string
  shown: boolean
  state: null | boolean
}) {
  const tone = !shown
    ? 'border-ink-faint'
    : state === false
      ? // Bonne réponse affichée faute de saisie : seul le soulignement dit
        // l'erreur. La réponse tapée, elle, reste à l'encre, ses mots faux barrés.
        `border-error ${typed === undefined ? 'text-teal-deep' : 'text-ink'}`
      : state === true
        ? 'border-success text-success'
        : 'border-teal text-teal-deep'
  return (
    <span className={`mx-0.5 box-decoration-clone border-b-4 px-1 font-extrabold ${tone}`}>
      {!shown ? EMPTY_GAP : typed === undefined ? keepQuotes(text) : <TypedAnswer typed={typed} expected={expected} />}
    </span>
  )
}
