"use client";

// Visuel de l'Akai APC mini, posé à côté du plan de feu à l'étape Programmer.
// C'est une maquette : les pads et les faders ne sont pas encore reliés à la sortie MIDI.

import React from "react";
import { Settings, ChevronLeft, ChevronRight, Circle } from "lucide-react";

// Ligne 1 = rangée des scènes (blanche), lignes 2 à 8 = rangées de couleur.
const ROW_COLORS = ["#f4f4f4", "#7a0000", "#7a4500", "#6b6b00", "#007a00", "#007a7a", "#00007a", "#7a007a"];
// Pads marqués « 1/2 » dans la maquette (ligne, colonne).
const PAD_LABELS: Record<string, string> = { "0:4": "1/2", "1:6": "1/2" };
const FADERS = ["A", "B", "C", "D", "M01", "M02", "M03", "M04"];
// Position statique des faders (0 à 1), pour la maquette.
const FADER_VALUES = [0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9];

export default function ApcMiniPanel() {
  return (
    <aside className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto rounded-xl border border-white/5 bg-black/30 p-3">
      <p className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Akai APC mini</p>

      {/* Commandes du haut : réglages, changement de page, enregistrement, effacer */}
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="rounded-md border border-white/10 bg-black/40 p-1.5 text-slate-400" title="Réglages">
          <Settings className="h-3.5 w-3.5" />
        </button>
        <div className="flex items-center gap-1.5">
          <button type="button" className="rounded-md border border-white/10 bg-black/40 p-1 text-slate-400" aria-label="Page précédente">
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="w-4 text-center text-xs font-bold text-slate-300">1</span>
          <button type="button" className="rounded-md border border-white/10 bg-black/40 p-1 text-slate-400" aria-label="Page suivante">
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <button type="button" className="rounded-md border border-red-500/30 bg-red-500/10 p-1.5 text-red-400" aria-label="Enregistrer">
          <Circle className="h-3 w-3 fill-current" />
        </button>
        <button type="button" className="rounded-md border border-white/10 bg-black/40 px-2 py-1 text-[9px] font-black uppercase tracking-widest text-slate-400">
          Clear
        </button>
      </div>

      {/* Grille 8 × 8 pads + colonne de boutons de scène à droite */}
      <div className="flex gap-2">
        <div className="grid flex-1 grid-cols-8 gap-1">
          {ROW_COLORS.map((color, row) =>
            Array.from({ length: 8 }, (_, col) => (
              <div
                key={`${row}:${col}`}
                className="flex aspect-square items-center justify-center rounded-[3px] text-[8px] font-bold text-white"
                style={{ backgroundColor: color, opacity: row === 0 ? 1 : 0.85 }}
              >
                {PAD_LABELS[`${row}:${col}`] ?? ""}
              </div>
            )),
          )}
        </div>
        <div className="flex w-3 flex-col gap-1">
          {ROW_COLORS.map((_, row) => (
            <div key={row} className="aspect-square w-full rounded-[2px] bg-white/10" />
          ))}
        </div>
      </div>

      {/* Boutons de piste sous la grille */}
      <div className="grid grid-cols-8 gap-1">
        {Array.from({ length: 8 }, (_, col) => (
          <div key={col} className="aspect-square rounded-[2px] bg-[#3a0000]" />
        ))}
      </div>

      {/* Faders : A à M04, puis Virt FX séparé */}
      <div className="mt-auto flex items-end gap-1.5">
        {FADERS.map((label, index) => (
          <div key={label} className="flex flex-1 flex-col items-center gap-1">
            <div className="relative h-24 w-1.5 rounded-full bg-white/10">
              <div
                className="absolute left-1/2 h-2.5 w-3 -translate-x-1/2 rounded-sm bg-slate-200"
                style={{ bottom: `calc(${FADER_VALUES[index] * 100}% - 5px)` }}
              />
            </div>
            <span className="text-[9px] font-bold text-slate-500">{label}</span>
          </div>
        ))}
        <div className="ml-2 flex flex-col items-center gap-1">
          <div className="relative h-24 w-1.5 rounded-full bg-white/10">
            <div className="absolute left-1/2 h-2.5 w-3 -translate-x-1/2 rounded-sm bg-slate-200" style={{ bottom: "calc(90% - 5px)" }} />
          </div>
          <span className="text-[9px] font-bold text-slate-500">Virt. FX</span>
        </div>
      </div>
    </aside>
  );
}
