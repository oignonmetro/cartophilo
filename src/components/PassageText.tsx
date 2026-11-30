import { Rich } from '@/components/session/RuleNote'

/**
 * Le texte d'un paragraphe étudié, tel qu'il est cité (voir `passageSchema`).
 *
 * Rendu en citation plutôt qu'en rappel : un filet à gauche, un corps plus
 * sombre et plus aéré que la prose du rappel, pour qu'on sache au premier
 * coup d'œil que ce sont les mots de l'auteur, pas un commentaire. Une ligne
 * vide sépare deux alinéas ; les marqueurs de `content/README.md` restent
 * disponibles (un mot grec en `` `forme` ``, un titre en `*italique*`), et le
 * marqueur de couleur y est un surlignage (voir `content/highlights.ts`).
 */
export function PassageText({ text }: { text: string }) {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)
  return (
    <blockquote lang="fr" className={PASSAGE_QUOTE}>
      {paragraphs.map((paragraph, index) => (
        <p key={index} className={PASSAGE_PARAGRAPH}>
          <Rich text={paragraph} highlight />
        </p>
      ))}
    </blockquote>
  )
}

/** La mise en page du texte cité, reprise par le surligneur de l'éditeur (voir `PassageHighlighter`). */
export const PASSAGE_QUOTE = 'flex flex-col gap-3 border-l-4 border-violet/40 pl-4'
// Justifié sur grand écran seulement : sur une colonne de téléphone, un corps
// serif justifié creuse des blancs entre les mots d'une ligne sur deux ; la
// césure (`lang="fr"`) y adoucit le fer à gauche.
export const PASSAGE_PARAGRAPH = 'font-serif text-[1.02rem] leading-relaxed text-ink hyphens-auto md:text-justify'
