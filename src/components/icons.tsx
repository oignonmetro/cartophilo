import type { UnitColor } from '@/content/schema'

/** Petites icônes maison : pas de librairie, pas de requête réseau. */

interface IconProps {
  size?: number
  className?: string
}

function svgProps({ size = 24, className }: IconProps) {
  return {
    // En `rem` : les icônes grandissent avec le texte sur grand écran (voir
    // la taille de base dans `styles.css`). `size` reste exprimé en pixels
    // d'un écran ordinaire.
    width: `${size / 16}rem`,
    height: `${size / 16}rem`,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true,
  }
}

export function CheckIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M4 12.5 9 17.5 20 6.5" />
    </svg>
  )
}

export function LockIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <rect x="4" y="10" width="16" height="10" rx="2.5" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  )
}

export function StarIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <svg {...svgProps(props)} fill={filled ? 'currentColor' : 'none'}>
      <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.8-5.3-2.8-5.3 2.8 1.1-5.8L3.5 9.7l5.9-.8z" />
    </svg>
  )
}

export function FlameIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M12 3c.5 3-2 4-2 7a2 2 0 0 0 4 0c2 1.5 3 3.4 3 5.5A5.5 5.5 0 0 1 6.5 15C6.5 10.5 10.5 8 12 3z" />
    </svg>
  )
}

export function BoltIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
    </svg>
  )
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="m15 5-7 7 7 7" />
    </svg>
  )
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M6 6 18 18M18 6 6 18" />
    </svg>
  )
}

export function RefreshIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M20 12a8 8 0 1 1-2.5-5.8" />
      <path d="M20 4v4h-4" />
    </svg>
  )
}

/** Remettre à plus tard (voir le rattrapage d'une unité). */
export function ClockIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  )
}

export function ChestIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <rect x="3" y="9" width="18" height="11" rx="2" />
      <path d="M3 9a9 9 0 0 1 18 0M3 13.5h18M12 12v3.5" />
    </svg>
  )
}

export function FlagIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M6 21V4" />
      <path d="M6 4h12l-3 4 3 4H6" />
    </svg>
  )
}

/**
 * Cœur : les fautes qu'il reste à commettre dans un test de passage (voir
 * `SessionScreen`). Vidé plutôt que retiré quand il est perdu — le compte
 * total doit rester lisible, sinon on ne sait plus sur combien on joue.
 */
export function HeartIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <svg {...svgProps(props)} fill={filled ? 'currentColor' : 'none'}>
      <path d="M12 20.5 4.6 13a4.7 4.7 0 1 1 7.4-5.7A4.7 4.7 0 1 1 19.4 13z" />
    </svg>
  )
}

export function BookIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
      <path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H19" />
    </svg>
  )
}

/** Haut-parleur, pour écouter la prononciation d'un mot. */
export function SpeakerIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M11 5 6.5 8.5H3.5v7h3L11 19z" />
      <path d="M14.5 9.5a3.5 3.5 0 0 1 0 5" />
      <path d="M17 7a7 7 0 0 1 0 10" />
    </svg>
  )
}

