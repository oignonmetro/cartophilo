import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { withFrenchQuotes } from '@/lib/frenchQuotes'
import type { TypeExercise } from '@/engine/exercises'
import { isAnswerCorrect } from '@/engine/exercises'
import { Button } from '@/components/Button'
import { learningLanguage, learningLanguageName } from '@/lib/speech'
import { CorrectionGap } from './CorrectionGap'
import { useSessionHaptics } from './useSessionHaptics'
import { useSessionSounds } from './useSessionSounds'

/** Traduction au clavier, sans contexte : l'exercice le plus exigeant. */
export function TypeAnswer({
  exercise,
  onAnswer,
}: {
  exercise: TypeExercise
  onAnswer: (correct: boolean) => void
}) {
  const { vocab, direction } = exercise
  const prompt = direction === 'to-known' ? vocab.term : vocab.translation
  const expected = direction === 'to-known' ? vocab.translation : vocab.term
  const [value, setValue] = useState('')
  const [checked, setChecked] = useState<null | boolean>(null)
  const [gapResolved, setGapResolved] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const sounds = useSessionSounds()
  const haptics = useSessionHaptics()

  useEffect(() => {
    setValue('')
    setChecked(null)
    setGapResolved(false)
    // Différé : voir la même remarque dans `GrammarGap`. Mettre le focus dès
    // le montage fait parfois défiler le navigateur sur une mise en page pas
    // encore stabilisée (transition d'entrée, redimensionnement du clavier),
    // ce qui coupe le haut de la carte au lieu de la garder entière.
    const id = window.setTimeout(() => input.current?.focus(), 250)
    return () => window.clearTimeout(id)
  }, [exercise.id])

  const filled = value.trim().length > 0

  function check() {
    const correct = isAnswerCorrect(vocab, direction, value)
    setChecked(correct)
    sounds.success(correct)
    haptics.answered(exercise, correct)
  }

  // Toujours faux : abandonner compte comme une réponse manquée, et efface
  // ce qui restait tapé pour que la correction n'affiche pas un essai
  // partiel comme si c'était la tentative de l'apprenant.
  function giveUp() {
    setValue('')
    setChecked(false)
    sounds.success(false)
    haptics.answered(exercise, false)
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      {/* Épinglée en haut de la zone qui défile : sur mobile, le clavier qui
          s'ouvre au focus du champ réduit la fenêtre visible, et le
          navigateur fait remonter le champ dans cet espace réduit — sans
          `sticky`, la consigne se retrouvait poussée au-dessus, hors champ. */}
      <p className="sticky top-0 z-10 bg-cream py-1 text-center text-sm font-bold uppercase tracking-wide text-ink-faint">
        {direction === 'to-known' ? 'Traduisez en français' : `Traduisez en ${learningLanguageName()}`}
      </p>

      <div className="card-3d mt-auto flex flex-col items-center gap-2 px-5 py-8 text-center">
        <span lang={direction === 'to-known' ? learningLanguage() : 'fr'} className="text-4xl font-black break-words">
          {prompt}
        </span>
        {vocab.pos && <span className="text-xs font-bold uppercase tracking-widest text-ink-faint">{vocab.pos}</span>}
      </div>

      <input
        ref={input}
        value={value}
        onChange={(event) => setValue(withFrenchQuotes(event.target, value))}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          if (checked === null && filled) check()
          else if (checked !== null) onAnswer(checked)
        }}
        disabled={checked !== null}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        // L'attribut suit la langue réellement tapée, pas un « en » hérité du
        // cours d'anglais d'origine : c'est lui qui fait proposer au clavier
        // du téléphone la disposition cyrillique en thème, pourvu qu'elle
        // soit installée (voir `learningLanguage`).
        lang={direction === 'to-known' ? 'fr' : learningLanguage()}
        placeholder="Votre réponse…"
        aria-label="Votre réponse"
        className={`w-full rounded-2xl border-2 bg-paper px-4 py-4 text-lg font-bold outline-none disabled:opacity-70 ${
          checked === null ? 'border-line focus:border-teal' : checked ? 'border-success' : 'border-error'
        }`}
      />

      {checked !== null && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className={`flex flex-col items-center text-center ${checked ? 'text-success' : 'text-error'}`}
        >
          {checked ? (
            <p className="text-sm font-bold">Bonne réponse.</p>
          ) : (
            <CorrectionGap
              typed={value}
              expected={expected}
              onResolved={() => setGapResolved(true)}
              onSkip={() => onAnswer(false)}
            />
          )}
        </motion.div>
      )}

      <div className="mt-auto flex flex-col items-center gap-3">
        {checked === null ? (
          <>
            <Button block disabled={!filled} onClick={check}>
              Vérifier
            </Button>
            <button
              type="button"
              onClick={giveUp}
              className="text-sm font-bold text-ink-faint underline decoration-dotted underline-offset-4 transition-colors hover:text-ink-soft"
            >
              Je ne sais pas
            </button>
          </>
        ) : (
          <Button
            block
            tone={checked ? 'success' : 'error'}
            disabled={!checked && !gapResolved}
            onClick={() => onAnswer(checked)}
          >
            Continuer
          </Button>
        )}
      </div>
    </div>
  )
}
