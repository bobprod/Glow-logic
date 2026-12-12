"use client";
import React, { useMemo } from "react";
import useStore from "../../store/useStore";
import ControlsDrawer from "./ControlsDrawer";
import SelectionSpreadBar from "./SelectionSpreadBar";
import type { PatchedFixture } from "../../types/dmx";

/**
 * SelectionPanel — 2 projecteurs ou plus, dans l'Inspecteur.
 *
 *   En-tête « N projecteurs » + Vider → le MÊME contrôle que le tiroir du Programmer
 *   (ControlsDrawer, avec MIDI) qui agit sur toute la sélection → Effets rapides (vague).
 *
 * Plus de navigateur Préc./Tous/Suiv. ni d'inspecteur séparé : un seul contrôle, une seule logique
 * d'allumage (fixtureLight). Pour régler un seul projecteur, on le clique seul dans le plan.
 */

function keyOf(f: PatchedFixture) {
  return String(f.nodeId || f.id);
}

export default function SelectionPanel({ fixtureIds }: { fixtureIds: string[] }) {
  const fixtures = useStore((s) => s.fixtures);
  const setSelectedFixtureIds = useStore((s) => s.setSelectedFixtureIds);

  const selected = useMemo(
    () => fixtures.filter((f) => fixtureIds.includes(keyOf(f))),
    [fixtures, fixtureIds],
  );

  if (selected.length === 0) return null;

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

      <ControlsDrawer midi />

      <div className="space-y-1.5">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Effets rapides</p>
        <SelectionSpreadBar fixtures={selected} layout="stack" />
      </div>
    </div>
  );
}
