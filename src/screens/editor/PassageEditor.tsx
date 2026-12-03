import { useState } from "react";
import { isTextlessPassageLabel } from "@/content/schema";
import { inputClass } from "./Modal";
import type { CellState } from "./cellEdit";
import { PassageField } from "./PassageField";
import { citationFromRuns } from "./passageFormat";
import { runsText } from "./richNotes";
import { isCitation } from "./textUnit";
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
  const [selection, setSelection] = useState<CellState | null>(null);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const textless = isTextlessPassageLabel(passage.label);
  const isIntro = passage.label.trim().toLowerCase() === "introduction";
  const citations = points.filter(isCitation).length;

  function addCard(scope: "sentence" | "paragraph") {
    if (!selection) return;
    const card = citationFromRuns(
      selection.runs,
      selection.from,
      selection.to,
      scope,
    );
    if (!card) return;
    onAddCard(card);
    setLastAdded(card.answer);
  }

  const selected = selection
    ? runsText(selection.runs).slice(selection.from, selection.to).trim()
    : "";

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-ink/3 px-4 py-3">
      <div className="mx-auto flex min-h-[32rem] w-full max-w-3xl flex-1 flex-col gap-3">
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

        <div
          className={`card-3d flex flex-col gap-3 px-6 py-5 ${textless ? "" : "min-h-0 flex-1"}`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs font-black tracking-widest text-violet uppercase">
              {passage.source && `${passage.source} · `}
              {textless ? passage.label : `Le texte · ${passage.label || "…"}`}
            </p>
            <p className="text-xs font-black tracking-widest text-ink-faint uppercase">
              {citations} carte{citations > 1 ? "s" : ""}-citation
            </p>
          </div>
          {textless ? (
            <p className="rounded-xl bg-ink/4 p-4 text-sm text-ink-soft">
              {isIntro ? (
                <>
                  Leçon d’introduction : pas de texte cité. Elle prépare la
                  lecture par son <strong>rappel</strong> (le problème, les
                  notions, les débats) et ses{" "}
                  <strong>cartes-explication</strong>.
                </>
              ) : (
                <>
                  Leçon de prolongement : pas de texte cité. Elle poursuit la
                  lecture hors du texte par son <strong>rappel</strong> (un
                  exposé de fond, une notion voisine, la suite du commentaire) et
                  ses <strong>cartes-explication</strong>. Pour citer un autre
                  texte, choisissez plutôt « Ouverture ».
                </>
              )}
            </p>
          ) : (
            <PassageField
              fill
              text={passage.text}
              onChange={(text) => onChange({ ...passage, text })}
              onSelect={setSelection}
              footer={
                <div className="flex flex-col gap-2 rounded-xl bg-ink/4 p-3">
                  <p className="text-xs text-ink-soft">
                    <strong>Créer une carte-citation :</strong> sélectionnez dans
                    le texte ce qu’il faudra savoir restituer (la thèse d’abord,
                    pas un mot qui se devine), puis choisissez ce que la carte
                    citera.
                  </p>
                  <p
                    className={`truncate text-xs ${selected ? "font-bold text-ink" : "text-ink-faint"}`}
                  >
                    {selected ? `Trou : « ${selected} »` : "Aucune sélection"}
                  </p>
                  <div
                    className="flex flex-wrap items-center gap-2"
                    onMouseDown={(event) => event.preventDefault()}
                  >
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
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}
