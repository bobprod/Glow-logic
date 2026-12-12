"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter, usePathname } from "next/navigation";
import useStore from "../store/useStore";
import { SettingsModal } from "./ui/SettingsModal";
import { ProjectModal } from "./ui/ProjectModal";
import { HelpCenterModal } from "./ui/HelpCenterModal";
import { SupportCenterModal } from "./ui/SupportCenterModal";
import ModeGroup from "./topbar/ModeGroup";
import TempoGroup from "./topbar/TempoGroup";
import LiveControlGroup from "./topbar/LiveControlGroup";
import StatusGroup from "./topbar/StatusGroup";
import TimelineToolsGroup from "./topbar/TimelineToolsGroup";
import ToolsMenu from "./topbar/ToolsMenu";
import GlobalLibraryWindow from "./ui/GlobalLibraryWindow";
import { useShallow } from "zustand/react/shallow";

// Barre du haut, assemblée à partir de ses groupes :
//   gauche  : ModeGroup (logo, PERFORM / DESIGN, LIVE)
//   centre  : TempoGroup (BPM, SYNC) puis LiveControlGroup (Master, Vitesse, Fondu, BLACKOUT)
//   droite  : ToolsMenu (⋯, avec Projet courant) ; Statut ouvre StatusGroup + TimelineToolsGroup
export default function TopBar() {
  const { appMode, setAppMode, setProView, setDesignStep } = useStore(useShallow((s) => ({ appMode: s.appMode, setAppMode: s.setAppMode, setProView: s.setProView, setDesignStep: s.setDesignStep })));

  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const goHome = () => {
    if (pathname !== "/") router.push("/");
  };

  // Sous-menu « Statut » (LASER, PYRO, sorties, timeline, projet) : fermé par défaut, ouvert au clic.
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [statusPos, setStatusPos] = useState<{ top: number; right: number } | null>(null);
  const statusBtnRef = useRef<HTMLButtonElement>(null);
  const statusPanelRef = useRef<HTMLDivElement>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isProjectOpen, setIsProjectOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  // Fermeture du sous-menu Statut : clic en dehors ou touche Échap.
  useEffect(() => {
    if (!isStatusOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (statusBtnRef.current?.contains(target) || statusPanelRef.current?.contains(target)) return;
      setIsStatusOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsStatusOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [isStatusOpen]);

  const toggleStatus = () => {
    if (!isStatusOpen && statusBtnRef.current) {
      const rect = statusBtnRef.current.getBoundingClientRect();
      setStatusPos({ top: rect.bottom + 8, right: Math.max(8, window.innerWidth - rect.right) });
    }
    setIsStatusOpen((open) => !open);
  };

  useEffect(() => {
    const openProjectModal = () => setIsProjectOpen(true);
    window.addEventListener("glowlogic:open-project-modal", openProjectModal);
    return () => window.removeEventListener("glowlogic:open-project-modal", openProjectModal);
  }, []);

  const goSmartView = () => {
    setAppMode("smart");
    setProView("canvas");
    goHome();
  };

  // Le panneau Patch (PatchPanel) est rendu par la vue Smart quand proView === "patch".
  // En mode Creator, proView n'a aucun effet : on reste donc en Smart.
  const goPatchView = () => {
    setAppMode("smart");
    setProView("patch");
    goHome();
  };

  // « Bibliothèque » du menu ⋯ : fenêtre globale, on reste sur l'écran courant.
  const openLibrary = () => setIsLibraryOpen(true);

  const goVisualizerView = () => {
    setAppMode("smart");
    setProView("visualizer");
    goHome();
  };

  return (
    <div className="min-h-[4rem] py-2 bg-[#0a0c10]/95 backdrop-blur-xl border-b border-white/5 flex flex-wrap md:flex-nowrap items-center gap-x-2 gap-y-2 px-2 md:px-3 z-50 shrink-0 sticky top-0 md:overflow-x-auto">
      <div className="shrink-0">
        <ModeGroup goHome={goHome} />
      </div>

      <div className="flex shrink-0 flex-wrap md:flex-nowrap items-center justify-center gap-x-2 gap-y-2">
        <TempoGroup />
        <div className="h-5 w-px bg-white/10 shrink-0" />
        {/* Bouton Statut : ouvre un sous-menu (LASER, PYRO, sorties, timeline, projet). */}
        <button
          ref={statusBtnRef}
          type="button"
          onClick={toggleStatus}
          aria-expanded={isStatusOpen}
          aria-haspopup="menu"
          title="Statut : laser, pyro, sorties, timeline, projet"
          className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider transition-colors ${
            isStatusOpen ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-100" : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
          }`}
        >
          {isStatusOpen ? "Statut ▴" : "Statut ▾"}
        </button>
        {isStatusOpen && statusPos && typeof document !== "undefined" && createPortal(
          <div
            ref={statusPanelRef}
            role="menu"
            style={{ top: statusPos.top, right: statusPos.right }}
            className="fixed z-[70] flex w-max min-w-[240px] flex-col gap-3 rounded-2xl border border-white/10 bg-[#0a0c10]/75 p-4 shadow-2xl backdrop-blur-md"
          >
            <span className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">Statut</span>
            <StatusGroup onOpenSettings={() => { setIsStatusOpen(false); setIsSettingsOpen(true); }} />
          </div>,
          document.body,
        )}
        <LiveControlGroup />
      </div>

      <div className="ml-auto flex shrink-0 flex-nowrap items-center justify-end gap-1.5">
        {/* Icône timeline : utile seulement en PERFORM, la timeline n'est pas utilisée en DESIGN. */}
        {appMode === "smart" && <TimelineToolsGroup variant="topbar" />}
        <ToolsMenu
          goSmartView={goSmartView}
          openLibrary={openLibrary}
          onOpenHelp={() => setIsHelpOpen(true)}
          onOpenSupport={() => setIsSupportOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenProject={() => setIsProjectOpen(true)}
        />
      </div>

      {/* Modals */}
      {isLibraryOpen && (
        <GlobalLibraryWindow buildMode={appMode === "creator"} onClose={() => setIsLibraryOpen(false)} />
      )}
      {isSettingsOpen && (
        <SettingsModal onClose={() => setIsSettingsOpen(false)} />
      )}
      {isProjectOpen && (
        <ProjectModal onClose={() => setIsProjectOpen(false)} />
      )}
      {isHelpOpen && (
        <HelpCenterModal
          onClose={() => setIsHelpOpen(false)}
          onGoPatch={goPatchView}
          onGoSmart={goSmartView}
          onGoSettings={() => setIsSettingsOpen(true)}
          onGoVisualizer={goVisualizerView}
        />
      )}
      {isSupportOpen && (
        <SupportCenterModal onClose={() => setIsSupportOpen(false)} />
      )}
    </div>
  );
}
