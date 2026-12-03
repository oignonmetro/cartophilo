import { useLayoutEffect, useRef, useState } from 'react'
import type { Tone } from '@/components/session/RuleNote'
import { COLORS, SWATCH } from './colors'
import { RichCell, type CellApi } from './RichCell'
import { formatTable, tableSpans } from './tableGrid'

/**
 * Un tableau du rappel, édité sur place dans son rendu : chaque case s'écrit
 * directement, avec ses mises en forme et sans marqueurs (voir `RichCell`),
 * Entrée passe à la case du dessous, Tab à la suivante ; au survol, des
 * poignées déplacent ou suppriment une colonne ou une ligne, et deux boutons
 * en ajoutent ; la barre du rappel agit sur la case en cours, et la palette
 * sous le tableau colore sa sélection (toute la case à défaut). Les exercices
 * du tableau se règlent toujours dans l'onglet Tableaux (voir
 * `TablesEditor`), qui édite aussi la grille en entier.
 *
 * Le tableau ne garde pas son texte : il relit `src` (les lignes `| … |`) à
 * chaque rendu et rend le texte retouché par `onChange`.
 */

type Cell = { row: number; column: number }

const HANDLE =
  'rounded-md px-1.5 py-0.5 text-[0.7rem] font-bold text-ink-faint hover:bg-ink/8 hover:text-ink disabled:opacity-25 disabled:hover:bg-transparent'
const ADD =
  'rounded-lg border-2 border-dashed border-line px-2 py-0.5 text-[0.7rem] font-bold text-ink-soft hover:border-teal hover:text-teal-deep'

