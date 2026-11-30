import { describe, expect, it } from 'vitest'
import { closestBlock } from './closestBlock'

const blocks = [
  'Les chapitres 6 à 9 décrivent le sage et son activité, la contemplation.',
  'La vertu dépend donc de conditions extérieures, les biens extérieurs, qui sont sa matière : il faut de l’argent pour être libéral.',
  'La disposition ne suffit pas : le vertueux qui dort n’est pas vertueux en acte.',
]

describe('closestBlock', () => {
  it('désigne le bloc dont sort la carte', () => {
    const card = 'Par « bien extérieur », il faut entendre une forme de ___ de la vertu.'
    expect(closestBlock(blocks, card, 'matière')).toBe(1)
  })

  it('ignore les accents et la casse', () => {
    expect(closestBlock(blocks, 'LE VERTUEUX qui ___ n’est pas vertueux en acte.', 'dort')).toBe(2)
  })

  it('ne désigne rien quand la ressemblance est trop faible', () => {
    expect(closestBlock(blocks, 'Aristote naît à ___.', 'Stagire')).toBeNull()
    expect(closestBlock([], 'La ___.', 'contemplation')).toBeNull()
  })
})
