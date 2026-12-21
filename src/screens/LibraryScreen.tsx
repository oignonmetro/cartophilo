import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import type { LibraryCourse, SubjectGroup, TermEntry, Track, TreatiseEntry, Unit } from '@/content/schema'
import { foldUnits, pruneFolds, shortGroupTitle, type GroupEntry, type SupergroupEntry, type TrackEntry, type UnitEntry } from '@/content/groups'
import { countLabel, courseLabel, isTextUnit, isWorkUnit, itemsOfUnit, unitLetters } from '@/content/course'
import type { LessonProgressMap } from '@/engine/progress'
import {
  dayKey,
  displayedStreak,
  levelFromXp,
  masteryOf,
  unitMastery,
  withoutDeferred,
  type Mastery,
} from '@/engine/progress'
import { buildUnitPath, CATCHUP_ID, deferredOfUnit } from '@/engine/unitPath'
import { dueCards, type CardState } from '@/engine/srs'
import { EMPTY_CARDS, EMPTY_DEFERRED, EMPTY_LESSON_PROGRESS, EMPTY_STEPS, useProgress } from '@/store/progressStore'
import { useCourse } from '@/content/CourseProvider'
import { availableCourses } from '@/content/loader'
import { ProgressRing } from '@/components/ProgressRing'
import { AppSidebar } from '@/components/Sidebar'
import { TRACK_TONES } from '@/components/trackTones'
import { defaultTrackId, opensUnitDirectly, rememberedTrack, rememberTrack } from '@/lib/tracks'
import { useOpenUnit } from '@/lib/useOpenUnit'
import { CoursePicker } from '@/components/CoursePicker'
import { TextSheet } from '@/components/TextSheet'
import { ENNEAD_NUMERALS, acquiredCount } from '@/engine/treatises'
import { PlanSheet } from '@/components/work/PlanSheet'
import { NoteBlocks, TONES, Rich } from '@/components/session/RuleNote'
import { plainInline } from '@/content/notes'
import { ChevronLeftIcon, ClockIcon, FlameIcon, StarIcon, UnitIcon } from '@/components/icons'
import { PrincipleMark } from '@/components/PrincipleMark'

/**
 * Sur ordinateur, un groupe ouvert (voir `Fold`) tient lieu de page : le
 * conteneur qui porte cette classe cache tout ce qui ne le contient pas.
 */
const DRILL_HOST = 'lg:[&:has([data-drill])>:not([data-drill]):not(:has([data-drill]))]:hidden'

/**
 * Cartes en pile sur téléphone, en grille sur ordinateur, avec autant de
 * colonnes que la largeur en admet. Unités seules et groupes y sont des
 * cartes de même gabarit.
 */
const CARD_GRID = `flex flex-col gap-3 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] lg:gap-4 ${DRILL_HOST}`

/** Contenu d'un groupe ouvert : en retrait sous son en-tête sur téléphone, en grille sur ordinateur. */
const FOLD_PANEL =
  'ml-4 flex flex-col gap-2 border-l-2 border-line pl-3 lg:ml-0 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] lg:gap-4 lg:border-l-0 lg:pl-0'

/** Sur ordinateur, les groupes s'ouvrent un par un, en page (voir `Fold`). */
function isWide(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
}

/**
 * Repli d'un groupe.
 *
 * Sur téléphone, un en-tête qui déroule son contenu en dessous, en retrait.
 *
 * Sur ordinateur, une carte comme les autres dans la grille, mais en pile
 * (une seconde tranche sous la carte), avec les premiers titres qu'elle
 * contient. L'ouvrir y entre comme dans un dossier : le groupe prend la place
 * de la liste (voir `DRILL_HOST`), et son en-tête devient un retour. Déplié
 * sur place, un groupe ne trouvait pas sa forme dans une grille : carte trop
 * haute à côté des unités, bloc qui quittait sa place, ou ligne pleine largeur.
 */
/** Un titre d'aperçu de repli, avec le principe que défend l'unité, s'il y a lieu. */
type PreviewItem = string | { title: string; principle?: string }

