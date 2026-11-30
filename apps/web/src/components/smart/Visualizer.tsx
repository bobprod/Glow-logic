"use client";

import React, { useState } from "react";
import { Box, Maximize2, Minimize2, Map as MapIcon } from "lucide-react";
import VisualizerView from "../VisualizerView";
import StagePlan from "./StagePlan";

type VisualizerMode = "3d" | "2d";

// Visualiseur unique : bascule 3D / 2D et ouverture détachée (plein écran dans l'app).
// Une seule instance affichée à la fois côté tableau de bord ; la 2D réutilise le vrai plan de feu.
export default function Visualizer() {
  const [mode, setMode] = useState<VisualizerMode>("3d");
  const [detached, setDetached] = useState(false);

  const body = mode === "3d" ? <VisualizerView /> : <StagePlan capabilities="build" />;

  const toolbar = (
    <div className="flex items-center gap-1.5">
      <div className="flex rounded-lg border border-white/10 bg-black/40 p-0.5">
        {([
          { id: "3d" as const, label: "3D", Icon: Box },
          { id: "2d" as const, label: "2D", Icon: MapIcon },
        ]).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            aria-pressed={mode === id}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-black uppercase tracking-widest transition-colors ${
              mode === id ? "bg-cyan-500 text-black" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Icon className="h-3 w-3" />
            {label}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setDetached((value) => !value)}
        className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-[10px] font-black uppercase tracking-widest text-slate-300 hover:bg-white/5"
        title={detached ? "Revenir dans le tableau de bord" : "Agrandir le visualiseur"}
      >
        {detached ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
        {detached ? "Réduire" : "Détacher"}
      </button>
    </div>
  );

  if (detached) {
    return (
      <div className="fixed inset-4 z-50 flex flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-[#0a0c10] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/5 px-3 py-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-cyan-300">Visualiseur</span>
          {toolbar}
        </div>
        <div className="relative min-h-0 flex-1">{body}</div>
      </div>
    );
  }

  return (
    <div className="flex h-[420px] min-h-0 flex-col overflow-hidden rounded-xl border border-white/5 bg-[#0a0c10]">
      <div className="flex items-center justify-between gap-2 border-b border-white/5 px-2 py-1.5">
        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Visualiseur</span>
        {toolbar}
      </div>
      <div className="relative min-h-0 flex-1">{body}</div>
    </div>
  );
}
