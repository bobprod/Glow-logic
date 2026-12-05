"use client";

import React, { useEffect, useState } from "react";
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
import ProjectButton from "./topbar/ProjectButton";
import ToolsMenu from "./topbar/ToolsMenu";

// Barre du haut, assemblée à partir de ses groupes :
//   gauche  : ModeGroup (logo, PERFORM / DESIGN, LIVE)
//   centre  : TempoGroup (BPM, SYNC) puis LiveControlGroup (Master, Vitesse, Fondu, BLACKOUT)
//   droite  : StatusGroup (LASER, PYRO, Sorties), TimelineToolsGroup (bouton TIMELINE), ProjectButton, ToolsMenu (⋯)
export default function TopBar() {
  const { setAppMode, setProView, setDesignStep } = useStore();

  const pathname = usePathname();
  const router = useRouter();
  const goHome = () => {
    if (pathname !== "/") router.push("/");
  };

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isProjectOpen, setIsProjectOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);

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

  // Raccourci « Bibliothèque » du menu ⋯ : même destination que le bouton DESIGN > Patch (ModeGroup).
  const goDesignPatch = () => {
    setAppMode("creator");
    setDesignStep("patch");
    goHome();
  };

  const goVisualizerView = () => {
    setAppMode("smart");
    setProView("visualizer");
    goHome();
  };

  return (
    <div className="min-h-[4rem] py-2 bg-[#0a0c10]/95 backdrop-blur-xl border-b border-white/5 flex flex-wrap items-center gap-x-3 gap-y-2 px-4 z-50 shrink-0 sticky top-0">
      <ModeGroup goHome={goHome} />

      <div className="flex min-w-0 flex-[1_1_520px] flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <TempoGroup />
        <div className="h-5 w-px bg-white/10 shrink-0" />
        <LiveControlGroup />
      </div>

      <div className="ml-auto flex flex-wrap items-center justify-end gap-2 flex-shrink-0">
        <StatusGroup onOpenSettings={() => setIsSettingsOpen(true)} />
        <div className="h-6 w-px bg-white/10 shrink-0" />
        <TimelineToolsGroup variant="topbar" />
        <ProjectButton onOpen={() => setIsProjectOpen(true)} />
        <ToolsMenu
          goSmartView={goSmartView}
          goDesignPatch={goDesignPatch}
          onOpenHelp={() => setIsHelpOpen(true)}
          onOpenSupport={() => setIsSupportOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />
      </div>

      {/* Modals */}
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
