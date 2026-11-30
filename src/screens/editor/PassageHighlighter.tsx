import { useEffect, useMemo, useRef, useState } from 'react'
import { PASSAGE_PARAGRAPH, PASSAGE_QUOTE, PassageText } from '@/components/PassageText'
import {
  colorsOf,
  highlightBand,
  isHighlighted,
  passageParagraphs,
  passageWords,
  setHighlight,
  spanOfWords,
  type Word,
} from '@/content/highlights'
import type { NoteColor } from '@/content/schema'
import { SWATCH } from './colors'
import { sliceRuns, type Run } from './richNotes'

/** Les feutres proposés : six teintes de la palette des rappels, bien distinctes une fois posées en fond. */
const PENS: { color: NoteColor; label: string }[] = [
  { color: 'amber', label: 'Jaune' },
  { color: 'green', label: 'Vert' },
  { color: 'sky', label: 'Bleu ciel' },
  { color: 'violet', label: 'Violet' },
  { color: 'pink', label: 'Rose' },
  { color: 'coral', label: 'Corail' },
]

/** Le feutre en main : une couleur, la gomme, ou rien (le texte se sélectionne comme d'ordinaire). */
type Pen = NoteColor | 'eraser' | 'none'

const STORAGE_KEY = 'cartophilo-editeur-surligneur'

function recallPen(): Pen {
  const saved = localStorage.getItem(STORAGE_KEY)
  return saved === 'eraser' || saved === 'none' || PENS.some((pen) => pen.color === saved) ? (saved as Pen) : 'amber'
}

/** En deçà de ce déplacement (px), le geste est un appui, pas un trait. */
const TAP_SLOP = 6

interface Drag {
  pointer: number
  anchor: number
  focus: number
  x: number
  y: number
  moved: boolean
}

/** Ce que le geste en cours ferait du texte : c'est aussi ce que l'écran montre pendant qu'on glisse. */
function strokeResult(text: string, paragraphs: Run[][], words: Word[], drag: Drag, pen: Pen): string {
  if (pen === 'none') return text
  if (!drag.moved) {
    // Un appui sur un surlignage le retire d'un coup, quel que soit le feutre.
    const band = highlightBand(paragraphs, words[drag.anchor]!)
    if (band) return setHighlight(text, band, null)
  }
  const span = spanOfWords(words, drag.anchor, drag.focus)
  // Repasser sur ce qui a déjà la couleur du feutre l'efface.
  const erase = pen === 'eraser' || isHighlighted(paragraphs, span, pen)
  return setHighlight(text, span, erase ? null : pen)
}

/** De combien (px) un trait peut commencer à côté d'un mot : l'interligne, un doigt un peu haut ou bas. */
const START_REACH = { x: 6, y: 10 }

/**
 * Le mot le plus proche d'un point : le doigt qui glisse passe aussi entre les
 * lignes et dans les marges. Avec `reach`, seuls comptent les mots à cette
 * distance au plus.
 */
function nearestWord(root: HTMLElement, x: number, y: number, reach?: typeof START_REACH): number | null {
  let best: number | null = null
  let bestScore = Infinity
  for (const el of root.querySelectorAll<HTMLElement>('[data-w]')) {
    for (const rect of el.getClientRects()) {
      const dx = Math.max(rect.left - x, 0, x - rect.right)
      const dy = Math.max(rect.top - y, 0, y - rect.bottom)
      if (reach && (dx > reach.x || dy > reach.y)) continue
      // La bonne ligne d'abord, puis le mot le plus proche sur elle.
      const score = dy * 1000 + dx
      if (score < bestScore) {
        bestScore = score
        best = Number(el.dataset.w)
      }
    }
  }
  return best
}

function wordAt(root: HTMLElement, x: number, y: number): number | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-w]')
  return el && root.contains(el) ? Number(el.dataset.w) : null
}

function classesOf(marks: Run['marks']): string {
  return [
    marks.strong ? 'font-black' : '',
    marks.underline ? 'font-bold underline decoration-2 underline-offset-[3px]' : '',
    marks.em || marks.form ? 'italic' : '',
    marks.link ? 'font-bold underline decoration-dotted decoration-2 underline-offset-[3px]' : '',
  ].join(' ')
}

/**
 * Le texte étudié, tel qu'il s'affiche dans l'app, qu'on surligne directement :
 * on glisse sur les mots (souris ou doigt), le trait se pose au relâchement ;
 * repasser dessus, ou toucher un surlignage, le retire. Au doigt, le trait part
 * le long de la ligne : un glissement vertical continue de faire défiler la
 * page. Sert dans l'onglet Texte et en tête du rappel.
 */
