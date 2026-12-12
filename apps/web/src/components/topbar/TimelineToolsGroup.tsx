"use client";

import React from "react";
import { SlidersHorizontal, Music, X, Crosshair, PanelBottom, PanelBottomClose } from "lucide-react";
import useStore from "../../store/useStore";
import { useShallow } from "zustand/react/shallow";

// Outils timeline. Les handlers restent dans MacroTimeline : on lui envoie des commandes via le store.
//   variant "timeline" : AUTO, AUDIO, FOLLOW, rendus dans l'en-tête de la timeline (MacroTimeline).
//   variant "topbar"   : bouton TIMELINE seul, reste dans la barre du haut : quand la timeline est masquée,
//                        MacroTimeline ne se rend pas, donc ce bouton reste le seul moyen de la rouvrir.
export default function TimelineToolsGroup({ variant = "topbar" }: { variant?: "topbar" | "timeline" }) {
  const {
    isTimelineVisible,
    setIsTimelineVisible,
    timelineFollowPlayhead,
    setTimelineFollowPlayhead,
    timelineAudioName,
    requestTimelineCommand,
  } = useStore(useShallow((s) => ({ isTimelineVisible: s.isTimelineVisible, setIsTimelineVisible: s.setIsTimelineVisible, timelineFollowPlayhead: s.timelineFollowPlayhead, setTimelineFollowPlayhead: s.setTimelineFollowPlayhead, timelineAudioName: s.timelineAudioName, requestTimelineCommand: s.requestTimelineCommand })));

  // AUTO / AUDIO : les handlers vivent dans MacroTimeline ; on lui envoie la commande
  // et on ouvre la timeline pour que le résultat soit visible.
  const requestTimelineAction = (type: "addAutomationTrack" | "loadAudio" | "removeAudio") => {
    if (type !== "removeAudio") setIsTimelineVisible(true);
    requestTimelineCommand(type);
  };

  if (variant === "topbar") {
    return (
      <div className="flex items-center gap-1 shrink-0">
        <TimelineVisibilityButton isTimelineVisible={isTimelineVisible} setIsTimelineVisible={setIsTimelineVisible} />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 shrink-0">
      <button
        onClick={() => requestTimelineAction("addAutomationTrack")}
        title="Ajouter une piste automation DMX"
        aria-label="Ajouter une piste automation DMX"
        className="timeline-auto-track-button flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all bg-emerald-500/10 border-emerald-500/25 text-emerald-300 hover:bg-emerald-500/20"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span className="hidden xl:inline">Auto</span>
      </button>

      {timelineAudioName === null ? (
        <button
          onClick={() => requestTimelineAction("loadAudio")}
          title="Charger une piste audio maitre (horloge timeline)"
          aria-label="Charger une piste audio maitre"
          className="timeline-load-audio-button flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all bg-blue-500/10 border-blue-500/25 text-blue-300 hover:bg-blue-500/20"
        >
          <Music className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Audio</span>
        </button>
      ) : (
        <div
          title={timelineAudioName}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border bg-blue-500/15 border-blue-500/30 text-blue-200"
        >
          <Music className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="hidden xl:inline max-w-[90px] truncate text-[10px] font-bold">{timelineAudioName}</span>
          <button
            onClick={() => requestTimelineAction("removeAudio")}
            title="Retirer la piste audio"
            aria-label="Retirer la piste audio"
            className="text-blue-300 hover:text-red-300 transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      <button
        onClick={() => setTimelineFollowPlayhead(!timelineFollowPlayhead)}
        title="Suivre le playhead"
        aria-label="Suivre le playhead"
        aria-pressed={timelineFollowPlayhead}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all ${
          timelineFollowPlayhead
            ? "bg-cyan-500/20 border-cyan-500/40 text-cyan-300"
            : "bg-black/40 border-white/5 text-slate-500 hover:text-slate-300"
        }`}
      >
        <Crosshair className="w-3.5 h-3.5" />
        <span className="hidden xl:inline">Follow</span>
      </button>

    </div>
  );
}

function TimelineVisibilityButton({
  isTimelineVisible,
  setIsTimelineVisible,
}: {
  isTimelineVisible: boolean;
  setIsTimelineVisible: (visible: boolean) => void;
}) {
  return (
    <button
      onClick={() => setIsTimelineVisible(!isTimelineVisible)}
      aria-pressed={isTimelineVisible}
      aria-label="Afficher / masquer la timeline"
      title="Afficher / masquer la timeline"
      className={`flex items-center justify-center p-2 rounded-xl transition-all border ${
        isTimelineVisible
          ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/20"
          : "bg-black/40 text-slate-500 border-white/5 hover:bg-white/5"
      }`}
    >
      {isTimelineVisible ? <PanelBottomClose className="w-4 h-4" /> : <PanelBottom className="w-4 h-4" />}
    </button>
  );
}
