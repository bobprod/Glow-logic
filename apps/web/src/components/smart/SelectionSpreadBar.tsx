"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { dmxEngine } from "../../lib/dmxEngine";
import useStore from "../../store/useStore";
import { barsToMs } from "../../lib/spreadClip";
import {
  advanceBeats,
  cycleAt,
  orderTargets,
  phaseOffsets,
  spreadValue,
  type SpreadMode,
  type SpreadOrder,
  type SpreadTarget,
} from "../../lib/selectionSpread";
import type { PatchedFixture } from "../../types/dmx";

/**
 * SelectionSpreadBar — bloc « Sélection » du plan de feu.
 *
 * Visible quand au moins deux projecteurs sont sélectionnés. Fait varier l'intensité
 * des projecteurs sélectionnés en une vague, répartie selon l'ordre et le mode choisis.
 * Le calcul est dans `lib/selectionSpread` (pur, testé). Ce composant ne fait que
 * l'envoi DMX, à cadence fixe, tant que « Vague » est active.
 *
 * Limite de cette étape : seule l'intensité (dimmer) est pilotée, et la vitesse est en Hz.
 * La synchro sur l'horloge musicale et l'enregistrement dans la timeline viennent ensuite.
 */

const ORDERS: Array<[SpreadOrder, string]> = [
  ["top-down", "Haut → bas"],
  ["bottom-up", "Bas → haut"],
  ["left-right", "Gauche → droite"],
  ["right-left", "Droite → gauche"],
  ["as-selected", "Ordre de sélection"],
];

const MODES: Array<[SpreadMode, string]> = [
  ["chase", "Vague"],
  ["mirror", "Miroir"],
  ["odd-even", "Pair / impair"],
  ["random", "Aléatoire"],
  ["sync", "Synchro (sans déphasage)"],
];

const TICK_MS = 40; // 25 Hz : même cadence que le moteur DMX de l'interface.

/** Durée d'un cycle de vague, en mesures (1 mesure = 4 temps). */
const CYCLE_BARS: Array<[number, string]> = [
  [0.25, "1/4 mesure"],
  [0.5, "1/2 mesure"],
  [1, "1 mesure"],
  [2, "2 mesures"],
  [4, "4 mesures"],
];

function fixtureId(fixture: PatchedFixture): string {
  return String(fixture.nodeId || fixture.id);
}

function absChannel(fixture: PatchedFixture, channelNumber: number): number {
  return Number(fixture.startAddress || fixture.start_address || 1) + channelNumber - 1;
}

/** Canal intensité d'un projecteur (dimmer, à défaut intensity). Absent = projecteur ignoré. */
function dimmerOf(fixture: PatchedFixture) {
  return fixture.channels.find((c) => c.type === "dimmer") ?? fixture.channels.find((c) => c.type === "intensity");
}

