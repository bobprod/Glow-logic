"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import useStore from "../../store/useStore";
import LookLibrary from "./LookLibrary";
import LooksBoard, { type LooksBoardProps } from "./LooksBoard";

type Section = "library" | "mine";

// Panneau « Looks » de l'étape Programmer, en accordéon : looks prêts à l'emploi, et looks de l'utilisateur.
// Une seule section est ouverte à la fois ; elle prend toute la hauteur libre.
// Les deux restent montées (cachées quand elles sont fermées) pour garder leur état :
// filtre de la bibliothèque, nom en cours de saisie, enregistrement de mouvement en cours.
export default function LooksPanel({ onCreateWithAi }: LooksBoardProps) {
  const [open, setOpen] = useState<Section>("library");
  const count = useStore((s) => s.smartPads.length);

  const sections: Array<{ id: Section; label: string; badge?: number }> = [
    { id: "library", label: "Prêts à l'emploi" },
    { id: "mine", label: "Mes looks", badge: count },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      {sections.map((section) => {
        const isOpen = open === section.id;
        return (
          <section key={section.id} className={`flex min-h-0 flex-col border-b border-white/5 ${isOpen ? "flex-1" : "shrink-0"}`}>
            <h3 className="m-0 shrink-0">
              <button
                type="button"
                id={`looks-header-${section.id}`}
                aria-expanded={isOpen}
                aria-controls={`looks-section-${section.id}`}
                onClick={() => setOpen(section.id)}
                className={`flex w-full items-center gap-1.5 px-3 py-2.5 text-left text-xs font-black transition-colors ${
                  isOpen ? "bg-cyan-500/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                {isOpen ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span className="flex-1">{section.label}</span>
                {section.badge !== undefined && (
                  <span className="rounded-full bg-white/10 px-1.5 text-[11px] font-bold text-slate-200">{section.badge}</span>
                )}
              </button>
            </h3>
            <div
              role="region"
              id={`looks-section-${section.id}`}
              aria-labelledby={`looks-header-${section.id}`}
              hidden={!isOpen}
              className={isOpen ? "min-h-0 flex-1" : undefined}
            >
              {section.id === "library" ? <LookLibrary /> : <LooksBoard onCreateWithAi={onCreateWithAi} />}
            </div>
          </section>
        );
      })}
    </div>
  );
}
