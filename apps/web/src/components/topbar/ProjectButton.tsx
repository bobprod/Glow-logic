"use client";

import React from "react";
import { FolderOpen } from "lucide-react";
import useStore from "../../store/useStore";
import { useShallow } from "zustand/react/shallow";

// Nom du projet courant ; ouvre le gestionnaire de projet.
export default function ProjectButton({ onOpen }: { onOpen: () => void }) {
  const { currentProjectName } = useStore(useShallow((s) => ({ currentProjectName: s.currentProjectName })));

  return (
    <button
      onClick={onOpen}
      className="flex items-center gap-3 pl-2 pr-4 py-2 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/20 rounded-xl transition-all group shrink-0"
    >
      <div className="p-1.5 bg-cyan-500 rounded-lg text-black group-hover:scale-110 transition-transform">
        <FolderOpen className="w-4 h-4" />
      </div>
      <div className="text-left hidden md:block">
        <p className="text-[10px] font-black text-cyan-500 uppercase leading-none mb-0.5 tracking-tighter">
          Current Project
        </p>
        <p className="text-xs font-bold text-white leading-none tracking-tight truncate max-w-[120px]">
          {currentProjectName || "Untitled Project"}
        </p>
      </div>
    </button>
  );
}
