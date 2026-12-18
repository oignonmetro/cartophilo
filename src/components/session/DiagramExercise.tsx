import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { withFrenchQuotes } from '@/lib/frenchQuotes'
import type { DiagramLocateExercise, DiagramNameExercise, DiagramStudyExercise } from '@/engine/exercises'
import { matchesAnswer } from '@/engine/exercises'
import type { Diagram, DiagramPoint } from '@/content/schema'
import { REMOTE_BASE } from '@/content/remoteSync'
import type { Rating } from '@/engine/srs'
import { Button } from '@/components/Button'
import { useIsDesktop } from '@/lib/useIsDesktop'
import { useKeyboardOpen } from '@/lib/useKeyboardOpen'
import { useProgress, type AnswerMode } from '@/store/progressStore'
import { Rich } from './RuleNote'
import { AnswerModeSwitch } from './AnswerModeSwitch'
import { CorrectionGap } from './CorrectionGap'
import { RATINGS, RevealButtons } from './RevealButtons'
import { useSessionHaptics } from './useSessionHaptics'
import { useSessionSounds } from './useSessionSounds'

/**
 * Schéma : une image dont les points s'apprennent comme les diagrammes de
 * Quizlet (voir `diagramExercises`). Trois écrans le partagent :
 *
 *   - `DiagramStudy` : le schéma étiqueté, à regarder avant de s'exercer ;
 *   - `DiagramLocate` : une étiquette donnée, toucher son point sur l'image ;
 *   - `DiagramName` : un point désigné, écrire (ou révéler) son étiquette.
 */

/**
 * L'adresse de l'image : servie avec l'application (`public/`), ou, pour un
 * schéma arrivé par une mise à jour du contenu avant celle de l'application,
 * depuis le site publié (voir `REMOTE_BASE`).
 */
function imageUrl(image: string, remote: boolean): string {
  return remote ? `${REMOTE_BASE}${image}` : `${import.meta.env.BASE_URL}${image}`.replace(/([^:]\/)\/+/g, '$1')
}

type MarkerTone = 'idle' | 'target' | 'success' | 'error' | 'muted'

const MARKER_TONES: Record<MarkerTone, string> = {
  idle: 'bg-violet border-paper hover:scale-125',
  target: 'bg-coral border-paper ring-4 ring-coral/40 animate-pulse',
  success: 'bg-success border-paper ring-4 ring-success/30',
  error: 'bg-error border-paper ring-4 ring-error/30',
  muted: 'bg-ink-faint/60 border-paper',
}

const ZONE_TONES: Record<MarkerTone, string> = {
  idle: 'border-violet bg-violet/10 border-dashed',
  target: 'border-coral bg-coral/20',
  success: 'border-success bg-success/20',
  error: 'border-error bg-error/15',
  muted: 'border-transparent',
}

interface MarkerView {
  tone: MarkerTone
  /** La zone du point (voir `diagramPointSchema.zone`), éclairée. */
  zone?: boolean
  /** L'étiquette affichée à côté du point. */
  label?: ReactNode
  onClick?: () => void
}

