"use client";
import React, { useEffect, useMemo, useState } from "react";
import useStore from "../../store/useStore";
import FixtureInspectorPanel from "./FixtureInspectorPanel";
import SelectionSpreadBar from "./SelectionSpreadBar";
import type { PatchedFixture } from "../../types/dmx";

/**
 * SelectionPanel — réglages de 2 projecteurs ou plus, dans l'Inspecteur (structure MyStrow).
 *
 *   En-tête « N projecteurs » → navigateur Préc. / Tous / Suiv. → réglages (couleur, position,
 *   adaptés aux projecteurs choisis) → Effets rapides (vague : ordre, mode, vitesse, déphasage).
 *
 * « Tous » règle l'ensemble. Préc./Suiv. isolent un projecteur sans perdre la sélection.
 * Les effets de vague ne sont proposés que sur « Tous » (ils n'ont de sens que pour un groupe).
 */

function keyOf(f: PatchedFixture) {
  return String(f.nodeId || f.id);
}

export default function SelectionPanel({ fixtureIds }: { fixtureIds: string[] }) {
  const fixtures = useStore((s) => s.fixtures);
  const setSelectedFixtureIds = useStore((s) => s.setSelectedFixtureIds);
  const [focusIndex, setFocusIndex] = useState<number | null>(null); // null = Tous

  const selected = useMemo(
    () => fixtures.filter((f) => fixtureIds.includes(keyOf(f))),
    [fixtures, fixtureIds],
  );

  // La sélection change : on revient sur « Tous ».
  const signature = fixtureIds.join("|");
  useEffect(() => setFocusIndex(null), [signature]);

  if (selected.length === 0) return null;
  const focus = focusIndex !== null ? selected[focusIndex] ?? null : null;
  const step = (delta: number) =>
    setFocusIndex((i) => {
      const base = i === null ? (delta > 0 ? -1 : selected.length) : i;
      return (base + delta + selected.length) % selected.length;
    });

  const navBtn =
    "rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-300 hover:bg-white/10";

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-black uppercase tracking-widest text-cyan-200">
          {selected.length} projecteurs sélectionnés
        </p>
        <button
          type="button"
          onClick={() => setSelectedFixtureIds([])}
          className="rounded-md border border-white/10 px-2 py-1 text-[9px] font-black uppercase tracking-wider text-slate-400 hover:text-white"
          title="Vider la sélection"
        >
          Vider
        </button>
      </div>

      <div className="grid grid-cols-[auto_1fr_auto] gap-1.5">
        <button type="button" onClick={() => step(-1)} className={navBtn}>Préc.</button>
        <button
          type="button"
          onClick={() => setFocusIndex(null)}
          className={`rounded-lg border px-2 py-1.5 text-[10px] font-black uppercase tracking-wider ${
            focus === null
              ? "border-cyan-300/50 bg-cyan-400/15 text-cyan-100"
              : "border-white/10 bg-black/30 text-slate-300 hover:bg-white/10"
          }`}
        >
          {focus ? focus.name.slice(0, 16) : `Tous (${selected.length})`}
        </button>
        <button type="button" onClick={() => step(1)} className={navBtn}>Suiv.</button>
      </div>

      <FixtureInspectorPanel fixtureId={keyOf(focus ?? selected[0])} layout="sidebar" focusId={focus ? keyOf(focus) : null} />

      {focus === null && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Effets rapides</p>
          <SelectionSpreadBar fixtures={selected} layout="stack" />
        </div>
      )}
    </div>
  );
}
