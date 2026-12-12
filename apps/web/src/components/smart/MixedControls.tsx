"use client";

// Widget d'une sélection MIXTE (PAR + COB + lyres) : seulement ce que tous savent faire, la couleur et le strobe.
// Chaque projecteur rend la couleur à sa façon (voir ControlsDrawer.applyCommonColor).
// Wireframe : docs/wireframes/selection-widgets-wireframe.html.

import React, { useState } from "react";
import type { FixtureCategoryId } from "../../lib/fixtureCategories";
import { WHEEL_SLOTS, STROBE_LEVELS, type StrobeLevel } from "../../lib/lyreWheel";
import { HueBar, SwatchRow, hueOfRgb, rgbOfHue } from "./LyreDirect";

function ruleOf(family: FixtureCategoryId): string {
  if (family.startsWith("lyre") || family === "scanner") return "case la plus proche de la roue";
  if (family === "cob") return "couleur exacte, blancs à 0";
  return "couleur exacte";
}

const FAMILY_NAME: Partial<Record<FixtureCategoryId, string>> = {
  par_led: "PAR",
  cob: "COB",
  lyre_spot: "Lyre",
  lyre_wash: "Lyre",
  lyre_beam: "Lyre",
  scanner: "Scanner",
  led_bar: "Barre LED",
  blinder: "Blinder",
};

export function MixedColor({
  families,
  hasMovers,
  onColor,
}: {
  families: FixtureCategoryId[];
  hasMovers: boolean;
  onColor: (red: number, green: number, blue: number) => void;
}) {
  const [hue, setHue] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const seen = new Set<string>();
  const rules = families
    .map((family) => ({ name: FAMILY_NAME[family] ?? "Autre", rule: ruleOf(family) }))
    .filter((entry) => (seen.has(`${entry.name}|${entry.rule}`) ? false : (seen.add(`${entry.name}|${entry.rule}`), true)));

  return (
    <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_260px]">
      <section className="min-w-0 rounded-lg border border-white/10 bg-black/20">
        <header className="flex items-center justify-between border-b border-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
          <span>Couleur commune</span>
          <span className="normal-case tracking-normal">chaque projecteur la rend à sa façon</span>
        </header>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 p-2.5">
          <div className="min-w-[150px] flex-1">
            <HueBar
              hue={hue}
              label="Teinte commune"
              onHue={(value) => {
                setHue(value);
                setPicked(null);
                const [r, g, b] = rgbOfHue(value);
                onColor(r, g, b);
              }}
            />
          </div>
          <SwatchRow
            selected={picked}
            onPick={(index) => {
              const [r, g, b] = WHEEL_SLOTS[index].rgb;
              setPicked(index);
              setHue(hueOfRgb(r, g, b));
              onColor(r, g, b);
            }}
          />
        </div>
      </section>

      <section className="min-w-0 rounded-lg border border-white/10 bg-black/20">
        <header className="border-b border-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">Ce qui se passe</header>
        <div className="flex flex-col gap-1.5 p-2.5 text-[11px]">
          {rules.map((entry) => (
            <div key={`${entry.name}-${entry.rule}`} className="flex items-center gap-2">
              <span className="rounded-full border border-white/15 px-2 py-0.5 text-[10px] font-bold text-slate-300">{entry.name}</span>
              <span className="text-slate-400">{entry.rule}</span>
            </div>
          ))}
          {hasMovers && <p className="pt-1 text-[10px] text-slate-500">Direction et gobo : seulement pour les lyres. Clique « Lyres » pour y accéder.</p>}
        </div>
      </section>
    </div>
  );
}

export function MixedStrobe({
  level,
  count,
  onLevel,
}: {
  level: StrobeLevel;
  count: number;
  onLevel: (level: StrobeLevel) => void;
}) {
  return (
    <section className="min-w-0 rounded-lg border border-white/10 bg-black/20">
      <header className="flex items-center justify-between border-b border-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
        <span>Strobe</span>
        <span className="normal-case tracking-normal">{count} projecteurs</span>
      </header>
      <div className="flex flex-wrap gap-2 p-2.5" role="group" aria-label="Strobe">
        {STROBE_LEVELS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => onLevel(entry.id)}
            aria-pressed={level === entry.id}
            className={`min-h-[44px] min-w-[72px] touch-manipulation rounded-lg border px-4 text-[12px] font-bold ${
              level === entry.id ? "border-cyan-400 bg-cyan-500/20 text-cyan-100" : "border-white/15 text-slate-300 hover:bg-white/5"
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <p className="px-2.5 pb-2 text-[10px] text-slate-500">Vitesses génériques : à valider sur le matériel de chaque famille.</p>
    </section>
  );
}
