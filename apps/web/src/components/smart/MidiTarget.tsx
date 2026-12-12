"use client";

// Pastille MIDI Learn : affichée à côté d'un contrôle (Intensité, Pan, Tilt) d'un projecteur.
// Partagée par le composant de contrôle commun (ControlsDrawer, colonne latérale) et l'inspecteur.
import React from "react";
import { Music2 } from "lucide-react";
import useStore from "../../store/useStore";

export type MidiControlTarget = "pan" | "tilt" | "dimmer";

export function midiControlId(fixtureId: string, target: MidiControlTarget) {
  return `fixture_${fixtureId}_${target}`;
}

export default function MidiTarget({ fixtureId, target, label }: { fixtureId: string; target: MidiControlTarget; label: string }) {
  const midiLearnMode = useStore((s) => s.midiLearnMode);
  const midiLearnActiveControl = useStore((s) => s.midiLearnActiveControl);
  const setMidiLearnActiveControl = useStore((s) => s.setMidiLearnActiveControl);
  const midiMappings = useStore((s) => s.midiMappings);
  const removeMidiMapping = useStore((s) => s.removeMidiMapping);

  const id = midiControlId(fixtureId, target);
  const mapping = midiMappings[id];
  const learning = midiLearnMode && midiLearnActiveControl === id;
  // Les pastilles MIDI n'apparaissent qu'en mode MIDI Learn ou quand le contrôle est déjà assigné.
  if (!midiLearnMode && !mapping) return null;
  return (
    <button
      type="button"
      onClick={() => midiLearnMode && setMidiLearnActiveControl(id)}
      onContextMenu={(event) => {
        event.preventDefault();
        if (mapping) removeMidiMapping(id);
      }}
      title={mapping ? `CC ${mapping.data1} - canal ${mapping.channel + 1}` : "Cible MIDI Learn"}
      className={`rounded-full border px-2 py-1 text-[9px] font-black transition-all ${
        learning
          ? "border-blue-400 bg-blue-500/20 text-blue-200 animate-pulse"
          : mapping
            ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
            : "border-white/10 bg-black/30 text-slate-500"
      }`}
    >
      {label} {mapping && <Music2 className="ml-1 inline h-3 w-3" />}
    </button>
  );
}
