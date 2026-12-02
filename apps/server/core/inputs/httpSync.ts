import { TEMPO_BPM_MAX, TEMPO_BPM_MIN, type TempoObservation } from "./types";

// ============================================================
// Adaptateur httpSync (PHASE 2). Reprend la logique de ingestSyncClock
// (services/syncClock.ts) : mêmes bornes, mêmes valeurs par défaut.
// services/syncClock.ts n'est pas modifié ; les routes /api/sync/* restent identiques.
// ============================================================

export interface HttpSyncInput {
  bpm?: unknown;
  phase?: unknown;
  confidence?: unknown;
}

export function parseHttpSyncInput(input: HttpSyncInput, at: number): TempoObservation {
  const nextBpm = Number(input.bpm);
  const nextPhase = Number(input.phase);
  return {
    source: "httpSync",
    at,
    bpm: Number.isFinite(nextBpm) ? Math.max(TEMPO_BPM_MIN, Math.min(TEMPO_BPM_MAX, nextBpm)) : undefined,
    phase: Number.isFinite(nextPhase) ? Math.max(0, Math.min(1, nextPhase)) : undefined,
    confidence: Math.max(0, Math.min(1, Number(input.confidence ?? 1))),
  };
}
