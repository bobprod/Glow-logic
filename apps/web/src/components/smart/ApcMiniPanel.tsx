"use client";

// Akai APC mini à l'écran, posé à côté du plan de feu à l'étape Programmer.
// Tout est branché sur le même état que la manette réelle (MidiListener) :
//  - 8 faders = niveau des groupes (ordre des groupes), 9e fader = master dimmer ;
//  - boutons rouges sous la grille = mute du groupe ;
//  - boutons de la colonne de droite = lancer / arrêter la rangée de pads ;
//  - Clear = arrêter toutes les scènes actives.

import React, { useCallback, useRef, useSyncExternalStore } from "react";
import { Eraser, Play, Plus, Settings, Square } from "lucide-react";
import useStore from "../../store/useStore";
import { socket } from "../../lib/socket";
import { effectiveGroupLevel } from "../../lib/effectLayers";
import { isPadActive } from "../../lib/padActivity";
import { padsInRow, rowLaunchTargets } from "../../lib/apcPanel";
import { resolveSelectionKeys } from "../../lib/groupSelectors";
import { PAGE_COUNT, SLOTS_PER_PAGE, visibleRowCount } from "../../lib/padSlots";
import ApcPadGrid from "./ApcPadGrid";
import { dmxToPercent } from "../../lib/dmxLevel";

const ZONE_IDS: Record<string, number> = { Face: 1, Piste: 2, Bar: 3, Dancefloor: 4 };

// Clear en icône (gomme), placé dans l'en-tête. Arrête toutes les scènes actives.
// Le libellé « Clear » apparaît doucement au survol.
export function ApcClearButton() {
  const smartPads = useStore((s) => s.smartPads);
  const smartActiveScene = useStore((s) => s.smartActiveScene);
  const smartActiveLayers = useStore((s) => s.smartActiveLayers);
  const triggerSmartPad = useStore((s) => s.triggerSmartPad);
  const padActive = (pad: { qlcWidget: number }) => isPadActive(smartActiveScene, smartActiveLayers, pad.qlcWidget);
  const anyActive = smartPads.some(padActive);

  return (
    <button
      type="button"
      onClick={() => smartPads.filter(padActive).forEach((pad) => triggerSmartPad(pad))}
      disabled={!anyActive}
      aria-label="Clear"
      title="Arrêter toutes les scènes actives"
      className="group flex h-9 min-w-9 items-center justify-center gap-1 rounded-md border border-white/5 bg-white/5 px-1.5 text-slate-400 opacity-60 transition-all duration-300 hover:bg-white/10 hover:opacity-100 disabled:opacity-25"
    >
      <Eraser className="h-3.5 w-3.5" />
      <span className="max-w-0 overflow-hidden whitespace-nowrap text-[9px] font-bold uppercase tracking-widest opacity-0 transition-all duration-300 group-hover:max-w-[40px] group-hover:opacity-100">
        Clear
      </span>
    </button>
  );
}

// Réglage « masquer les colonnes vides » : mémorisé dans le navigateur, partagé entre les composants.
const HIDE_EMPTY_KEY = "glow.apc.hideEmptyFaders";
const HIDE_EMPTY_EVENT = "glow:apc-hide-empty";

function readHideEmpty(): boolean {
  try {
    return window.localStorage.getItem(HIDE_EMPTY_KEY) === "1";
  } catch {
    return false;
  }
}

function writeHideEmpty(value: boolean) {
  try {
    window.localStorage.setItem(HIDE_EMPTY_KEY, value ? "1" : "0");
  } catch {
    /* stockage indisponible : le réglage vaut pour la session */
  }
  window.dispatchEvent(new Event(HIDE_EMPTY_EVENT));
}

