import { TEMPO_BPM_MAX, TEMPO_BPM_MIN } from "./types";

// ============================================================
// Tap tempo (PHASE 2). Pur : l'instant de chaque tap est fourni par l'appelant.
// Moyenne des derniers intervalles ; une pause trop longue repart de zéro ;
// un double tap trop rapide (tempo hors plage) est ignoré.
// ============================================================

export interface TapTempoOptions {
  /** Nombre d'intervalles retenus. */
  windowSize?: number;
  /** Au-delà de ce délai sans tap, l'historique est effacé. */
  resetAfterMs?: number;
}

export class TapTempo {
  private readonly windowSize: number;
  private readonly resetAfterMs: number;
  private readonly minIntervalMs = 60000 / TEMPO_BPM_MAX;
  private taps: number[] = [];

  constructor(options: TapTempoOptions = {}) {
    this.windowSize = options.windowSize ?? 8;
    this.resetAfterMs = options.resetAfterMs ?? 2000;
  }

  /** Enregistre un tap à l'instant `atMs` et renvoie le BPM estimé, ou null s'il n'y a pas encore assez de taps. */
  tap(atMs: number): number | null {
    const last = this.taps[this.taps.length - 1];
    if (last !== undefined) {
      const interval = atMs - last;
      if (interval > this.resetAfterMs) {
        this.taps = [];
      } else if (interval < this.minIntervalMs) {
        return this.estimate();
      }
    }
    this.taps.push(atMs);
    if (this.taps.length > this.windowSize + 1) this.taps.shift();
    return this.estimate();
  }

  reset(): void {
    this.taps = [];
  }

  private estimate(): number | null {
    if (this.taps.length < 2) return null;
    const intervals: number[] = [];
    for (let i = 1; i < this.taps.length; i += 1) intervals.push(this.taps[i] - this.taps[i - 1]);
    const mean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
    const bpm = 60000 / mean;
    return bpm >= TEMPO_BPM_MIN && bpm <= TEMPO_BPM_MAX ? bpm : null;
  }
}
