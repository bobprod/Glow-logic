"use client";

import React, { useMemo, useRef, useState } from "react";
import { Lock, Plus, Zap } from "lucide-react";
import { fixtureFamily } from "../../lib/controlProfiles";
import { getCategory } from "../../lib/fixtureCategories";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  needLabel,
  RECIPES,
  recipeStrobeLevel,
} from "../../lib/lookRecipes/catalog";
import { iconSpecFor } from "../../lib/lookRecipes/iconSpec";
import { padTintFor } from "../../lib/lookRecipes/padTint";
import { checkCompatibility, isEligibleFixture, resolveRecipe } from "../../lib/lookRecipes/resolve";
import { DEFAULT_PARAMS, type LookRecipe, type RecipeCategory } from "../../lib/lookRecipes/types";
import { firstFreeSlot, SLOTS_PER_PAGE, uniqueName } from "../../lib/padSlots";
import useStore from "../../store/useStore";
import type { PatchedFixture } from "../../types/dmx";
import LookIcon from "./LookIcon";

type Filter = "pour-vous" | RecipeCategory;

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "pour-vous", label: "Pour vous" },
  ...CATEGORY_ORDER.map((id) => ({ id: id as Filter, label: CATEGORY_LABELS[id] })),
];

// Icône du pad dans « Mes looks » (voir LooksBoard) selon la catégorie de la recette.
const PAD_ICON: Record<RecipeCategory, string> = {
  ambiance: "Droplets",
  couleur: "Sparkles",
  mouvement: "Circle",
  impact: "Zap",
};

// Animations des icônes : seulement au survol d'une carte, et seulement si le système l'autorise.
const CSS = `
@keyframes lk-spin{to{transform:rotate(360deg)}}
@keyframes lk-sway{from{transform:rotate(-18deg)}to{transform:rotate(18deg)}}
@keyframes lk-breathe{from{transform:scaleY(.4)}to{transform:scaleY(1)}}
@keyframes lk-pulse{from{opacity:.35}to{opacity:1}}
@keyframes lk-flash{0%,100%{opacity:.15}50%{opacity:1}}
@keyframes lk-dash{to{stroke-dashoffset:-10}}
@media (prefers-reduced-motion:no-preference){
.lk-card:hover .lk-spin,.lk-card:focus-within .lk-spin{animation:lk-spin 1.6s linear infinite}
.lk-card:hover .lk-sway,.lk-card:focus-within .lk-sway{animation:lk-sway 1.4s ease-in-out infinite alternate}
.lk-card:hover .lk-breathe,.lk-card:focus-within .lk-breathe{animation:lk-breathe .9s ease-in-out infinite alternate}
.lk-card:hover .lk-pulse,.lk-card:focus-within .lk-pulse{animation:lk-pulse 1.2s ease-in-out infinite alternate}
.lk-card:hover .lk-flash,.lk-card:focus-within .lk-flash{animation:lk-flash .5s steps(2) infinite}
.lk-card:hover .lk-dash,.lk-card:focus-within .lk-dash{animation:lk-dash .8s linear infinite}
}`;