function subscribeHideEmpty(onChange: () => void) {
  window.addEventListener(HIDE_EMPTY_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(HIDE_EMPTY_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function useHideEmptyFaders(): boolean {
  return useSyncExternalStore(subscribeHideEmpty, readHideEmpty, () => false);
}

// Légende des contrôles, ouverte par l'engrenage placé dans l'en-tête du panneau.
export function ApcLegend() {
  const hideEmpty = useHideEmptyFaders();
  return (
    <details className="group relative">
      <summary
        className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-md border border-white/10 bg-black/40 text-slate-400 hover:text-white"
        title="Rôle des contrôles"
        aria-label="Rôle des contrôles"
      >
        <Settings className="h-3.5 w-3.5" />
      </summary>
      <div className="absolute right-0 top-10 z-30 w-60 rounded-lg border border-white/10 bg-[#12141A] p-2.5 text-[10px] leading-relaxed text-slate-300 shadow-2xl">
        <p><b className="text-cyan-300">Pads</b> : lancer / arrêter un look.</p>
        <p><b className="text-cyan-300">Faders 1–8</b> : niveau de chaque groupe.</p>
        <p><b className="text-cyan-300">Colonne vide « + »</b> : crée un groupe avec les projecteurs sélectionnés sur le plan.</p>
        <p><b className="text-cyan-300">Fader 9</b> : master dimmer.</p>
        <p><b className="text-red-300">Boutons rouges</b> : couper le groupe (mute).</p>
        <p><b className="text-emerald-300">Boutons de droite</b> : lancer ou arrêter la rangée.</p>
        <label className="mt-2 flex cursor-pointer items-center gap-1.5 border-t border-white/10 pt-2 font-semibold text-slate-200">
          <input
            type="checkbox"
            checked={hideEmpty}
            onChange={(event) => writeHideEmpty(event.target.checked)}
            className="h-3.5 w-3.5 accent-cyan-400"
          />
          Masquer les colonnes vides
        </label>
      </div>
    </details>
  );
}

// Colonne vide : un « + » qui crée un groupe avec la sélection du plan.
function AddGroupSlot({ onAdd, tall }: { onAdd: () => void; tall: boolean }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center gap-1">
      <button
        type="button"
        onClick={onAdd}
        title="Ajouter un groupe avec les projecteurs sélectionnés sur le plan"
        aria-label="Ajouter un groupe"
        className={`flex min-h-[32px] w-full flex-1 items-center justify-center rounded-full border border-dashed border-white/20 text-slate-500 transition-colors hover:border-cyan-400/60 hover:text-cyan-300 ${tall ? "max-w-[32px] min-h-[44px]" : "max-w-[36px]"}`}
      >
        <Plus className="h-3 w-3" aria-hidden="true" />
      </button>
    </div>
  );
}

// Fader vertical (0–100) piloté à la souris ou au doigt.
function VFader({
  value, onChange, label, title, disabled = false, muted = false, tall = false,
}: {
  value: number; onChange: (v: number) => void; label: string; title: string; disabled?: boolean; muted?: boolean; tall?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const setFromPointer = useCallback((clientY: number) => {
    const el = track.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - (clientY - rect.top) / rect.height;
    onChange(Math.round(Math.max(0, Math.min(1, ratio)) * 100));
  }, [onChange]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center gap-1" title={title}>
      <div
        ref={track}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-disabled={disabled}
        onPointerDown={(e) => {
          if (disabled) return;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* pointeur déjà relâché : le clic reste pris en compte */
          }
          setFromPointer(e.clientY);
        }}
        onPointerMove={(e) => {
          if (!disabled && e.buttons > 0) setFromPointer(e.clientY);
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "ArrowUp" || e.key === "ArrowRight") onChange(Math.min(100, value + 5));
          if (e.key === "ArrowDown" || e.key === "ArrowLeft") onChange(Math.max(0, value - 5));
        }}
        className={`relative min-h-[32px] w-full flex-1 cursor-pointer touch-none ${tall ? "max-w-[32px]" : "max-w-[36px]"} rounded-full ${disabled ? "opacity-30" : ""}`}
      >
        <div className="absolute left-1/2 h-full w-1.5 -translate-x-1/2 rounded-full bg-white/10" />
        <div
          className={`absolute bottom-0 left-1/2 w-1.5 -translate-x-1/2 rounded-full ${muted ? "bg-red-500/40" : "bg-cyan-400/60"}`}
          style={{ height: `${value}%` }}
        />
        <div
          className="absolute left-1/2 h-2.5 w-4 -translate-x-1/2 rounded-sm bg-slate-200 shadow"
          style={{ bottom: `calc(${value}% - 5px)` }}
        />
      </div>
      <span className="w-full shrink-0 truncate text-center text-[8px] font-bold leading-tight text-slate-500 sm:text-[9px]" title={title}>{label}</span>
    </div>
  );
}

// touch : variante PERFORM (cibles ≥ 44 px, faders plus hauts). Même logique et même état
// que la version Programmer : les deux vues ne divergent jamais.
export default function ApcMiniPanel({ touch = false }: { touch?: boolean }) {
  const dmxGroups = useStore((s) => s.dmxGroups);
  const groupLevels = useStore((s) => s.groupLevels);
  const groupMutes = useStore((s) => s.groupMutes);
  const groupMaxIntensity = useStore((s) => s.groupMaxIntensity);
  const masterDimmer = useStore((s) => s.masterDimmer);
  const setMasterDimmer = useStore((s) => s.setMasterDimmer);
  const setGroupLevel = useStore((s) => s.setGroupLevel);
  const setGroupMute = useStore((s) => s.setGroupMute);
  const smartPads = useStore((s) => s.smartPads);
  const smartActiveScene = useStore((s) => s.smartActiveScene);
  const smartActiveLayers = useStore((s) => s.smartActiveLayers);
  const triggerSmartPad = useStore((s) => s.triggerSmartPad);
  const showLock = useStore((s) => s.showLock);
  const selectedFixtureIds = useStore((s) => s.selectedFixtureIds) as string[];
  const storeFixtures = useStore((s) => s.fixtures);
  const canvasNodes = useStore((s) => s.nodes);
  const addDmxGroup = useStore((s) => s.addDmxGroup);
  const addToast = useStore((s) => s.addToast);
  const hideEmpty = useHideEmptyFaders();

  const groups = [...dmxGroups].sort((a, b) => a.order - b.order).slice(0, 8);

  const addGroupFromSelection = () => {
    if (showLock) return;
    if (selectedFixtureIds.length === 0) {
      addToast({
        type: "info",
        message: "Sélectionnez des projecteurs sur le plan",
        detail: "Puis cliquez « + » : le groupe est créé avec eux.",
      });
      return;
    }
    // Les clés de sélection (nodeId / nœud canevas) sont converties en ids DB avant création du groupe.
    const { ids, refused } = resolveSelectionKeys(selectedFixtureIds, storeFixtures ?? [], canvasNodes ?? []);
    if (refused.length > 0) {
      addToast({
        type: "warning",
        message: "Groupe non créé : projecteurs introuvables",
        detail: `Identifiants non résolus : ${refused.join(", ")}`,
      });
      return;
    }
    addDmxGroup({ fixtureIds: ids.map(String) });
  };
  const padActive = (pad: { qlcWidget: number }) => isPadActive(smartActiveScene, smartActiveLayers, pad.qlcWidget);

  const setLevel = (group: (typeof groups)[number], level: number) => {
    setGroupLevel(group.id, level);
    if (group.backendZone) {
      socket.emit("smart:zone_intensity", {
        zoneId: ZONE_IDS[group.backendZone],
        groupName: group.backendZone,
        value: Math.round(((effectiveGroupLevel(level, groupMaxIntensity[group.id]) / 100) * 255) * (masterDimmer / 255)),
      });
    }
  };

  const launchRow = (row: number) => {
    rowLaunchTargets(smartPads, row, padActive).forEach((target) => {
      const pad = smartPads.find((p) => p.id === target.id);
      if (pad) triggerSmartPad(pad);
    });
  };

  // Programmer : seulement les rangées utiles ; PERFORM garde les 8 rangées de la manette.
  const rowCount = touch ? 8 : visibleRowCount(smartPads, 8);
  const slotCount = PAGE_COUNT * SLOTS_PER_PAGE;
  // Programmer : une seule colonne « + », la première libre, au lieu d'une par groupe manquant.
  const showsAddSlot = (index: number) => !hideEmpty && (touch || index === groups.length);

  return (
    <div className={`flex min-h-0 flex-col gap-1.5 ${touch ? "h-full pb-5" : "flex-1"}`}>
      {/* Grille 8 × 8 pads + colonne de boutons de scène à droite */}
      <div className={touch ? "flex min-h-[56px] flex-[3] gap-2" : "flex shrink-0 gap-1.5"}>
        <div className="flex min-w-0 flex-1">
          <ApcPadGrid touch={touch} />
        </div>
        <div className={`flex flex-col gap-1 ${touch ? "w-11 gap-2" : "w-9 shrink-0"}`}>
          {Array.from({ length: rowCount }, (_, row) => {
            const inRow = padsInRow(smartPads, row);
            const rowActive = inRow.some(padActive);
            return (
              <button
                key={row}
                type="button"
                disabled={inRow.length === 0}
                onClick={() => launchRow(row)}
                title={inRow.length === 0 ? `Rangée ${row + 1} : vide` : `Rangée ${row + 1} : ${rowActive ? "arrêter" : "lancer"}`}
                aria-label={`Rangée ${row + 1}`}
                aria-pressed={rowActive}
                className={`flex w-full flex-1 items-center justify-center rounded-[2px] transition-colors disabled:opacity-30 ${touch ? "min-h-[44px]" : ""} ${
                  rowActive ? "bg-emerald-400 text-black shadow-[0_0_6px_#34d399]" : "bg-white/15 text-slate-200 hover:bg-white/30"
                }`}
              >
                {!touch && (rowActive ? <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" /> : <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />)}
              </button>
            );
          })}
        </div>
      </div>

      {!touch && (
        <p className="shrink-0 text-[11px] font-semibold text-slate-400">
          {smartPads.length} look{smartPads.length > 1 ? "s" : ""} sur {slotCount}
        </p>
      )}

      {/* Boutons de piste : mute du groupe correspondant. En Programmer, 9 colonnes comme les faders du dessous. */}
      <div className={touch ? "grid h-6 shrink-0 grid-cols-8 gap-1" : "grid h-9 shrink-0 grid-cols-9 gap-1"}>
        {Array.from({ length: 8 }, (_, col) => {
          const group = groups[col];
          const muted = group ? groupMutes[group.id] === true : false;
          if (!group && !touch) return <div key={col} aria-hidden="true" />;
          return (
            <button
              key={col}
              type="button"
              disabled={!group || showLock}
              onClick={() => group && setGroupMute(group.id, !muted)}
              title={group ? `${muted ? "Réactiver" : "Couper"} ${group.name}` : "Pas de groupe"}
              aria-label={group ? `Mute ${group.name}` : `Piste ${col + 1}`}
              aria-pressed={muted}
              className={`rounded-[2px] text-[9px] font-black text-white transition-colors disabled:opacity-30 ${touch ? "aspect-square min-h-[44px]" : "h-9"} ${
                !group ? "bg-[#3a0000]" : muted ? "bg-red-500 shadow-[0_0_6px_#ef4444]" : "bg-[#5a0000] hover:bg-[#7a0000]"
              }`}
            >
              {touch ? null : "MUTE"}
            </button>
          );
        })}
      </div>

      {/* Faders : un par groupe + master */}
      <div className="mt-2 flex min-h-[72px] min-w-0 flex-[1.4] items-stretch gap-1 pb-1">
        {Array.from({ length: 8 }, (_, i) => {
          const group = groups[i];
          if (group) {
            return (
              <VFader
                key={group.id}
                value={Math.round(groupLevels[group.id] ?? 0)}
                onChange={(v) => setLevel(group, v)}
                label={group.name}
                title={`Niveau du groupe ${group.name}`}
                muted={groupMutes[group.id] === true}
                tall={touch}
              />
            );
          }
          // Colonne vide : « + » pour créer un groupe, ou espace invisible.
          if (!showsAddSlot(i)) return <div key={`empty-${i}`} className="flex min-w-0 flex-1" aria-hidden="true" />;
          return <AddGroupSlot key={`empty-${i}`} onAdd={addGroupFromSelection} tall={touch} />;
        })}
        <div className={`flex min-w-0 flex-1 border-l border-white/10 ${touch ? "pl-1.5" : ""}`}>
          <VFader
            value={dmxToPercent(masterDimmer)}
            onChange={(v) => setMasterDimmer(Math.round((v / 100) * 255))}
            label="Master"
            title="Master dimmer"
            tall={touch}
          />
        </div>
      </div>
    </div>
  );
}
