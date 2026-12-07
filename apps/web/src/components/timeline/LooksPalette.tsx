"use client";

import React from "react";
import { GripVertical, Plus, Sparkles } from "lucide-react";
import useStore, { type SmartPad } from "../../store/useStore";

/** Type de donnée du glisser-déposer : la timeline le reconnaît et pose un clip à l'endroit du dépôt. */
export const LOOK_DRAG_MIME = "application/x-glow-look";

interface LooksPaletteProps {
  /** Ajoute le look à la fin de la timeline (alternative au glisser pour le clavier / la souris seule). */
  onAdd: (pad: SmartPad) => void;
}

// Palette de l'étape Séquencer : les looks enregistrés à l'étape Programmer, à poser dans le temps.
export default function LooksPalette({ onAdd }: LooksPaletteProps) {
  const smartPads = useStore((s) => s.smartPads);

  if (smartPads.length === 0) {
    return (
      <div className="flex min-h-[140px] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/10 bg-black/20 p-4 text-center">
        <Sparkles className="h-5 w-5 text-purple-400" />
        <p className="text-xs font-bold text-slate-300">Aucun look à placer</p>
        <p className="text-[10px] font-semibold text-slate-500">
          Enregistrez d'abord un look à l'étape « Programmer », puis revenez ici.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-semibold text-slate-500">
        Glissez un look sur la timeline, ou cliquez « + » pour le poser à la suite.
      </p>
      <ul className="space-y-1.5">
        {smartPads.map((pad) => (
          <li
            key={pad.id}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData(LOOK_DRAG_MIME, String(pad.id));
              event.dataTransfer.effectAllowed = "copy";
            }}
            className="flex cursor-grab items-center gap-2 rounded-lg border border-white/5 bg-black/30 p-1.5 transition-colors hover:border-purple-500/40 active:cursor-grabbing"
          >
            <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden />
            <span className={`h-6 w-6 shrink-0 rounded ${pad.color}`} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-xs font-semibold text-white">{pad.name}</span>
            <button
              type="button"
              onClick={() => onAdd(pad)}
              aria-label={`Ajouter le look ${pad.name} à la timeline`}
              title="Poser à la suite sur la timeline"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
