import { INLINE_COLORS } from '@/components/session/RuleNote'
import { MARK_ORDER, mergeRuns, withMark, type MarkKey, type Marks, type Run } from './richNotes'

/**
 * Le dessin et la relecture des segments d'un rappel dans une zone éditable,
 * partagés par les blocs du rappel (`RichNotesEditor`) et les cases de tableau
 * (`RichCell`).
 */

function markElement(key: MarkKey, marks: Marks, tint: string | undefined, highlight: boolean): HTMLElement {
  let el: HTMLElement
  switch (key) {
    case 'color':
      el = document.createElement('span')
      // Dans un texte cité, une couleur est un surlignage : le fond, pas les lettres.
      if (highlight) {
        el.className = 'hl'
        el.dataset.hl = marks.color
      } else el.className = `font-bold ${INLINE_COLORS[marks.color!]}`
      el.dataset.c = marks.color
      break
    case 'underline':
      el = document.createElement('span')
      el.className = 'font-bold underline decoration-2 underline-offset-[3px]'
      break
    case 'strong':
      el = document.createElement('strong')
      el.className = `font-black ${tint ?? 'text-ink'}`
      break
    case 'em':
      el = document.createElement('em')
      el.className = 'italic'
      break
    case 'form':
      el = document.createElement('em')
      el.className = 'text-ink italic'
      break
    case 'link':
      el = document.createElement('span')
      el.className =
        'rounded-md bg-violet/10 px-0.5 font-bold text-violet-deep underline decoration-violet/50 decoration-dotted decoration-2 underline-offset-[3px]'
      el.dataset.l = marks.link
      el.title = `Renvoi vers ${marks.link}`
      break
    case 'def':
      el = document.createElement('span')
      el.className = 'rounded-md bg-teal/15 px-0.5 box-decoration-clone underline decoration-teal/60 decoration-1 underline-offset-[5px]'
      el.dataset.d = marks.def
      el.title = `Définition citée (${marks.def}) : modifiable ici, elle s'enregistre dans definitions.yaml`
      break
  }
  el.dataset.m = key
  return el
}

/** Dessine des segments marqués, imbriqués dans le même ordre que leur écriture (voir `markupFromRuns`). */
export function appendRuns(parent: HTMLElement, runs: Run[], highlight = false) {
  const level = (group: Run[], depth: number, into: HTMLElement, tint: string | undefined) => {
    if (depth === MARK_ORDER.length) {
      into.append(document.createTextNode(group.map((run) => run.text).join('')))
      return
    }
    const key = MARK_ORDER[depth]!
    let start = 0
    for (let i = 1; i <= group.length; i++) {
      if (i < group.length && group[i]!.marks[key] === group[start]!.marks[key]) continue
      const slice = group.slice(start, i)
      const marks = slice[0]!.marks
      if (marks[key]) {
        const el = markElement(key, marks, tint, highlight)
        into.append(el)
        level(slice, depth + 1, el, key === 'color' && !highlight ? INLINE_COLORS[marks.color!] : tint)
      } else level(slice, depth + 1, into, tint)
      start = i
    }
  }
  level(mergeRuns(runs), 0, parent, undefined)
}

/** Relit les segments d'une zone dessinée (ou retouchée par le navigateur). */
export function readRuns(el: HTMLElement, breaks = false): Run[] {
  const out: Run[] = []
  const visit = (node: Node, marks: Marks) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        out.push({ text: breaks ? (child as Text).data : (child as Text).data.replace(/\n/g, ' '), marks })
      } else if (child instanceof HTMLElement && child.tagName !== 'BR') {
        const key = child.dataset.m as MarkKey | undefined
        const next = key ? withMark(marks, key, true, child.dataset.c ?? child.dataset.l ?? child.dataset.d) : marks
        visit(child, next)
      }
    }
  }
  visit(el, {})
  return mergeRuns(out)
}

export function textNodes(el: HTMLElement): Text[] {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const out: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) out.push(node as Text)
  return out
}

/** La position en caractères, dans `el`, d'un point du DOM qui s'y trouve. */
export function offsetIn(el: HTMLElement, node: Node, offset: number): number {
  let acc = 0
  const texts = textNodes(el)
  if (node.nodeType === Node.TEXT_NODE) {
    for (const text of texts) {
      if (text === node) return acc + offset
      acc += text.length
    }
    return acc
  }
  const point = document.createRange()
  point.setStart(node, offset)
  for (const text of texts) {
    if (point.comparePoint(text, text.length) > 0) break
    acc += text.length
  }
  return acc
}

/**
 * L'inverse de `offsetIn`. À la jonction de deux segments, le curseur reste
 * dans celui de gauche : la lettre tapée ensuite prend la mise en forme de
 * celle qui précède.
 */
export function pointIn(el: HTMLElement, offset: number): [Node, number] {
  let acc = 0
  const texts = textNodes(el)
  for (const text of texts) {
    if (offset <= acc + text.length) return [text, offset - acc]
    acc += text.length
  }
  const last = texts[texts.length - 1]
  return last ? [last, last.length] : [el, 0]
}

/** Windows : le double-clic sélectionne le mot et l'espace qui le suit ; on retire cet espace. */
export function trimDoubleClick() {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return
  const range = selection.getRangeAt(0)
  const end = range.endContainer
  if (range.collapsed || end.nodeType !== Node.TEXT_NODE) return
  const text = (end.textContent ?? '').slice(0, range.endOffset)
  const trimmed = text.replace(/\s+$/, '').length
  if (trimmed === text.length || (range.startContainer === end && trimmed <= range.startOffset)) return
  range.setEnd(end, trimmed)
  selection.removeAllRanges()
  selection.addRange(range)
}
