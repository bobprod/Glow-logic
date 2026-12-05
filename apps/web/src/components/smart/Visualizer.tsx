"use client";

import React, { useState, useSyncExternalStore } from "react";
import { Box, Maximize2, Minimize2, Map as MapIcon } from "lucide-react";
import VisualizerView from "../VisualizerView";
import StagePlan from "./StagePlan";
import useStore from "../../store/useStore";

type VisualizerMode = "3d" | "2d";

// Mode 2D/3D partagé par toutes les instances : une bascule change partout (tableau de bord,
// étape Placer, onglet de la timeline), au lieu d'une bascule par endroit.
let sharedMode: VisualizerMode = "3d";
const modeListeners = new Set<() => void>();
function setSharedMode(next: VisualizerMode) {
  sharedMode = next;
  modeListeners.forEach((fn) => fn());
}
function subscribeMode(fn: () => void) {
  modeListeners.add(fn);
  return () => {
    modeListeners.delete(fn);
  };
}

// Visualiseur unique : bascule 3D / 2D et agrandissement plein écran dans l'app.
// `fill` : occupe toute la hauteur du parent au lieu d'une hauteur fixe.
// `compact` (timeline) : plan seul, sur toute la largeur, sans panneau de patch ; une ligne de
// compteurs au-dessus. L'édition (bibliothèque, activer édition) reste dans Design.
export default function Visualizer({ fill = false, compact = false }: { fill?: boolean; compact?: boolean }) {
  const mode = useSyncExternalStore(subscribeMode, () => sharedMode, () => "3d" as VisualizerMode);
  const setMode = setSharedMode;
  const [expanded, setDetached] = useState(false);
  const detached = expanded;
  const fixtureCount = useStore((s) => s.fixtures.length);
  const groupCount = useStore((s) => s.dmxGroups.length);

  const plan = compact ? <StagePlan capabilities="perform" /> : <StagePlan capabilities="build" />;
  const body = mode === "3d" ? <VisualizerView /> : plan;
  const summary = compact && mode === "2d" ? (
    <p className="border-b border-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">
      {fixtureCount} projecteur{fixtureCount > 1 ? "s" : ""} · {groupCount} groupe{groupCount > 1 ? "s" : ""}
    </p>
  ) : null;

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
        title={detached ? "Réduire le visualiseur" : "Agrandir le visualiseur"}
      >
        {detached ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
        {detached ? "Réduire" : "Agrandir"}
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
    <div className={`flex min-h-0 flex-col overflow-hidden rounded-xl border border-white/5 bg-[#0a0c10] ${fill ? "h-full flex-1" : "h-[420px]"}`}>
      <div className="flex items-center justify-between gap-2 border-b border-white/5 px-2 py-1.5">
        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Visualiseur</span>
        {toolbar}
      </div>
      {summary}
      <div className="relative min-h-0 flex-1">{body}</div>
    </div>
  );
}
