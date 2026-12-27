"use client";

// Barre CONTROLES (étape Programmer) : une bande de commandes toujours visible
// (projecteur, intensité, couleurs rapides) + des onglets de modules qui dépendent
// de la famille du projecteur. Un seul module est ouvert à la fois : pas de colonnes
// côte à côte, un seul défilement vertical.
// Sélection multiple : intersection des modules (voir lib/controlProfiles).

import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, Power, PowerOff } from "lucide-react";
import useStore from "../../store/useStore";
import { dmxEngine } from "../../lib/dmxEngine";
import { subscribeDmxStore } from "../../lib/dmxLiveStore";
import { fixtureLight } from "../../lib/fixtureLightEngine";
import { lightChannelsOfFixture } from "../../lib/fixtureLight";
import { isMirroredChannel, symmetricPanValues } from "../../lib/symmetry";
import { getCategory, type FixtureCategoryId } from "../../lib/fixtureCategories";
import {
  COB_COVERED_TYPES,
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
import MidiTarget from "./MidiTarget";
import ColorPicker from "../widgets/ColorPicker";
import HazardArmButton from "../HazardArmButton";
import CobControls from "./CobControls";
import LyreDirect, { LyreWheelPicker } from "./LyreDirect";
import { MixedColor, MixedStrobe } from "./MixedControls";
import { isWarmWhiteName, snapCobStrobe } from "../../lib/cobLed";
import {
  nearestWheelSlot,
  strobeLevelOfValue,
  strobeValueOfLevel,
  wheelValueOfSlot,
  type StrobeLevel,
} from "../../lib/lyreWheel";
import { commonShellModules, moduleOfTab } from "../../lib/controlShell";
import {
  SHELL_TAB_LABEL,
  buildShellView,
  type ShellMode,
  type ShellTab,
} from "../../lib/controlShell";

// Shell V3 (onglets selon la famille, dock réduit en Perform). Désactivé par défaut :
// activer avec NEXT_PUBLIC_CONTROLS_SHELL_V3=1 dans l'environnement de l'appareil de test.
const SHELL_V3 = process.env.NEXT_PUBLIC_CONTROLS_SHELL_V3 === "1";

const QUICK_COLORS: Array<[number, number, number]> = [
  [255, 255, 255], [255, 51, 51], [255, 136, 0], [255, 238, 51], [51, 204, 51], [51, 204, 204],
];

function plural(label: string, count: number) {
  return count > 1 ? `${count} ${label}s` : `${count} ${label}`;
}

// Sans propriétés : pilote la sélection du store (étape Programmer).
// Avec `fixtures` + `selectedIds` : pilote ces projecteurs précis, avec leur vraie adresse du patch (écran Patch).
// `headerSlot` : champs propres à la fenêtre appelante (ex. univers, numéro, groupe dans le Patch), posés en tête de bande.
// midi : pastilles MIDI Learn sur Intensité, Pan et Tilt (colonne latérale uniquement).
export default function ControlsDrawer({ fixtures: fixturesProp, selectedIds: forcedIds, headerSlot, shellMode = "design", midi = false }: { fixtures?: PatchedFixture[]; selectedIds?: string[]; headerSlot?: React.ReactNode; shellMode?: ShellMode; midi?: boolean } = {}) {
  const storeFixtures = useStore((s) => s.fixtures);
  const fixtures = fixturesProp ?? storeFixtures;
  const forced = Boolean(fixturesProp);
  const fetchFixtures = useStore((s) => s.fetchFixtures);
  const selectedFixtureId = useStore((s) => s.selectedFixtureId);
  const selectedFixtureIds = useStore((s) => s.selectedFixtureIds);
  const selectFixture = useStore((s) => s.selectFixture);
  const selectDefaultFixture = useStore((s) => s.selectDefaultFixture);
  const toggleFixtureSelection = useStore((s) => s.toggleFixtureSelection);
  const selectedStageGroup = useStore((s) => s.selectedStageGroup);
  const dmxGroups = useStore((s) => s.dmxGroups);

  const [familyId, setFamilyId] = useState<FixtureCategoryId | null>(null);
  const [moduleId, setModuleId] = useState<ControlModuleId | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [symmetry, setSymmetry] = useState(false);
  const [shellTab, setShellTab] = useState<ShellTab | null>(null);
  const [collapsedOverride, setCollapsedOverride] = useState<boolean | null>(null);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!forced) void fetchFixtures();
  }, [fetchFixtures, forced]);

  // Sélection par défaut à l'ouverture : le premier projecteur. Une fois la sélection vidée (Échap), elle le reste.
  // Un groupe sélectionné sur le plan garde la main : sinon cet effet efface le groupe aussitôt.
  useEffect(() => {
    if (forced || selectedStageGroup) return;
    if (!selectedFixtureId && selectedFixtureIds.length === 0 && fixtures[0]?.nodeId) selectDefaultFixture(fixtures[0].nodeId);
  }, [fixtures, forced, selectedFixtureId, selectedFixtureIds.length, selectDefaultFixture, selectedStageGroup]);

  // Se redessine quand une valeur DMX change (MIDI, scènes, autre écran), au plus 10 fois par seconde :
  // les curseurs suivent les autres sources sans relire en boucle quand rien ne bouge.
  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeDmxStore(() => {
      if (pending) return;
      pending = setTimeout(() => {
        pending = null;
        setTick((value) => value + 1);
      }, 100);
    });
    return () => {
      unsubscribe();
      if (pending) clearTimeout(pending);
    };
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

  // Shell V3 : onglets, dock réduit, message d'état. Sans drapeau, rien ne change.
  const shell = useMemo(
    () => buildShellView({
      fixtures: scoped as FixtureLike[],
      mode: shellMode,
      activeTab: shellTab,
      collapsed: collapsedOverride ?? undefined,
    }),
    [scoped, shellMode, shellTab, collapsedOverride],
  );
  // Source unique : les onglets du shell et le contenu partent des mêmes modules (controlShell).
  const shellModules = useMemo(() => commonShellModules(scoped as FixtureLike[]), [scoped]);
  // Sélection mixte (PAR + COB + lyres) : un widget commun (Couleur, Effet) ; les blocs de famille restent masqués.
  const mixedMode = SHELL_V3 && shell.status === "mixed";
  const mixedTab = mixedMode ? shell.activeTab : null;
  const shellModule = SHELL_V3 && !mixedMode && shell.activeTab ? moduleOfTab(shell.activeTab, shellModules) : null;
  const tab = SHELL_V3 && !mixedMode ? shell.activeTab : null;
  // Lyres : la couleur est dans l'onglet Direct, la vitesse de déplacement sous le pad (pas dans Effet).
  const moverShell = SHELL_V3 && !mixedMode && shellModules.includes("movement");

  // L'onglet Direct d'une lyre a besoin de hauteur (pad Pan/Tilt) : le tiroir du bas s'agrandit seulement dans ce cas.
  // Pas dans la colonne latérale (midi), qui n'est pas un tiroir bas.
  const setDrawerTall = useStore((s) => s.setControlsDrawerTall);
  const wantsTall = moverShell && tab === "movement" && !shell.collapsed && !midi;
  useEffect(() => {
    setDrawerTall(wantsTall);
    return () => setDrawerTall(false);
  }, [wantsTall, setDrawerTall]);

  const active: ControlModuleId | null = SHELL_V3
    ? shellModule
    : moduleId && plan.modules.includes(moduleId) ? moduleId : plan.modules[0] ?? null;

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

  // Sélection mixte : une couleur RVB, rendue par chaque projecteur à sa façon (RVB exact, COB sans blancs, ou case de roue la plus proche).
  const applyCommonColor = (red: number, green: number, blue: number) => {
    targets.forEach((target) => {
      const universe = Number(target.universe || 1);
      const put = (types: string[], value: number) => {
        const channel = findChannelOf(target, types);
        if (channel) dmxEngine.setChannel(universe, absChannel(target, channel), value, { source: "manual" });
      };
      if (findChannelOf(target, ["red"])) {
        put(["red"], red);
        put(["green"], green);
        put(["blue"], blue);
        if (fixtureFamily(target as FixtureLike) === "cob") {
          channelsOf(target, ["white"]).forEach((white) => dmxEngine.setChannel(universe, absChannel(target, white), 0, { source: "manual" }));
        }
      } else if (findChannelOf(target, ["color_wheel", "color"])) {
        put(["color_wheel", "color"], wheelValueOfSlot(nearestWheelSlot(red, green, blue)));
      }
    });
  };

  // Sélection mixte : un niveau de strobe commun (le COB passe par son propre arrondi).
  const applyStrobeLevel = (level: StrobeLevel) => {
    targets.forEach((target) => {
      const channel = findChannelOf(target, ["strobe", "shutter"]);
      if (!channel) return;
      const base = strobeValueOfLevel(level);
      const value = fixtureFamily(target as FixtureLike) === "cob" ? snapCobStrobe(base) : base;
      dmxEngine.setChannel(Number(target.universe || 1), absChannel(target, channel), value, { source: "manual" });
    });
  };
  const strobeRef = reference ? findChannelOf(reference, ["strobe", "shutter"]) : undefined;
  const currentStrobeLevel: StrobeLevel = reference && strobeRef ? strobeLevelOfValue(valueAt(reference, strobeRef)) : "off";

  const dimmer = reference ? findChannelOf(reference, ["dimmer", "intensity"]) : undefined;
  const dimmerRange = dimmer ? channelRange(dimmer) : { min: 0, max: 255 };
  const dimmerPercent = dimmer && reference ? toPercent(valueAt(reference, dimmer), dimmerRange) : 0;

  // Allumer / Éteindre : la même logique que la carte « Mes projecteurs » et l'inspecteur (lib/fixtureLight).
  // Éteindre met à 0 tous les canaux de lumière de chaque projecteur commandé et retient les valeurs ;
  // Allumer les rend. « Allumé » = au moins un projecteur commandé est allumé.
  const lightChannels = (targets.length > 0 ? targets : reference ? [reference] : []).map((target) => lightChannelsOfFixture(target));
  const lit = lightChannels.some((channels) => fixtureLight.isLit(channels));
  const toggleLight = () => {
    lightChannels.forEach((channels) => (lit ? fixtureLight.lightOff(channels) : fixtureLight.lightOn(channels)));
  };
  const hasRgb = Boolean(reference && findChannelOf(reference, ["red"]) && findChannelOf(reference, ["green"]) && findChannelOf(reference, ["blue"]));

  // COB : deux blancs chauds et deux blancs froids. Chaque curseur écrit sur tous les canaux du même rôle.
  const cobWhites: DmxChannel[] = reference ? channelsOf(reference, ["white"]) : [];
  const warmWhites = cobWhites.filter((c) => isWarmWhiteName(String(c.name ?? "")));
  const coolWhites = cobWhites.filter((c) => !isWarmWhiteName(String(c.name ?? "")));
  const hasCobWhites = warmWhites.length > 0;
  const sendRefChannels = (refs: DmxChannel[], value: number) => {
    targets.forEach((target) => {
      refs.forEach((ref) => {
        const match = target.channels.find((candidate) => candidate.channel === ref.channel);
        if (match) dmxEngine.setChannel(Number(target.universe || 1), absChannel(target, match), value, { source: "manual" });
      });
    });
  };
  const maxOf = (refs: DmxChannel[]) => (reference && refs.length ? Math.max(...refs.map((c) => valueAt(reference, c))) : 0);

  if (fixtures.length === 0 || scoped.length === 0 || !reference) {
    return (
      <div className="flex h-full items-center justify-center bg-[#090b0e] text-sm font-semibold text-slate-500">
        {fixtures.length === 0 ? "Aucun projecteur dans le patch." : "Sélectionne un projecteur pour ouvrir ses contrôles."}
      </div>
    );
  }

  const labelOf = (module: ControlModuleId) => (module === "colorWheel" && plan.modules.includes("color") ? "Roue" : MODULE_LABELS[module]);
  const partialLabels = [...new Set(plan.partialModules.map((module) => MODULE_LABELS[module]))];
  const stageGroup = (dmxGroups ?? []).find((group) => String(group.id) === String(selectedStageGroup) || group.name === selectedStageGroup);
  const selectorLabel = scoped.length > 1
    ? (stageGroup?.name ? `${stageGroup.name} · ${scoped.length}` : `${scoped.length} projecteurs`)
    : reference.name;

  // Sélecteur RVB (PAR, COB, lyre wash) : un seul bloc, utilisé dans l'onglet Couleur comme dans Direct.
  const rgbPicker = hasRgb ? (
    <ColorPicker
      dense
      red={valueOfTypes(["red"])}
      green={valueOfTypes(["green"])}
      blue={valueOfTypes(["blue"])}
      onRedChange={(value) => send(["red"], value)}
      onGreenChange={(value) => send(["green"], value)}
      onBlueChange={(value) => send(["blue"], value)}
      white={hasCobWhites ? maxOf(warmWhites) : findChannelOf(reference, ["white"]) ? valueOfTypes(["white"]) : undefined}
      onWhiteChange={hasCobWhites ? (value) => sendRefChannels(warmWhites, value) : findChannelOf(reference, ["white"]) ? (value) => send(["white"], value) : undefined}
      whiteLabel={hasCobWhites ? "WC" : undefined}
      coolWhite={hasCobWhites && coolWhites.length ? maxOf(coolWhites) : undefined}
      onCoolWhiteChange={hasCobWhites && coolWhites.length ? (value) => sendRefChannels(coolWhites, value) : undefined}
      onColorApply={hasCobWhites ? (r, g, b) => { sendRefChannels(cobWhites, 0); sendColor(r, g, b); } : undefined}
      amber={findChannelOf(reference, ["amber"]) ? valueOfTypes(["amber"]) : undefined}
      onAmberChange={findChannelOf(reference, ["amber"]) ? (value) => send(["amber"], value) : undefined}
      uv={findChannelOf(reference, ["uv"]) ? valueOfTypes(["uv"]) : undefined}
      onUvChange={findChannelOf(reference, ["uv"]) ? (value) => send(["uv"], value) : undefined}
    />
  ) : null;
  // Couleur d'une lyre : le sélecteur RVB si elle en a un (wash), sinon la roue en cases.
  const wheelChannel = findChannelOf(reference, ["color_wheel", "color"]);
  const directColor = rgbPicker ?? (wheelChannel ? (
    <LyreWheelPicker value={valueAt(reference, wheelChannel)} onPickSlot={(index) => send(["color_wheel", "color"], wheelValueOfSlot(index))} onPickValue={(raw) => send(["color_wheel", "color"], raw)} />
  ) : null);

  const lightButton =
    targets.length > 0 ? (
      <button
        type="button"
        onClick={toggleLight}
        aria-pressed={lit}
        title={lit ? "Éteindre : intensité et couleurs à zéro" : "Allumer : retrouve les valeurs d'avant l'extinction"}
        aria-label={lit ? "Éteindre" : "Allumer"}
        className={`flex h-9 w-9 touch-manipulation select-none items-center justify-center rounded-lg border transition-colors ${
          lit
            ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
            : "border-white/15 bg-white/[0.03] text-slate-300 hover:bg-white/10"
        }`}
      >
        <span key={lit ? "on" : "off"} className="flex items-center">
          {lit ? <PowerOff className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
        </span>
      </button>
    ) : null;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#090b0e] text-slate-300">
      {/* Bande de commandes : toujours visible, sur deux lignes fixes.
          Ligne 1 : le projecteur (champs, sélection) et les onglets. Ligne 2 : Intensité, 0/50/100 et Allumer.
          Deux lignes stables laissent plus de hauteur aux réglages, au lieu d'un repli au hasard de la largeur. */}
      <div className="relative flex shrink-0 flex-col gap-1.5 border-b border-white/5 px-3 py-1">
      <div className="flex flex-wrap items-center gap-2">
        {headerSlot}
        {/* En mode imposé (écran Patch), le nom est déjà dans l'en-tête de la barre : pas de sélecteur en double. */}
        <div className={forced ? "hidden" : "relative"}>
          <button
            type="button"
            onClick={() => setPickerOpen((open) => !open)}
            disabled={forced}
            aria-expanded={pickerOpen}
            className="flex min-h-9 max-w-[190px] items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2.5 text-xs font-bold text-slate-200 hover:bg-white/5"
            title="Choisir un projecteur (Ctrl ou Maj : en ajouter)"
          >
            <span className="truncate">{selectorLabel}</span>
            {!forced && <ChevronDown className="h-3.5 w-3.5 shrink-0" />}
          </button>
          {pickerOpen && (
            <div className="absolute left-0 top-10 z-40 max-h-36 w-56 overflow-y-auto rounded-lg border border-white/10 bg-[#12141A] p-1 shadow-2xl">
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
              className={`min-h-9 rounded-md border px-2 text-[11px] font-bold ${!activeFamily ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-200" : "border-white/10 text-slate-400 hover:bg-white/5"}`}
            >
              Tous ({selection.length})
            </button>
            {basePlan.families.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => setFamilyId(group.id)}
                aria-pressed={activeFamily === group.id}
                className={`min-h-9 rounded-md border px-2 text-[11px] font-bold ${activeFamily === group.id ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-200" : "border-white/10 text-slate-400 hover:bg-white/5"}`}
              >
                {plural(getCategory(group.id).label, group.count)}
              </button>
            ))}
          </div>
        )}

        {/* Onglets de modules : sur la même ligne que l'intensité (gain de hauteur) */}
        {SHELL_V3 && !forced && basePlan.families.length === 1 && selection.length > 1 && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Projecteurs de la sélection">
            {selection.map((fixture) => (
              <button
                key={String(fixture.nodeId)}
                type="button"
                onClick={() => fixture.nodeId && toggleFixtureSelection(fixture.nodeId, true)}
                title="Retirer ce projecteur de la sélection"
                className="min-h-[32px] rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25"
              >
                {fixture.name} ✓
              </button>
            ))}
          </div>
        )}

        {SHELL_V3 ? (
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {/* Un seul bouton : allumé → Éteindre (mémorise les valeurs), éteint → Allumer (les restaure).
                Sur la ligne du haut, à côté des onglets : la ligne d'intensité reste libre pour le curseur. */}
            <ShellTabs
              shell={shell}
              onSelect={setShellTab}
              overflowOpen={overflowOpen}
              onOverflow={setOverflowOpen}
              onToggleCollapse={() => setCollapsedOverride(!shell.collapsed)}
            />
            {lightButton}
          </div>
        ) : (
          <>
            {lightButton}
            {plan.modules.length > 1 && (
          <div className="flex shrink-0 items-center gap-0.5" role="tablist" aria-label="Modules de contrôle">
            {plan.modules.map((module) => (
              <button
                key={module}
                type="button"
                role="tab"
                aria-selected={active === module}
                onClick={() => setModuleId(module)}
                className={`min-h-9 border-b-2 px-2 text-[11px] font-bold ${
                  active === module ? "border-cyan-400 text-white" : "border-transparent text-slate-500 hover:text-slate-300"
                }`}
              >
                {labelOf(module)}
              </button>
            ))}
          </div>
            )}
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        {dimmer && (
          <>
            <div className="flex min-w-[130px] flex-1 items-center gap-2 text-[11px] font-bold text-slate-400">
              <span>Intensité</span>
              {midi && reference && <MidiTarget fixtureId={String(reference.nodeId)} target="dimmer" label="Intensité" />}
              <input
                type="range"
                min={0}
                max={100}
                value={dimmerPercent}
                onChange={(event) => send(["dimmer", "intensity"], fromPercent(Number(event.target.value), dimmerRange))}
                className="h-9 min-w-0 flex-1 accent-cyan-400"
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
                  className="min-h-9 min-w-9 rounded-md border border-white/10 bg-black/30 px-2 text-[11px] font-bold text-slate-300 hover:border-cyan-500/40"
                >
                  {percent}
                </button>
              ))}
            </div>
          </>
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
      </div>

      {/* Module ouvert : seul endroit qui défile */}
      <div className={`min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-1 custom-scrollbar ${SHELL_V3 && shell.collapsed ? "hidden" : ""}`}>
        {active === "color" && rgbPicker}

        {/* Lyres (shell V3) : direction + couleur dans la même fenêtre. Un groupe de lyres a les mêmes blocs, plus Miroir. */}
        {SHELL_V3 && active === "movement" && (
          <LyreDirect
            reference={reference}
            targets={targets}
            valueAt={valueAt}
            send={send}
            symmetry={symmetry}
            onToggleSymmetry={() => setSymmetry((current) => !current)}
            colorSlot={directColor}
            midi={midi}
          />
        )}

        {/* Sélection mixte (PAR + COB + lyres) : couleur et strobe communs seulement. */}
        {mixedTab === "color" && (
          <MixedColor
            families={plan.families.map((group) => group.id)}
            hasMovers={scoped.some((fixture) => {
              const family = fixtureFamily(fixture as FixtureLike);
              return family.startsWith("lyre") || family === "scanner";
            })}
            onColor={applyCommonColor}
          />
        )}
        {mixedTab === "strobe" && <MixedStrobe level={currentStrobeLevel} count={targets.length} onLevel={applyStrobeLevel} />}

        {/* Onglet Couleur : roue de couleur sous le sélecteur RVB (lyres) */}
        {(tab === "color" || (active as ControlModuleId | null) === "colorWheel") && (
          <ChannelGrid
            channels={channelsOf(reference, ["color_wheel", "color"])}
            valueOf={(channel) => valueAt(reference, channel)}
            onChange={(channel, value) => send([String(channel.type)], value)}
            note="Chaque cran de la roue donne une couleur propre à ce projecteur."
          />
        )}

        {active === "strobe" && (
          <ChannelGrid
            channels={channelsOf(reference, moverShell ? ["strobe", "shutter"] : ["strobe", "shutter", "speed"])}
            valueOf={(channel) => valueAt(reference, channel)}
            onChange={(channel, value) => send([String(channel.type)], value)}
          />
        )}

        {/* Onglet Faisceau : gobos puis optiques (prisme, focus, zoom) */}
        {(active === "gobo" || tab === "beam") && (
          <ChannelGrid
            channels={channelsOf(reference, ["gobo"])}
            valueOf={(channel) => valueAt(reference, channel)}
            onChange={(channel, value) => send([String(channel.type)], value)}
          />
        )}

        {(active === "optics" || tab === "beam") && (
          <ChannelGrid
            channels={channelsOf(reference, ["prism", "focus", "zoom"])}
            valueOf={(channel) => valueAt(reference, channel)}
            onChange={(channel, value) => send([String(channel.type)], value)}
          />
        )}

        {active === "movement" && !SHELL_V3 && (() => {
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
                  {midi && <MidiTarget fixtureId={String(reference.nodeId)} target="pan" label="Pan" />}
                  <span>Tilt <b className="text-cyan-300">{toPercent(valueAt(reference, tilt), channelRange(tilt))}%</b></span>
                  {midi && <MidiTarget fixtureId={String(reference.nodeId)} target="tilt" label="Tilt" />}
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

        {active === "cob" && reference && (
          <CobControls key={String(reference.nodeId)} targets={targets} reference={reference} part={SHELL_V3 ? "effect" : "all"} />
        )}

        {active === "advanced" && (
          <ChannelGrid
            channels={reference.channels.filter(
              (channel) =>
                !["dimmer", "intensity", "pan", "tilt", "pan_fine", "tilt_fine", "red", "green", "blue", "white", "amber", "uv", "color_wheel", "color", "gobo", "prism", "focus", "zoom", "strobe", "shutter", "speed"].includes(String(channel.type)) &&
                !(fixtureFamily(reference as FixtureLike) === "cob" && COB_COVERED_TYPES.has(String(channel.type))),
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

      {SHELL_V3 && shell.message && !shell.collapsed && (
        <div className="shrink-0 border-t border-white/5 bg-black/30 px-3 py-1 text-[11px] text-amber-300/80">{shell.message}</div>
      )}
      {!SHELL_V3 && (partialLabels.length > 0 || plan.excluded.length > 0) && (
        <div className="shrink-0 border-t border-white/5 bg-black/30 px-3 py-1 text-[11px] text-slate-500">
          {partialLabels.length > 0 && `${partialLabels.join(", ")} : choisir une famille pour les afficher. `}
          {plan.excluded.length > 0 && `${plan.excluded.length} équipement(s) à armer exclu(s) : à piloter seuls.`}
        </div>
      )}
    </div>
  );
}

// Onglets du shell V3 : onglets actifs, grisés avec explication, menu « … » au-delà de 5, et repli du dock.
function ShellTabs({
  shell,
  onSelect,
  overflowOpen,
  onOverflow,
  onToggleCollapse,
}: {
  shell: ReturnType<typeof buildShellView>;
  onSelect: (tab: ShellTab) => void;
  overflowOpen: boolean;
  onOverflow: (open: boolean) => void;
  onToggleCollapse: () => void;
}) {
  if (shell.tabs.length === 0 && shell.overflowTabs.length === 0) return null;
  return (
    <div className="ml-auto flex shrink-0 items-center gap-0.5" role="tablist" aria-label="Modules de contrôle">
      {shell.tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={shell.activeTab === tab.id}
          aria-disabled={!tab.enabled}
          disabled={!tab.enabled}
          title={tab.reason}
          onClick={() => onSelect(tab.id)}
          className={`border-b-2 px-2 py-1 text-[11px] font-bold disabled:opacity-35 ${
            shell.activeTab === tab.id ? "border-cyan-400 text-white" : "border-transparent text-slate-500 hover:text-slate-300"
          }`}
        >
          {tab.label}
        </button>
      ))}
      {shell.overflowTabs.length > 0 && (
        <div className="relative">
          <button
            type="button"
            aria-expanded={overflowOpen}
            onClick={() => onOverflow(!overflowOpen)}
            className="border-b-2 border-transparent px-2 py-1 text-[11px] font-bold text-slate-500 hover:text-slate-300"
          >
            …
          </button>
          {overflowOpen && (
            <div className="absolute right-0 top-7 z-40 flex flex-col rounded-lg border border-white/10 bg-[#12141A] p-1 shadow-2xl">
              {shell.overflowTabs.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => { onSelect(id); onOverflow(false); }}
                  className="rounded-md px-2 py-1 text-left text-[11px] font-bold text-slate-300 hover:bg-white/5"
                >
                  {SHELL_TAB_LABEL[id]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!shell.collapsed}
        className="ml-auto flex h-7 w-7 items-center justify-center rounded-md border border-white/10 text-slate-400 hover:bg-white/5"
        title={shell.collapsed ? "Ouvrir les réglages" : "Réduire les réglages"}
        aria-label={shell.collapsed ? "Ouvrir les réglages" : "Réduire les réglages"}
      >
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${shell.collapsed ? "rotate-180" : ""}`} />
      </button>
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
