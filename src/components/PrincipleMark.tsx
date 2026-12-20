import { KeystoneIcon } from './icons'

/**
 * Marque d'une unité qui défend un principe du système (`unit.principle`) :
 * une petite clé de voûte à côté du titre, le principe en infobulle et pour
 * les lecteurs d'écran.
 */
export function PrincipleMark({ principle, size = 16, className = '' }: { principle?: string; size?: number; className?: string }) {
  if (!principle) return null
  const label = `Principe : ${principle}`
  return (
    <span title={label} aria-label={label} role="img" className={`ml-1.5 inline-flex translate-y-[0.15em] align-baseline ${className}`}>
      <KeystoneIcon size={size} />
    </span>
  )
}
