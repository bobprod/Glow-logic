"use client";

import { isPadActive } from "../../lib/padActivity";
import { captureLook, type CapturedLook, type CapturableFixture } from "../../lib/lookCapture";
import { lookColor, type LookColorFixture } from "../../lib/lookColor";
import { firstFreeSlot, SLOTS_PER_PAGE, uniqueName } from "../../lib/padSlots";
import { dmxChannelStore } from "../../lib/dmxLiveStore";
import { undoHistory } from "../../store/history";
import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  AudioLines,
  Circle,
  Copy,
  Droplets,
  Flame,
  MoreVertical,
  Pencil,
  Play,
  RefreshCw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Wand2,
  Zap,
} from "lucide-react";
import useStore, { type SmartPad } from "../../store/useStore";
import { useMotionRecorder, type MotionRecording } from "./useMotionRecorder";

const ICONS: Record<string, React.ReactNode> = {
  Droplets: <Droplets className="h-5 w-5" />,
  Flame: <Flame className="h-5 w-5" />,
  Zap: <Zap className="h-5 w-5" />,
  Activity: <Activity className="h-5 w-5" />,
  Sparkles: <Sparkles className="h-5 w-5" />,
  AudioLines: <AudioLines className="h-5 w-5" />,
  // Look avec mouvement (ancienne « scène enregistrée »).
  Circle: <Circle className="h-5 w-5 fill-current" />,
};

// Couleurs proposées à tour de rôle pour les nouveaux looks (classes écrites en entier pour Tailwind).
const NEW_LOOK_COLORS: Array<{ color: string; textColor: string }> = [
  { color: "bg-cyan-500", textColor: "text-cyan-100" },
  { color: "bg-pink-500", textColor: "text-pink-100" },
  { color: "bg-emerald-500", textColor: "text-emerald-100" },
  { color: "bg-amber-500", textColor: "text-amber-100" },
  { color: "bg-blue-500", textColor: "text-blue-100" },
  { color: "bg-purple-500", textColor: "text-purple-100" },
];

export type LooksBoardProps = {
  onCreateWithAi?: () => void;
};

const UNDO_VISIBLE_MS = 7000;

function channelCount(pad: SmartPad): number {
  if (pad.enabledChannels) return pad.enabledChannels.length;
  const keys = new Set<string>();
  Object.keys(pad.dmxValues ?? {}).forEach((channel) => keys.add(`1:${channel}`));
  (pad.dmxCommands ?? []).forEach((command) => keys.add(`${command.universe}:${command.channel}`));
  return keys.size;
}

const readLive = (universe: number, channel: number) => dmxChannelStore.get(`${universe}:${channel}`) ?? 0;

