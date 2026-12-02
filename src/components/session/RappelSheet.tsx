import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { Button } from '@/components/Button'
import { PassageText } from '@/components/PassageText'
import type { RuleExercise } from '@/engine/exercises'
import { closestBlock } from '@/lib/closestBlock'
import { NoteBlocks, Rich, TONES } from './RuleNote'

/**
 * Le rappel d'une leçon rouvert au milieu d'un exercice, en feuille par-dessus
 * lui : la séance ne bouge pas, on la retrouve telle quelle en fermant. La
 * feuille s'ouvre sur le passage d'où sort la carte, surligné (voir
 * `closestBlock`), pour qu'on voie dans quel raisonnement elle s'inscrit.
 */
export function RappelSheet({
  fiches,
  card,
  onClose,
}: {
  /** Les rappels de la leçon (voir `lessonFiches`). */
  fiches: RuleExercise[]
  /** La carte en cours, quand elle a une phrase à retrouver dans le rappel. */
  card: { sentence: string; answer: string } | null
  onClose: () => void
}) {
  const body = useRef<HTMLDivElement>(null)

  // Les raccourcis de l'exercice restent armés derrière la feuille : toute
  // touche s'arrête ici, avant de les atteindre (phase de capture).
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      event.stopPropagation()
      if (event.key !== 'Escape') return
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  // Le focus passe à la feuille (un champ de saisie le garderait, clavier
  // ouvert sur téléphone), puis revient où il était.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    body.current?.focus({ preventScroll: true })
    return () => before?.focus?.({ preventScroll: true })
  }, [])

  useEffect(() => {
    const box = body.current
    if (!box || !card) return
    const blocks = Array.from(box.querySelectorAll<HTMLElement>('p, tr'))
    const found = closestBlock(
      blocks.map((block) => block.textContent ?? ''),
      card.sentence.replace(/\{\/?\w+\}/g, ' '),
      card.answer,
    )
    if (found === null) return
    const target = blocks[found]!
    target.setAttribute('data-cible', '')
    // Différé : la feuille monte encore, le défilement viserait à côté.
    const id = window.setTimeout(() => target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 280)
    return () => {
      window.clearTimeout(id)
      target.removeAttribute('data-cible')
    }
  }, [card])

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-30 flex items-end justify-center bg-scrim/40 p-4"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-label="Rappel de la leçon"
        initial={{ y: 60 }}
        animate={{ y: 0 }}
        exit={{ y: 60 }}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md flex-col gap-4 rounded-blob bg-paper p-5 md:max-w-3xl"
      >
        <div ref={body} tabIndex={-1} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1 outline-none">
          {fiches.map((fiche, index) => {
            const tone = TONES[fiche.topic]
            return (
              <section
                key={fiche.id}
                className={`flex flex-col gap-3 ${index > 0 ? 'border-t-2 border-line pt-4' : ''}`}
              >
                <header className="flex flex-col gap-1">
                  {fiche.passage && (
                    <p className={`text-xs font-black tracking-widest uppercase ${tone.eyebrow}`}>
                      {fiche.passage.source && (
                        <>
                          <Rich text={fiche.passage.source} /> ·{' '}
                        </>
                      )}
                      {fiche.passage.label}
                    </p>
                  )}
                  <h2 className="text-lg leading-tight font-extrabold text-ink">
                    <Rich text={fiche.title} />
                  </h2>
                </header>
                {fiche.intro && <NoteBlocks notes={fiche.intro} tone={tone} />}
                {fiche.passage?.text && <PassageText text={fiche.passage.text} />}
                {fiche.notes.trim() && <NoteBlocks notes={fiche.notes} tone={tone} />}
              </section>
            )
          })}
        </div>
        <Button block tone="violet" onClick={onClose} className="shrink-0">
          Revenir à l'exercice
        </Button>
      </motion.div>
    </motion.div>
  )
}
