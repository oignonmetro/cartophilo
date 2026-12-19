import { useRef, useState, type ReactNode } from 'react'
import { PASSAGE_PARAGRAPH } from '@/components/PassageText'
import type { CellState } from './cellEdit'
import { COLORS, SWATCH } from './colors'
import { passageFormat } from './passageFormat'
import type { Marks } from './richNotes'
import { RichField, type FieldApi } from './RichField'

const MARKS = [
  { key: 'strong', label: <strong>G</strong>, title: 'Gras (Ctrl+B)' },
  { key: 'em', label: <em>I</em>, title: "Italique : nuance, titre d'œuvre (Ctrl+I)" },
  { key: 'underline', label: <span className="underline">S</span>, title: 'Souligné (Ctrl+U)' },
  { key: 'form', label: <em>m</em>, title: 'Mot étranger cité (Ctrl+Maj+I)' },
] as const

/**
 * Le texte cité en tête du rappel, sans barre à lui : la barre du rappel agit
 * sur lui tant que la sélection y est (voir `RichNotesEditor`), comme sur une
 * case de tableau. `notify` lui signale chaque changement de mise en forme.
 */
export interface PassageEntry {
  api: FieldApi
  marks: Marks
  notify?: () => void
}
export const passageFields = new WeakMap<Element, PassageEntry>()

/**
 * Le texte étudié d'une leçon, tel qu'il se lira dans l'app, et modifiable sur
 * place avec la barre d'outils du rappel : on n'y voit aucun marqueur, une
 * couleur y est un surlignage (voir `content/highlights.ts`), une ligne vide
 * sépare deux alinéas. Sert dans l'onglet Texte et en tête du rappel.
 */
export function PassageField({
  text,
  onChange,
  onSelect,
  footer,
  fill = false,
  toolbar = true,
}: {
  text: string
  onChange: (text: string) => void
  /** La sélection a bougé dans le texte. */
  onSelect?: (state: CellState) => void
  /** Sous le texte, ce qui agit sur sa sélection. */
  footer?: ReactNode
  /** Occupe la hauteur disponible, le texte défilant entre la barre et le pied. */
  fill?: boolean
  /** Sa propre barre ; sans elle, c'est la barre du rappel qui agit sur le texte. */
  toolbar?: boolean
}) {
  const api = useRef<FieldApi | null>(null)
  const element = useRef<HTMLDivElement | null>(null)
  const [marks, setMarks] = useState<Marks>({})
  // Les boutons gardent la sélection dans le texte : sans cela, le clic la lui retire avant d'agir.
  const keep = (event: React.MouseEvent) => event.preventDefault()

  return (
    <div className={`flex flex-col gap-3 ${fill ? 'min-h-0 flex-1' : ''}`}>
      {toolbar && (
      <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="Mise en forme du texte" onMouseDown={keep}>
        {MARKS.map(({ key, label, title }) => (
          <button
            key={key}
            type="button"
            title={title}
            aria-pressed={Boolean(marks[key])}
            onClick={() => api.current?.toggleMark(key)}
            className={`h-8 min-w-8 rounded-lg border-2 px-2 text-xs font-bold ${
              marks[key] ? 'border-teal bg-teal/15 text-teal-deep' : 'border-line bg-paper text-ink-soft hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-line" />
        {COLORS.map((color) => (
          <button
            key={color}
            type="button"
            title={marks.color === color ? `${color} (retirer)` : `Surligner : ${color}`}
            aria-label={`Surligner : ${color}`}
            onClick={() => api.current?.toggleMark('color', color)}
            className={`h-6 w-6 shrink-0 rounded-full border-2 border-paper shadow ${SWATCH[color]} ${
              marks.color === color ? 'ring-2 ring-ink ring-offset-2 ring-offset-paper' : ''
            }`}
          />
        ))}
      </div>
      )}

      <div className={`border-l-4 border-violet/40 pl-4 ${fill ? 'flex min-h-32 flex-1 flex-col overflow-y-auto' : ''}`}>
        <RichField
          markup={text}
          format={passageFormat}
          onChange={onChange}
          onReady={(el, field) => {
            api.current = el ? field : null
            if (el) passageFields.set((element.current = el), { api: field, marks: {} })
            else if (element.current) passageFields.delete(element.current)
          }}
          onSelect={(state, next) => {
            setMarks(next)
            const entry = element.current && passageFields.get(element.current)
            if (entry) {
              entry.marks = next
              entry.notify?.()
            }
            onSelect?.(state)
          }}
          ownHistory
          attributes={{
            'aria-label': 'Texte cité',
            'data-placeholder': 'Collez ici le paragraphe, tel qu’il est cité dans la traduction retenue. Une ligne vide sépare deux alinéas.',
            className: `${PASSAGE_PARAGRAPH} flex-1 cursor-text whitespace-pre-wrap outline-none empty:before:text-ink-faint empty:before:content-[attr(data-placeholder)]`,
          }}
        />
      </div>

      {footer}
    </div>
  )
}
