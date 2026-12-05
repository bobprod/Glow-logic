"use client";
// ─────────────────────────────────────────────────────────────────────────
// HazardArmButton — bouton LASER ou PYRO de la barre du haut.
//   • Armer : maintenir le bouton une seconde (un anneau se remplit). Relâcher avant = annulé.
//   • Désarmer : un clic, immédiat.
//   • Le texte indique l'état (« LASER armé » / « LASER désarmé »), pas seulement la couleur.
//   • Clavier : Espace ou Entrée maintenus, comme la souris.
// ─────────────────────────────────────────────────────────────────────────

import React, { useEffect, useRef, useState } from "react";
import useStore from "../store/useStore";
import { setHazardArmed, type ArmableHazard } from "../lib/hazardArm";

const HOLD_MS = 1000;
const RING_RADIUS = 9;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

export default function HazardArmButton({ hazard }: { hazard: ArmableHazard }) {
  const armed = useStore((s) => (hazard === "laser" ? s.laserArmed : s.pyroArmed));
  const setArmed = useStore((s) => (hazard === "laser" ? s.setLaserArmed : s.setPyroArmed));

  const [progress, setProgress] = useState(0); // 0 → 1 pendant l'appui
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const frameRef = useRef<number | null>(null);
  const startRef = useRef(0);

  const noun = hazard === "laser" ? "Laser" : "Pyro";
  const label = hazard === "laser" ? "LASER" : "PYRO";

  const cancelHold = () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    setProgress(0);
  };

  // Annule un appui en cours si le composant disparaît.
  useEffect(() => cancelHold, []);

  const commit = async (next: boolean) => {
    setBusy(true);
    setRefused(null);
    try {
      setArmed(await setHazardArmed(hazard, next));
    } catch (err) {
      setRefused((err as Error).message);
      window.setTimeout(() => setRefused(null), 4000);
    } finally {
      setBusy(false);
    }
  };

  const startHold = () => {
    if (armed || busy || frameRef.current !== null) return;
    startRef.current = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - startRef.current) / HOLD_MS);
      setProgress(p);
      if (p >= 1) {
        frameRef.current = null;
        setProgress(0);
        void commit(true);
        return;
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
  };

  const onClick = () => {
    // Un clic ne arme jamais : seulement un appui maintenu. Il désarme immédiatement.
    if (armed && !busy) void commit(false);
  };

  const isKey = (e: React.KeyboardEvent) => e.key === " " || e.key === "Enter";

  return (
    <button
      type="button"
      onClick={onClick}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if (isKey(e) && !armed) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (isKey(e)) cancelHold();
      }}
      disabled={busy}
      aria-pressed={armed}
      aria-label={armed ? `${noun} armé. Cliquer pour désarmer.` : `${noun} désarmé. Maintenir une seconde pour armer.`}
      title={armed ? `${noun} armé — clic pour désarmer` : `${noun} désarmé — maintenir 1 s pour armer`}
      className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[10px] font-bold select-none transition-colors disabled:opacity-60 ${
        armed
          ? "bg-red-500/20 border-red-400/60 text-red-200"
          : "bg-slate-800/60 border-slate-600 text-slate-300 hover:bg-slate-700/60"
      }`}
    >
      <svg width="18" height="18" viewBox="0 0 22 22" aria-hidden className="-ml-0.5 shrink-0">
        <circle cx="11" cy="11" r={RING_RADIUS} fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
        <circle
          cx="11"
          cy="11"
          r={RING_RADIUS}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - progress)}
          transform="rotate(-90 11 11)"
        />
      </svg>
      <span>{label}</span>
      <span className="font-medium opacity-80">{armed ? "armé" : "désarmé"}</span>
      {refused && (
        <span role="alert" className="absolute left-0 top-full mt-1 whitespace-nowrap rounded bg-slate-900 border border-red-500/40 px-2 py-1 text-[10px] text-red-300">
          Refusé : {refused}
        </span>
      )}
    </button>
  );
}
