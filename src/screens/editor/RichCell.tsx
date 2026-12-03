import { useEffect, useLayoutEffect, useRef } from 'react'
import type { NoteColor } from '@/content/schema'
import {
  cellMarkup,
  cellRuns,
  cellStateColor,
  cellStateMarks,
  insertMarkup,
  insertText,
  paintCell,
  quoteCell,
  tidyCell,
  toggleCellMark,
  type CellState,
} from './cellEdit'
import { insertRuns, mergeRuns, restyle, runsLength, runsText, sliceRuns, withMark, type MarkKey, type Marks } from './richNotes'
import { appendRuns, offsetIn, pointIn, readRuns, trimDoubleClick } from './runsDom'

/**
 * Une case de tableau écrite directement dans son rendu, comme un bloc du
 * rappel : on n'y voit aucun marqueur, les raccourcis et la barre d'outils y
 * posent les mises en forme. Comme le rappel, son contenu n'appartient pas à
 * React : il est dessiné à la main, relu après chaque frappe, et réécrit au
 * format des `notes:`.
 *
 * Annuler reste l'affaire du rappel (voir `Controller`), qui tient
 * l'historique de tout son texte, tableaux compris.
 */

/** Ce que la barre d'outils du rappel peut faire d'une case. */
export interface CellApi {
  /** La sélection a bougé dans la case : la retenir. */
  track(): void
  marks(): Marks
  color(): NoteColor | undefined
  toggleMark(key: MarkKey, color?: NoteColor): void
  /** La palette sous le tableau : la sélection, ou toute la case. */
  paint(color: NoteColor): void
  setLink(target: string | null, text: string): void
  selectedText(): string
}

export const cellApis = new WeakMap<Element, CellApi>()

/** Une case telle qu'elle revient de sa rangée : sans sa marge de tête, et rien si elle n'a que des espaces. */
const asWritten = (markup: string) => (markup.trim() ? markup.trimStart() : '')