export function PassageHighlighter({ text, onChange }: { text: string; onChange: (text: string) => void }) {
  const [pen, setPen] = useState<Pen>(recallPen)
  const [drag, setDrag] = useState<Drag | null>(null)
  // Les états d'avant chaque trait, pour revenir en arrière ; ils ne valent plus dès que le texte change d'ailleurs.
  const [history, setHistory] = useState<string[]>([])
  const emitted = useRef(text)
  const root = useRef<HTMLQuoteElement>(null)
  // Le geste en cours, lu par les événements sans attendre le rendu suivant.
  const live = useRef<Drag | null>(null)

  useEffect(() => {
    if (text === emitted.current) return
    emitted.current = text
    setHistory([])
  }, [text])

  const paragraphs = useMemo(() => passageParagraphs(text), [text])
  const words = useMemo(() => passageWords(paragraphs), [paragraphs])
  const shown = drag ? strokeResult(text, paragraphs, words, drag, pen) : text
  const shownColors = useMemo(() => passageParagraphs(shown).map(colorsOf), [shown])

  const choose = (next: Pen) => {
    const value = next === pen ? 'none' : next
    setPen(value)
    localStorage.setItem(STORAGE_KEY, value)
  }

  const emit = (next: string) => {
    emitted.current = next
    onChange(next)
  }

  const update = (next: Drag | null) => {
    live.current = next
    setDrag(next)
  }

  function onPointerDown(event: React.PointerEvent<HTMLQuoteElement>) {
    if (event.button !== 0 || live.current) return
    const { currentTarget: quote, clientX, clientY } = event
    const word = wordAt(quote, clientX, clientY) ?? nearestWord(quote, clientX, clientY, START_REACH)
    if (word === null) return
    if (event.pointerType === 'mouse') event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    update({ pointer: event.pointerId, anchor: word, focus: word, x: event.clientX, y: event.clientY, moved: false })
  }

  function onPointerMove(event: React.PointerEvent<HTMLQuoteElement>) {
    const current = live.current
    if (!current || event.pointerId !== current.pointer) return
    const moved = current.moved || Math.hypot(event.clientX - current.x, event.clientY - current.y) > TAP_SLOP
    if (!moved) return
    const focus = nearestWord(event.currentTarget, event.clientX, event.clientY) ?? current.focus
    if (!current.moved || focus !== current.focus) update({ ...current, focus, moved })
  }

  function onPointerUp(event: React.PointerEvent<HTMLQuoteElement>) {
    const current = live.current
    if (!current || event.pointerId !== current.pointer) return
    update(null)
    const next = strokeResult(text, paragraphs, words, current, pen)
    if (next === text) return
    setHistory((past) => [...past, text])
    emit(next)
  }

  // Le navigateur a pris le geste pour un défilement : rien ne se surligne.
  const cancel = () => update(null)

  const undo = () => {
    const previous = history.at(-1)
    if (previous === undefined) return
    setHistory(history.slice(0, -1))
    emit(previous)
  }

  let word = 0
  const penButton = 'h-8 rounded-lg border-2 px-2.5 text-xs font-bold'

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Surligneur">
        <span className="text-xs font-black tracking-wide text-ink-soft uppercase">Surligneur</span>
        {PENS.map(({ color, label }) => (
          <button
            key={color}
            type="button"
            title={pen === color ? `${label} (poser le feutre)` : label}
            aria-label={`Surligner en ${label.toLowerCase()}`}
            aria-pressed={pen === color}
            onClick={() => choose(color)}
            className={`h-7 w-7 shrink-0 rounded-full border-2 border-paper shadow ${SWATCH[color]} ${
              pen === color ? 'ring-2 ring-ink ring-offset-2 ring-offset-paper' : ''
            }`}
          />
        ))}
        <button
          type="button"
          title={pen === 'eraser' ? 'Poser la gomme' : 'Effacer les surlignages sur lesquels on glisse'}
          aria-pressed={pen === 'eraser'}
          onClick={() => choose('eraser')}
          className={`${penButton} ${pen === 'eraser' ? 'border-ink bg-ink/10 text-ink' : 'border-line text-ink-soft'}`}
        >
          Gomme
        </button>
        <button
          type="button"
          title="Annuler le dernier trait"
          aria-label="Annuler le dernier trait"
          disabled={history.length === 0}
          onClick={undo}
          className={`${penButton} border-line text-ink-soft disabled:opacity-40`}
        >
          ↶
        </button>
      </div>

      {pen === 'none' ? (
        <PassageText text={text} />
      ) : (
        <blockquote
          ref={root}
          lang="fr"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={cancel}
          // Au doigt, le mot touché capture d'abord le pointeur, puis le cède au
          // texte : seule la perte de la capture du texte lui-même abandonne le trait.
          onLostPointerCapture={(event) => {
            if (event.target === event.currentTarget) cancel()
          }}
          onContextMenu={(event) => event.preventDefault()}
          className={`${PASSAGE_QUOTE} cursor-text touch-pan-y select-none [-webkit-touch-callout:none]`}
        >
          {paragraphs.map((runs, p) => {
            const inParagraph = words.filter((each) => each.paragraph === p)
            if (inParagraph.length === 0) return null
            // Un morceau par mot et par intervalle, recoupé aux changements de
            // mise en forme : seules les couleurs changent pendant le geste.
            const length = shownColors[p]!.length
            const cuts = new Set([0, length, ...inParagraph.flatMap((each) => [each.from, each.to])])
            let at = 0
            for (const run of runs) cuts.add((at += run.text.length))
            const edges = [...cuts].sort((a, b) => a - b)
            let local = 0
            const first = word
            word += inParagraph.length
            return (
              <p key={p} className={PASSAGE_PARAGRAPH}>
                {edges.slice(0, -1).map((from, i) => {
                  const to = edges[i + 1]!
                  const piece = sliceRuns(runs, from, to)[0]!
                  // Une espace appartient au mot qui la précède.
                  while (local + 1 < inParagraph.length && inParagraph[local + 1]!.from <= from) local++
                  const color = shownColors[p]![from]
                  return (
                    <span
                      key={from}
                      data-w={first + local}
                      data-hl={color}
                      className={`${classesOf(piece.marks)} ${color ? 'hl' : ''}`}
                    >
                      {piece.text.replace(/« /g, '« ').replace(/ »/g, ' »')}
                    </span>
                  )
                })}
              </p>
            )
          })}
        </blockquote>
      )}

      <p className="text-xs text-ink-faint">
        {pen === 'none'
          ? 'Choisissez un feutre pour surligner.'
          : pen === 'eraser'
            ? 'Glissez sur un surlignage pour l’effacer.'
            : 'Glissez sur les mots pour les surligner ; repassez dessus, ou touchez un surlignage, pour le retirer.'}
      </p>
    </div>
  )
}
