import { useRef, useState } from "react";
import { stripHighlights } from "@/content/highlights";
import { isTextlessPassageLabel } from "@/content/schema";
import { inputClass } from "./Modal";
import { PassageHighlighter } from "./PassageHighlighter";
import { citationCardFromSelection, isCitation } from "./textUnit";
import type { PassageDTO, PointDTO } from "./types";

/**
 * Onglet « Texte » d'une leçon de texte : son repère, le paragraphe cité tel
 * qu'il sera lu dans l'app, et de quoi en tirer des cartes-citation sans
 * rien recopier : on sélectionne le morceau à faire retrouver, on choisit la
 * portée (sa phrase, ou tout le paragraphe), la carte est créée trouée à cet
 * endroit. Une leçon d'introduction ou de prolongement n'a pas de texte : le
 * rappel et les cartes-explication suffisent (voir `isTextlessPassageLabel`).
 */
export function PassageEditor({
  title,
  onTitleChange,
  passage,
  onChange,
  points,
  onAddCard,
  onShowCards,
}: {
  title: string;
  onTitleChange: (title: string) => void;
  passage: PassageDTO;
  onChange: (passage: PassageDTO) => void;
  points: PointDTO[];
  onAddCard: (card: { sentence: string; answer: string }) => void;
  onShowCards: () => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [selection, setSelection] = useState<{
    start: number;
    end: number;
  } | null>(null);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const textless = isTextlessPassageLabel(passage.label);
  const isIntro = passage.label.trim().toLowerCase() === "introduction";
  const citations = points.filter(isCitation).length;

  function readSelection() {
    const el = textareaRef.current;
    if (!el) return;
    setSelection(
      el.selectionEnd > el.selectionStart
        ? { start: el.selectionStart, end: el.selectionEnd }
        : null,
    );
  }

  function addCard(scope: "sentence" | "paragraph") {
    if (!selection) return;
    const card = citationCardFromSelection(
      passage.text,
      selection.start,
      selection.end,
      scope,
    );
    if (!card) return;
    onAddCard(card);
    setLastAdded(card.answer);
  }

  /**
   * Met la sélection en forme avec les marqueurs de `content/README.md`
   * (`*italique*`, `**gras**`, `__souligné__`), comme le texte original :
   * un nouvel appui sur le même bouton retire le marqueur. Les espaces qui
   * bordent la sélection restent dehors, un marqueur collé à une espace ne
   * s'appliquant pas.
   */
  function format(marker: string) {
    const el = textareaRef.current;
    if (!el || el.selectionEnd <= el.selectionStart) return;
    const text = passage.text;
    const raw = text.slice(el.selectionStart, el.selectionEnd);
    const lead = raw.length - raw.trimStart().length;
    const trail = raw.length - raw.trimEnd().length;
    const start = el.selectionStart + lead;
    const end = el.selectionEnd - trail;
    if (end <= start) return;
    const inner = text.slice(start, end);
    const m = marker.length;
    let next: string;
    let from = start;
    let to = end;
    if (
      inner.length > 2 * m &&
      inner.startsWith(marker) &&
      inner.endsWith(marker) &&
      !(marker === "*" && inner[1] === "*")
    ) {
      const bare = inner.slice(m, inner.length - m);
      next = text.slice(0, start) + bare + text.slice(end);
      to = start + bare.length;
    } else if (
      text.slice(start - m, start) === marker &&
      text.slice(end, end + m) === marker &&
      !(marker === "*" && (text[start - 2] === "*" || text[end + 1] === "*"))
    ) {
      next = text.slice(0, start - m) + inner + text.slice(end + m);
      from = start - m;
      to = end - m;
    } else {
      next = text.slice(0, start) + marker + inner + marker + text.slice(end);
      from = start + m;
      to = end + m;
    }
    onChange({ ...passage, text: next });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(from, to);
      readSelection();
    });
  }

  function onTextKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey)
      return;
    const marker = { b: "**", i: "*", u: "__" }[event.key.toLowerCase()];
    if (!marker) return;
    event.preventDefault();
    format(marker);
  }

  const selected = selection
    ? stripHighlights(
        passage.text.slice(selection.start, selection.end),
      ).trim()
    : "";

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 border-r-2 border-line px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black tracking-wide text-ink-soft uppercase">
            Titre
          </span>
          <input
            value={title}
            onChange={(event) =>
              onTitleChange(event.target.value.replace(/\n/g, " "))
            }
            placeholder="Titre de la leçon"
            className={`${inputClass} min-w-64 flex-1 py-1 font-bold`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black tracking-wide text-ink-soft uppercase">
            Repère
          </span>
          <input
            value={passage.label}
            onChange={(event) =>
              onChange({ ...passage, label: event.target.value })
            }
            placeholder="§1, l. 1-3, 1178a9-22…"
            className={`${inputClass} w-44 py-1`}
          />
          {["Introduction", "Prolongement", "Ouverture"].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => onChange({ ...passage, label: chip })}
              className="rounded-full border border-line px-2 py-0.5 text-[0.7rem] font-bold text-ink-faint hover:text-ink-soft"
            >
              {chip}
            </button>
          ))}
        </div>

        {/*
         * Facultatif : seulement utile quand l'unité articule plusieurs
         * textes (voir content/textes.md « Une unité, plusieurs textes »),
         * pour que « Lire le texte » et l'en-tête de révision distinguent de
         * quel ouvrage vient ce paragraphe.
         */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black tracking-wide text-ink-soft uppercase">
            Référence
          </span>
          <input
            value={passage.source ?? ""}
            onChange={(event) =>
              onChange({ ...passage, source: event.target.value || undefined })
            }
            placeholder="Facultatif : l'ouvrage cité, si l'unité en articule plusieurs"
            className={`${inputClass} min-w-64 flex-1 py-1`}
          />
        </div>

        {/*
         * Facultatif : l'intitulé de la partie d'un paragraphe découpé en
         * parties, « 1.1 », « §103 (2) »… (voir `passageSchema.part`).
         * Les leçons consécutives de même repère se lisent d'un tenant sous
         * cet intitulé dans « Lire le texte ».
         */}
        {!textless && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black tracking-wide text-ink-soft uppercase">
              Partie
            </span>
            <input
              value={passage.part ?? ""}
              onChange={(event) =>
                onChange({ ...passage, part: event.target.value || undefined })
              }
              placeholder="Facultatif : l'intitulé de la partie, si le paragraphe est découpé en mouvements"
              className={`${inputClass} min-w-64 flex-1 py-1`}
            />
          </div>
        )}

        {textless ? (
          <p className="rounded-xl bg-ink/4 p-4 text-sm text-ink-soft">
            {isIntro ? (
              <>
                Leçon d’introduction : pas de texte cité. Elle prépare la
                lecture par son <strong>rappel</strong> (le problème, les
                notions, les débats) et ses <strong>cartes-explication</strong>.
              </>
            ) : (
              <>
                Leçon de prolongement : pas de texte cité. Elle poursuit la
                lecture hors du texte par son <strong>rappel</strong> (un exposé
                de fond, une notion voisine, la suite du commentaire) et ses{" "}
                <strong>cartes-explication</strong>. Pour citer un autre texte,
                choisissez plutôt « Ouverture ».
              </>
            )}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black tracking-wide text-ink-soft uppercase">
                Mise en forme
              </span>
              {[
                {
                  marker: "**",
                  label: "G",
                  title: "Gras (Ctrl+B)",
                  className: "font-black",
                },
                {
                  marker: "*",
                  label: "I",
                  title: "Italique (Ctrl+I)",
                  className: "italic",
                },
                {
                  marker: "__",
                  label: "S",
                  title: "Souligné (Ctrl+U)",
                  className: "underline",
                },
              ].map((button) => (
                <button
                  key={button.marker}
                  type="button"
                  title={button.title}
                  aria-label={button.title}
                  disabled={!selection}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => format(button.marker)}
                  className={`h-7 w-7 rounded-lg border-2 border-line bg-paper font-serif text-sm text-ink-soft disabled:opacity-40 ${button.className}`}
                >
                  {button.label}
                </button>
              ))}
              <span className="text-xs text-ink-faint">
                Sélectionnez des mots : italique des mots de l'original, titres,
                mots soulignés.
              </span>
            </div>
            <textarea
              ref={textareaRef}
              onKeyDown={onTextKeyDown}
              value={passage.text}
              onChange={(event) =>
                onChange({ ...passage, text: event.target.value })
              }
              onSelect={readSelection}
              onKeyUp={readSelection}
              onMouseUp={readSelection}
              spellCheck={false}
              placeholder="Collez ici le paragraphe, tel qu’il est cité dans la traduction retenue. Une ligne vide sépare deux alinéas."
              className="min-h-40 flex-1 resize-none rounded-2xl border-2 border-line bg-paper p-4 font-serif text-[0.95rem] leading-relaxed text-ink outline-none focus:border-teal"
            />
            <div className="flex flex-col gap-2 rounded-xl bg-ink/4 p-3">
              <p className="text-xs text-ink-soft">
                <strong>Créer une carte-citation :</strong> sélectionnez dans le
                texte ce qu’il faudra savoir restituer (la thèse d’abord, pas un
                mot qui se devine), puis choisissez ce que la carte citera.
              </p>
              <p
                className={`truncate text-xs ${selected ? "font-bold text-ink" : "text-ink-faint"}`}
              >
                {selected ? `Trou : « ${selected} »` : "Aucune sélection"}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!selected}
                  onClick={() => addCard("sentence")}
                  className="rounded-lg border-2 border-teal-deep bg-teal px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  Trouer dans sa phrase
                </button>
                <button
                  type="button"
                  disabled={!selected}
                  onClick={() => addCard("paragraph")}
                  className="rounded-lg border-2 border-line bg-paper px-3 py-1.5 text-xs font-bold text-ink-soft disabled:opacity-40"
                >
                  Trouer dans tout le paragraphe
                </button>
              </div>
              {lastAdded && (
                <p className="text-xs text-teal-deep">
                  Carte ajoutée (trou : « {lastAdded} »).{" "}
                  <button
                    type="button"
                    onClick={onShowCards}
                    className="font-bold underline"
                  >
                    Voir les cartes
                  </button>
                </p>
              )}
            </div>
          </>
        )}
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-ink/3 px-6 py-6">
        <p className="mb-3 text-center text-xs font-black tracking-widest text-ink-faint uppercase">
          Aperçu · {citations} carte{citations > 1 ? "s" : ""}-citation
        </p>
        <div className="card-3d mx-auto flex w-full max-w-lg flex-col gap-3 self-center px-6 py-6">
          <p className="text-xs font-black tracking-widest text-violet uppercase">
            {passage.source && `${passage.source} · `}
            {textless ? passage.label : `Le texte · ${passage.label || "…"}`}
          </p>
          {!textless && passage.text.trim() ? (
            <PassageHighlighter
              text={passage.text}
              onChange={(text) => onChange({ ...passage, text })}
            />
          ) : (
            <p className="text-sm text-ink-faint">
              {textless ? "Pas de texte cité." : "Le texte apparaîtra ici."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