export function RichCell({
  at,
  markup,
  onChange,
  onGo,
  onFocus,
  onBlur,
}: {
  /** Repère de la case dans son tableau (`ligne-colonne`). */
  at: string
  markup: string
  onChange: (markup: string) => void
  onGo: (to: 'below' | 'next' | 'previous') => void
  onFocus: (api: CellApi) => void
  onBlur: () => void
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const latest = useRef({ onChange, onGo, onFocus, onBlur })
  latest.current = { onChange, onGo, onFocus, onBlur }
  const emitted = useRef<string | null>(null)
  const saved = useRef({ from: 0, to: 0 })
  const pending = useRef<{ at: number; marks: Marks } | null>(null)

  const draw = (el: HTMLElement, state: CellState) => {
    el.replaceChildren()
    appendRuns(el, state.runs)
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

  /** La sélection dans la case ; à défaut (le focus est parti ailleurs), la dernière connue. */
  const state = (): CellState => {
    const el = ref.current!
    const runs = readRuns(el)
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

  const emit = (next: CellState) => {
    const written = cellMarkup(next.runs)
    if (written === emitted.current) return
    emitted.current = written
    latest.current.onChange(written)
  }

  /** Une retouche passée par le modèle : on redessine, on replace le curseur, on écrit. */
  const apply = (change: CellState) => {
    const next = tidyCell(change)
    draw(ref.current!, next)
    select(next.from, next.to)
    emit(next)
  }

  const pendingAt = (current: CellState) =>
    pending.current && current.from === current.to && pending.current.at === current.from ? pending.current.marks : null

  const toggleMark = (key: MarkKey, color?: NoteColor) => {
    const current = state()
    if (current.from !== current.to) return apply(toggleCellMark(current, key, color))
    // Sans sélection, la mise en forme vaut pour la prochaine lettre tapée.
    const base = pendingAt(current) ?? cellStateMarks(current)
    const on = key === 'color' ? base.color !== color : !base[key]
    pending.current = { at: current.from, marks: withMark(base, key, on, color) }
    select(current.from, current.to)
    document.dispatchEvent(new Event('selectionchange'))
  }

  const api: CellApi = {
    track: () => {
      const current = state()
      if (pending.current && (current.from !== current.to || pending.current.at !== current.from)) pending.current = null
    },
    marks: () => {
      const current = state()
      return pendingAt(current) ?? cellStateMarks(current)
    },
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
  const apiRef = useRef(api)
  apiRef.current = api

  // Un texte venu d'ailleurs (ligne déplacée, Annuler, onglet Tableaux) redessine la case ; sa propre frappe, non.
  useLayoutEffect(() => {
    const el = ref.current!
    if (emitted.current !== null && asWritten(emitted.current) === asWritten(markup)) return
    emitted.current = markup
    const runs = cellRuns(markup)
    draw(el, { runs, from: 0, to: 0 })
    pending.current = null
    if (document.activeElement === el) select(runsLength(runs), runsLength(runs))
  }, [markup])

  useEffect(() => {
    const el = ref.current!
    // Toujours la dernière version, sans réinstaller les écouteurs à chaque rendu.
    const stable: CellApi = {
      track: () => apiRef.current.track(),
      marks: () => apiRef.current.marks(),
      color: () => apiRef.current.color(),
      toggleMark: (key, color) => apiRef.current.toggleMark(key, color),
      paint: (color) => apiRef.current.paint(color),
      setLink: (target, text) => apiRef.current.setLink(target, text),
      selectedText: () => apiRef.current.selectedText(),
    }
    cellApis.set(el, stable)
    let composing = false
    const off: (() => void)[] = []
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (event: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(type, fn)
      off.push(() => el.removeEventListener(type, fn))
    }
    const onInput = () => {
      if (composing) return
      const read = state()
      const next = tidyCell(read)
      const reread = next.runs.length !== mergeRuns(read.runs).length || runsText(next.runs) !== runsText(read.runs)
      if (reread || runsLength(next.runs) === 0) {
        draw(el, next)
        select(next.from, next.to)
      }
      emit(next)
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
          apiRef.current.toggleMark(mark)
        }
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        el.blur()
        window.getSelection()?.removeAllRanges()
      } else if (event.key === 'Enter') {
        event.preventDefault()
        latest.current.onGo('below')
      } else if (event.key === 'Tab' && !event.altKey) {
        event.preventDefault()
        latest.current.onGo(event.shiftKey ? 'previous' : 'next')
      } else if (event.key === '"' && !event.altKey) {
        event.preventDefault()
        apply(quoteCell(state()))
      }
    })
    on('beforeinput', (event) => {
      const type = event.inputType
      if (type.startsWith('format') || type === 'insertFromDrop' || type === 'insertParagraph' || type === 'insertLineBreak') {
        event.preventDefault()
        return
      }
      if (type !== 'insertText' || !event.data) return
      const current = state()
      const marks = pendingAt(current)
      if (!marks) return
      event.preventDefault()
      pending.current = null
      apply(insertText(current, event.data, marks))
    })
    on('paste', (event) => {
      event.preventDefault()
      const text = event.clipboardData?.getData('text/plain') ?? ''
      if (text) apply(insertMarkup(state(), text))
    })
    const copy = (event: ClipboardEvent, cut: boolean) => {
      const { runs, from, to } = state()
      if (from === to) return
      event.preventDefault()
      event.clipboardData?.setData('text/plain', cellMarkup(sliceRuns(runs, from, to)))
      if (cut) apply({ runs: mergeRuns([...sliceRuns(runs, 0, from), ...sliceRuns(runs, to)]), from, to: from })
    }
    on('copy', (event) => copy(event, false))
    on('cut', (event) => copy(event, true))
    on('dblclick', () => trimDoubleClick())
    on('dragstart', (event) => event.preventDefault())
    on('drop', (event) => event.preventDefault())
    on('focus', () => latest.current.onFocus(stable))
    on('blur', () => latest.current.onBlur())
    return () => {
      for (const fn of off) fn()
      cellApis.delete(el)
    }
  }, [])

  return (
    <div
      ref={ref}
      data-cell={at}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      lang="fr"
      role="textbox"
      aria-label="Case du tableau"
      className="-mx-1 min-h-[1.5rem] cursor-text rounded-lg px-1 py-0.5 whitespace-pre-wrap outline-none empty:before:text-ink-faint/60 empty:before:content-['·'] hover:bg-ink/6 focus:bg-paper focus:ring-2 focus:ring-teal"
    />
  )
}
