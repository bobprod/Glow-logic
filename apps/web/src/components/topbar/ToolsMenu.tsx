"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Settings,
  Wrench,
  Wifi,
  WifiOff,
  Save,
  BookOpen,
  HelpCircle,
  RadioTower,
  LifeBuoy,
  MoreHorizontal,
  Keyboard,
  FolderOpen,
} from "lucide-react";
import useStore from "../../store/useStore";
import { useOfflineReadiness } from "../../hooks/useOfflineReadiness";
import { formatOfflineAge } from "./topBarUtils";
import { useShallow } from "zustand/react/shallow";

const HOTKEYS_LINES = [
  "Maj+Espace / B → Blackout",
  "← → → Piste précédente / suivante",
  "L → Verrou show",
  "Échap → Quitter mode édition",
  "1-9 → Déclencher pad N",
];

const ITEM_BASE =
  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-slate-300 transition-colors";

// Menu ⋯ : regroupe les éléments rares (Outils SMART, Raccourcis, Vérifier hors ligne, réglages)
// et les actions secondaires (Sauvegarder, Bibliothèque, Aide, Guide, Support).
export default function ToolsMenu({
  goSmartView,
  openLibrary,
  onOpenHelp,
  onOpenSupport,
  onOpenSettings,
  onOpenProject,
}: {
  goSmartView: () => void;
  openLibrary: () => void;
  onOpenHelp: () => void;
  onOpenSupport: () => void;
  onOpenSettings: () => void;
  onOpenProject: () => void;
}) {
  const {
    appMode,
    setOpenTool,
    saveProject,
    addToast,
    currentProjectName,
  } = useStore(useShallow((s) => ({ appMode: s.appMode, setOpenTool: s.setOpenTool, saveProject: s.saveProject, addToast: s.addToast, currentProjectName: s.currentProjectName })));
  const offline = useOfflineReadiness();
  const [open, setOpen] = useState(false);
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [showOfflinePanel, setShowOfflinePanel] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  // Le panneau est rendu dans document.body : il n'est plus coupé par le défilement du bandeau.
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);

  const toggleMenu = () => {
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setPos({ top: rect.bottom + 8, right: Math.max(8, window.innerWidth - rect.right) });
    }
    setOpen((value) => !value);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !dropdownRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const openSmartTool = (tool: "diagnostic" | "preflight" | "recovery") => {
    setOpenTool(tool);
    setOpen(false);
  };

  const handleQuickSave = async () => {
    const name =
      currentProjectName || `Projet ${new Date().toLocaleString("fr-FR")}`;
    try {
      await saveProject(name);
      addToast({ type: "success", message: "Projet sauvegardé", detail: name });
    } catch {
      addToast({
        type: "error",
        message: "Échec de la sauvegarde",
        detail: "Vérifier le backend (port 3005)",
      });
    }
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        ref={buttonRef}
        onClick={toggleMenu}
        title="Menu ⋯ : outils, raccourcis, hors ligne, aide, réglages"
        aria-label="Menu plus d'options"
        aria-expanded={open}
        className={`flex items-center gap-1 p-2 rounded-xl border text-[10px] font-bold transition-all ${
          open
            ? "bg-white/10 border-white/20 text-white"
            : "bg-black/40 border-white/5 text-slate-400 hover:bg-white/5 hover:text-white"
        }`}
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>

      {open && pos && typeof document !== "undefined" && createPortal(
        <div
          ref={dropdownRef}
          style={{ top: pos.top, right: pos.right }}
          className="fixed z-[120] max-h-[80vh] w-64 overflow-y-auto rounded-2xl border border-white/10 bg-[#0a0c10]/80 p-2 shadow-2xl backdrop-blur-md"
        >
          {appMode === "smart" && (
            <div className="mb-1 border-b border-white/5 pb-1">
              <p className="px-3 pt-1 pb-1 text-[10px] font-black uppercase tracking-widest text-slate-500">Outils SMART</p>
              <button
                onClick={() => openSmartTool("diagnostic")}
                className={`${ITEM_BASE} hover:bg-cyan-500/10 hover:text-cyan-300`}
              >
                <Wrench className="h-3.5 w-3.5" />
                Diagnostic IA du DMX
              </button>
              <button
                onClick={() => openSmartTool("preflight")}
                className={`${ITEM_BASE} hover:bg-cyan-500/10 hover:text-cyan-300`}
              >
                <Wrench className="h-3.5 w-3.5" />
                Vérification avant show
              </button>
              <button
                onClick={() => openSmartTool("recovery")}
                className={`${ITEM_BASE} hover:bg-cyan-500/10 hover:text-cyan-300`}
              >
                <Wrench className="h-3.5 w-3.5" />
                Récupération de show
              </button>
            </div>
          )}

          <button
            onClick={() => setShowHotkeys((value) => !value)}
            aria-expanded={showHotkeys}
            className={`${ITEM_BASE} hover:bg-white/5 hover:text-white`}
          >
            <Keyboard className="h-3.5 w-3.5" />
            Raccourcis clavier
          </button>
          {showHotkeys && (
            <ul className="mb-1 space-y-1 px-3 pb-2 text-[10px] font-mono text-slate-400">
              {HOTKEYS_LINES.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}

          <button
            onClick={() => { setShowOfflinePanel(true); setOpen(false); }}
            className={`${ITEM_BASE} hover:bg-green-500/10 hover:text-green-300`}
          >
            {offline.browserOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            <span className="flex-1">Vérifier hors ligne</span>
            <span className={`text-[9px] font-black ${offline.ready ? "text-green-400" : "text-amber-400"}`}>
              {offline.ready ? "OFFLINE READY" : "CHECK OFFLINE"}
            </span>
          </button>

          <div className="my-1 border-t border-white/5" />

          <button
            onClick={() => { handleQuickSave(); setOpen(false); }}
            className={`${ITEM_BASE} hover:bg-green-500/10 hover:text-green-300`}
          >
            <Save className="h-3.5 w-3.5" />
            Sauvegarder
          </button>
          <button
            onClick={() => { openLibrary(); setOpen(false); }}
            className={`${ITEM_BASE} hover:bg-purple-500/10 hover:text-purple-300`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Bibliothèque
          </button>
          <button
            onClick={() => { onOpenProject(); setOpen(false); }}
            className={`${ITEM_BASE} hover:bg-emerald-500/10 hover:text-emerald-300`}
            title="Ouvrir le projet courant"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Projet : {currentProjectName || "Sans titre"}
          </button>
          <button
            onClick={() => { onOpenHelp(); setOpen(false); }}
            className={`${ITEM_BASE} hover:bg-cyan-500/10 hover:text-cyan-300`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            Aide
          </button>
          <button
            onClick={() => {
              goSmartView();
              window.setTimeout(() => window.dispatchEvent(new Event("glowlogic:start-tour")), 80);
              setOpen(false);
            }}
            className={`${ITEM_BASE} hover:bg-blue-500/10 hover:text-blue-300`}
          >
            <RadioTower className="h-3.5 w-3.5" />
            Guide interactif
          </button>
          <button
            onClick={() => { onOpenSupport(); setOpen(false); }}
            className={`${ITEM_BASE} hover:bg-amber-500/10 hover:text-amber-300`}
          >
            <LifeBuoy className="h-3.5 w-3.5" />
            Support
          </button>

          <div className="my-1 border-t border-white/5" />

          <button
            onClick={() => { onOpenSettings(); setOpen(false); }}
            className={`${ITEM_BASE} hover:bg-white/5 hover:text-white`}
          >
            <Settings className="h-3.5 w-3.5" />
            Réglages
          </button>
        </div>,
        document.body
      )}

      {showOfflinePanel && (
        <div className="absolute right-0 top-11 w-80 rounded-2xl border border-white/10 bg-[#12141A] shadow-2xl p-4 z-[120]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-white text-xs font-black uppercase tracking-widest">Mode offline</h3>
            <button
              onClick={() => setShowOfflinePanel(false)}
              className="text-slate-500 hover:text-white text-xs font-black"
            >
              X
            </button>
          </div>
          <div className="space-y-2 text-[11px]">
            {[
              ["Navigateur", offline.browserOnline ? "Online" : "Offline", true],
              ["Backend local", offline.backendOnline === null ? "..." : offline.backendOnline ? "OK" : "Hors ligne", offline.backendOnline !== false],
              ["App cache / PWA", offline.serviceWorkerReady ? "OK" : "A preparer", offline.serviceWorkerReady],
              ["Licence offline", offline.licenseOfflineReady === null ? "..." : offline.licenseOfflineReady ? "OK" : "Non pret", offline.licenseOfflineReady !== false],
              ["Bibliotheque locale", offline.libraryReady === null ? "..." : offline.libraryReady ? "OK" : "Vide", offline.libraryReady !== false],
              ["Show/pads", offline.projectReady ? "OK" : "A sauvegarder", offline.projectReady],
              [
                "Snapshot local",
                offline.offlineProjectBackup
                  ? `${formatOfflineAge(offline.offlineProjectBackup.updatedAt)} - ${offline.offlineProjectBackup.pads} pads`
                  : "Absent",
                Boolean(offline.offlineProjectBackup),
              ],
              [
                "Queue DMX",
                offline.dmxQueue.pending > 0
                  ? `${offline.dmxQueue.pending} en attente`
                  : offline.dmxQueue.lastFlushedAt
                    ? `Sync ${formatOfflineAge(offline.dmxQueue.lastFlushedAt)}`
                    : "Vide",
                true,
              ],
            ].map(([label, value, ok]) => (
              <div key={String(label)} className="flex items-center justify-between bg-black/30 border border-white/5 rounded-xl px-3 py-2">
                <span className="text-slate-400 font-semibold">{label}</span>
                <span className={ok ? "text-green-400 font-black" : "text-amber-400 font-black"}>{value}</span>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-slate-500 leading-relaxed mt-3">
            Le show doit rester utilisable sans internet. Le backend local reste necessaire pour DMX, logs, fixtures et licences locales.
          </p>
        </div>
      )}
    </div>
  );
}
