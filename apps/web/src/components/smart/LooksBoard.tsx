"use client";

import { isPadActive } from "../../lib/padActivity";
import { captureLook } from "../../lib/lookCapture";
import { dmxChannelStore } from "../../lib/dmxLiveStore";
import { undoHistory } from "../../store/history";
import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  AudioLines,
  Droplets,
  Eye,
  Flame,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  Zap,
} from "lucide-react";
import useStore, { type SmartPad } from "../../store/useStore";

const ICONS: Record<string, React.ReactNode> = {
  Droplets: <Droplets className="h-5 w-5" />,
  Flame: <Flame className="h-5 w-5" />,
  Zap: <Zap className="h-5 w-5" />,
  Activity: <Activity className="h-5 w-5" />,
  Sparkles: <Sparkles className="h-5 w-5" />,
  AudioLines: <AudioLines className="h-5 w-5" />,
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

const SLOTS_PER_PAGE = 16;
const UNDO_VISIBLE_MS = 7000;

function channelCount(pad: SmartPad): number {
  if (pad.enabledChannels) return pad.enabledChannels.length;
  const keys = new Set<string>();
  Object.keys(pad.dmxValues ?? {}).forEach((channel) => keys.add(`1:${channel}`));
  (pad.dmxCommands ?? []).forEach((command) => keys.add(`${command.universe}:${command.channel}`));
  return keys.size;
}

function firstFreeSlot(pads: SmartPad[]): { page: number; slot: number } {
  for (let page = 0; page < 4; page += 1) {
    for (let slot = 0; slot < SLOTS_PER_PAGE; slot += 1) {
      if (!pads.some((pad) => pad.page === page && pad.slot === slot)) {
        return { page, slot };
      }
    }
  }
  return { page: 0, slot: 0 };
}

export default function LooksBoard({ onCreateWithAi }: LooksBoardProps) {
  const smartPads = useStore((s) => s.smartPads);
  const smartActiveScene = useStore((s) => s.smartActiveScene);
  const smartActiveLayers = useStore((s) => s.smartActiveLayers);
  const fixtures = useStore((s) => s.fixtures);
  const triggerSmartPad = useStore((s) => s.triggerSmartPad);
  const addSmartPad = useStore((s) => s.addSmartPad);
  const deleteSmartPad = useStore((s) => s.deleteSmartPad);
  const addToast = useStore((s) => s.addToast);

  const [name, setName] = useState("");
  const [deletedName, setDeletedName] = useState<string | null>(null);
  const undoTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (undoTimer.current !== null) window.clearTimeout(undoTimer.current);
  }, []);

  const hasFixtures = fixtures.length > 0;
  const suggestedName = `Look ${smartPads.length + 1}`;

  // « Enregistrer le look » : photographie la lumière actuelle des projecteurs patchés.
  const handleSave = () => {
    if (!hasFixtures) {
      addToast({ type: "warning", message: "Aucun projecteur", detail: "Ajoutez des appareils à l'étape Patch d'abord." });
      return;
    }
    const captured = captureLook(fixtures, (universe, channel) => dmxChannelStore.get(`${universe}:${channel}`) ?? 0);
    if (captured.activeCount === 0) {
      addToast({
        type: "warning",
        message: "Tout est éteint",
        detail: "Réglez au moins un projecteur (couleur ou intensité), puis enregistrez.",
      });
      return;
    }
    const lookName = name.trim() || suggestedName;
    const { page, slot } = firstFreeSlot(smartPads);
    const tint = NEW_LOOK_COLORS[smartPads.length % NEW_LOOK_COLORS.length];
    addSmartPad({
      id: Date.now(),
      name: lookName,
      color: tint.color,
      textColor: tint.textColor,
      iconName: "Sparkles",
      qlcPage: 1,
      qlcWidget: 80 + page * SLOTS_PER_PAGE + slot,
      dmxValues: captured.dmxValues,
      ...(captured.dmxCommands.length > 0 ? { dmxCommands: captured.dmxCommands } : {}),
      midiNote: -1,
      midiChannel: 1,
      gridCol: slot % 4,
      gridRow: Math.floor(slot / 4),
      gridW: 1,
      gridH: 1,
      page,
      slot,
    });
    setName("");
    addToast({
      type: "success",
      message: `Look « ${lookName} » enregistré`,
      detail: `${captured.channelCount} canaux · ${captured.activeCount} allumés`,
    });
  };

  // Suppression sans fenêtre de confirmation : on propose « Annuler » (l'historique le permet déjà).
  const handleDelete = (pad: SmartPad) => {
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

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-2 border-b border-white/5 p-3">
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
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-xs font-semibold text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/60"
          />
          <button
            type="button"
            onClick={handleSave}
            disabled={!hasFixtures}
            title={hasFixtures ? "Garde la lumière actuelle sous ce nom" : "Ajoutez d'abord des appareils (étape Patch)"}
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-cyan-100 transition-colors hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            Enregistrer le look
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-semibold text-slate-500">
            Réglez vos projecteurs, puis gardez l'ambiance ici.
          </p>
          {onCreateWithAi && (
            <button
              type="button"
              onClick={onCreateWithAi}
              className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold text-violet-300 transition-colors hover:bg-violet-500/10"
              title="Décrivez l'ambiance, l'IA propose un look"
            >
              <Wand2 className="h-3 w-3" />
              Créer avec l'IA
            </button>
          )}
        </div>
        {deletedName && (
          <div role="status" aria-live="polite" className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-[10px] font-semibold text-slate-300">
            <span className="truncate">Look « {deletedName} » supprimé</span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-black uppercase tracking-wider text-cyan-300 hover:bg-cyan-500/10"
            >
              <Undo2 className="h-3 w-3" />
              Annuler
            </button>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3 custom-scrollbar">
        {smartPads.length === 0 ? (
          <div className="flex h-full min-h-[140px] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/10 bg-black/20 p-4 text-center">
            <Sparkles className="h-5 w-5 text-purple-400" />
            <p className="text-xs font-bold text-slate-300">Aucun look pour l'instant</p>
            <p className="text-[10px] font-semibold text-slate-500">
              Choisissez un projecteur, réglez sa couleur, puis cliquez « Enregistrer le look ».
            </p>
          </div>
        ) : (
          <div className="grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(140px,1fr))]">
            {smartPads.map((pad) => {
              const active = isPadActive(smartActiveScene, smartActiveLayers, pad.qlcWidget);
              const channels = channelCount(pad);
              return (
                <div
                  key={pad.id}
                  className={`group relative flex flex-col overflow-hidden rounded-lg border bg-black/30 transition-all ${
                    active
                      ? "border-cyan-400/60 ring-1 ring-cyan-400/40 shadow-[0_0_18px_rgba(6,182,212,0.25)]"
                      : "border-white/5 hover:border-purple-500/35"
                  }`}
                >
                  <div className={`relative h-12 ${pad.color}`}>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                    <div className={`absolute left-2 top-2 ${pad.textColor}`}>
                      {ICONS[pad.iconName] ?? <Zap className="h-5 w-5" />}
                    </div>
                    {active && (
                      <span className="absolute right-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-cyan-200">
                        actif
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-0.5 p-2">
                    <p className="truncate text-xs font-medium text-white">{pad.name}</p>
                    <p className="text-[10px] text-slate-500">
                      {channels} {channels === 1 ? "canal" : "canaux"}
                    </p>
                  </div>

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex gap-1 bg-gradient-to-t from-black/85 to-transparent p-1.5 opacity-0 transition-opacity focus-within:pointer-events-auto focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => triggerSmartPad(pad)}
                      className="flex flex-1 items-center justify-center gap-1 rounded-md border border-white/10 bg-black/50 px-2 py-1 text-[10px] font-bold text-slate-200 transition-colors hover:border-cyan-500/40 hover:text-cyan-300"
                      title="Auditionner ce look"
                    >
                      <Eye className="h-3 w-3" />
                      Aperçu
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(pad)}
                      aria-label={`Supprimer le look ${pad.name}`}
                      className="flex items-center justify-center rounded-md border border-red-500/20 bg-black/50 px-2 py-1 text-red-300 transition-colors hover:bg-red-500/10"
                      title="Supprimer ce look (annulable)"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