/** L'image et ses points, posés en pourcentage de sa largeur et de sa hauteur. */
function DiagramFigure({ diagram, marker }: { diagram: Diagram; marker: (point: DiagramPoint) => MarkerView }) {
  const [remote, setRemote] = useState(false)
  return (
    <div className="relative mx-auto w-full max-w-2xl select-none" style={
        diagram.ratio
          ? // Le schéma tient entier à l'écran, consigne et bouton compris :
            // sa largeur se borne à ce que permet une hauteur d'un peu moins
            // de la moitié de la fenêtre, retour de correction compris.
            { aspectRatio: String(diagram.ratio), maxWidth: `min(42rem, calc(${diagram.ratio} * 46dvh))` }
          : undefined
      }>
      <img
        src={imageUrl(diagram.image, remote)}
        alt={diagram.alt}
        draggable={false}
        onError={() => setRemote(true)}
        className="block h-full w-full rounded-2xl border-2 border-line bg-white object-contain"
      />
      {diagram.points.map((point) => {
        const view = marker(point)
        if (!view.zone || !point.zone) return null
        return (
          <span
            key={`zone:${point.id}`}
            className={`pointer-events-none absolute rounded-md border-2 ${ZONE_TONES[view.tone]}`}
            style={{ left: `${point.zone.x}%`, top: `${point.zone.y}%`, width: `${point.zone.w}%`, height: `${point.zone.h}%` }}
          />
        )
      })}
      {diagram.points.map((point) => {
        const view = marker(point)
        const dot = (
          <span
            className={`block h-5 w-5 rounded-full border-2 shadow transition-transform ${MARKER_TONES[view.tone]}`}
          />
        )
        return (
          <div
            key={point.id}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
            style={{ left: `${point.x}%`, top: `${point.y}%` }}
          >
            {view.onClick ? (
              <button type="button" aria-label="Ce point" onClick={view.onClick} className="cursor-pointer p-1.5">
                {dot}
              </button>
            ) : (
              <span className="p-1.5">{dot}</span>
            )}
            {view.label !== undefined && (
              <span className="pointer-events-none absolute top-full -mt-1 max-w-40 rounded-lg border border-line bg-paper/95 px-1.5 py-0.5 text-center text-xs leading-tight font-extrabold whitespace-nowrap text-ink shadow-sm md:text-sm">
                {view.label}
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

function DiagramHeader({ title, prompt, aside }: { title: string; prompt: string; aside?: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-3">
      <div className="flex min-w-0 flex-col">
        <span className="text-xs font-black tracking-wide text-violet uppercase">{prompt}</span>
        <span className="truncate text-sm font-bold text-ink-soft">{title}</span>
      </div>
      {aside}
    </div>
  )
}

/** Entrée fait continuer (ordinateur seulement), comme sur les autres écrans de séance. */
function useEnter(enabled: boolean, onEnter: () => void) {
  const isDesktop = useIsDesktop()
  useEffect(() => {
    if (!isDesktop || !enabled) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Enter' || event.defaultPrevented) return
      event.preventDefault()
      onEnter()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isDesktop, enabled, onEnter])
}

function Explanation({ point }: { point: DiagramPoint }) {
  if (!point.explanation) return null
  return (
    <p className="text-sm text-ink-soft">
      <Rich text={point.explanation} />
    </p>
  )
}

/** Le schéma étiqueté, à regarder : rien n'y est noté. */
export function DiagramStudy({ exercise, onNext }: { exercise: DiagramStudyExercise; onNext: () => void }) {
  const { diagram } = exercise
  useEnter(true, onNext)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <DiagramHeader title={exercise.title} prompt={diagram.title ?? 'Le schéma'} />
      <div className="min-h-0 flex-1 overflow-y-auto pb-6 md:flex md:flex-col md:justify-[safe_center]">
        <DiagramFigure diagram={diagram} marker={(point) => ({ tone: 'idle', label: point.label, zone: true })} />
      </div>
      <Button block tone="violet" onClick={onNext}>
        Continuer
      </Button>
    </div>
  )
}

/** Une étiquette donnée : toucher son point sur l'image, parmi tous les autres. */
export function DiagramLocate({
  exercise,
  onAnswer,
}: {
  exercise: DiagramLocateExercise
  onAnswer: (correct: boolean) => void
}) {
  const { diagram, point } = exercise
  const [picked, setPicked] = useState<string | null>(null)
  const sounds = useSessionSounds()
  const haptics = useSessionHaptics()
  // Deux points de même étiquette (deux « états de choses ») : l'un vaut l'autre.
  const sameLabel = (candidate: DiagramPoint) => candidate.label.trim().toLowerCase() === point.label.trim().toLowerCase()
  const pickedPoint = diagram.points.find((candidate) => candidate.id === picked)
  const correct = pickedPoint !== undefined && sameLabel(pickedPoint)

  useEffect(() => setPicked(null), [exercise.id])

  function pick(id: string) {
    if (picked !== null) return
    setPicked(id)
    const hit = diagram.points.some((candidate) => candidate.id === id && sameLabel(candidate))
    sounds.success(hit)
    haptics.answered(exercise, hit)
  }

  useEnter(picked !== null, () => onAnswer(correct))

  const marker = (candidate: DiagramPoint): MarkerView => {
    if (picked === null) return { tone: 'idle', onClick: () => pick(candidate.id) }
    if (candidate.id === picked && correct) return { tone: 'success', label: candidate.label, zone: true }
    if (candidate.id === point.id && !correct) return { tone: 'success', label: candidate.label, zone: true }
    if (candidate.id === picked) return { tone: 'error', label: candidate.label }
    return { tone: 'muted' }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <DiagramHeader title={exercise.title} prompt="Touchez le bon point" />
      <p className="shrink-0 text-center text-lg font-extrabold text-ink md:text-xl">{point.label}</p>
      <div className="min-h-0 flex-1 overflow-y-auto pb-6 md:flex md:flex-col md:justify-[safe_center]">
        <DiagramFigure diagram={diagram} marker={marker} />
      </div>
      {picked !== null && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className={`flex shrink-0 flex-col items-center gap-1 rounded-2xl border-2 px-4 py-3 text-center text-sm ${
            correct ? 'border-success/40 bg-success/10' : 'border-error/40 bg-error/10'
          }`}
        >
          <p className={`font-extrabold ${correct ? 'text-success' : 'text-error'}`}>
            {correct ? 'Exact.' : 'Le bon point est en vert.'}
          </p>
          <Explanation point={point} />
        </motion.div>
      )}
      {picked !== null && (
        <Button block tone={correct ? 'success' : 'error'} onClick={() => onAnswer(correct)}>
          Continuer
        </Button>
      )}
    </div>
  )
}

/** Un point désigné sur l'image : écrire son étiquette, ou la révéler et s'auto-évaluer. */
export function DiagramName({
  exercise,
  onAnswer,
}: {
  exercise: DiagramNameExercise
  /** `rating` : présent pour une auto-évaluation, absent pour une réponse écrite. */
  onAnswer: (correct: boolean, rating?: Rating) => void
}) {
  const { diagram, point } = exercise
  const isDesktop = useIsDesktop()
  const device = isDesktop ? 'desktop' : 'mobile'
  const mode = useProgress((state) => state.passageModes[device])
  const setPassageMode = useProgress((state) => state.setPassageMode)
  const setMode = (next: AnswerMode) => setPassageMode(device, next)
  const keyboardOpen = useKeyboardOpen()
  const sounds = useSessionSounds()
  const haptics = useSessionHaptics()

  const [revealed, setRevealed] = useState(false)
  const [value, setValue] = useState('')
  const [checked, setChecked] = useState<null | boolean>(null)
  const [gapResolved, setGapResolved] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const answered = revealed || checked !== null

  useEffect(() => {
    setRevealed(false)
    setValue('')
    setChecked(null)
    setGapResolved(false)
  }, [exercise.id])

  useEffect(() => {
    if (mode !== 'write' || answered) return
    const id = window.setTimeout(() => input.current?.focus({ preventScroll: true }), 250)
    return () => window.clearTimeout(id)
  }, [mode, answered, exercise.id])

  function check(candidate: string) {
    const correct = matchesAnswer(point.label, point.alt, candidate)
    setValue(candidate)
    setChecked(correct)
    setRevealed(true)
    sounds.success(correct)
    haptics.answered(exercise, correct)
  }

  useEffect(() => {
    if (!isDesktop) return
    function onKeyDown(event: KeyboardEvent) {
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
      if (!checked && !gapResolved) return
      event.preventDefault()
      onAnswer(checked)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isDesktop, mode, revealed, checked, gapResolved, onAnswer])

  const marker = (candidate: DiagramPoint): MarkerView => {
    if (candidate.id !== point.id) return { tone: 'muted' }
    if (!answered) return { tone: 'target', label: '?', zone: true }
    return { tone: checked === false ? 'error' : 'success', label: point.label, zone: true }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <DiagramHeader
        title={exercise.title}
        prompt="Nommez le point désigné"
        aside={<AnswerModeSwitch mode={mode} disabled={answered} onChange={setMode} />}
      />
      <div className="min-h-0 flex-1 overflow-y-auto pb-6 md:flex md:flex-col md:justify-[safe_center]">
        <DiagramFigure diagram={diagram} marker={marker} />
      </div>

      <div className={`flex shrink-0 flex-col ${keyboardOpen ? 'gap-2' : 'gap-3'}`}>
        {mode === 'write' && !answered && (
          <>
            <input
              ref={input}
              value={value}
              onChange={(event) => setValue(withFrenchQuotes(event.target, value))}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                check(value.trim() ? value : '')
              }}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Réponse"
              placeholder="Votre réponse"
              className="w-full rounded-2xl border-2 border-line bg-paper px-4 py-3 text-base font-bold outline-none focus:border-violet md:text-lg"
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

        {mode === 'reveal' && revealed && checked === null && (
          <div className="flex flex-col items-center gap-1 rounded-2xl border-2 border-teal/40 bg-teal/10 px-4 py-3 text-center text-sm">
            <p className="font-extrabold text-teal-deep">{point.label}</p>
            <Explanation point={point} />
          </div>
        )}

        {checked !== null && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-4 py-3 text-center text-sm ${
              checked ? 'border-success/40 bg-success/10' : 'border-error/40 bg-error/10'
            }`}
          >
            {checked ? (
              <p className="font-extrabold text-success">Exact.</p>
            ) : (
              <>
                {value.trim() && (
                  <p className="text-error">
                    <span className="font-bold">Votre réponse : </span>
                    <span className="line-through">{value}</span>
                  </p>
                )}
                <div className="text-error">
                  <CorrectionGap
                    typed={value}
                    expected={point.label}
                    onResolved={() => setGapResolved(true)}
                    onSkip={() => onAnswer(false)}
                  />
                </div>
              </>
            )}
            <Explanation point={point} />
          </motion.div>
        )}

        {checked !== null ? (
          <div className="flex flex-col items-center gap-2">
            <Button block tone={checked ? 'success' : 'error'} disabled={!checked && !gapResolved} onClick={() => onAnswer(checked)}>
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
