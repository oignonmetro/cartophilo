import { useEffect, useLayoutEffect, useRef } from 'react'
import type { NoteColor } from '@/content/schema'
import {
  cellStateColor,
  cellStateMarks,
  insertMarkup,
  insertText,
  paintCell,
  quoteCell,
  tidyField,
  toggleCellMark,
  type CellState,
  type FieldFormat,
} from './cellEdit'
import { insertRuns, mergeRuns, restyle, runsLength, runsText, sliceRuns, withMark, type MarkKey, type Marks } from './richNotes'
import { appendRuns, offsetIn, pointIn, readRuns, trimDoubleClick } from './runsDom'

/**
 * Un champ écrit directement dans son rendu, comme un bloc du rappel : on n'y
 * voit aucun marqueur, les raccourcis et les barres d'outils y posent les mises
 * en forme. Sert aux cases de tableau (`RichCell`) et au texte cité d'une leçon
 * de texte (`PassageField`). Comme le rappel, son contenu n'appartient pas à
 * React : il est dessiné à la main, relu après chaque frappe, et réécrit au
 * format du contenu (voir `FieldFormat`).
 */

/** Ce qu'une barre d'outils peut faire d'un champ. */
export interface FieldApi {
  /** La sélection a bougé dans le champ : la retenir. */
  track(): void
  state(): CellState
  marks(): Marks
  color(): NoteColor | undefined
  toggleMark(key: MarkKey, color?: NoteColor): void
  /** La palette sous un tableau : la sélection, ou toute la case. */
  paint(color: NoteColor): void
  setLink(target: string | null, text: string): void
  selectedText(): string
}

/** Un état d'avant, pour un champ qui tient lui-même son annulation. */
interface Step {
  markup: string
  from: number
  to: number
}

