"use client";

import React from "react";
import { StopCircle, Sun, Timer, Gauge } from "lucide-react";
import useStore from "../../store/useStore";
import { socket } from "../../lib/socket";

// Zone centre, second bloc : Master, Vitesse, Fondu (chacun avec son nom et sa valeur), puis BLACKOUT.
export default function LiveControlGroup() {
  const {
    smartBlackout,
    setSmartBlackout,
    masterDimmer,
    setMasterDimmer,
    fadeSeconds,
    setFadeSeconds,
    effectSpeed,
    setEffectSpeed,
    addToast,
  } = useStore();

  const handleBlackout = () => {
    const newState = !smartBlackout;
    setSmartBlackout(newState);
    socket.emit("smart:blackout", { active: newState });
    addToast({
      type: newState ? "warning" : "info",
      message: newState ? "BLACKOUT activé" : "Blackout désactivé",
      detail: newState ? "Toutes les sorties coupées" : undefined,
    });
  };

  const masterPercent = Math.round((masterDimmer / 255) * 100);
  const speedLabel = effectSpeed.toFixed(2).replace(".", ",");

  return (
    <div className="flex items-center gap-2 shrink-0">
      <div className="flex items-center gap-0 bg-black/40 rounded-xl border border-white/5 overflow-hidden shrink-0">
        {/* Master Dimmer (global, distinct des dimmers de zone) */}
        <div
          className="flex items-center gap-2 px-3 py-1.5 border-r border-white/5"
          title="Master Dimmer global (atténue toutes les sorties DMX)"
        >
          <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="text-[10px] text-amber-200/80 font-bold tracking-widest uppercase leading-none">Master</span>
          <input
            type="range"
            min={0}
            max={255}
            step={1}
            value={masterDimmer}
            onChange={(event) => setMasterDimmer(Number(event.target.value))}
            className="w-16 h-1 accent-amber-400 cursor-pointer"
            aria-label="Master Dimmer"
          />
          <span className="text-amber-300 font-mono text-xs leading-none font-bold min-w-[44px] text-right">
            {masterPercent} %
          </span>
        </div>

        {/* SPEED : multiplicateur global de vitesse des oscillateurs (effets) */}
        <div
          className="flex items-center gap-2 px-3 py-1.5 border-r border-white/5"
          title="Vitesse globale des effets (oscillateurs) — 1,00× = vitesse normale"
        >
          <Gauge className="w-3.5 h-3.5 text-purple-400 shrink-0" />
          <span className="text-[10px] text-purple-200/80 font-bold tracking-widest uppercase leading-none">Vitesse</span>
          <input
            type="range"
            min={0.25}
            max={4}
            step={0.05}
            value={effectSpeed}
            onChange={(event) => setEffectSpeed(Number(event.target.value))}
            className="w-16 h-1 accent-purple-400 cursor-pointer"
            aria-label="Vitesse des effets"
          />
          <span className="text-purple-300 font-mono text-xs leading-none font-bold min-w-[44px] text-right">
            {speedLabel}×
          </span>
        </div>

        {/* Fade / Crossfade (secondes) */}
        <div
          className="flex items-center gap-1.5 px-3 py-1.5"
          title="Temps de fondu (secondes)"
        >
          <Timer className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="text-[10px] text-slate-400 font-bold tracking-widest uppercase leading-none">Fondu</span>
          <input
            type="number"
            min={0}
            step={0.1}
            value={fadeSeconds}
            onChange={(event) => setFadeSeconds(Number(event.target.value))}
            className="w-12 bg-transparent text-cyan-400 font-mono text-xs leading-none font-bold focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            aria-label="Fade en secondes"
          />
          <span className="text-[10px] text-slate-500 font-bold leading-none">s</span>
        </div>
      </div>

      <button
        onClick={handleBlackout}
        aria-pressed={smartBlackout}
        title={smartBlackout ? "Blackout actif : toutes les sorties sont coupées. Cliquer pour rétablir." : "Couper toutes les sorties (blackout)"}
        className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black tracking-wider transition-all border shrink-0 ${
          smartBlackout
            ? "bg-red-600 border-red-400 text-white shadow-[0_0_20px_rgba(239,68,68,0.6)]"
            : "bg-red-600/15 border-red-500/50 text-red-300 hover:bg-red-600/25"
        }`}
      >
        <StopCircle className="w-3.5 h-3.5" />
        {smartBlackout ? "BLACKOUT ACTIF" : "BLACKOUT"}
      </button>
    </div>
  );
}