function Fold({
  open,
  onToggle,
  locked = false,
  tone,
  header,
  preview = [],
  children,
}: {
  open: boolean
  onToggle: () => void
  /** Ouvert d'office, sans pouvoir se replier (recherche dans les sujets). */
  locked?: boolean
  tone: (typeof TRACK_TONES)[string]
  /** Vignette et titre de l'en-tête ; le chevron s'y ajoute. */
  header: React.ReactNode
  /**
   * Titres de ce que contient le groupe, montrés sur sa carte fermée
   * (ordinateur) ; une unité qui défend un principe y garde sa clé de voûte.
   */
  preview?: PreviewItem[]
  children: React.ReactNode
}) {
  const drill = open && !locked
  const block = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (drill && isWide()) block.current?.scrollIntoView({ block: 'start' })
  }, [drill])
  const shown = preview.slice(0, 3)
  const more = preview.length - shown.length

  return (
    <div
      ref={block}
      data-drill={drill ? '' : undefined}
      className={drill ? 'flex flex-col gap-3 lg:col-span-full lg:gap-4' : 'flex flex-col gap-3'}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        disabled={locked}
        className={`card-3d flex w-full flex-col text-left ${
          drill
            ? `${tone.openBorder} lg:rounded-none lg:border-0 lg:bg-transparent lg:shadow-none`
            : 'lg:h-full lg:shadow-[0_4px_0_0_var(--color-line),0_10px_0_-3px_var(--color-line)]'
        }`}
      >
        <span className={drill ? 'flex w-full items-center gap-4 px-4 py-4 lg:px-1 lg:py-0' : 'flex w-full flex-1 items-center gap-4 px-4 py-4'}>
          {drill && (
            <span className="hidden shrink-0 rounded-full p-1 text-ink-faint hover:bg-ink/5 hover:text-ink lg:block" title="Revenir à la liste">
              <ChevronLeftIcon size={24} />
            </span>
          )}
          {header}
          {!locked && (
            <span className={`text-ink-faint transition-transform ${drill ? 'rotate-90 lg:hidden' : '-rotate-90 lg:rotate-180'}`}>
              <ChevronLeftIcon size={20} />
            </span>
          )}
        </span>
        {!drill && shown.length > 0 && (
          <span className="hidden w-full flex-col gap-1.5 border-t-2 border-line px-4 py-3 text-sm text-ink-soft lg:flex">
            {shown.map((item, index) => {
              const { title, principle } = typeof item === 'string' ? { title: item, principle: undefined } : item
              return (
                <span key={index} className="flex items-center gap-2">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.bg}`} />
                  <span className="truncate">
                    <Rich text={title} />
                  </span>
                  <PrincipleMark principle={principle} size={14} className={`-ml-1 shrink-0 ${tone.text}`} />
                </span>
              )
            })}
            {more > 0 && (
              <span className="pl-3.5 font-bold text-ink-faint">
                et {more} autre{more > 1 ? 's' : ''}
              </span>
            )}
          </span>
        )}
      </button>

      {open && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.15 }} className={`${FOLD_PANEL} ${DRILL_HOST}`}>
          {children}
        </motion.div>
      )}
    </div>
  )
}

/** Groupes dépliés, par piste, le temps de la session (même raison que `rememberedTrack`). */
const openGroupsMemory = new Map<string, Set<string>>()

/** Avancement d'une unité sur son parcours, pour la carte de la bibliothèque. */
function doneNodes(
  unit: Unit,
  lessons: LessonProgressMap,
  steps: Record<string, number>,
  deferred: number,
): { count: number; total: number } {
  // Le rattrapage compte comme une étape à faire tant qu'il existe : remettre
  // une carte à plus tard ne fait pas avancer l'unité.
  const path = buildUnitPath(unit, lessons, steps, deferred)
  return { count: path.filter((node) => node.status === 'done').length, total: path.length }
}

/** Initiale (sans accent, en capitale) du titre d'une unité, d'un groupe ou d'un grand groupe. */
function initialOf(entry: TrackEntry<Unit>): string | null {
  const title = entry.kind === 'group' ? entry.group : entry.kind === 'supergroup' ? entry.title : entry.unit.title
  const first = title.normalize('NFD').replace(/\p{M}/gu, '').match(/\p{L}/u)
  return first ? first[0]!.toUpperCase() : null
}

/**
 * Titre thématique de chaque Ennéade, dans la progression voulue par
 * Porphyre en organisant les cinquante-quatre traités : des questions
 * morales et anthropologiques les plus accessibles (Ennéade I), au monde
 * sensible et aux principes qui le régissent (II et III), puis aux trois
 * hypostases supra-sensibles de plus en plus élusives, l'âme (IV),
 * l'intellect (V) et l'Un (VI), le principe le plus haut d'où procède toute
 * la réalité sensible.
 */
const ENNEAD_TITLES = [
  'Morale et anthropologie',
  'Le monde sensible',
  'Le monde sensible',
  "L'âme",
  "L'intellect",
  "L'Un",
] as const

/** Entrées d'un index (voir `treatiseEntrySchema`), groupées par Ennéade et triées dans l'ordre de Porphyre. */
function groupEntries(entries: readonly TreatiseEntry[]): { ennead: number; entries: TreatiseEntry[] }[] {
  const byEnnead = new Map<number, TreatiseEntry[]>()
  for (const entry of entries) {
    const bucket = byEnnead.get(entry.ennead) ?? []
    bucket.push(entry)
    byEnnead.set(entry.ennead, bucket)
  }
  return [...byEnnead.entries()]
    .sort(([a], [b]) => a - b)
    .map(([ennead, group]) => ({
      ennead,
      entries: group.slice().sort((a, b) => a.numberInEnnead - b.numberInEnnead),
    }))
}

/**
 * Regroupement par ordre chronologique de rédaction, d'après la publication
 * GF : les traités 1 à 6, 7 à 21, etc. (le rang `chrono` de chaque entrée).
 */
const CHRONO_GROUPS = [
  [1, 6],
  [7, 21],
  [22, 26],
  [27, 29],
  [30, 37],
  [38, 41],
  [42, 44],
  [45, 50],
  [51, 54],
] as const

/** Couvertures GF, recadrées sur le cercle d'ondes (même taille, centré) : une vignette par groupe chronologique. */
const CHRONO_COVERS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../assets/covers/chrono-*.webp', { eager: true, import: 'default' })).map(
    ([path, url]) => [/chrono-(.+)\.webp$/.exec(path)![1]!, url],
  ),
)

type TreatiseOrder = 'porphyry' | 'chrono'

interface TreatiseGroup {
  key: string
  /** Pastille de l'en-tête : le chiffre romain de l'Ennéade, ou la fourchette de rangs. */
  badge: string
  /** Vignette à la place de la pastille, quand il y en a une. */
  cover?: string
  title: string
  entries: TreatiseEntry[]
}

function groupEntriesChrono(entries: readonly TreatiseEntry[]): TreatiseGroup[] {
  return CHRONO_GROUPS.map(([from, to]) => ({
    key: `chrono-${from}-${to}`,
    badge: `${from}-${to}`,
    cover: CHRONO_COVERS[`${from}-${to}`],
    title: `Traités ${from}-${to}`,
    entries: entries.filter((entry) => entry.chrono >= from && entry.chrono <= to).sort((a, b) => a.chrono - b.chrono),
  })).filter((group) => group.entries.length > 0)
}

const TREATISE_ORDER_KEY = 'cartophilo.treatise-order'

function savedTreatiseOrder(): TreatiseOrder {
  try {
    return localStorage.getItem(TREATISE_ORDER_KEY) === 'porphyry' ? 'porphyry' : 'chrono'
  } catch {
    return 'chrono'
  }
}

/**
 * Écran d'accueil des cours en accès libre.
 *
 * Trois onglets — vocabulaire, grammaire, conjugaison — chacun avec sa
 * couleur. Rien n'est verrouillé : à la place du parcours, un anneau de
 * maîtrise par unité indique où l'on en est, et les unités s'ouvrent en
 * accordéon pour éviter un niveau de navigation supplémentaire.
 */

export function LibraryScreen({ course }: { course: LibraryCourse }) {
  const navigate = useNavigate()
  const { manifest, switchCourse } = useCourse()
  const lessons = useProgress((state) => state.lessons[course.id] ?? EMPTY_LESSON_PROGRESS)
  const steps = useProgress((state) => state.steps[course.id] ?? EMPTY_STEPS)
  const treatiseProgress = useProgress((state) => state.treatises[course.id])
  const allCards = useProgress((state) => state.cards[course.id] ?? EMPTY_CARDS)
  const deferred = useProgress((state) => state.deferred[course.id] ?? EMPTY_DEFERRED)
  // Les cartes remises à plus tard ne comptent ni dans les anneaux de
  // maîtrise ni dans les révisions dues, jusqu'à leur rattrapage.
  const cards = useMemo(() => withoutDeferred(allCards, deferred), [allCards, deferred])
  const deferredIn = (unit: Unit) => deferredOfUnit(unit, deferred).length
  const xp = useProgress((state) => state.xp)
  const streak = useProgress((state) => state.streak)

  const [activeTrackId, setActiveTrackId] = useState(
    () => rememberedTrack(course.id, course.tracks) ?? defaultTrackId(course.tracks),
  )
  const [pickerOpen, setPickerOpen] = useState(false)
  const pickableCourses = useMemo(() => availableCourses(manifest), [manifest])

  // `course` change de référence quand on bascule de niveau : l'onglet actif
  // se réinitialise plutôt que de garder celui (potentiellement inexistant)
  // du cours précédent.
  useEffect(() => {
    setActiveTrackId(rememberedTrack(course.id, course.tracks) ?? defaultTrackId(course.tracks))
  }, [course.id])

  // Les replis de groupe (voir `content/groups.ts`) partent fermés, et se
  // réinitialisent au changement de piste plutôt que de garder ouvert un
  // groupe qu'on ne reverra qu'en y revenant plus tard.
  const groupsKey = `${course.id}/${activeTrackId}`
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set(openGroupsMemory.get(groupsKey)))
  useEffect(() => {
    setOpenGroups(new Set(openGroupsMemory.get(groupsKey)))
  }, [groupsKey])
  const toggleGroup = (group: string, parent?: string) => {
    setOpenGroups((current) => {
      // Sur ordinateur, un groupe ouvert tient lieu de page : un seul à la fois.
      // Un groupe pris dans un grand groupe le laisse ouvert.
      const next = new Set(isWide() ? (parent ? [parent] : []) : current)
      if (current.has(group)) next.delete(group)
      else next.add(group)
      openGroupsMemory.set(groupsKey, next)
      return next
    })
  }

  // Fiche ouverte d'un index de référence (voir `TreatiseIndexView`) : nulle
  // hors d'une telle piste, réinitialisée au changement de piste comme les
  // replis ci-dessus.
  const [openTreatise, setOpenTreatise] = useState<TreatiseEntry | null>(null)
  useEffect(() => {
    setOpenTreatise(null)
  }, [activeTrackId])

  // Texte intégral ouvert d'une unité de texte (voir `TextSheet`).
  const [openText, setOpenText] = useState<Unit | null>(null)
  // Rappels ouverts d'une unité-œuvre (voir `PlanSheet`).
  const [openPlan, setOpenPlan] = useState<Unit | null>(null)

  /**
   * Ce qu'une unité donne à lire hors exercice : son texte intégral, ou pour
   * une unité-œuvre ses rappels, s'il en a.
   */
  const readerOf = (unit: Unit) =>
    isWorkUnit(unit)
      ? unit.work.recaps.length > 0
        ? { label: 'Lire le plan', icon: 'page', onRead: () => setOpenPlan(unit) }
        : undefined
      : isTextUnit(unit)
        ? { label: 'Lire le texte', icon: 'page', onRead: () => setOpenText(unit) }
        : undefined

  const openUnit = useOpenUnit(course)

  // Une piste à une seule unité n'a rien à choisir en son sein : cliquer son
  // onglet mène directement à l'unité plutôt que
  // d'afficher une liste à un seul élément qu'il faudrait rouvrir tout de
  // suite. Ce n'est donc jamais l'onglet actif — `defaultTrackId` l'exclut.
  const selectTrack = (id: string) => {
    const target = course.tracks.find((candidate) => candidate.id === id)
    if (target && opensUnitDirectly(target)) {
      openUnit(target.units[0]!)
      return
    }
    setActiveTrackId(id)
    rememberTrack(course.id, id)
  }

  const track = course.tracks.find((candidate) => candidate.id === activeTrackId) ?? course.tracks[0]!
  const tone = TRACK_TONES[track.color] ?? TRACK_TONES.teal

  const { level } = levelFromXp(xp)
  const currentStreak = displayedStreak(streak, dayKey(Date.now()))

  const trackItemIds = useMemo(
    () => track.units.flatMap((unit) => itemsOfUnit(unit).map((item) => item.id)),
    [track],
  )
  const trackMastery = useMemo(() => masteryOf(trackItemIds, cards), [trackItemIds, cards])

  // Toutes pistes confondues : mélanger vocabulaire, grammaire et
  // conjugaison ancre mieux qu'une révision par nature d'exercice. `cards`
  // est déjà restreint au cours affiché.
  const due = useMemo(() => dueCards(Object.values(cards), Date.now()).length, [cards])

  const unitCard = (unit: Unit, compact = false) => (
    <UnitCard
      key={unit.id}
      unit={unit}
      tone={tone}
      mastery={unitMastery(unit, cards)}
      done={doneNodes(unit, lessons, steps, deferredIn(unit))}
      deferred={deferredIn(unit)}
      onCatchUp={() => navigate(`/etape/${unit.id}/${CATCHUP_ID}`)}
      onOpen={() => openUnit(unit)}
      reader={readerOf(unit)}
      onReadNotes={hasSeveralNotes(unit) ? () => navigate(`/fiches/${unit.id}`) : undefined}
      compact={compact}
    />
  )

  /** Une unité ou un groupe ; `parent`, le grand groupe qui le contient. */
  const foldCard = (entry: UnitEntry<Unit> | GroupEntry<Unit>, parent?: { key: string; title: string }) =>
    entry.kind === 'unit' ? (
      unitCard(entry.unit, Boolean(parent))
    ) : (
      <GroupSection
        key={entry.group}
        group={parent ? shortGroupTitle(entry.group, parent.title) : entry.group}
        units={entry.units}
        preview={entry.units.map((unit) => ({ title: unit.title, principle: unit.principle }))}
        tone={tone}
        cards={cards}
        open={openGroups.has(entry.group)}
        onToggle={() => toggleGroup(entry.group, parent?.key)}
      >
        {entry.units.map((unit) => unitCard(unit, true))}
      </GroupSection>
    )

  const supergroupCard = (entry: SupergroupEntry<Unit>) => {
    const key = `supergroup:${entry.title}`
    return (
      <GroupSection
        key={key}
        group={entry.title}
        units={entry.units}
        groups={entry.entries.length}
        preview={entry.entries.map((each) =>
          each.kind === 'group' ? shortGroupTitle(each.group, entry.title) : each.unit.title,
        )}
        tone={tone}
        cards={cards}
        open={openGroups.has(key)}
        onToggle={() => toggleGroup(key)}
      >
        {entry.entries.map((each) => foldCard(each, { key, title: entry.title }))}
      </GroupSection>
    )
  }

  const unitList = (
    // Unités seules et en-têtes de groupe (voir `GroupSection`) partagent la
    // même grille : ce sont des cartes de même gabarit.
    <div className={CARD_GRID}>
      {pruneFolds(foldUnits(track.units, track.supergroups)).map((entry, index, entries) => {
        // Piste Glossaire : une initiale suivie d'un trait, quand elle change.
        const glossary = track.id === 'glossaire'
        const letter = glossary ? initialOf(entry) : null
        const before = glossary && index > 0 ? initialOf(entries[index - 1]!) : null
        const heading =
          letter && letter !== before ? (
            <div className="flex items-center gap-3 pt-2 lg:col-span-full">
              <span className={`text-lg font-black ${tone.text}`}>{letter}</span>
              <span className="h-0.5 flex-1 rounded-full bg-line" />
            </div>
          ) : null
        const card = entry.kind === 'supergroup' ? supergroupCard(entry) : foldCard(entry)
        return heading ? (
          <Fragment key={`bloc-${index}`}>
            {heading}
            {card}
          </Fragment>
        ) : (
          card
        )
      })}
    </div>
  )

  return (
    <div className="flex h-full">
      <AppSidebar activeTrackId={track.id} onSelectTrack={selectTrack} />
      <div className="relative mx-auto flex h-full w-full max-w-md min-w-0 flex-col overflow-hidden md:max-w-3xl lg:max-w-none lg:flex-1">
        {/* Sur ordinateur, le panneau latéral porte tout ce que dit cet en-tête. */}
        <header className="sticky top-0 z-20 shrink-0 border-b-2 border-line bg-cream/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-2">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              aria-label={`${courseLabel(course)}, changer de niveau`}
              className="flex items-center gap-2 rounded-full py-1 pr-2 pl-1 transition-colors hover:bg-ink/5 active:bg-ink/10"
            >
              <span className="text-2xl" aria-hidden>
                {course.flag}
              </span>
              {course.level && (
                <span className="rounded-full bg-scrim px-2 py-0.5 text-[0.65rem] font-black tracking-wide text-white">
                  {course.level}
                </span>
              )}
              <ChevronLeftIcon size={14} className="-rotate-90 text-ink-faint" />
            </button>
            <div className="flex items-center gap-4 text-sm font-extrabold">
              <button
                type="button"
                onClick={() => navigate('/accueil')}
                aria-label="Accueil : dernières unités en cours"
                className="text-ink-faint hover:text-ink"
              >
                <UnitIcon name="clock" size={22} />
              </button>
              <span className="flex items-center gap-1 text-coral">
                <FlameIcon size={20} /> {currentStreak}
              </span>
              <button
                type="button"
                onClick={() => navigate('/profil')}
                className="rounded-full bg-violet px-3 py-1 text-white"
              >
                Niv. {level}
              </button>
            </div>
          </div>

          <TrackTabs tracks={course.tracks} activeId={track.id} onSelect={selectTrack} />
        </header>

        <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-4 pb-16 [&>*]:shrink-0 md:px-2 lg:gap-4 lg:px-8 lg:pt-6 lg:pb-28">
          {/* Le rappel de révision à droite du titre, petit : c'est l'action du
              jour, celle qui fait revenir ce qui a été appris, mais elle ne doit
              pas prendre la forme d'une carte d'unité. Elle vaut pour toutes
              les pistes à la fois — mélanger les natures d'exercices vaut mieux
              que réviser le vocabulaire d'un bloc. */}
          <div className="flex items-center justify-between gap-3">
            <TrackTitle track={track} tone={tone} />
            {due > 0 && (
              <span className="lg:hidden">
                <ReviewCallout due={due} onReview={() => navigate('/revision')} />
              </span>
            )}
          </div>

          <TrackSummary track={track} known={trackMastery.known} seen={trackMastery.seen} />

          {track.entries ? (
            <TreatiseIndexView
              entries={track.entries}
              tone={tone}
              openGroups={openGroups}
              onToggleGroup={toggleGroup}
              onOpenTreatise={setOpenTreatise}
              unitMasteryOf={(unitId) => {
                const unit = track.units.find((each) => each.id === unitId)
                return unit ? unitMastery(unit, cards) : undefined
              }}
            />
          ) : track.subjects ? (
            <SubjectsView
              groups={track.subjects}
              tone={tone}
              openGroups={openGroups}
              onToggleGroup={toggleGroup}
              onOpenUnit={(unitId) => {
                const unit = track.units.find((each) => each.id === unitId)
                if (unit) openUnit(unit)
              }}
              unitMasteryOf={(unitId) => {
                const unit = track.units.find((each) => each.id === unitId)
                return unit ? unitMastery(unit, cards) : undefined
              }}
            >
              {track.units.length > 0 ? unitList : undefined}
            </SubjectsView>
          ) : track.units.length === 0 ? (
            <EmptyTrack tone={tone} />
          ) : track.id === 'glossaire' ? (
            <GlossarySearch key={course.id} units={track.units} terms={track.terms ?? []} list={unitList}>
              {(units) => (
                <div className={CARD_GRID}>
                  {units.map((unit) => (
                    <UnitCard
                      key={unit.id}
                      unit={unit}
                      tone={tone}
                      mastery={unitMastery(unit, cards)}
                      done={doneNodes(unit, lessons, steps, deferredIn(unit))}
                      deferred={deferredIn(unit)}
                      onCatchUp={() => navigate(`/etape/${unit.id}/${CATCHUP_ID}`)}
                      onOpen={() => openUnit(unit)}
                      reader={readerOf(unit)}
                      onReadNotes={hasSeveralNotes(unit) ? () => navigate(`/fiches/${unit.id}`) : undefined}
                    />
                  ))}
                </div>
              )}
            </GlossarySearch>
          ) : (
            unitList
          )}

        </main>

        {/* Le repérage général (voir `TreatiseTrainRoute`) : un bouton rond posé
            dans l'angle bas droit de l'écran, hors de la zone qui défile — il ne
            bouge pas avec la liste, et ne se range pas parmi ses cartes. */}
        {track.entries && (
          <TreatiseTrainButton
            acquired={acquiredCount(track.entries, treatiseProgress ?? {})}
            total={track.entries.length}
            tone={tone}
            onClick={() => navigate('/reperage')}
          />
        )}
        {/* Le grand exercice de révision du glossaire : le même bouton, sur les
            notions qui ont leur définition (voir `termEntrySchema`). */}
        {track.terms && track.terms.length > 0 && (
          <TreatiseTrainButton
            acquired={acquiredCount(track.terms, treatiseProgress ?? {})}
            total={track.terms.length}
            tone={tone}
            label="Réviser le glossaire"
            unit="notions maîtrisées"
            onClick={() => navigate('/glossaire-revision')}
          />
        )}

        {/* Le repérage des unités-textes : chaque titre à son passage. */}
        {track.texts && track.texts.length > 0 && (
          <TreatiseTrainButton
            acquired={acquiredCount(track.texts, treatiseProgress ?? {})}
            total={track.texts.length}
            tone={tone}
            label="Se repérer dans les textes"
            unit="textes maîtrisés"
            onClick={() => navigate('/textes-reperage')}
          />
        )}

        <AnimatePresence>
          {pickerOpen && (
            <CoursePicker
              courses={pickableCourses}
              activeId={course.id}
              onSelect={switchCourse}
              onClose={() => setPickerOpen(false)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {openTreatise && (
            <TreatiseSheet
              entry={openTreatise}
              unit={track.units.find((unit) => unit.id === openTreatise.unit)}
              mastery={(() => {
                const unit = track.units.find((each) => each.id === openTreatise.unit)
                return unit ? unitMastery(unit, cards) : undefined
              })()}
              onOpenUnit={(unit) => {
                setOpenTreatise(null)
                openUnit(unit)
              }}
              onClose={() => setOpenTreatise(null)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>{openText && <TextSheet unit={openText} onClose={() => setOpenText(null)} />}</AnimatePresence>

        <AnimatePresence>{openPlan && <PlanSheet unit={openPlan} onClose={() => setOpenPlan(null)} />}</AnimatePresence>
      </div>
    </div>
  )
}

/**
 * Onglets à icône seule : un libellé sous chaque icône se tronquait dès
 * qu'un cours avait plus de trois ou quatre pistes (« LA MÉ... »,
 * « L'ÉPIS... » sur les six domaines du hors-programme). Le titre complet
 * de la piste active s'affiche ailleurs, une seule fois, au lieu de se
 * répéter en miniature illisible sous chaque icône (voir `TrackTitle`).
 */
function TrackTabs({
  tracks,
  activeId,
  onSelect,
}: {
  tracks: Track[]
  activeId: string
  onSelect: (id: string) => void
}) {
  return (
    <div className="flex gap-1 px-3 pb-2" role="tablist">
      {tracks.map((track) => {
        const tone = TRACK_TONES[track.color] ?? TRACK_TONES.teal
        const active = track.id === activeId
        return (
          <Fragment key={track.id}>
            {/* Isole un sous-ensemble de pistes plutôt que de les distinguer
                par la couleur ou l'ordre seuls — la morale, par exemple,
                reste aussi à l'oral quand les autres pistes du hors-programme
                n'y sont pas. */}
            {track.dividerBefore && <span aria-hidden className="my-2 w-px shrink-0 bg-line" />}
            <button
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={track.title}
              onClick={() => onSelect(track.id)}
              className="relative min-w-0 flex-1 rounded-xl px-2 py-2.5 text-center"
            >
              {/* La pilule glisse d'un onglet à l'autre : le changement se voit sans clignoter. */}
              {active && (
                <motion.span
                  layoutId="track-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className={`absolute inset-0 rounded-xl ${tone.soft} border-2 ${tone.border}`}
                />
              )}
              <span className={`relative flex items-center justify-center ${active ? tone.text : 'text-ink-faint'}`}>
                <UnitIcon name={track.icon} size={22} />
              </span>
            </button>
          </Fragment>
        )
      })}
    </div>
  )
}

/**
 * Titre de la piste active, affiché une seule fois au-dessus de son contenu
 * — ce que l'icône seule, dans l'onglet, ne dit plus (voir `TrackTabs`).
 */
function TrackTitle({ track, tone }: { track: Track; tone: (typeof TRACK_TONES)[string] }) {
  return (
    <AnimatePresence mode="wait">
      <motion.h2
        key={track.id}
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        className={`px-1 text-lg font-extrabold lg:text-2xl ${tone.text}`}
      >
        {track.title}
      </motion.h2>
    </AnimatePresence>
  )
}

/** Piste sans la moindre unité : le niveau existe, son contenu arrive encore. */
function EmptyTrack({ tone }: { tone: (typeof TRACK_TONES)[string] }) {
  return (
    <section
      className={`flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed ${tone.border} px-6 py-10 text-center`}
    >
      <span className={`flex h-12 w-12 items-center justify-center rounded-full ${tone.soft} ${tone.text}`}>
        <UnitIcon name="clock" size={24} />
      </span>
      <p className="text-sm font-extrabold text-ink">Cette piste est en préparation</p>
      <p className="max-w-xs text-xs text-ink-soft">
        Les premières leçons arrivent bientôt. En attendant, une autre piste ou un autre niveau vous attend.
      </p>
    </section>
  )
}

/**
 * Appel à réviser, en tête d'écran.
 *
 * C'est le cœur du système : les leçons font découvrir, les révisions font
 * revenir et approfondir. Tant qu'elles restaient un bouton discret au fond
 * d'un panneau de piste, l'app n'était qu'une liste de leçons à cocher.
 *
 * Toujours en amber, jamais dans la teinte de la piste active : la révision
 * mélange les trois pistes (voir plus haut), un ton fixe le dit d'un coup
 * d'œil. Le teal d'origine coïncidait par hasard avec l'onglet Vocabulaire
 * actif au premier lancement et jurait dès qu'on passait sur Grammaire
 * (violet) ou Conjugaison (sky) — amber n'est jamais la couleur d'une piste,
 * et c'est déjà celle de l'XP dans l'en-tête.
 */
function ReviewCallout({ due, onReview }: { due: number; onReview: () => void }) {
  return (
    <button
      type="button"
      onClick={onReview}
      title={`${due} élément${due > 1 ? 's' : ''} à réviser : les revoir maintenant, c'est ce qui les fera tenir`}
      className="flex shrink-0 items-center gap-1.5 rounded-full border-2 border-amber bg-amber/10 py-1 pr-3 pl-1.5 text-xs font-black tracking-wide text-amber uppercase"
    >
      <StarIcon filled size={16} />
      Réviser
      <span className="rounded-full bg-amber px-1.5 py-px text-[0.65rem] text-white">{due}</span>
    </button>
  )
}

/**
 * Sous-titre de la piste, en tête de liste des unités.
 *
 * Portait autrefois un anneau de progression dans un pavé teinté arrondi —
 * exactement la forme des cartes d'unité juste en dessous, sans en avoir
 * l'affordance (pas de flèche, rien à ouvrir). Ça se lisait comme une carte
 * cassée plutôt qu'un résumé volontaire, surtout à 0 % où l'anneau reste
 * vide. Un simple texte, sans cadre, ne laisse plus ce doute — et il
 * n'apparaît que s'il y a effectivement quelque chose à résumer : tant que
 * rien n'a été ni vu ni su dans la piste, l'onglet au-dessus suffit.
 */
function TrackSummary({ track, known, seen }: { track: Track; known: number; seen: number }) {
  if (!track.subtitle || (known === 0 && seen === 0)) return null
  return <p className="px-1 text-sm leading-snug font-extrabold text-ink">{track.subtitle}</p>
}

/** L'unité a-t-elle au moins un rappel à relire ? */
/**
 * Le lecteur de fiches n'a d'intérêt que pour plusieurs fiches : avec une
 * seule, on l'ouvre en touchant directement l'unité.
 */
function hasSeveralNotes(unit: Unit): boolean {
  return unit.lessons.filter((lesson) => 'notes' in lesson && Boolean(lesson.notes?.trim())).length > 1
}

function UnitCard({
  unit,
  tone,
  mastery,
  done,
  deferred = 0,
  onCatchUp,
  onOpen,
  reader,
  onReadNotes,
  compact = false,
}: {
  unit: Unit
  tone: (typeof TRACK_TONES)[string]
  mastery: { known: number; seen: number; total: number; ratio: number }
  /** Étapes franchies sur le parcours de l'unité, et total. */
  done: { count: number; total: number }
  /** Cartes de l'unité remises à plus tard, en attente de rattrapage. */
  deferred?: number
  /**
   * Ouvre le rattrapage tout de suite, sans attendre la fin du parcours :
   * c'est ainsi qu'on revient sur un report quand on le souhaite.
   */
  onCatchUp?: () => void
  onOpen: () => void
  /**
   * Ce que l'unité donne à lire hors exercice, s'il y a lieu : le texte
   * intégral d'une unité de texte (voir `TextSheet`), les rappels d'une
   * unité-œuvre (voir `PlanSheet`).
   */
  reader?: { label: string; icon: string; onRead: () => void }
  /** Ouvre le lecteur de fiches (voir `NotesReaderScreen`), quand l'unité a des rappels. */
  onReadNotes?: () => void
  /**
   * Unité membre d'un groupe déplié (voir `GroupSection`) : une carte plus
   * discrète (relief atténué, padding et texte resserrés, anneau plus
   * petit) que celle d'une unité seule dans la liste, pour qu'on la
   * reconnaisse d'un coup d'œil comme une sous-case de son groupe plutôt
   * qu'une unité de même rang.
   */
  compact?: boolean
}) {
  // Pour une unité d'alphabet, les lettres qu'elle enseigne disent mieux ce
  // qui attend l'apprenant qu'une phrase de description — elles remplacent
  // le sous-titre plutôt que de s'y ajouter.
  const subtitle = unitLetters(unit) ?? unit.subtitle

  return (
    <section
      className={
        compact
          ? 'flex flex-col overflow-hidden rounded-2xl border-2 border-line/60 bg-ink/[0.03]'
          : 'card-3d flex flex-col overflow-hidden'
      }
    >
      <button
        type="button"
        onClick={onOpen}
        disabled={unit.lessons.length === 0}
        // `flex-1` : dans la grille, une carte s'étire à la hauteur de sa
        // rangée, et ses boutons du bas restent en bas.
        className={`flex w-full flex-1 items-center gap-4 text-left disabled:cursor-default ${compact ? 'px-3 py-3' : 'px-4 py-4'}`}
      >
        <ProgressRing
          ratio={mastery.ratio}
          seenRatio={mastery.total === 0 ? 0 : mastery.seen / mastery.total}
          color={tone.css}
          size={compact ? 36 : 44}
        />
        <span className="flex-1">
          {/* `unit.level` (B2.1/B2.2) reste dans les données mais n'est plus
              affiché : c'était une convention maison, pas une échelle
              officielle, et son badge prêtait à confusion avec le CECRL. */}
          <span className={`leading-tight font-extrabold ${compact ? 'text-sm' : 'text-base'}`}>
            <Rich text={unit.title} />
            <PrincipleMark principle={unit.principle} size={compact ? 14 : 16} className={tone.text} />
          </span>
          {subtitle && (
            <span className="mt-0.5 block text-xs text-ink-soft">
              <Rich text={subtitle} />
            </span>
          )}
          <span className={`mt-0.5 block text-xs font-bold ${done.count > 0 ? tone.text : 'text-ink-faint'}`}>
            {unit.lessons.length === 0
              ? 'À rédiger'
              : `${done.count} / ${done.total} étapes · ${countLabel(unit.kind, mastery.total)}`}
          </span>
        </span>
        {unit.lessons.length > 0 && (
          <span className="-rotate-180 text-ink-faint">
            <ChevronLeftIcon size={compact ? 16 : 20} />
          </span>
        )}
      </button>
      {deferred > 0 && onCatchUp && (
        <button
          type="button"
          onClick={onCatchUp}
          title="Reprendre maintenant les cartes remises à plus tard"
          className={`flex w-full items-center justify-center gap-2 border-t-2 border-line py-2.5 text-xs font-black tracking-wide uppercase ${tone.text} transition-colors hover:bg-ink/5`}
        >
          <ClockIcon size={16} />
          Rattraper {deferred === 1 ? 'la carte remise' : `les ${deferred} cartes remises`} à plus tard
        </button>
      )}
      {(reader || onReadNotes) && (
        <div className="flex border-t-2 border-line">
          {reader && (
            <button
              type="button"
              onClick={reader.onRead}
              className={`flex flex-1 items-center justify-center gap-2 py-2.5 text-xs font-black tracking-wide uppercase ${tone.text} transition-colors hover:bg-ink/5`}
            >
              <UnitIcon name={reader.icon} size={16} />
              {reader.label}
            </button>
          )}
          {onReadNotes && (
            <button
              type="button"
              onClick={onReadNotes}
              className={`flex flex-1 items-center justify-center gap-2 py-2.5 text-xs font-black tracking-wide uppercase ${tone.text} transition-colors hover:bg-ink/5 ${
                reader ? 'border-l-2 border-line' : ''
              }`}
            >
              <UnitIcon name="book" size={16} />
              Lire les fiches
            </button>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * Repli d'unités qui partagent un même `group`, ou de groupes réunis en un
 * grand groupe (voir `content/groups.ts`) : un
 * en-tête au même gabarit qu'une carte d'unité, qui déroule ses unités en
 * dessous plutôt que de les étaler toutes dans la liste — utile dès qu'une
 * piste couvre plusieurs unités sur un même auteur ou une même œuvre.
 */
function GroupSection({
  group,
  units,
  groups,
  preview,
  tone,
  cards,
  open,
  onToggle,
  children,
}: {
  group: string
  units: Unit[]
  /** Nombre de groupes réunis, pour un grand groupe. */
  groups?: number
  /** Titres de ce que contient le repli (voir `Fold`). */
  preview: PreviewItem[]
  tone: (typeof TRACK_TONES)[string]
  cards: Record<string, CardState>
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  const itemIds = useMemo(() => units.flatMap((unit) => itemsOfUnit(unit).map((item) => item.id)), [units])
  const mastery = masteryOf(itemIds, cards)

  return (
    // Empilées dans leur repli, les unités se lisent comme des sous-cases de
    // leur groupe ; `compact` sur `UnitCard` (voir plus haut) les distingue en
    // plus par un relief atténué.
    <Fold
      open={open}
      onToggle={onToggle}
      tone={tone}
      preview={preview}
      header={
        <>
          <ProgressRing
            ratio={mastery.ratio}
            seenRatio={mastery.total === 0 ? 0 : mastery.seen / mastery.total}
            color={tone.css}
          />
          <span className="flex-1">
            <span className="text-base leading-tight font-extrabold">{group}</span>
            <span className="mt-0.5 block text-xs font-bold text-ink-faint">
              {groups ? `${groups} groupes · ` : ''}
              {units.length} unité{units.length > 1 ? 's' : ''} · {countLabel(units[0]!.kind, mastery.total)}
            </span>
          </span>
        </>
      }
    >
      {children}
    </Fold>
  )
}

/**
 * Piste-index de référence (voir Plotin, Repérage) : une liste plate
 * d'entrées cliquables, groupées par Ennéade en replis, même gabarit que
 * `GroupSection` mais sans anneau de maîtrise ni révision espacée, ces
 * entrées n'étant pas des cartes pratiquées (voir `treatiseEntrySchema`).
 * Cliquer une entrée ouvre sa fiche (voir `TreatiseSheet`), d'où se lance
 * le cours du traité quand il en a un (`unit`) : l'entrée le signale.
 */
function TreatiseIndexView({
  entries,
  tone,
  openGroups,
  onToggleGroup,
  onOpenTreatise,
  unitMasteryOf,
}: {
  entries: readonly TreatiseEntry[]
  tone: (typeof TRACK_TONES)[string]
  openGroups: Set<string>
  onToggleGroup: (group: string) => void
  onOpenTreatise: (entry: TreatiseEntry) => void
  /** Maîtrise du cours d'un traité, d'après l'id de son unité (`undefined` si l'unité est introuvable). */
  unitMasteryOf: (unitId: string) => Mastery | undefined
}) {
  const [order, setOrder] = useState<TreatiseOrder>(savedTreatiseOrder)
  const chooseOrder = (next: TreatiseOrder) => {
    setOrder(next)
    try {
      localStorage.setItem(TREATISE_ORDER_KEY, next)
    } catch {
      // Réglage facultatif : sans stockage, on retombe sur l'ordre de Porphyre.
    }
  }
  const groups = useMemo<TreatiseGroup[]>(
    () =>
      order === 'chrono'
        ? groupEntriesChrono(entries)
        : groupEntries(entries).map(({ ennead, entries: group }) => ({
            key: `ennead-${ennead}`,
            badge: ENNEAD_NUMERALS[ennead - 1]!,
            title: ENNEAD_TITLES[ennead - 1]!,
            entries: group,
          })),
    [entries, order],
  )

  return (
    <div className={CARD_GRID}>
      {/* Deux lectures du même index : l'ordre de Porphyre (les Ennéades) ou
          l'ordre de rédaction, regroupé comme dans l'édition GF. */}
      <div
        className="flex gap-0.5 self-center rounded-xl border-2 border-line p-1 lg:col-span-full lg:justify-self-start"
        role="group"
        aria-label="Ordre des traités"
      >
        {(
          [
            ['chrono', 'Ordre chronologique'],
            ['porphyry', 'Ennéades'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={order === value}
            onClick={() => chooseOrder(value)}
            className={`rounded-lg px-3 py-1 text-xs font-extrabold transition-colors ${
              order === value ? `${tone.bg} text-white` : 'text-ink-faint hover:text-ink-soft'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {groups.map(({ key, badge, cover, title, entries: group }) => {
        const open = openGroups.has(key)
        return (
          <Fold
            key={key}
            open={open}
            onToggle={() => onToggleGroup(key)}
            tone={tone}
            preview={group.map((entry) => entry.title)}
            header={
              <>
                {cover ? (
                  <img src={cover} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-line" />
                ) : (
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tone.soft} font-black ${tone.text} ${
                      badge.length > 3 ? 'text-[0.65rem]' : 'text-sm'
                    }`}
                  >
                    {badge}
                  </span>
                )}
                <span className="flex-1">
                  <span className="text-base leading-tight font-extrabold">{title}</span>
                  <span className="mt-0.5 block text-xs font-bold text-ink-faint">
                    {group.length} traité{group.length > 1 ? 's' : ''}
                  </span>
                </span>
              </>
            }
          >
            {group.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => onOpenTreatise(entry)}
                className="flex w-full items-center gap-3 rounded-2xl border-2 border-line/60 bg-ink/[0.03] px-3 py-2.5 text-left"
              >
                <span className={`shrink-0 text-xs font-black ${tone.text}`}>
                  {order === 'chrono' ? entry.chrono : `${ENNEAD_NUMERALS[entry.ennead - 1]}, ${entry.numberInEnnead}`}
                </span>
                <span className={`flex-1 text-sm leading-snug text-ink ${entry.highlight ? 'font-black' : 'font-normal'}`}>
                  {entry.title}
                </span>
                {entry.unit && (
                  <ProgressMini mastery={unitMasteryOf(entry.unit)} tone={tone} />
                )}
                <span
                  className="shrink-0 text-[0.65rem] font-bold text-ink-faint"
                  title={order === 'chrono' ? "Place chez Porphyre (Ennéade, rang)" : 'Rang chronologique de rédaction'}
                >
                  {order === 'chrono'
                    ? `[${ENNEAD_NUMERALS[entry.ennead - 1]}, ${entry.numberInEnnead}]`
                    : `[${entry.chrono}]`}
                </span>
              </button>
            ))}
          </Fold>
        )
      })}
    </div>
  )
}

/** Intitulé réduit pour la recherche : sans casse, sans accents, sans ponctuation. */
function searchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/**
 * Piste « Glossaire » de Plotin et de Marx : la liste des entrées, précédée
 * d'une recherche sur le titre, le sous-titre, le terme grec et la
 * définition. Tant qu'elle est vide, la liste ordinaire (avec ses replis) ;
 * sinon les seules entrées qui correspondent, à plat.
 */
function GlossarySearch({
  units,
  terms,
  list,
  children,
}: {
  units: readonly Unit[]
  terms: readonly TermEntry[]
  list: React.ReactNode
  children: (found: Unit[]) => React.ReactNode
}) {
  const [query, setQuery] = useState('')
  const needle = searchable(query)
  const found = useMemo(() => {
    if (!needle) return []
    const termOf = new Map(terms.map((term) => [term.id, term]))
    // Rang d'une entrée : 0 titre identique à la recherche, 1 mot entier dans le
    // titre, 2 fragment du titre, 3 sous-titre ou terme grec, 4 définition ;
    // `null` si rien ne correspond. À rang égal, l'ordre de la piste est gardé.
    const rank = (unit: Unit): number | null => {
      const term = termOf.get(unit.id)
      const titles = [unit.title, term?.title].filter(Boolean).map((text) => searchable(text!))
      if (titles.some((title) => title === needle)) return 0
      if (titles.some((title) => ` ${title} `.includes(` ${needle} `))) return 1
      if (titles.some((title) => title.includes(needle))) return 2
      const others = [unit.subtitle && plainInline(unit.subtitle), term?.greek].filter(Boolean).map((text) => searchable(text!))
      if (others.some((text) => text.includes(needle))) return 3
      if (term?.definition && searchable(term.definition).includes(needle)) return 4
      return null
    }
    return units
      .map((unit, index) => ({ unit, index, rank: rank(unit) }))
      .filter((entry): entry is { unit: Unit; index: number; rank: number } => entry.rank !== null)
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map((entry) => entry.unit)
  }, [units, terms, needle])

  return (
    <div className={`flex flex-col gap-3 ${DRILL_HOST}`}>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Chercher une notion (âme, zôê, travail…)"
        aria-label="Chercher une notion"
        className="w-full rounded-2xl border-2 border-line bg-cream px-4 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-ink-faint focus:outline-none lg:max-w-xl"
      />
      {needle ? (
        <>
          <p className="px-1 text-xs font-bold text-ink-faint">
            {found.length === 0 ? 'Aucune notion ne correspond.' : `${found.length} notion${found.length > 1 ? 's' : ''}`}
          </p>
          {children(found)}
        </>
      ) : (
        list
      )}
    </div>
  )
}

/**
 * Piste « Sujets » (voir La vie) : en tête les sujets traités (les unités de
 * la piste), puis la liste des sujets à consulter, en replis par type
 * d'intitulé, même gabarit que `TreatiseIndexView`. Une recherche filtre la
 * liste et ouvre tous les groupes qui ont un résultat. Un sujet traité
 * s'ouvre depuis la liste comme depuis sa carte.
 */
function SubjectsView({
  groups,
  tone,
  openGroups,
  onToggleGroup,
  onOpenUnit,
  unitMasteryOf,
  children,
}: {
  groups: readonly SubjectGroup[]
  tone: (typeof TRACK_TONES)[string]
  openGroups: Set<string>
  onToggleGroup: (group: string) => void
  onOpenUnit: (unitId: string) => void
  unitMasteryOf: (unitId: string) => Mastery | undefined
  /** Les cartes des sujets traités ; rien tant qu'aucun ne l'est. */
  children?: React.ReactNode
}) {
  const [query, setQuery] = useState('')
  const needle = searchable(query)
  const shown = useMemo(
    () =>
      groups
        .map((group) => ({
          ...group,
          subjects: needle ? group.subjects.filter((subject) => searchable(subject.title).includes(needle)) : group.subjects,
        }))
        .filter((group) => group.subjects.length > 0),
    [groups, needle],
  )
  const total = groups.reduce((sum, group) => sum + group.subjects.length, 0)
  const found = shown.reduce((sum, group) => sum + group.subjects.length, 0)

  return (
    <div className={`flex flex-col gap-3 ${DRILL_HOST}`}>
      <h3 className="px-1 text-xs font-black tracking-wide text-ink-faint uppercase">Sujets traités</h3>
      {children ?? (
        <p className={`rounded-2xl border-2 border-dashed ${tone.border} px-4 py-4 text-center text-xs text-ink-soft`}>
          Aucun sujet traité pour l'instant.
        </p>
      )}

      <h3 className="mt-3 px-1 text-xs font-black tracking-wide text-ink-faint uppercase">
        Liste des sujets <span className="font-bold normal-case">({total})</span>
      </h3>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Chercher un sujet (mort, corps, finalité…)"
        aria-label="Chercher un sujet"
        className="w-full rounded-2xl border-2 border-line bg-cream px-4 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-ink-faint focus:outline-none lg:max-w-xl"
      />
      {needle && (
        <p className="px-1 text-xs font-bold text-ink-faint">
          {found === 0 ? 'Aucun sujet ne correspond.' : `${found} sujet${found > 1 ? 's' : ''}`}
        </p>
      )}

      {/* Pas de grille pendant une recherche : tous les groupes y sont
          ouverts, et leurs en-têtes se retrouveraient loin de leurs sujets. */}
      <div className={needle ? 'flex flex-col gap-3' : CARD_GRID}>
        {shown.map((group) => {
          const key = `sujets-${group.title}`
          const open = Boolean(needle) || openGroups.has(key)
          const treated = group.subjects.filter((subject) => subject.unit).length
          return (
            <Fold
              key={key}
              open={open}
              onToggle={() => onToggleGroup(key)}
              locked={Boolean(needle)}
              tone={tone}
              preview={group.subjects.map((subject) => subject.title)}
              header={
                <>
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tone.soft} text-sm font-black ${tone.text}`}>
                    {group.subjects.length}
                  </span>
                  <span className="flex-1">
                    <span className="text-base leading-tight font-extrabold">{group.title}</span>
                    <span className="mt-0.5 block text-xs font-bold text-ink-faint">
                      {group.subjects.length} sujet{group.subjects.length > 1 ? 's' : ''}
                      {treated > 0 && `, ${treated} traité${treated > 1 ? 's' : ''}`}
                    </span>
                  </span>
                </>
              }
            >
              {group.note && !needle && (
                <p className="px-1 text-xs leading-snug text-ink-soft italic lg:col-span-full">{group.note}</p>
              )}
              {group.subjects.map((subject) =>
                subject.unit ? (
                  <button
                    key={subject.title}
                    type="button"
                    onClick={() => onOpenUnit(subject.unit!)}
                    className="flex w-full items-center gap-3 rounded-2xl border-2 border-line/60 bg-ink/[0.03] px-3 py-2.5 text-left"
                  >
                    <span className="flex-1 text-sm leading-snug font-extrabold text-ink">{subject.title}</span>
                    <ProgressMini mastery={unitMasteryOf(subject.unit)} tone={tone} />
                  </button>
                ) : (
                  <p key={subject.title} className="px-3 py-1.5 text-sm leading-snug text-ink">
                    {subject.title}
                  </p>
                ),
              )}
            </Fold>
          )
        })}
      </div>
    </div>
  )
}

/** Anneau de progression d'un traité : arc pâle = rencontré, arc plein = acquis. */
function ProgressMini({ mastery, tone }: { mastery?: Mastery; tone: (typeof TRACK_TONES)[string] }) {
  const seen = mastery && mastery.total > 0 ? mastery.seen / mastery.total : 0
  const known = mastery?.ratio ?? 0
  return (
    <span
      className="shrink-0"
      title={`Cours : ${Math.round(Math.max(seen, known) * 100)} % rencontré, ${Math.round(known * 100)} % acquis`}
    >
      <ProgressRing ratio={known} seenRatio={seen} color={tone.css} size={26} stroke={4} label="" />
    </span>
  )
}

/**
 * Fiche d'un traité, en feuille depuis le bas (même mécanique que
 * `CoursePicker`) : sa position chez Porphyre et son rang chronologique de
 * rédaction, puis son résumé, pas encore rédigé pour la plupart des
 * traités, d'où le message d'attente plutôt qu'un bloc vide. Un traité qui
 * a son cours (`unit`) se lance d'ici.
 */
function TreatiseSheet({
  entry,
  unit,
  mastery,
  onOpenUnit,
  onClose,
}: {
  entry: TreatiseEntry
  unit?: Unit
  mastery?: Mastery
  onOpenUnit: (unit: Unit) => void
  onClose: () => void
}) {
  const tone = TONES.grammar
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-30 flex items-end justify-center bg-scrim/40 p-4 lg:items-center"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 60 }}
        animate={{ y: 0 }}
        exit={{ y: 60 }}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-md flex-col gap-4 rounded-blob bg-paper p-5 md:max-w-2xl"
      >
        <h2 className="shrink-0 text-lg leading-tight font-extrabold text-ink">
          <span className={`font-black ${tone.eyebrow}`}>
            {ENNEAD_NUMERALS[entry.ennead - 1]}, {entry.numberInEnnead} [{entry.chrono}]
          </span>{' '}
          <span className="text-ink-faint">:</span> <em>{entry.title}</em>
        </h2>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {entry.summary ? (
            <NoteBlocks notes={entry.summary} tone={tone} />
          ) : (
            <p className="text-sm text-ink-faint">Résumé à venir.</p>
          )}
        </div>

        {unit && (
          <button
            type="button"
            onClick={() => onOpenUnit(unit)}
            className="shrink-0 rounded-2xl border-2 border-violet-deep bg-violet py-3 text-center font-extrabold text-white"
          >
            {mastery && mastery.seen > 0 ? `Reprendre le cours (${Math.round(mastery.ratio * 100)} %)` : 'Faire le cours'}
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-1 shrink-0 rounded-2xl border-2 border-line py-3 text-center font-extrabold text-ink-soft"
        >
          Fermer
        </button>
      </motion.div>
    </motion.div>
  )
}

/**
 * Le bouton rond du repérage général, cerclé d'un arc de progression : la part
 * des traités maîtrisés (acquis, voir `isAcquired`) sur l'ensemble de l'index.
 */
function TreatiseTrainButton({
  acquired,
  total,
  tone,
  label = "S'entraîner au repérage",
  unit = 'traités maîtrisés',
  onClick,
}: {
  acquired: number
  total: number
  tone: { bg: string; css: string }
  label?: string
  unit?: string
  onClick: () => void
}) {
  const size = 76
  const stroke = 5
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const ratio = total === 0 ? 0 : Math.min(1, acquired / total)
  return (
    <div className="pointer-events-none absolute right-1 bottom-1 z-10 flex h-[4.75rem] w-[4.75rem] items-center justify-center lg:right-6 lg:bottom-6">
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--color-line)" strokeWidth={stroke} />
        {ratio > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={tone.css}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - ratio)}
            style={{ transition: 'stroke-dashoffset 400ms ease' }}
          />
        )}
      </svg>
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={`${label} : ${acquired} / ${total} ${unit}`}
        className={`pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full ${tone.bg} text-white shadow-lg ring-4 ring-cream`}
      >
        <UnitIcon name="compass" size={26} />
      </button>
    </div>
  )
}