/** Icônes d'unité, référencées par leur nom dans les fichiers YAML. */
const UNIT_ICONS: Record<string, (props: IconProps) => React.ReactElement> = {
  book: BookIcon,
  wave: (props) => (
    <svg {...svgProps(props)}>
      <path d="M7 11V6.5a1.5 1.5 0 0 1 3 0V11m0-1V5a1.5 1.5 0 0 1 3 0v5m0-.5V6a1.5 1.5 0 0 1 3 0v6" />
      <path d="M7 11V9a1.5 1.5 0 0 0-3 0v4a8 8 0 0 0 8 8h1a7 7 0 0 0 7-7v-2" />
    </svg>
  ),
  people: (props) => (
    <svg {...svgProps(props)}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 5.2a3.5 3.5 0 0 1 0 6.6M17.5 14.3A6.5 6.5 0 0 1 21.5 20" />
    </svg>
  ),
  cup: (props) => (
    <svg {...svgProps(props)}>
      <path d="M4 8h13v6a6 6 0 0 1-12 0z" />
      <path d="M17 9.5h1.5a2.5 2.5 0 0 1 0 5H17" />
      <path d="M3 21h16" />
    </svg>
  ),
  clock: (props) => (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5.5l3.5 2" />
    </svg>
  ),
  compass: (props) => (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5.5-5.5 2 2-5.5z" />
    </svg>
  ),
  /** Un « А » cyrillique : la piste qui déchiffre l'alphabet, pas le lexique. */
  letters: (props) => (
    <svg {...svgProps(props)}>
      <path d="M12 4 5.5 20M12 4l6.5 16M8 14h8" />
    </svg>
  ),
  /** Balance à deux plateaux : la morale, l'arbitrage entre des raisons. */
  scale: (props) => (
    <svg {...svgProps(props)}>
      <path d="M12 4v15M6 20h12M5 6h14" />
      <path d="M5 6 2.5 11a3 3 0 0 0 5 0z" />
      <path d="m19 6-2.5 5a3 3 0 0 0 5 0z" />
    </svg>
  ),
  /** Deux cercles noués : ce qui excède le physique, saisi par superposition. */
  infinity: (props) => (
    <svg {...svgProps(props)}>
      <circle cx="9" cy="12" r="5.5" />
      <circle cx="15" cy="12" r="5.5" />
    </svg>
  ),
  /** Palette de peintre, avec ses touches de couleur. */
  palette: (props) => (
    <svg {...svgProps(props)}>
      <path d="M12 4c-5 0-8.5 3.4-8.5 7.6 0 2.7 2 4.4 4.3 4.4h1a1.7 1.7 0 0 1 1.7 1.7c0 .7-.3 1.1-.3 1.8 0 1.1 1 1.5 1.8 1.5 5 0 9-3.8 9-8.5C21 7.6 17 4 12 4z" />
      <circle cx="8.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="8.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="10" r="1" fill="currentColor" stroke="none" />
    </svg>
  ),
  /** Colonne cannelée : la cité, l'architecture du politique. */
  column: (props) => (
    <svg {...svgProps(props)}>
      <path d="M4 4h16M4 20h16M7 7v10M11 7v10M13 7v10M17 7v10" />
    </svg>
  ),
  /** Loupe : l'examen critique d'une prétention à savoir. */
  magnify: (props) => (
    <svg {...svgProps(props)}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m20 20-4.8-4.8" />
    </svg>
  ),
  /** Deux entrées de lexique, un terme puis sa définition en retrait : le glossaire. */
  glossary: (props) => (
    <svg {...svgProps(props)}>
      <path d="M4 5h7M8 9.5h12M4 14.5h7M8 19h12" />
    </svg>
  ),
  /** Feuille au coin corné, couverte de lignes : un texte qu'on étudie mot à mot. */
  page: (props) => (
    <svg {...svgProps(props)}>
      <path d="M6 3h8.5L19 7.5V21H6z" />
      <path d="M14.5 3v4.5H19M9 12h7M9 15.5h7M9 19h4.5" />
    </svg>
  ),
  /** Organigramme, une case qui se divise en deux : le plan d'une œuvre. */
  map: (props) => (
    <svg {...svgProps(props)}>
      <rect x="8.5" y="3" width="7" height="5" rx="1.2" />
      <rect x="3" y="16" width="7" height="5" rx="1.2" />
      <rect x="14" y="16" width="7" height="5" rx="1.2" />
      <path d="M12 8v4M6.5 16v-4h11v4" />
    </svg>
  ),
  /** Ampoule : une thèse, l'idée qu'on défend par des arguments. */
  bulb: (props) => (
    <svg {...svgProps(props)}>
      <path d="M12 3a6.5 6.5 0 0 0-6.5 6.5c0 2.6 1.6 4.2 2.7 5.3.8.8 1.1 1.5 1.1 2.2h5.4c0-.7.3-1.4 1.1-2.2 1.1-1.1 2.7-2.7 2.7-5.3A6.5 6.5 0 0 0 12 3z" />
      <path d="M9.5 20.5h5M10.3 22.5h3.4" />
    </svg>
  ),
}

/** Clé de voûte : une arche dont la pierre centrale tient tout, pour un principe du système. */
export function KeystoneIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M3 20v-6a9 9 0 0 1 18 0v6" />
      <path d="M7 20v-6a5 5 0 0 1 10 0v6" />
      <path d="M10.2 5.2 11 9.1h2l.8-3.9" fill="currentColor" />
    </svg>
  )
}

export function UnitIcon({ name, ...props }: IconProps & { name: string }) {
  const Icon = UNIT_ICONS[name] ?? BookIcon
  return <Icon {...props} />
}

/** Classes Tailwind associées à chaque teinte d'unité (palette `--color-unit-*`, voir `styles.css`). */
export const UNIT_TONES: Record<UnitColor, { bg: string; deep: string; text: string; ring: string }> = {
  teal: { bg: 'bg-unit-teal', deep: 'var(--color-unit-teal-deep)', text: 'text-unit-teal', ring: 'ring-unit-teal' },
  violet: { bg: 'bg-unit-violet', deep: 'var(--color-unit-violet-deep)', text: 'text-unit-violet', ring: 'ring-unit-violet' },
  coral: { bg: 'bg-unit-coral', deep: 'var(--color-unit-coral-deep)', text: 'text-unit-coral', ring: 'ring-unit-coral' },
  amber: { bg: 'bg-unit-amber', deep: 'var(--color-unit-amber-deep)', text: 'text-unit-amber', ring: 'ring-unit-amber' },
  sky: { bg: 'bg-unit-sky', deep: 'var(--color-unit-sky-deep)', text: 'text-unit-sky', ring: 'ring-unit-sky' },
  yellow: { bg: 'bg-unit-yellow', deep: 'var(--color-unit-yellow-deep)', text: 'text-unit-yellow', ring: 'ring-unit-yellow' },
  green: { bg: 'bg-unit-green', deep: 'var(--color-unit-green-deep)', text: 'text-unit-green', ring: 'ring-unit-green' },
  red: { bg: 'bg-unit-red', deep: 'var(--color-unit-red-deep)', text: 'text-unit-red', ring: 'ring-unit-red' },
  orange: { bg: 'bg-unit-orange', deep: 'var(--color-unit-orange-deep)', text: 'text-unit-orange', ring: 'ring-unit-orange' },
  blue: { bg: 'bg-unit-blue', deep: 'var(--color-unit-blue-deep)', text: 'text-unit-blue', ring: 'ring-unit-blue' },
  pink: { bg: 'bg-unit-pink', deep: 'var(--color-unit-pink-deep)', text: 'text-unit-pink', ring: 'ring-unit-pink' },
}