export default function LookLibrary() {
  const fixtures = useStore((s) => s.fixtures) as unknown as PatchedFixture[];
  const selectedFixtureIds = useStore((s) => s.selectedFixtureIds) as string[];
  const smartPads = useStore((s) => s.smartPads);
  const addSmartPad = useStore((s) => s.addSmartPad);
  const addToast = useStore((s) => s.addToast);

  const [filter, setFilter] = useState<Filter>("pour-vous");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Portée : les projecteurs sélectionnés dans le plan, sinon tous (comme l'enregistrement d'un look).
  const selected = useMemo(
    () => fixtures.filter((f) => selectedFixtureIds.includes(String(f.nodeId || f.id))),
    [fixtures, selectedFixtureIds],
  );
  const scope = selected.length > 0 ? selected : fixtures;
  const playable = useMemo(() => scope.filter(isEligibleFixture), [scope]);

  // « 4 PAR LED · 2 Lyres spot » : le parc que la bibliothèque a reconnu.
  const parc = useMemo(() => {
    const counts = new Map<string, number>();
    playable.forEach((f) => {
      const label = getCategory(fixtureFamily(f)).label;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    });
    return [...counts.entries()];
  }, [playable]);

  const evaluated = useMemo(
    () => RECIPES.map((recipe) => ({ recipe, compat: checkCompatibility(recipe, scope) })),
    [scope],
  );
  const visible = evaluated.filter((entry) =>
    filter === "pour-vous" ? entry.compat.ok : entry.recipe.category === filter,
  );

  const current = selectedId ? evaluated.find((entry) => entry.recipe.id === selectedId) ?? null : null;
  const preview = useMemo(
    () => (current && current.compat.ok ? resolveRecipe(current.recipe, DEFAULT_PARAMS, scope) : null),
    [current, scope],
  );

  // Flèches, Début et Fin entre les catégories, comme attendu d'une liste d'onglets.
  const handleTabKey = (event: React.KeyboardEvent, index: number) => {
    const last = FILTERS.length - 1;
    const next =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    setFilter(FILTERS[next].id);
    tabRefs.current[next]?.focus();
  };

  const handleAdd = (recipe: LookRecipe) => {
    if (smartPads.length >= 4 * SLOTS_PER_PAGE) {
      addToast({ type: "warning", message: "Les 64 pads sont pleins", detail: "Supprimez un look pour libérer une place." });
      return;
    }
    const resolved = resolveRecipe(recipe, DEFAULT_PARAMS, scope);
    if (resolved.usedFixtureIds.length === 0) {
      addToast({ type: "warning", message: `« ${recipe.name} » ne concerne aucun de vos projecteurs`, detail: needLabel(checkCompatibility(recipe, scope).missing) });
      return;
    }
    const { page, slot } = firstFreeSlot(smartPads);
    const tint = padTintFor(resolved.dominantColor);
    const name = uniqueName(recipe.name, smartPads);
    addSmartPad({
      id: Date.now(),
      name,
      color: tint.color,
      textColor: tint.textColor,
      iconName: PAD_ICON[recipe.category],
      qlcPage: 1,
      qlcWidget: 80 + page * SLOTS_PER_PAGE + slot,
      dmxValues: resolved.dmxValues,
      ...(resolved.dmxCommands.length > 0 ? { dmxCommands: resolved.dmxCommands } : {}),
      ...(resolved.motion ? { motion: resolved.motion } : {}),
      recipe: { id: recipe.id, params: DEFAULT_PARAMS },
      midiNote: -1,
      midiChannel: 1,
      gridCol: slot % 4,
      gridRow: Math.floor(slot / 4),
      gridW: 1,
      gridH: 1,
      page,
      slot,
    } as Parameters<typeof addSmartPad>[0]);
    const count = resolved.usedFixtureIds.length;
    addToast({
      type: "success",
      message: `Look « ${name} » ajouté`,
      detail: `Page ${page + 1}, pad ${slot + 1} · ${count} projecteur${count > 1 ? "s" : ""}`,
    });
    if (recipeStrobeLevel(recipe) === "fast") {
      addToast({ type: "warning", message: "Strobe rapide", detail: "À éviter si le public est sensible aux flashs." });
    }
  };

  if (fixtures.length === 0) {
    return (
      <div className="flex h-full min-h-[140px] flex-col items-center justify-center gap-1.5 p-4 text-center">
        <Zap className="h-5 w-5 text-purple-400" />
        <p className="text-xs font-bold text-slate-300">Aucun projecteur</p>
        <p className="text-[11px] font-semibold text-slate-400">Ajoutez vos appareils à l'étape Patch : les looks s'adapteront à votre parc.</p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <style>{CSS}</style>

      <div className="shrink-0 space-y-1.5 border-b border-white/5 px-2.5 py-2">
        <p className="text-[11px] font-semibold text-slate-400">
          {selected.length > 0 ? `Sélection : ${selected.length} projecteur${selected.length > 1 ? "s" : ""}` : "Votre parc détecté"}
        </p>
        <div className="flex flex-wrap gap-1">
          {parc.length === 0 ? (
            <span className="text-[11px] font-semibold text-amber-300">Aucun projecteur jouable (lasers et fumigènes exclus)</span>
          ) : (
            parc.map(([label, count]) => (
              <span key={label} className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-bold text-cyan-100">
                {label} ×{count}
              </span>
            ))
          )}
        </div>
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Catégories de looks">
          {FILTERS.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              ref={(node) => { tabRefs.current[index] = node; }}
              id={`look-tab-${item.id}`}
              aria-controls="look-tabpanel"
              tabIndex={filter === item.id ? 0 : -1}
              onKeyDown={(event) => handleTabKey(event, index)}
              aria-selected={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={`min-h-9 rounded-full border px-2.5 text-[11px] font-bold transition-colors ${
                filter === item.id
                  ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-100"
                  : "border-white/10 text-slate-400 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div id="look-tabpanel" role="tabpanel" aria-labelledby={`look-tab-${filter}`} className="min-h-0 flex-1 overflow-y-auto p-2 custom-scrollbar">
        {visible.length === 0 ? (
          <p className="p-3 text-center text-[11px] font-semibold text-slate-400">
            Aucun look compatible avec votre parc ici. Essayez une autre catégorie.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-2">
            {visible.map(({ recipe, compat }) => {
              const spec = iconSpecFor(recipe);
              const strobe = recipeStrobeLevel(recipe);
              const isCurrent = selectedId === recipe.id;
              return (
                <li key={recipe.id} className="lk-card relative">
                  <button
                    type="button"
                    onClick={() => setSelectedId(recipe.id)}
                    aria-pressed={isCurrent}
                    className={`block w-full overflow-hidden rounded-lg border bg-black/40 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                      isCurrent ? "border-cyan-400/70 ring-1 ring-cyan-400/40" : "border-white/10 hover:border-purple-500/40"
                    } ${compat.ok ? "" : "opacity-55"}`}
                  >
                    <LookIcon spec={spec} />
                    <span className="block px-1.5 pb-1.5 pt-1">
                      <span className="block truncate text-xs font-semibold text-white">{recipe.name}</span>
                      <span className="flex items-center gap-1 text-[11px] text-slate-400">
                        {compat.ok ? (
                          strobe !== "none" ? (
                            <span className="flex items-center gap-0.5 font-bold text-amber-300">
                              <Zap className="h-3 w-3" aria-hidden="true" />
                              {strobe === "fast" ? "Strobe fort" : "Strobe"}
                            </span>
                          ) : (
                            <span className="truncate">{CATEGORY_LABELS[recipe.category]}</span>
                          )
                        ) : (
                          <span className="flex items-center gap-0.5 truncate">
                            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{needLabel(compat.missing)}</span>
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                  {compat.ok && (
                    <button
                      type="button"
                      onClick={() => handleAdd(recipe)}
                      aria-label={`Ajouter le look ${recipe.name} aux pads`}
                      title="Ajouter aux pads"
                      className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-md border border-white/20 bg-black/70 text-white outline-none transition-colors hover:border-cyan-400/60 hover:text-cyan-200 focus-visible:ring-2 focus-visible:ring-cyan-400/60"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {current && (
        <div className="shrink-0 space-y-1.5 border-t border-white/10 bg-black/30 px-2.5 py-2" aria-live="polite">
          <p className="text-xs font-black text-white">{current.recipe.name}</p>
          <p className="text-[11px] font-semibold leading-snug text-slate-300">{current.recipe.description}</p>
          {current.compat.ok && preview ? (
            <p className="text-[11px] font-semibold text-slate-400">
              Utilise {preview.usedFixtureIds.length} projecteur{preview.usedFixtureIds.length > 1 ? "s" : ""} sur {preview.eligibleCount}.
            </p>
          ) : (
            <p className="text-[11px] font-bold text-amber-300">{needLabel(current.compat.missing)}.</p>
          )}
          {preview?.warnings.map((warning) => (
            <p key={warning} className="text-[11px] font-semibold text-amber-300">{warning}</p>
          ))}
          {current.compat.ok && (
            <button
              type="button"
              onClick={() => handleAdd(current.recipe)}
              className="flex w-full items-center justify-center min-h-9 gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2 text-[11px] font-black uppercase tracking-tight text-cyan-100 transition-colors hover:bg-cyan-500/25"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter aux pads
            </button>
          )}
        </div>
      )}
    </div>
  );
}