export default function SelectionSpreadBar({ fixtures, layout = "bar" }: { fixtures: PatchedFixture[]; layout?: "bar" | "stack" }) {
  const stack = layout === "stack";
  const [order, setOrder] = useState<SpreadOrder>("top-down");
  const [mode, setMode] = useState<SpreadMode>("chase");
  const [spread, setSpread] = useState(1);
  const [center, setCenter] = useState(160);
  const [depth, setDepth] = useState(0.8);
  const [cycleBars, setCycleBars] = useState(1);
  const [live, setLive] = useState(false);
  // Tempo du show (même source que la barre du haut : store.bpm, poussé au serveur via smart:bpm).
  const bpm = useStore((s) => s.bpm);
  const addClip = useStore((s) => s.addClip);
  const clips = useStore((s) => s.clips);
  const addToast = useStore((s) => s.addToast);
  const addEffectLayer = useStore((s) => s.addEffectLayer);

  // Projecteurs ayant un canal intensité, avec leur position sur le plan.
  const targets = useMemo(
    () =>
      fixtures
        .filter((f) => dimmerOf(f))
        .map((f) => ({
          fixture: f,
          spread: { id: fixtureId(f), x: f.gridPosition?.x ?? 0, y: f.gridPosition?.y ?? 0 } as SpreadTarget,
        })),
    [fixtures],
  );

  const phases = useMemo(
    () => phaseOffsets(targets.map((t) => t.spread), { order, mode, spread }),
    [targets, order, mode, spread],
  );

  // Boucle d'envoi : tant que « Vague » est active. Lit les valeurs courantes par référence.
  const latest = useRef({ targets, phases, center, depth, cycleBars, bpm });
  // Mise à jour de la référence après chaque rendu (jamais pendant le rendu).
  useEffect(() => {
    latest.current = { targets, phases, center, depth, cycleBars, bpm };
  });

  useEffect(() => {
    if (!live) return;
    // Compteur de temps intégré à chaque tick : suit le tempo courant, sans dérive ni saut.
    let beats = 0;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const { targets: list, phases: ph, center: c, depth: d, cycleBars: bars, bpm: tempo } = latest.current;
      beats = advanceBeats(beats, now - last, tempo);
      last = now;
      const cycle = cycleAt(beats, bars);
      for (const { fixture, spread: t } of list) {
        const dimmer = dimmerOf(fixture);
        if (!dimmer) continue;
        const value = spreadValue(c, d, cycle, ph[t.id] ?? 0);
        dmxEngine.setChannel(Number(fixture.universe || 1), absChannel(fixture, dimmer.channel), value, { source: "manual" });
      }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [live]);

  if (fixtures.length < 2) return null;

  const ignored = fixtures.length - targets.length;

  /** Ajoute la vague comme clip de la timeline, à la suite des clips existants (8 mesures). */
  const addToTimeline = () => {
    if (targets.length === 0) return;
    const endTime = clips.reduce((max, clip) => Math.max(max, clip.startTime + clip.duration), 0);
    addClip({
      id: `spread-${Date.now()}`,
      track: "lights",
      name: `VAGUE · ${targets.length} PROJ.`,
      startTime: endTime + 1000,
      duration: barsToMs(8, bpm),
      color: "#7c3aed",
      textColor: "#ffffff",
      sourceType: "spread",
      spread: {
        fixtures: targets.map(({ fixture, spread: t }) => {
          const dimmer = dimmerOf(fixture)!;
          return {
            id: t.id,
            universe: Number(fixture.universe || 1),
            channel: absChannel(fixture, dimmer.channel),
            x: t.x,
            y: t.y,
          };
        }),
        order,
        mode,
        spread,
        center,
        depth,
        cycleBars,
      },
    });
    addToast({ type: "success", message: "Vague ajoutée à la timeline", detail: `${targets.length} projecteurs · 8 mesures` });
  };

  /**
   * Ajoute la vague comme couche d'effet empilable (lib/effectLayers). Les canaux suivent
   * l'ordre choisi ; seul le mode « Vague » est reproduit (déphasage = chase). Les autres modes
   * sont créés sans déphasage : à compléter, voir le compte rendu.
   */
  const addLayer = () => {
    if (targets.length === 0) return;
    const byId = new Map(targets.map((t) => [t.spread.id, t.fixture]));
    const ordered = orderTargets(targets.map((t) => t.spread), order);
    addEffectLayer({
      name: `Vague ${targets.length} proj.`,
      targets: ordered.map((id) => {
        const fixture = byId.get(id)!;
        return { universe: Number(fixture.universe || 1), channel: absChannel(fixture, dimmerOf(fixture)!.channel) };
      }),
      channel: "intensity",
      amount: depth,
      center,
      speedBars: cycleBars,
      chase: mode === "chase" ? spread : 0,
      direction: 1,
      blend: "replace",
    });
    addToast({ type: "success", message: "Couche d'effet ajoutée", detail: `${targets.length} projecteurs · voir « Couches d'effet »` });
  };

  return (
    <div className={`${stack ? "flex flex-col gap-2" : "flex flex-wrap items-center gap-2"} rounded-xl border border-cyan-500/20 bg-black/35 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-400`}>
      {!stack && <span className="mr-1 text-cyan-200">{fixtures.length} sélectionnés</span>}
      {ignored > 0 && <span className="text-amber-300">({ignored} sans dimmer ignoré{ignored > 1 ? "s" : ""})</span>}

      <label className={stack ? "flex items-center justify-between gap-2" : "flex items-center gap-1"}>
        Ordre
        <select
          value={order}
          onChange={(e) => setOrder(e.target.value as SpreadOrder)}
          className="rounded-md border border-white/10 bg-black/40 px-1.5 py-1 normal-case tracking-normal text-slate-200"
        >
          {ORDERS.map(([v, label]) => (
            <option key={v} value={v}>{label}</option>
          ))}
        </select>
      </label>

      <label className={stack ? "flex items-center justify-between gap-2" : "flex items-center gap-1"}>
        Mode
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as SpreadMode)}
          className="rounded-md border border-white/10 bg-black/40 px-1.5 py-1 normal-case tracking-normal text-slate-200"
        >
          {MODES.map(([v, label]) => (
            <option key={v} value={v}>{label}</option>
          ))}
        </select>
      </label>

      <label className={stack ? "flex items-center justify-between gap-2" : "flex items-center gap-1"}>
        Déphasage
        <input type="range" min={0} max={1} step={0.01} value={spread} onChange={(e) => setSpread(Number(e.target.value))} className={`${stack ? "min-w-0 flex-1" : "w-20"} accent-cyan-400`} />
        <span className="w-8 normal-case tracking-normal text-slate-300">{Math.round(spread * 100)}%</span>
      </label>

      <label className={stack ? "flex items-center justify-between gap-2" : "flex items-center gap-1"}>
        Centre
        <input type="range" min={0} max={255} step={1} value={center} onChange={(e) => setCenter(Number(e.target.value))} className={`${stack ? "min-w-0 flex-1" : "w-20"} accent-cyan-400`} />
        <span className="w-8 normal-case tracking-normal text-slate-300">{center}</span>
      </label>

      <label className={stack ? "flex items-center justify-between gap-2" : "flex items-center gap-1"}>
        Amplitude
        <input type="range" min={0} max={1} step={0.01} value={depth} onChange={(e) => setDepth(Number(e.target.value))} className={`${stack ? "min-w-0 flex-1" : "w-20"} accent-cyan-400`} />
        <span className="w-8 normal-case tracking-normal text-slate-300">{Math.round(depth * 100)}%</span>
      </label>

      <label className={stack ? "flex items-center justify-between gap-2" : "flex items-center gap-1"}>
        Cycle
        <select
          value={cycleBars}
          onChange={(e) => setCycleBars(Number(e.target.value))}
          className="rounded-md border border-white/10 bg-black/40 px-1.5 py-1 normal-case tracking-normal text-slate-200"
        >
          {CYCLE_BARS.map(([v, label]) => (
            <option key={v} value={v}>{label}</option>
          ))}
        </select>
        <span className="normal-case tracking-normal text-slate-300">@ {Math.round(bpm)} BPM</span>
      </label>

      <button
        type="button"
        disabled={targets.length === 0}
        onClick={() => setLive((v) => !v)}
        className={`rounded-md border px-2.5 py-1 disabled:opacity-40 ${
          live ? "border-cyan-300/50 bg-cyan-400/20 text-cyan-100" : "border-white/10 bg-black/30 text-slate-300 hover:bg-white/5"
        }`}
      >
        {live ? "Arrêter la vague" : "Lancer la vague"}
      </button>

      <button
        type="button"
        disabled={targets.length === 0}
        onClick={addToTimeline}
        className="rounded-md border border-violet-400/30 bg-violet-500/15 px-2.5 py-1 text-violet-100 hover:bg-violet-500/25 disabled:opacity-40"
      >
        Ajouter à la timeline
      </button>

      <button
        type="button"
        disabled={targets.length === 0}
        onClick={addLayer}
        title="Crée une couche d'effet empilable (voir Couches d'effet dans le panneau de groupe)"
        className="rounded-md border border-amber-400/30 bg-amber-500/15 px-2.5 py-1 text-amber-100 hover:bg-amber-500/25 disabled:opacity-40"
      >
        Ajouter en couche
      </button>
    </div>
  );
}
