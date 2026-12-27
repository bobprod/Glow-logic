"use client";

// Contrôle des scènes dans la fenêtre Programmer : pads de l'Akai APC mini, ou boutons « Scènes live ».
// Les deux lisent smartPads et appellent triggerSmartPad : même scène, même état actif que le widget Scènes live.

import React, { useState } from "react";
import useStore from "../../store/useStore";
import ApcMiniPanel, { ApcClearButton, ApcLegend } from "./ApcMiniPanel";
import { isPadActive } from "../../lib/padActivity";
import { PAGE_COUNT, SLOTS_PER_PAGE, visibleRowCount } from "../../lib/padSlots";

export default function PadSurfacePanel() {
  const padSurface = useStore((s) => s.padSurface);
  const setPadSurface = useStore((s) => s.setPadSurface);
  // Panneau Looks replié : sa poignée flottante passe au-dessus du bord droit, on lui laisse la place.
  const rightPanelVisible = useStore((s) => s.isRightPanelVisible);

  return (
    <aside className={`flex h-full min-h-0 flex-col gap-2 rounded-xl border border-white/5 bg-black/30 overflow-y-auto p-2 ${rightPanelVisible ? "" : "pr-9"}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-black uppercase tracking-widest text-cyan-400">
          {padSurface === "apc" ? "APC mini" : "Scènes live"}
        </p>
        <div className="flex items-center gap-1.5">
          {padSurface === "apc" && <ApcClearButton />}
          {padSurface === "apc" && <ApcLegend />}
        <div className="flex rounded-lg border border-white/10 bg-black/40 p-0.5">
          {(["apc", "live"] as const).map((surface) => (
            <button
              key={surface}
              type="button"
              aria-pressed={padSurface === surface}
              onClick={() => setPadSurface(surface)}
              className={`min-h-9 rounded-md px-3 text-[11px] font-black uppercase tracking-widest transition-colors ${
                padSurface === surface ? "bg-cyan-500/20 text-cyan-200" : "text-slate-500 hover:text-slate-300"
              }`}
            >
              {surface === "apc" ? "APC" : "Live"}
            </button>
          ))}
        </div>
        </div>
      </div>

      {padSurface === "apc" ? <ApcMiniPanel /> : <LiveScenesBody />}
    </aside>
  );
}

// Boutons des scènes live : 4 pages de 16 emplacements, comme le widget Scènes live de PERFORM.
function LiveScenesBody() {
  const smartPads = useStore((s) => s.smartPads);
  const smartActiveScene = useStore((s) => s.smartActiveScene);
  const smartActiveLayers = useStore((s) => s.smartActiveLayers);
  const triggerSmartPad = useStore((s) => s.triggerSmartPad);
  const [page, setPage] = useState(0);

  const pagePads = smartPads.filter((pad) => pad.page === page);
  // Rangées utiles de la page (4 colonnes) : les rangées vides suivantes sont repliées.
  const slotsShown = 4 * visibleRowCount(pagePads.map((pad) => ({ page: 0, slot: pad.slot })), 4, SLOTS_PER_PAGE);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1">
        {Array.from({ length: PAGE_COUNT }, (_, index) => (
          <button
            key={index}
            type="button"
            aria-pressed={page === index}
            onClick={() => setPage(index)}
            className={`min-h-9 flex-1 rounded-md border px-1 text-[11px] font-black ${
              page === index
                ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-200"
                : "border-white/10 bg-black/30 text-slate-400 hover:bg-white/5"
            }`}
          >
            P{index + 1}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {Array.from({ length: slotsShown }, (_, slot) => {
          const pad = pagePads.find((candidate) => candidate.slot === slot);
          if (!pad) {
            return <div key={slot} className="aspect-square rounded-md border border-dashed border-white/5" />;
          }
          const isActive = isPadActive(smartActiveScene, smartActiveLayers, pad.qlcWidget);
          return (
            <button
              key={slot}
              type="button"
              aria-pressed={isActive}
              onClick={() => triggerSmartPad(pad)}
              title={`${pad.name} : cliquer pour ${isActive ? "arrêter" : "lancer"}`}
              className={`flex aspect-square items-center justify-center overflow-hidden rounded-md border p-1 text-center text-[11px] font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)] ${pad.color} ${
                isActive ? "border-white/80 shadow-[0_0_10px_rgba(255,255,255,0.5)]" : "border-white/10"
              }`}
            >
              <span className="truncate">{pad.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
