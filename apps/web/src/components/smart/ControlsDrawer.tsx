"use client";

// Barre CONTROLES (étape Programmer) : une bande de commandes toujours visible
// (projecteur, intensité, couleurs rapides) + des onglets de modules qui dépendent
// de la famille du projecteur. Un seul module est ouvert à la fois : pas de colonnes
// côte à côte, un seul défilement vertical.
// Sélection multiple : intersection des modules (voir lib/controlProfiles).

import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, Power } from "lucide-react";
import useStore from "../../store/useStore";
import { dmxEngine } from "../../lib/dmxEngine";
import { isMirroredChannel, symmetricPanValues } from "../../lib/symmetry";
import { getCategory, type FixtureCategoryId } from "../../lib/fixtureCategories";
import {
  MODULE_LABELS,
  fixtureFamily,
  fixtureId as idOf,
  idsOfFamily,
  planSelection,
  type ControlModuleId,
  type FixtureLike,
} from "../../lib/controlProfiles";
import { absChannel, channelRange, channelsOf, findChannelOf, fromPercent, toPercent } from "../../lib/fixtureChannels";
import type { DmxChannel, PatchedFixture } from "../../types/dmx";
import XYPad from "../widgets/XYPad";
import ColorPicker from "../widgets/ColorPicker";
import HazardArmButton from "../HazardArmButton";

const QUICK_COLORS: Array<[number, number, number]> = [
  [255, 255, 255], [255, 51, 51], [255, 136, 0], [255, 238, 51], [51, 204, 51], [51, 204, 204],
];

const ZERO_TYPES = ["dimmer", "intensity", "red", "green", "blue", "white", "amber", "uv"];

function plural(label: string, count: number) {
  return count > 1 ? `${count} ${label}s` : `${count} ${label}`;
}

