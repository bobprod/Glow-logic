"use client";

import React from "react";
import { StopCircle, Sun, Gauge } from "lucide-react";
import useStore from "../../store/useStore";
import { socket } from "../../lib/socket";
import { dmxToPercent } from "../../lib/dmxLevel";
import { useShallow } from "zustand/react/shallow";

// Zone centre, second bloc : Master et Vitesse (chacun avec son nom et sa valeur), puis BLACKOUT.
export default function LiveControlGroup() {
  const {
    smartBlackout,
    setSmartBlackout,
    masterDimmer,
    setMasterDimmer,
    effectSpeed,
    setEffectSpeed,
    addToast,
  } = useStore(useShallow((s) => ({ smartBlackout: s.smartBlackout, setSmartBlackout: s.setSmartBlackout, masterDimmer: s.masterDimmer, setMasterDimmer: s.setMasterDimmer, effectSpeed: s.effectSpeed, setEffectSpeed: s.setEffectSpeed, addToast: s.addToast })));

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

  const masterPercent = dmxToPercent(masterDimmer);
  const speedLabel = effectSpeed.toFixed(2).replace(".", ",");

  return (
    <div className="flex w-full md:w-auto items-center gap-2 shrink-0">
      {/* Master et Vitesse empilés (une ligne chacun) pour tenir dans la ligne du haut. */}
      <div className="flex h-12 flex-col bg-black/40 rounded-lg border border-white/5 overflow-hidden shrink-0">
        {/* Master Dimmer (global, distinct des dimmers de zone) */}
        <div
          className="flex flex-1 items-center gap-2 px-2.5 border-b border-white/5"
          title="Master Dimmer global (atténue toutes les sorties DMX)"
        >
          <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="hidden md:inline text-[10px] text-amber-200/80 font-bold tracking-widest uppercase leading-none">Master</span>
          <input
            type="range"
            min={0}
            max={255}
            step={1}
            value={masterDimmer}
            onChange={(event) => setMasterDimmer(Number(event.target.value))}
            className="w-10 md:w-16 h-1 accent-amber-400 cursor-pointer"
            aria-label="Master Dimmer"
          />
          <span className="text-amber-300 font-mono text-[11px] leading-none font-bold min-w-[36px] md:min-w-[40px] text-right">
            {masterPercent} %
          </span>
        </div>

        {/* SPEED : multiplicateur global de vitesse des oscillateurs (effets) */}
        <div
          className="flex flex-1 items-center gap-2 px-2.5"
          title="Vitesse globale des effets (oscillateurs) — 1,00× = vitesse normale"
        >
          <Gauge className="w-3.5 h-3.5 text-purple-400 shrink-0" />
          <span className="hidden md:inline text-[10px] text-purple-200/80 font-bold tracking-widest uppercase leading-none">Vitesse</span>
          <input
            type="range"
            min={0.25}
            max={4}
            step={0.05}
            value={effectSpeed}
            onChange={(event) => setEffectSpeed(Number(event.target.value))}
            className="w-10 md:w-16 h-1 accent-purple-400 cursor-pointer"
            aria-label="Vitesse des effets"
          />
          <span className="text-purple-300 font-mono text-[11px] leading-none font-bold min-w-[36px] md:min-w-[40px] text-right">
            {speedLabel}×
          </span>
        </div>
      </div>

      <button
        onClick={handleBlackout}
        aria-pressed={smartBlackout}
        title={smartBlackout ? "Blackout actif : toutes les sorties sont coupées. Cliquer pour rétablir." : "Couper toutes les sorties (blackout)"}
        className={`flex items-center gap-1.5 min-h-9 px-2.5 rounded-xl text-[11px] font-black tracking-wider transition-all border shrink-0 ${
          smartBlackout
            ? "bg-red-600 border-red-400 text-white shadow-[0_0_20px_rgba(239,68,68,0.6)]"
            : "bg-red-600/15 border-red-500/50 text-red-300 hover:bg-red-600/25"
        }`}
      >
        <StopCircle className="w-3.5 h-3.5" />
        <span className="xl:hidden">{smartBlackout ? "ACTIF" : "STOP"}</span>
        <span className="hidden xl:inline">{smartBlackout ? "BLACKOUT ACTIF" : "BLACKOUT"}</span>
      </button>
    </div>
  );
}