export function RichField({
  markup,
  format,
  onChange,
  onReady,
  onKey,
  onSelect,
  onFocus,
  onBlur,
  ownHistory = false,
  attributes,
}: {
  markup: string
  format: FieldFormat
  onChange: (markup: string) => void
  /** Le champ est dessiné (`element`), puis disparaît (`null`). */
  onReady?: (element: HTMLDivElement | null, api: FieldApi) => void
  /** Les touches propres à l'emploi du champ ; vrai si elle est prise. */
  onKey?: (event: KeyboardEvent) => boolean
  /** La sélection a bougé dans le champ, ou son texte a changé. */
  onSelect?: (state: CellState, marks: Marks) => void
  onFocus?: (api: FieldApi) => void
  onBlur?: () => void
  /** Le champ annule lui-même ; sinon Ctrl+Z revient à qui l'entoure. */
  ownHistory?: boolean
  attributes: React.HTMLAttributes<HTMLDivElement> & Record<`data-${string}`, string>
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const emitted = useRef<string | null>(null)
  const saved = useRef({ from: 0, to: 0 })
  const pending = useRef<{ at: number; marks: Marks } | null>(null)
  const history = useRef<{ steps: Step[]; at: number; typed: number }>({ steps: [], at: 0, typed: 0 })

  const draw = (state: CellState) => {
    const el = ref.current!
    el.replaceChildren()
    appendRuns(el, state.runs, format.highlight)
    // Un retour à la ligne final n'ouvre sa ligne (et n'y laisse le curseur) que suivi d'un élément.
    if (runsText(state.runs).endsWith('\n')) el.append(document.createElement('br'))
  }

  const select = (from: number, to: number) => {
    const el = ref.current
    const selection = window.getSelection()
    if (!el || !selection) return
    if (document.activeElement !== el) el.focus({ preventScroll: true })
    const range = document.createRange()
    range.setStart(...pointIn(el, from))
    range.setEnd(...pointIn(el, to))
    selection.removeAllRanges()
    selection.addRange(range)
    saved.current = { from, to }
  }

  const read = () => readRuns(ref.current!, format.breaks)

  /** La sélection dans le champ ; à défaut (le focus est parti ailleurs), la dernière connue. */
  const state = (): CellState => {
    const el = ref.current!
    const runs = read()
    const selection = window.getSelection()
    const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null
    if (range && el.contains(range.startContainer) && el.contains(range.endContainer)) {
      saved.current = {
        from: offsetIn(el, range.startContainer, range.startOffset),
        to: offsetIn(el, range.endContainer, range.endOffset),
      }
    }
    const length = runsLength(runs)
    return { runs, from: Math.min(saved.current.from, length), to: Math.min(saved.current.to, length) }
  }

  const pendingAt = (current: CellState) =>
    pending.current && current.from === current.to && pending.current.at === current.from ? pending.current.marks : null

  const marksOf = (current: CellState) => pendingAt(current) ?? cellStateMarks(current)

  const report = () => {
    if (!onSelect) return
    const current = state()
    onSelect(current, marksOf(current))
  }

  const emit = (next: CellState, typing: boolean) => {
    const written = format.serialize(next.runs, emitted.current ?? markup)
    if (written === emitted.current) return
    emitted.current = written
    const log = history.current
    const step = { markup: written, from: next.from, to: next.to }
    const now = Date.now()
    // Des lettres tapées d'affilée ne font qu'une étape.
    if (typing && now - log.typed < 1000 && log.at > 0) log.steps[log.at] = step
    else {
      log.steps = [...log.steps.slice(0, log.at + 1), step]
      log.at = log.steps.length - 1
    }
    log.typed = typing ? now : 0
    onChange(written)
  }

  /** Une retouche passée par le modèle : on redessine, on replace le curseur, on écrit. */
  const apply = (change: CellState) => {
    const next = tidyField(change, format)
    draw(next)
    select(next.from, next.to)
    emit(next, false)
    report()
  }

  const undo = (by: -1 | 1) => {
    const log = history.current
    const target = log.steps[log.at + by]
    if (!target) return
    // Le curseur d'une étape annulée est celui d'après la modification suivante.
    const caret = by === -1 ? log.steps[log.at]! : target
    log.at += by
    log.typed = 0
    emitted.current = target.markup
    const runs = format.parse(target.markup)
    draw({ runs, from: 0, to: 0 })
    select(Math.min(caret.from, runsLength(runs)), Math.min(caret.to, runsLength(runs)))
    pending.current = null
    onChange(target.markup)
    report()
  }

  const toggleMark = (key: MarkKey, color?: NoteColor) => {
    const current = state()
    if (current.from !== current.to) return apply(toggleCellMark(current, key, color))
    // Sans sélection, la mise en forme vaut pour la prochaine lettre tapée.
    const base = marksOf(current)
    const on = key === 'color' ? base.color !== color : !base[key]
    pending.current = { at: current.from, marks: withMark(base, key, on, color) }
    select(current.from, current.to)
    document.dispatchEvent(new Event('selectionchange'))
  }

  const api: FieldApi = {
    track: () => {
      const current = state()
      if (pending.current && (current.from !== current.to || pending.current.at !== current.from)) pending.current = null
    },
    state,
    marks: () => marksOf(state()),
    color: () => cellStateColor(state()),
    toggleMark,
    paint: (color) => apply(paintCell(state(), color)),
    setLink: (target, text) => {
      const current = state()
      const { runs, from, to } = current
      if (from !== to) return apply({ runs: restyle(runs, from, to, (marks) => withMark(marks, 'link', target !== null, target ?? undefined)), from, to })
      if (target !== null) {
        const end = from + text.length
        return apply({ runs: insertRuns(runs, from, [{ text, marks: { link: target } }]), from: end, to: end })
      }
      let start = 0
      for (const run of runs) {
        const end = start + run.text.length
        if (run.marks.link && from >= start && from <= end) {
          return apply({ runs: restyle(runs, start, end, (marks) => withMark(marks, 'link', false)), from, to })
        }
        start = end
      }
    },
    selectedText: () => {
      const { runs, from, to } = state()
      return runsText(runs).slice(from, to)
    },
  }

  const live = useRef({ api, onKey, onFocus, onBlur, emit, apply, undo, report, state, pendingAt, draw, select })
  live.current = { api, onKey, onFocus, onBlur, emit, apply, undo, report, state, pendingAt, draw, select }

  // Un texte venu d'ailleurs (ligne déplacée, Annuler, autre onglet) redessine le champ ; sa propre frappe, non.
  useLayoutEffect(() => {
    if (emitted.current !== null && format.same(emitted.current, markup)) return
    emitted.current = markup
    const runs = format.parse(markup)
    draw({ runs, from: 0, to: 0 })
    pending.current = null
    history.current = { steps: [{ markup, from: runsLength(runs), to: runsLength(runs) }], at: 0, typed: 0 }
    if (document.activeElement === ref.current) select(runsLength(runs), runsLength(runs))
    report()
  }, [markup])

  useEffect(() => {
    const el = ref.current!
    // Toujours la dernière version, sans réinstaller les écouteurs à chaque rendu.
    const stable: FieldApi = {
      track: () => live.current.api.track(),
      state: () => live.current.api.state(),
      marks: () => live.current.api.marks(),
      color: () => live.current.api.color(),
      toggleMark: (key, color) => live.current.api.toggleMark(key, color),
      paint: (color) => live.current.api.paint(color),
      setLink: (target, text) => live.current.api.setLink(target, text),
      selectedText: () => live.current.api.selectedText(),
    }
    onReady?.(el, stable)
    let composing = false
    const off: (() => void)[] = []
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (event: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(type, fn)
      off.push(() => el.removeEventListener(type, fn))
    }
    const onInput = () => {
      if (composing) return
      const typed = live.current.state()
      const next = tidyField(typed, format)
      const text = runsText(next.runs)
      // Redessiné quand des marqueurs tapés se relisent, ou quand le navigateur a laissé autre chose que ce que le champ y met.
      const stray =
        text !== runsText(typed.runs) ||
        next.runs.length !== mergeRuns(typed.runs).length ||
        text === '' ||
        (text.endsWith('\n') && el.lastChild?.nodeName !== 'BR') ||
        Array.from(el.querySelectorAll('*')).some((child) => child.tagName !== 'BR' && !(child as HTMLElement).dataset.m)
      if (stray) {
        live.current.draw(next)
        live.current.select(next.from, next.to)
      }
      live.current.emit(next, true)
      live.current.report()
    }
    on('input', onInput)
    on('compositionstart', () => (composing = true))
    on('compositionend', () => {
      composing = false
      onInput()
    })
    on('keydown', (event) => {
      if (composing || event.isComposing) return
      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      if (mod && !event.altKey) {
        const mark: MarkKey | null =
          key === 'b' ? 'strong' : key === 'u' ? 'underline' : key === 'i' ? (event.shiftKey ? 'form' : 'em') : null
        if (mark) {
          event.preventDefault()
          live.current.api.toggleMark(mark)
        } else if (ownHistory && (key === 'z' || key === 'y')) {
          event.preventDefault()
          live.current.undo(key === 'y' || event.shiftKey ? 1 : -1)
        }
        return
      }
      if (live.current.onKey?.(event)) return
      if (event.key === 'Enter') {
        event.preventDefault()
        if (format.breaks) live.current.apply(insertText(live.current.state(), '\n', {}))
      } else if (event.key === '"' && !event.altKey) {
        event.preventDefault()
        live.current.apply(quoteCell(live.current.state()))
      }
    })
    on('beforeinput', (event) => {
      const type = event.inputType
      if (ownHistory && (type === 'historyUndo' || type === 'historyRedo')) {
        event.preventDefault()
        live.current.undo(type === 'historyUndo' ? -1 : 1)
        return
      }
      if (type.startsWith('format') || type === 'insertFromDrop' || type === 'insertParagraph' || type === 'insertLineBreak') {
        event.preventDefault()
        return
      }
      if (type !== 'insertText' || !event.data) return
      const current = live.current.state()
      const marks = live.current.pendingAt(current)
      if (!marks) return
      event.preventDefault()
      pending.current = null
      live.current.apply(insertText(current, event.data, marks))
    })
    on('paste', (event) => {
      event.preventDefault()
      const text = event.clipboardData?.getData('text/plain') ?? ''
      if (text) live.current.apply(insertMarkup(live.current.state(), text, format))
    })
    const copy = (event: ClipboardEvent, cut: boolean) => {
      const { runs, from, to } = live.current.state()
      if (from === to) return
      event.preventDefault()
      event.clipboardData?.setData('text/plain', format.serialize(sliceRuns(runs, from, to), ''))
      if (cut) live.current.apply({ runs: mergeRuns([...sliceRuns(runs, 0, from), ...sliceRuns(runs, to)]), from, to: from })
    }
    on('copy', (event) => copy(event, false))
    on('cut', (event) => copy(event, true))
    on('dblclick', () => {
      trimDoubleClick()
      live.current.report()
    })
    on('dragstart', (event) => event.preventDefault())
    on('drop', (event) => event.preventDefault())
    on('focus', () => live.current.onFocus?.(stable))
    on('blur', () => live.current.onBlur?.())
    const onSelectionChange = () => {
      const node = window.getSelection()?.anchorNode
      if (!node || !el.contains(node)) return
      live.current.api.track()
      live.current.report()
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => {
      for (const fn of off) fn()
      document.removeEventListener('selectionchange', onSelectionChange)
      onReady?.(null, stable)
    }
  }, [])

  return <div ref={ref} contentEditable suppressContentEditableWarning spellCheck={false} lang="fr" role="textbox" {...attributes} />
}