// Sans propriétés : pilote la sélection du store (étape Programmer).
// Avec `fixtures` + `selectedIds` : pilote ces projecteurs précis, avec leur vraie adresse du patch (écran Patch).
// `headerSlot` : champs propres à la fenêtre appelante (ex. univers, numéro, groupe dans le Patch), posés en tête de bande.
export default function ControlsDrawer({ fixtures: fixturesProp, selectedIds: forcedIds, headerSlot }: { fixtures?: PatchedFixture[]; selectedIds?: string[]; headerSlot?: React.ReactNode } = {}) {
  const storeFixtures = useStore((s) => s.fixtures);
  const fixtures = fixturesProp ?? storeFixtures;
  const forced = Boolean(fixturesProp);
  const fetchFixtures = useStore((s) => s.fetchFixtures);
  const selectedFixtureId = useStore((s) => s.selectedFixtureId);
  const selectedFixtureIds = useStore((s) => s.selectedFixtureIds);
  const selectFixture = useStore((s) => s.selectFixture);
  const toggleFixtureSelection = useStore((s) => s.toggleFixtureSelection);
  const selectedStageGroup = useStore((s) => s.selectedStageGroup);

  const [familyId, setFamilyId] = useState<FixtureCategoryId | null>(null);
  const [moduleId, setModuleId] = useState<ControlModuleId | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [symmetry, setSymmetry] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!forced) void fetchFixtures();
  }, [fetchFixtures, forced]);

  // Sélection par défaut : le premier projecteur (même comportement que l'ancien tiroir).
  // Un groupe sélectionné sur le plan garde la main : sinon cet effet efface le groupe aussitôt.
  useEffect(() => {
    if (forced || selectedStageGroup) return;
    if (!selectedFixtureId && selectedFixtureIds.length === 0 && fixtures[0]?.nodeId) selectFixture(fixtures[0].nodeId);
  }, [fixtures, forced, selectedFixtureId, selectedFixtureIds.length, selectFixture, selectedStageGroup]);

  // Relit les valeurs DMX 5 fois par seconde : les curseurs suivent les autres sources (MIDI, scènes).
  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 200);
    return () => clearInterval(timer);
  }, []);

  const ids = forcedIds ?? (selectedFixtureIds.length > 0 ? selectedFixtureIds : selectedFixtureId ? [selectedFixtureId] : []);
  const selection = useMemo(
    () => fixtures.filter((fixture) => fixture.nodeId && ids.includes(fixture.nodeId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fixtures, ids.join("|")],
  );

  const basePlan = useMemo(() => planSelection(selection as FixtureLike[]), [selection]);
  const activeFamily = familyId && basePlan.families.some((group) => group.id === familyId) ? familyId : null;
  const scoped = useMemo(() => {
    if (!activeFamily) return selection;
    const allowed = new Set(idsOfFamily(basePlan, activeFamily));
    return selection.filter((fixture) => allowed.has(idOf(fixture as FixtureLike)));
  }, [selection, basePlan, activeFamily]);
  const plan = useMemo(() => planSelection(scoped as FixtureLike[]), [scoped]);

  // Projecteurs réellement commandés : sans ceux qui demandent un armement (sauf sélection seule).
  const targets: PatchedFixture[] = useMemo(
    () => (plan.mode === "hazard" ? [] : scoped.filter((fixture) => !plan.excluded.includes(idOf(fixture as FixtureLike)))),
    [scoped, plan],
  );
  const reference = targets[0] ?? scoped[0];
  const active: ControlModuleId | null =
    moduleId && plan.modules.includes(moduleId) ? moduleId : plan.modules[0] ?? null;

  // ── Écriture DMX ──────────────────────────────────────────────────────────
  const valueAt = (fixture: PatchedFixture, channel: DmxChannel) =>
    dmxEngine.getChannel(Number(fixture.universe || 1), absChannel(fixture, channel));

  const valueOfTypes = (types: string[]) => {
    if (!reference) return 0;
    const channel = findChannelOf(reference, types);
    return channel ? valueAt(reference, channel) : 0;
  };

  // Envoie une valeur au premier canal de ce type de chaque projecteur commandé.
  const send = (types: string[], value: number) => {
    const mirrored =
      symmetry && targets.length > 1 && types.some((type) => isMirroredChannel(type))
        ? symmetricPanValues(value, targets.map((target) => ({ id: String(target.nodeId), x: target.gridPosition?.x })))
        : null;
    targets.forEach((target) => {
      const channel = findChannelOf(target, types);
      if (!channel) return;
      const sent = mirrored ? mirrored[String(target.nodeId)] ?? value : value;
      dmxEngine.setChannel(Number(target.universe || 1), absChannel(target, channel), sent, { source: "manual" });
    });
  };

  // Canal précis (avancé) : seulement sur les projecteurs du même profil et du même mode.
  const sendIndex = (channel: DmxChannel, value: number) => {
    if (!reference) return;
    targets
      .filter((target) => target.profileId === reference.profileId && target.activeMode === reference.activeMode)
      .forEach((target) => {
        const match = target.channels.find((candidate) => candidate.channel === channel.channel);
        if (match) dmxEngine.setChannel(Number(target.universe || 1), absChannel(target, match), value, { source: "manual" });
      });
  };

  const sendColor = (red: number, green: number, blue: number) => {
    send(["red"], red);
    send(["green"], green);
    send(["blue"], blue);
  };

  const dimmer = reference ? findChannelOf(reference, ["dimmer", "intensity"]) : undefined;
  const dimmerRange = dimmer ? channelRange(dimmer) : { min: 0, max: 255 };
  const dimmerPercent = dimmer && reference ? toPercent(valueAt(reference, dimmer), dimmerRange) : 0;
  const hasRgb = Boolean(reference && findChannelOf(reference, ["red"]) && findChannelOf(reference, ["green"]) && findChannelOf(reference, ["blue"]));

  if (fixtures.length === 0 || scoped.length === 0 || !reference) {
    return (
      <div className="flex h-full items-center justify-center bg-[#090b0e] text-sm font-semibold text-slate-500">
        {fixtures.length === 0 ? "Aucun projecteur dans le patch." : "Sélectionne un projecteur pour ouvrir ses contrôles."}
      </div>
    );
  }

  const labelOf = (module: ControlModuleId) => (module === "colorWheel" && plan.modules.includes("color") ? "Roue" : MODULE_LABELS[module]);
  const partialLabels = [...new Set(plan.partialModules.map((module) => MODULE_LABELS[module]))];
  const selectorLabel = scoped.length > 1 ? `${scoped.length} projecteurs` : reference.name;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#090b0e] text-slate-300">
      {/* Bande de commandes : toujours visible */}
      <div className="relative flex shrink-0 flex-wrap items-center gap-2 border-b border-white/5 px-3 py-2">
        {headerSlot}
        {/* En mode imposé (écran Patch), le nom est déjà dans l'en-tête de la barre : pas de sélecteur en double. */}
        <div className={forced ? "hidden" : "relative"}>
          <button
            type="button"
            onClick={() => setPickerOpen((open) => !open)}
            disabled={forced}
            aria-expanded={pickerOpen}
            className="flex max-w-[190px] items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/5"
            title="Choisir un projecteur (Ctrl ou Maj : en ajouter)"
          >
            <span className="truncate">{selectorLabel}</span>
            {!forced && <ChevronDown className="h-3.5 w-3.5 shrink-0" />}
          </button>
          {pickerOpen && (
            <div className="absolute left-0 top-9 z-40 max-h-36 w-56 overflow-y-auto rounded-lg border border-white/10 bg-[#12141A] p-1 shadow-2xl">
              {fixtures.map((fixture) => {
                const nodeId = fixture.nodeId || `fixture-${fixture.id}`;
                const selected = ids.includes(nodeId);
                return (
                  <button
                    key={nodeId}
                    type="button"
                    onClick={(event) => {
                      if (event.ctrlKey || event.shiftKey || event.metaKey) toggleFixtureSelection(nodeId, true);
                      else {
                        selectFixture(nodeId);
                        setPickerOpen(false);
                      }
                      setFamilyId(null);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[11px] font-bold ${
                      selected ? "bg-cyan-500/15 text-cyan-200" : "text-slate-300 hover:bg-white/5"
                    }`}
                  >
                    <span className="truncate">{fixture.name}</span>
                    <span className="shrink-0 text-[9px] font-semibold text-slate-500">{getCategory(fixtureFamily(fixture as FixtureLike)).label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {basePlan.families.length > 1 && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Familles de la sélection">
            <button
              type="button"
              onClick={() => setFamilyId(null)}
              aria-pressed={!activeFamily}
              className={`rounded-md border px-2 py-1 text-[11px] font-bold ${!activeFamily ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-200" : "border-white/10 text-slate-400 hover:bg-white/5"}`}
            >
              Tous ({selection.length})
            </button>
            {basePlan.families.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => setFamilyId(group.id)}
                aria-pressed={activeFamily === group.id}
                className={`rounded-md border px-2 py-1 text-[11px] font-bold ${activeFamily === group.id ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-200" : "border-white/10 text-slate-400 hover:bg-white/5"}`}
              >
                {plural(getCategory(group.id).label, group.count)}
              </button>
            ))}
          </div>
        )}

        {/* Onglets de modules : sur la même ligne que l'intensité (gain de hauteur) */}
        {plan.modules.length > 1 && (
          <div className="flex shrink-0 items-center gap-0.5" role="tablist" aria-label="Modules de contrôle">
            {plan.modules.map((module) => (
              <button
                key={module}
                type="button"
                role="tab"
                aria-selected={active === module}
                onClick={() => setModuleId(module)}
                className={`border-b-2 px-2 py-1 text-[11px] font-bold ${
                  active === module ? "border-cyan-400 text-white" : "border-transparent text-slate-500 hover:text-slate-300"
                }`}
              >
                {labelOf(module)}
              </button>
            ))}
          </div>
        )}

        {dimmer && (
          <>
            <div className="flex min-w-[130px] flex-1 items-center gap-2 text-[11px] font-bold text-slate-400">
              <span>Intensité</span>
              <input
                type="range"
                min={0}
                max={100}
                value={dimmerPercent}
                onChange={(event) => send(["dimmer", "intensity"], fromPercent(Number(event.target.value), dimmerRange))}
                className="min-w-0 flex-1 accent-cyan-400"
                aria-label="Intensité"
              />
              <span className="w-9 text-right font-mono text-cyan-300">{dimmerPercent}%</span>
            </div>
            <div className="hidden items-center gap-1 sm:flex">
              {[0, 50, 100].map((percent) => (
                <button
                  key={percent}
                  type="button"
                  onClick={() => send(["dimmer", "intensity"], fromPercent(percent, dimmerRange))}
                  className="rounded-md border border-white/10 bg-black/30 px-2 py-1 text-[11px] font-bold text-slate-300 hover:border-cyan-500/40"
                >
                  {percent}
                </button>
              ))}
            </div>
          </>
        )}

        {targets.length > 0 && (
          <button
            type="button"
            onClick={() => ZERO_TYPES.forEach((type) => send([type], 0))}
            className="flex items-center gap-1 rounded-md border border-red-500/20 bg-red-500/10 px-2 py-1 text-[11px] font-bold text-red-300 hover:bg-red-500/20"
            title="Éteindre : intensité et couleurs à zéro"
          >
            <Power className="h-3 w-3" />
            Éteindre
          </button>
        )}

        {/* Couleurs rapides : seulement quand le module Couleur (qui a déjà les présets) n'est pas ouvert. */}
        {hasRgb && plan.modules.includes("color") && active !== "color" && (
          <div className="hidden items-center gap-1 md:flex" role="group" aria-label="Couleurs rapides">
            {QUICK_COLORS.map(([r, g, b]) => (
              <button
                key={`${r}-${g}-${b}`}
                type="button"
                onClick={() => sendColor(r, g, b)}
                aria-label={`Couleur ${r}, ${g}, ${b}`}
                className="h-4 w-4 rounded-full border border-white/20 hover:scale-110"
                style={{ backgroundColor: `rgb(${r}, ${g}, ${b})` }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Module ouvert : seul endroit qui défile */}
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-1 custom-scrollbar">
        {active === "color" && hasRgb && (
          <ColorPicker
            dense
            red={valueOfTypes(["red"])}
            green={valueOfTypes(["green"])}
            blue={valueOfTypes(["blue"])}
            onRedChange={(value) => send(["red"], value)}
            onGreenChange={(value) => send(["green"], value)}
            onBlueChange={(value) => send(["blue"], value)}
            white={findChannelOf(reference, ["white"]) ? valueOfTypes(["white"]) : undefined}
            onWhiteChange={findChannelOf(reference, ["white"]) ? (value) => send(["white"], value) : undefined}
            amber={findChannelOf(reference, ["amber"]) ? valueOfTypes(["amber"]) : undefined}
            onAmberChange={findChannelOf(reference, ["amber"]) ? (value) => send(["amber"], value) : undefined}
            uv={findChannelOf(reference, ["uv"]) ? valueOfTypes(["uv"]) : undefined}
            onUvChange={findChannelOf(reference, ["uv"]) ? (value) => send(["uv"], value) : undefined}
          />
        )}

        {active === "colorWheel" && (
          <ChannelGrid
            channels={channelsOf(reference, ["color_wheel", "color"])}
            valueOf={(channel) => valueAt(reference, channel)}
            onChange={(channel, value) => send([String(channel.type)], value)}
            note="Chaque cran de la roue donne une couleur propre à ce projecteur."
          />
        )}

        {active === "strobe" && (
          <ChannelGrid
            channels={channelsOf(reference, ["strobe", "shutter", "speed"])}
            valueOf={(channel) => valueAt(reference, channel)}
            onChange={(channel, value) => send([String(channel.type)], value)}
          />
        )}

        {active === "gobo" && (
          <ChannelGrid
            channels={channelsOf(reference, ["gobo"])}
            valueOf={(channel) => valueAt(reference, channel)}
            onChange={(channel, value) => send([String(channel.type)], value)}
          />
        )}

        {active === "optics" && (
          <ChannelGrid
            channels={channelsOf(reference, ["prism", "focus", "zoom"])}
            valueOf={(channel) => valueAt(reference, channel)}
            onChange={(channel, value) => send([String(channel.type)], value)}
          />
        )}

        {active === "movement" && (() => {
          const pan = findChannelOf(reference, ["pan"]);
          const tilt = findChannelOf(reference, ["tilt"]);
          if (!pan || !tilt) return null;
          const panFine = findChannelOf(reference, ["pan_fine"]);
          const tiltFine = findChannelOf(reference, ["tilt_fine"]);
          return (
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
              <XYPad
                panValue={valueAt(reference, pan)}
                tiltValue={valueAt(reference, tilt)}
                onPanChange={(value) => send(["pan"], value)}
                onTiltChange={(value) => send(["tilt"], value)}
                onPanFineChange={panFine ? (value) => send(["pan_fine"], value) : undefined}
                onTiltFineChange={tiltFine ? (value) => send(["tilt_fine"], value) : undefined}
                universe={Number(reference.universe || 1)}
                panChannel={absChannel(reference, pan)}
                tiltChannel={absChannel(reference, tilt)}
                size={120}
                showLabels={false}
              />
              <div className="flex flex-col gap-2 text-[11px]">
                <div className="flex gap-4 font-mono text-slate-400">
                  <span>Pan <b className="text-cyan-300">{toPercent(valueAt(reference, pan), channelRange(pan))}%</b></span>
                  <span>Tilt <b className="text-cyan-300">{toPercent(valueAt(reference, tilt), channelRange(tilt))}%</b></span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => { send(["pan"], 127); send(["tilt"], 127); }}
                    className="rounded-md border border-white/10 px-2 py-1 font-bold text-slate-300 hover:bg-white/5"
                  >
                    Centrer
                  </button>
                  {targets.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSymmetry((current) => !current)}
                      aria-pressed={symmetry}
                      title="Symétrie : moitié gauche en pan normal, moitié droite en pan inversé"
                      className={`rounded-md border px-2 py-1 font-black ${symmetry ? "border-cyan-400 bg-cyan-500/20 text-cyan-200" : "border-white/10 text-slate-400 hover:border-cyan-500/40"}`}
                    >
                      SYM
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {active === "arming" && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <HazardArmButton hazard={fixtureFamily(reference as FixtureLike) === "laser" ? "laser" : "pyro"} />
              <p className="text-[11px] text-slate-400">
                Maintenir une seconde pour armer. Cet équipement ne suit jamais une sélection multiple.
              </p>
            </div>
          </div>
        )}

        {active === "advanced" && (
          <ChannelGrid
            channels={reference.channels.filter(
              (channel) =>
                !["dimmer", "intensity", "pan", "tilt", "pan_fine", "tilt_fine", "red", "green", "blue", "white", "amber", "uv", "color_wheel", "color", "gobo", "prism", "focus", "zoom", "strobe", "shutter", "speed"].includes(String(channel.type)),
            )}
            valueOf={(channel) => valueAt(reference, channel)}
            onChange={sendIndex}
            footer={
              <p className="text-[11px] text-slate-500">
                Famille : <b className="text-slate-300">{getCategory(fixtureFamily(reference as FixtureLike)).label}</b>. Elle se corrige dans le patch.
              </p>
            }
          />
        )}
      </div>

      {(partialLabels.length > 0 || plan.excluded.length > 0) && (
        <div className="shrink-0 border-t border-white/5 bg-black/30 px-3 py-1 text-[11px] text-slate-500">
          {partialLabels.length > 0 && `${partialLabels.join(", ")} : choisir une famille pour les afficher. `}
          {plan.excluded.length > 0 && `${plan.excluded.length} équipement(s) à armer exclu(s) : à piloter seuls.`}
        </div>
      )}
    </div>
  );
}

function ChannelGrid({
  channels,
  valueOf,
  onChange,
  note,
  footer,
}: {
  channels: DmxChannel[];
  valueOf: (channel: DmxChannel) => number;
  onChange: (channel: DmxChannel, value: number) => void;
  note?: string;
  footer?: React.ReactNode;
}) {
  if (channels.length === 0) return footer ? <>{footer}</> : null;
  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-x-6 gap-y-2 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
        {channels.map((channel) => {
          const range = channelRange(channel);
          const value = valueOf(channel);
          return (
            <label key={`${channel.channel}-${channel.type}`} className="flex items-center gap-2 text-[11px]">
              <span className="w-24 shrink-0 truncate font-bold capitalize text-slate-300" title={channel.name}>
                {channel.name || channel.function || channel.type}
              </span>
              <input
                type="range"
                min={range.min}
                max={range.max}
                value={value}
                onChange={(event) => onChange(channel, Number(event.target.value))}
                className="min-w-0 flex-1 accent-cyan-400"
              />
              <span className="w-9 text-right font-mono text-cyan-300">{toPercent(value, range)}%</span>
            </label>
          );
        })}
      </div>
      {note && <p className="text-[11px] text-slate-500">{note}</p>}
      {footer}
    </div>
  );
}