export function EditableTable({
  src,
  tone,
  onChange,
}: {
  src: string
  tone: Tone
  onChange: (src: string) => void
}) {
  const span = tableSpans(src)[0]
  /** La case en cours d'écriture, et de quoi la colorer. */
  const [active, setActive] = useState<{ api: CellApi } | null>(null)
  /** La case à atteindre dès qu'elle est dessinée (Entrée, Tab, ligne ou colonne ajoutée). */
  const wanted = useRef<Cell | null>(null)
  const box = useRef<HTMLDivElement | null>(null)
  const [, setJump] = useState(0)

  useLayoutEffect(() => {
    const cell = wanted.current
    const el = cell && box.current?.querySelector<HTMLElement>(`[data-cell="${cell.row}-${cell.column}"]`)
    if (!el) return
    wanted.current = null
    el.focus()
    const range = document.createRange()
    range.selectNodeContents(el)
    range.collapse(false)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
  })

  if (!span) return <pre className="text-xs">{src}</pre>
  const grid = span.grid
  const width = grid[0]!.length
  const height = grid.length

  const write = (next: string[][]) => onChange(formatTable(next, span.indent).join('\n'))
  const reach = (cell: Cell) => {
    wanted.current = cell
    setJump((count) => count + 1)
  }
  /** Retouche une copie de la grille ; la case en cours d'écriture ne suit pas une ligne ou une colonne qui bouge. */
  const edit = (change: (copy: string[][]) => string[][], focus: Cell | null = null) => {
    if (!focus && box.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    write(change(grid.map((row) => row.slice())))
    if (focus) reach(focus)
  }
  const blank = () => Array<string>(width).fill('')
  const swap = <T,>(list: T[], a: number, b: number): T[] => {
    const next = list.slice()
    ;[next[a], next[b]] = [next[b]!, next[a]!]
    return next
  }

  /** Entrée et Tab : la case voisine, une ligne ajoutée s'il n'y en a plus. */
  const go = (row: number, column: number) => {
    if (row < height) reach({ row, column })
    else edit((copy) => [...copy, blank()], { row, column })
  }

  const cellClass = (row: number, column: number) => {
    const head = row === 0
    return `px-2 py-1.5 md:px-3 text-center ${head ? 'align-bottom font-black' : 'align-top'} ${
      head || column === 0 ? `font-black ${tone.label}` : 'text-ink-soft'
    } text-sm leading-snug`
  }

  const renderCell = (row: number, column: number) => (
    <RichCell
      key={`${row}-${column}`}
      at={`${row}-${column}`}
      markup={grid[row]![column]!}
      onChange={(markup) => {
        const copy = grid.map((line) => line.slice())
        copy[row]![column] = markup
        write(copy)
      }}
      onGo={(to) => {
        if (to === 'below') return go(row + 1, column)
        const index = row * width + column + (to === 'previous' ? -1 : 1)
        if (index >= 0) go(Math.floor(index / width), index % width)
      }}
      onFocus={(api) => setActive({ api })}
      onBlur={() => setActive(null)}
    />
  )

  // Les poignées gardent le focus de la case en cours d'écriture : elles agissent sans le prendre.
  const keep = (event: React.MouseEvent) => event.preventDefault()

  const current = active?.api.color()

  return (
    <div ref={box} className="group/table flex flex-col gap-1.5">
      <div className={`overflow-x-auto rounded-2xl ${tone.panel}`}>
        <table className="w-full table-auto border-collapse">
          <thead>
            <tr className="opacity-0 transition-opacity group-hover/table:opacity-100 focus-within:opacity-100">
              {grid[0]!.map((_, column) => (
                <th key={column} className="px-1 pt-1 font-normal">
                  <span className="inline-flex gap-0.5" onMouseDown={keep}>
                    <button
                      type="button"
                      title="Colonne à gauche"
                      disabled={column === 0}
                      onClick={() =>
                        edit((copy) => copy.map((row) => swap(row, column, column - 1)))
                      }
                      className={HANDLE}
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      title="Colonne à droite"
                      disabled={column === width - 1}
                      onClick={() =>
                        edit((copy) => copy.map((row) => swap(row, column, column + 1)))
                      }
                      className={HANDLE}
                    >
                      →
                    </button>
                    <button
                      type="button"
                      title="Supprimer la colonne"
                      disabled={width <= 2}
                      onClick={() => edit((copy) => copy.map((row) => row.filter((_, c) => c !== column)))}
                      className={`${HANDLE} hover:!text-error`}
                    >
                      ✕
                    </button>
                  </span>
                </th>
              ))}
              <th />
            </tr>
            <tr>
              {grid[0]!.map((_, column) => (
                <th key={column} className={cellClass(0, column)}>
                  {renderCell(0, column)}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {grid.slice(1).map((line, offset) => {
              const row = offset + 1
              return (
                <tr key={row} className="group/row border-t border-ink/8">
                  {line.map((_, column) =>
                    column === 0 ? (
                      <th key={column} className={cellClass(row, column)}>
                        {renderCell(row, column)}
                      </th>
                    ) : (
                      <td key={column} className={cellClass(row, column)}>
                        {renderCell(row, column)}
                      </td>
                    ),
                  )}
                  <td className="w-0 pr-1 align-top whitespace-nowrap">
                    <span
                      className="inline-flex flex-col opacity-0 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100"
                      onMouseDown={keep}
                    >
                      <span className="inline-flex">
                        <button
                          type="button"
                          title="Monter la ligne"
                          disabled={row === 1}
                          onClick={() => edit((copy) => swap(copy, row, row - 1))}
                          className={HANDLE}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          title="Descendre la ligne"
                          disabled={row === height - 1}
                          onClick={() => edit((copy) => swap(copy, row, row + 1))}
                          className={HANDLE}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          title="Supprimer la ligne"
                          disabled={height <= 2}
                          onClick={() => edit((copy) => copy.filter((_, r) => r !== row))}
                          className={`${HANDLE} hover:!text-error`}
                        >
                          ✕
                        </button>
                      </span>
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {active && (
        <div className="flex flex-wrap items-center gap-1.5" onMouseDown={keep}>
          <span className="text-[0.7rem] font-bold text-ink-faint">Couleur (la sélection, ou toute la case) :</span>
          {COLORS.map((color) => (
            <button
              key={color}
              type="button"
              title={current === color ? `${color} (retirer)` : color}
              onClick={() => {
                active.api.paint(color)
                setActive({ api: active.api })
              }}
              className={`h-5 w-5 shrink-0 rounded-full border-2 border-paper shadow ${SWATCH[color]} ${
                current === color ? 'ring-2 ring-ink ring-offset-2 ring-offset-paper' : ''
              }`}
            />
          ))}
        </div>
      )}
      <div className="flex gap-1.5 opacity-0 transition-opacity group-hover/table:opacity-100 focus-within:opacity-100" onMouseDown={keep}>
        <button
          type="button"
          onClick={() => edit((copy) => [...copy, blank()], { row: height, column: 0 })}
          className={ADD}
        >
          + Ligne
        </button>
        <button
          type="button"
          onClick={() => edit((copy) => copy.map((row) => [...row, '']), { row: 0, column: width })}
          className={ADD}
        >
          + Colonne
        </button>
      </div>
    </div>
  )
}
