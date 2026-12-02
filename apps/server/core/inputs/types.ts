// ============================================================
// Types communs des adaptateurs de tempo (PHASE 2).
// Chaque adaptateur traduit sa source en TempoObservation ; MusicalClock
// ne connaît que ce format.
//
// Point d'extension réservé (non implémenté) : lecture des fichiers ANLZ
// de Rekordbox (option C, décision D1). Un futur adaptateur "anlz" produira
// des observations avec beat: true à partir de la grille de temps du fichier,
// sans modifier MusicalClock. Aucun code ANLZ ici.
// ============================================================

export type TempoSourceId = "tap" | "httpSync" | "midiClock" | "audio";

export interface TempoObservation {
  source: TempoSourceId;
  /** Instant de l'observation, en ms, selon l'horloge injectée par l'appelant. */
  at: number;
  /** Tempo estimé par la source, en bpm. */
  bpm?: number;
  /** Un battement externe a lieu à `at` : recalage du temps zéro. */
  beat?: boolean;
  /** Fraction de battement [0, 1) observée à `at` : recalage fin. */
  phase?: number;
  /** Confiance [0, 1]. Absente = 1. */
  confidence?: number;
}

export const TEMPO_BPM_MIN = 20;
export const TEMPO_BPM_MAX = 300;