export default function LooksBoard({ onCreateWithAi }: LooksBoardProps) {
  const smartPads = useStore((s) => s.smartPads);
  const smartActiveScene = useStore((s) => s.smartActiveScene);
  const smartActiveLayers = useStore((s) => s.smartActiveLayers);
  const fixtures = useStore((s) => s.fixtures);
  const selectedFixtureIds = useStore((s) => s.selectedFixtureIds) as string[];
  const triggerSmartPad = useStore((s) => s.triggerSmartPad);
  const addSmartPad = useStore((s) => s.addSmartPad);
  const updateSmartPad = useStore((s) => s.updateSmartPad);
  const deleteSmartPad = useStore((s) => s.deleteSmartPad);
  const addToast = useStore((s) => s.addToast);

  const [name, setName] = useState("");
  const [withMotion, setWithMotion] = useState(false);
  const [deletedName, setDeletedName] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<number | null>(null);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const undoTimer = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const recorder = useMotionRecorder();

  useEffect(() => () => {
    if (undoTimer.current !== null) window.clearTimeout(undoTimer.current);
  }, []);

  // Ferme le menu d'un look au clic ailleurs ou sur Échap.
  useEffect(() => {
    if (menuId === null) return undefined;
    const onDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuId(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuId(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuId]);

  const hasFixtures = fixtures.length > 0;

  // Portée de l'enregistrement : les projecteurs sélectionnés dans le plan, sinon tous.
  // (Même clé que le plan de feu : nodeId si présent, sinon id.)
  const selected = fixtures.filter((f) => {
    const fixture = f as { id?: unknown; nodeId?: unknown };
    return selectedFixtureIds.includes(String(fixture.nodeId || fixture.id));
  });
  const scopeFixtures = (selected.length > 0 ? selected : fixtures) as unknown as CapturableFixture[];
  const scopeLabel =
    selected.length > 0
      ? `${selected.length} projecteur${selected.length > 1 ? "s" : ""} sélectionné${selected.length > 1 ? "s" : ""}`
      : `Tous les projecteurs (${fixtures.length})`;

  const suggestedName = uniqueName(`Look ${smartPads.length + 1}`, smartPads);

  // Crée le pad d'un look (avec ou sans mouvement) à la première case libre.
  const commitLook = (captured: CapturedLook, motion: MotionRecording["motion"] | null) => {
    const lookName = uniqueName(name.trim() || suggestedName, smartPads);
    const { page, slot } = firstFreeSlot(smartPads);
    const tint = NEW_LOOK_COLORS[smartPads.length % NEW_LOOK_COLORS.length];
    addSmartPad({
      id: Date.now(),
      name: lookName,
      color: tint.color,
      textColor: tint.textColor,
      iconName: motion ? "Circle" : "Sparkles",
      qlcPage: 1,
      qlcWidget: 80 + page * SLOTS_PER_PAGE + slot,
      dmxValues: captured.dmxValues,
      ...(captured.dmxCommands.length > 0 ? { dmxCommands: captured.dmxCommands } : {}),
      ...(motion ? { motion } : {}),
      midiNote: -1,
      midiChannel: 1,
      gridCol: slot % 4,
      gridRow: Math.floor(slot / 4),
      gridW: 1,
      gridH: 1,
      page,
      slot,
    } as Parameters<typeof addSmartPad>[0]);
    setName("");
    addToast({
      type: "success",
      message: `Look « ${lookName} » enregistré`,
      detail: motion
        ? "Avec mouvement : un appui sur le look le lance, un second l'arrête"
        : `${captured.channelCount} canaux · ${captured.activeCount} allumés`,
    });
  };

  // « Enregistrer » : photographie la lumière actuelle ; avec mouvement, démarre puis arrête la capture.
  const handleSave = () => {
    if (recorder.recording) {
      const result = recorder.stop();
      if (!result) return;
      if (result.look.activeCount === 0) {
        addToast({ type: "warning", message: "Tout est éteint", detail: "Réglez au moins un projecteur, puis enregistrez." });
        return;
      }
      commitLook(result.look, result.motion ?? null);
      if (!result.motion) {
        addToast({ type: "info", message: "Aucun mouvement capté", detail: "Le look garde seulement la lumière de départ." });
      }
      return;
    }
    if (!hasFixtures) {
      addToast({ type: "warning", message: "Aucun projecteur", detail: "Ajoutez des appareils à l'étape Patch d'abord." });
      return;
    }
    if (withMotion) {
      recorder.start(scopeFixtures);
      return;
    }
    const captured = captureLook(scopeFixtures, readLive);
    if (captured.activeCount === 0) {
      addToast({
        type: "warning",
        message: "Tout est éteint",
        detail: "Réglez au moins un projecteur (couleur ou intensité), puis enregistrez.",
      });
      return;
    }
    commitLook(captured, null);
  };

  // Suppression sans fenêtre de confirmation : on propose « Annuler » (l'historique le permet déjà).
  const handleDelete = (pad: SmartPad) => {
    setMenuId(null);
    deleteSmartPad(pad.id);
    setDeletedName(pad.name);
    if (undoTimer.current !== null) window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setDeletedName(null), UNDO_VISIBLE_MS);
  };

  const handleUndoDelete = () => {
    undoHistory();
    setDeletedName(null);
    if (undoTimer.current !== null) window.clearTimeout(undoTimer.current);
  };

  const startRename = (pad: SmartPad) => {
    setMenuId(null);
    setRenamingId(pad.id);
    setRenameValue(pad.name);
  };

  const commitRename = (pad: SmartPad) => {
    const value = renameValue.trim();
    setRenamingId(null);
    if (!value || value === pad.name) return;
    updateSmartPad(pad.id, { name: uniqueName(value, smartPads.filter((p) => p.id !== pad.id)) });
  };

  const handleDuplicate = (pad: SmartPad) => {
    setMenuId(null);
    const { page, slot } = firstFreeSlot(smartPads);
    addSmartPad({
      ...pad,
      id: Date.now(),
      name: uniqueName(`${pad.name} copie`, smartPads),
      qlcWidget: 80 + page * SLOTS_PER_PAGE + slot,
      gridCol: slot % 4,
      gridRow: Math.floor(slot / 4),
      page,
      slot,
    });
  };

  // « Mettre à jour » : remplace la lumière du look par celle des projecteurs en ce moment (le mouvement est conservé).
  const handleRefresh = (pad: SmartPad) => {
    setMenuId(null);
    const captured = captureLook(scopeFixtures, readLive);
    if (captured.activeCount === 0) {
      addToast({ type: "warning", message: "Tout est éteint", detail: "Réglez les projecteurs avant de mettre le look à jour." });
      return;
    }
    updateSmartPad(pad.id, { dmxValues: captured.dmxValues, dmxCommands: captured.dmxCommands });
    addToast({ type: "success", message: `Look « ${pad.name} » mis à jour`, detail: scopeLabel });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-2 border-b border-white/5 p-2.5">
        <div className="flex items-center gap-2">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") handleSave();
            }}
            placeholder={suggestedName}
            aria-label="Nom du look"
            maxLength={40}
            disabled={recorder.recording}
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-xs font-semibold text-white outline-none placeholder:text-slate-500 focus:border-cyan-400/60 disabled:opacity-50"
          />
          <button
            type="button"
            onClick={handleSave}
            disabled={!hasFixtures}
            title={hasFixtures ? "Garde la lumière actuelle sous ce nom" : "Ajoutez d'abord des appareils (étape Patch)"}
            className={`flex shrink-0 items-center min-h-9 gap-1 rounded-lg border px-2 text-[11px] font-black uppercase tracking-tight transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              recorder.recording
                ? "border-red-400/60 bg-red-500/30 text-white"
                : "border-cyan-400/40 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25"
            }`}
          >
            {recorder.recording ? <Square className="h-3.5 w-3.5 fill-current" /> : <Save className="h-3.5 w-3.5" />}
            {recorder.recording ? `Arrêter · ${(recorder.elapsedMs / 1000).toFixed(1)} s` : "Enregistrer"}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-300">
            <input
              type="checkbox"
              checked={withMotion}
              disabled={recorder.recording}
              onChange={(event) => setWithMotion(event.target.checked)}
              className="h-3.5 w-3.5 accent-cyan-400"
            />
            Inclure le mouvement
          </label>
          {onCreateWithAi && (
            <button
              type="button"
              onClick={onCreateWithAi}
              className="flex shrink-0 items-center min-h-9 gap-1 rounded-md px-2 text-[11px] font-bold text-violet-300 transition-colors hover:bg-violet-500/10"
              title="Décrivez l'ambiance, l'IA propose un look"
            >
              <Wand2 className="h-3 w-3" />
              Créer avec l'IA
            </button>
          )}
        </div>
        <p className="text-[11px] font-semibold text-slate-400" aria-live="polite">
          {recorder.recording
            ? "Bougez vos projecteurs, puis cliquez sur Arrêter."
            : `Portée : ${scopeLabel}. Réglez, puis gardez l'ambiance ici.`}
        </p>
        {deletedName && (
          <div role="status" aria-live="polite" className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300">
            <span className="truncate">Look « {deletedName} » supprimé</span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="flex shrink-0 items-center min-h-9 gap-1 rounded px-1.5 font-black uppercase tracking-wider text-cyan-300 hover:bg-cyan-500/10"
            >
              <Undo2 className="h-3 w-3" />
              Annuler
            </button>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2 custom-scrollbar">
        {smartPads.length === 0 ? (
          <div className="flex h-full min-h-[140px] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/10 bg-black/20 p-4 text-center">
            <Sparkles className="h-5 w-5 text-purple-400" />
            <p className="text-xs font-bold text-slate-300">Aucun look pour l'instant</p>
            <p className="text-[11px] font-semibold text-slate-400">
              Choisissez un projecteur, réglez sa couleur, puis cliquez « Enregistrer ».
            </p>
          </div>
        ) : (
          // Liste compacte : une ligne par look, actions toujours visibles (utilisable au doigt).
          <ul className="flex flex-col gap-1.5">
            {smartPads.map((pad) => {
              const active = isPadActive(smartActiveScene, smartActiveLayers, pad.qlcWidget);
              const channels = channelCount(pad);
              const motionMs = (pad as { motion?: { durationMs?: number } }).motion?.durationMs;
              // Couleur réellement enregistrée ; à défaut, la couleur du pad (look sans projecteur RVB).
              const realColor = lookColor(pad, fixtures as unknown as LookColorFixture[]);
              return (
                <li
                  key={pad.id}
                  className={`relative flex items-center gap-2 rounded-lg border bg-black/30 p-1.5 transition-colors ${
                    active
                      ? "border-cyan-400/60 ring-1 ring-cyan-400/40 shadow-[0_0_14px_rgba(6,182,212,0.22)]"
                      : "border-white/5 hover:border-purple-500/35"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => triggerSmartPad(pad)}
                    aria-pressed={active}
                    title={active ? `Arrêter « ${pad.name} »` : `Lancer « ${pad.name} »`}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
                  >
                    <span
                      className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${realColor ? "" : pad.color} ${pad.textColor}`}
                      style={realColor ? { backgroundColor: realColor } : undefined}
                    >
                      <span className="absolute inset-0 rounded-md bg-gradient-to-t from-black/35 to-transparent" />
                      <span className="relative">{ICONS[pad.iconName] ?? <Zap className="h-5 w-5" />}</span>
                    </span>
                    <span className="flex min-w-0 flex-col">
                      {renamingId === pad.id ? null : <span className="truncate text-xs font-semibold text-white">{pad.name}</span>}
                      <span className="text-[11px] text-slate-400">
                        {active ? (
                          <span className="font-bold text-cyan-300">En cours</span>
                        ) : motionMs ? (
                          `Mouvement ${(motionMs / 1000).toFixed(1)} s`
                        ) : (
                          `${channels} ${channels === 1 ? "canal" : "canaux"}`
                        )}
                      </span>
                    </span>
                  </button>
                  {renamingId === pad.id && (
                    <input
                      autoFocus
                      value={renameValue}
                      maxLength={40}
                      aria-label={`Renommer le look ${pad.name}`}
                      onChange={(event) => setRenameValue(event.target.value)}
                      onBlur={() => commitRename(pad)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") commitRename(pad);
                        if (event.key === "Escape") setRenamingId(null);
                      }}
                      className="absolute left-14 right-24 top-1.5 z-10 rounded-md border border-cyan-400/60 bg-black px-2 py-1 text-xs font-semibold text-white outline-none"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => triggerSmartPad(pad)}
                    aria-label={active ? `Arrêter le look ${pad.name}` : `Lancer le look ${pad.name}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/10 bg-black/40 text-slate-200 transition-colors hover:border-cyan-500/40 hover:text-cyan-300"
                  >
                    {active ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                  </button>
                  <div ref={menuId === pad.id ? menuRef : undefined} className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setMenuId(menuId === pad.id ? null : pad.id)}
                      aria-haspopup="menu"
                      aria-expanded={menuId === pad.id}
                      aria-label={`Actions du look ${pad.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-md border border-white/10 bg-black/40 text-slate-300 transition-colors hover:text-white"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>
                    {menuId === pad.id && (
                      <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-56 overflow-hidden rounded-lg border border-white/10 bg-[#0a0c10] py-1 shadow-xl">
                        <button role="menuitem" type="button" onClick={() => startRename(pad)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/5">
                          <Pencil className="h-3.5 w-3.5" /> Renommer
                        </button>
                        <button role="menuitem" type="button" onClick={() => handleDuplicate(pad)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/5">
                          <Copy className="h-3.5 w-3.5" /> Dupliquer
                        </button>
                        <button role="menuitem" type="button" onClick={() => handleRefresh(pad)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-white/5">
                          <RefreshCw className="h-3.5 w-3.5" /> Mettre à jour avec la lumière actuelle
                        </button>
                        <button role="menuitem" type="button" onClick={() => handleDelete(pad)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-red-300 hover:bg-red-500/10">
                          <Trash2 className="h-3.5 w-3.5" /> Supprimer (annulable)
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
