"use client";

import React from "react";
import { Settings, Play, PanelLeftClose, PanelLeft } from "lucide-react";
import useStore from "../../store/useStore";
import { useShallow } from "zustand/react/shallow";

// Zone gauche : logo (retour dashboard), sÃ©lecteur de mode PERFORM / DESIGN.
export default function ModeGroup({ goHome }: { goHome: () => void }) {
  const {
    appMode,
    setAppMode,
    isSidebarVisible,
    setIsSidebarVisible,
    setProView,
    setDesignStep,
    setLivePerformanceMode,
  } = useStore(useShallow((s) => ({ appMode: s.appMode, setAppMode: s.setAppMode, isSidebarVisible: s.isSidebarVisible, setIsSidebarVisible: s.setIsSidebarVisible, setProView: s.setProView, setDesignStep: s.setDesignStep, setLivePerformanceMode: s.setLivePerformanceMode })));

  return (
    <div className="flex items-center gap-2 shrink-0">
      {/* Sidebar toggle */}
      <button
        onClick={() => setIsSidebarVisible(!isSidebarVisible)}
        className="text-slate-500 hover:text-white transition-colors shrink-0"
        title="Toggle Left Panel"
      >
        {isSidebarVisible ? (
          <PanelLeftClose className="w-4 h-4" />
        ) : (
          <PanelLeft className="w-4 h-4" />
        )}
      </button>

      {/* Logo â€” compact */}
      <div
        className="flex items-center gap-1.5 cursor-pointer shrink-0"
        onClick={goHome}
        title="Retour au dashboard"
      >
        <div className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee] animate-pulse" />
        <span className="text-white font-black tracking-widest text-xs whitespace-nowrap">
          GL<span className="font-light opacity-60">OW</span>
        </span>
      </div>

      <div className="h-5 w-px bg-white/10 shrink-0" />

      {/* MODE SWITCHER */}
      <div className="flex bg-black/40 rounded-xl p-1 border border-white/5 shrink-0">
        <button
          onClick={() => { setAppMode("smart"); setProView("canvas"); goHome(); }}
          aria-pressed={appMode === "smart"}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
            appMode === "smart"
              ? "bg-cyan-500/20 text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.2)]"
              : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <Play className="w-3 h-3" />
          PERFORM
        </button>
        <button
          onClick={() => { setAppMode("creator"); setDesignStep("patch"); goHome(); }}
          aria-pressed={appMode === "creator"}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
            appMode === "creator"
              ? "bg-purple-500/20 text-purple-400 shadow-[0_0_15px_rgba(168,85,247,0.2)]"
              : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <Settings className="w-3 h-3" />
          DESIGN
        </button>
      </div>

      <button
        type="button"
        onClick={() => setLivePerformanceMode(true)}
        className="flex items-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-red-200 transition-all hover:border-red-400/45 hover:bg-red-500/20"
        title="Mode Spectacle (F10)"
      >
        <Play className="h-3.5 w-3.5" />
        SPECTACLE
      </button>
    </div>
  );
}
