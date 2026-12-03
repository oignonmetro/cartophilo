import { useRef } from 'react'
import { cellFormat } from './cellEdit'
import { RichField, type FieldApi } from './RichField'

/**
 * Une case de tableau écrite directement dans son rendu (voir `RichField`).
 * Annuler reste l'affaire du rappel (voir `Controller`), qui tient
 * l'historique de tout son texte, tableaux compris.
 */

export type CellApi = FieldApi

/** La barre du rappel retrouve par là la case qui porte la sélection. */
export const cellApis = new WeakMap<Element, CellApi>()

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
  const element = useRef<HTMLDivElement | null>(null)
  return (
    <RichField
      markup={markup}
      format={cellFormat}
      onChange={onChange}
      onReady={(el, api) => {
        if (el) cellApis.set((element.current = el), api)
        else if (element.current) cellApis.delete(element.current)
      }}
      onKey={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          element.current?.blur()
          window.getSelection()?.removeAllRanges()
        } else if (event.key === 'Enter') {
          event.preventDefault()
          onGo('below')
        } else if (event.key === 'Tab' && !event.altKey) {
          event.preventDefault()
          onGo(event.shiftKey ? 'previous' : 'next')
        } else return false
        return true
      }}
      onFocus={onFocus}
      onBlur={onBlur}
      attributes={{
        'data-cell': at,
        'aria-label': 'Case du tableau',
        className:
          "-mx-1 min-h-[1.5rem] cursor-text rounded-lg px-1 py-0.5 whitespace-pre-wrap outline-none empty:before:text-ink-faint/60 empty:before:content-['·'] hover:bg-ink/6 focus:bg-paper focus:ring-2 focus:ring-teal",
      }}
    />
  )
}
