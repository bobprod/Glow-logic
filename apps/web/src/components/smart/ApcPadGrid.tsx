"use client";

// Grille 8 × 8 de l'Akai APC mini : 64 pads reliés aux scènes (smartPads).
// Utilisée à l'étape Programmer (seulement les rangées utiles, pads de 36 px ou plus) et dans le widget PERFORM (variante tactile, cibles ≥ 44 px).
// Chaque pad appelle triggerSmartPad : même scène, même état actif que le widget Scènes live.

import React from "react";
import useStore from "../../store/useStore";
import { isPadActive } from "../../lib/padActivity";
import { firstFreeSlot, PAGE_COUNT, SLOTS_PER_PAGE, visibleRowCount } from "../../lib/padSlots";

// Ligne 1 = rangée des scènes (blanche), lignes 2 à 8 = rangées de couleur.
const ROW_COLORS = ["#f4f4f4", "#7a0000", "#7a4500", "#6b6b00", "#007a00", "#007a7a", "#00007a", "#7a007a"];
// 16 emplacements par page : pad n = page n/16, slot n%16 (même répartition que la liste des looks).

export default function ApcPadGrid({ touch = false }: { touch?: boolean }) {
  const smartPads = useStore((s) => s.smartPads);
  const smartActiveScene = useStore((s) => s.smartActiveScene);
  const smartActiveLayers = useStore((s) => s.smartActiveLayers);
  const triggerSmartPad = useStore((s) => s.triggerSmartPad);

  // Retrouve la scène enregistrée à l'emplacement d'un pad (n = 0 à 63).
  const padAt = (index: number) =>
    smartPads.find((pad) => pad.page === Math.floor(index / SLOTS_PER_PAGE) && pad.slot === index % SLOTS_PER_PAGE);

  // Programmer : les rangées vides sont repliées, et la prochaine case libre est marquée « + ».
  const rows = touch ? ROW_COLORS.length : visibleRowCount(smartPads, 8);
  const isFull = smartPads.length >= PAGE_COUNT * SLOTS_PER_PAGE;
  const nextFree = firstFreeSlot(smartPads);
  const nextFreeIndex = isFull ? -1 : nextFree.page * SLOTS_PER_PAGE + nextFree.slot;

  return (
    // PERFORM : grille fluide qui remplit la hauteur. Programmer : rangées de hauteur fixe.
    <div className={`grid grid-cols-8 ${touch ? "h-full min-h-[56px] grid-rows-8 gap-2" : "w-full auto-rows-[40px] gap-1"}`}>
      {ROW_COLORS.slice(0, rows).map((color, row) =>
        Array.from({ length: 8 }, (_, col) => {
          const index = row * 8 + col;
          const pad = padAt(index);
          // Case libre en Programmer : simple repère visuel, pas un bouton désactivé.
          if (!pad && !touch) {
            const isNext = index === nextFreeIndex;
            return (
              <div
                key={`${row}:${col}`}
                data-testid={isNext ? "apc-next-free" : undefined}
                title={isNext ? "Le prochain look ajouté ira ici" : undefined}
                className={`flex items-center justify-center rounded-[3px] border border-dashed text-sm ${
                  isNext ? "border-cyan-400/50 text-cyan-300" : "border-white/5"
                }`}
                aria-hidden="true"
              >
                {isNext ? "+" : null}
              </div>
            );
          }
          const isActive = pad !== undefined && isPadActive(smartActiveScene, smartActiveLayers, pad.qlcWidget);
          return (
            <button
              key={`${row}:${col}`}
              type="button"
              disabled={!pad}
              onClick={() => pad && triggerSmartPad(pad)}
              title={pad ? `${pad.name} : cliquer pour ${isActive ? "arrêter" : "lancer"}` : "Emplacement libre"}
              aria-pressed={isActive}
              className={`flex h-full w-full min-h-[14px] items-center justify-center overflow-hidden rounded-[3px] font-bold disabled:cursor-default ${
                touch ? "min-h-[44px] min-w-[44px] text-[11px]" : "text-[9px] leading-tight"
              }`}
              style={{
                backgroundColor: color,
                // Pads blancs : texte sombre pour rester lisible.
                color: row === 0 ? "#111111" : "#ffffff",
                opacity: pad ? 1 : 0.35,
                boxShadow: isActive ? "0 0 8px 2px #ffffff" : undefined,
              }}
            >
              {pad ? <span className="line-clamp-3 tracking-tight [overflow-wrap:anywhere]">{pad.name.replace(/^Scène\s*/, "S")}</span> : ""}
            </button>
          );
        }),
      )}
    </div>
  );
}
