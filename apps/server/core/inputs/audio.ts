import { TEMPO_BPM_MAX, TEMPO_BPM_MIN, type TempoObservation } from "./types";

// ============================================================
// Adaptateur audio (PHASE 2). Le client envoie une estimation {bpm, confidence} ;
// aucun traitement audio côté serveur. Une estimation invalide est rejetée (null).
// ============================================================

export function parseAudioTempoEstimate(input: unknown, at: number): TempoObservation | null {
  if (typeof input !== "object" || input === null) return null;
  const { bpm, confidence } = input as { bpm?: unknown; confidence?: unknown };
  if (typeof bpm !== "number" || !Number.isFinite(bpm) || bpm < TEMPO_BPM_MIN || bpm > TEMPO_BPM_MAX) return null;
  if (typeof confidence !== "number" || !Number.isFinite(confidence)) return null;
  return {
    source: "audio",
    at,
    bpm,
    confidence: Math.max(0, Math.min(1, confidence)),
  };
}
