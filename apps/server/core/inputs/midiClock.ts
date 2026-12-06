import { TEMPO_BPM_MAX, TEMPO_BPM_MIN } from "./types";

// ============================================================
// Horloge MIDI (PHASE 2). Calcul pur : aucun port MIDI réel ici.
// Messages temporels : 0xF8 (clock, 24 impulsions par noire),
// 0xFA (start), 0xFB (continue), 0xFC (stop).
// ============================================================

export const MIDI_PULSES_PER_BEAT = 24;
export const MIDI_STATUS = { clock: 0xf8, start: 0xfa, continue: 0xfb, stop: 0xfc } as const;

/**
 * BPM à partir d'horodatages d'impulsions (ms, croissants).
 * Moyenne sur tout l'intervalle : (dernier - premier) / (n - 1). Null si moins de deux
 * horodatages ou si le tempo sort de la plage 20-300.
 */
export function bpmFromClockTimes(timesMs: readonly number[]): number | null {
  if (timesMs.length < 2) return null;
  const first = timesMs[0];
  const last = timesMs[timesMs.length - 1];
  const span = last - first;
  if (!Number.isFinite(span) || span <= 0) return null;
  const meanPulseMs = span / (timesMs.length - 1);
  const bpm = 60000 / (meanPulseMs * MIDI_PULSES_PER_BEAT);
  return bpm >= TEMPO_BPM_MIN && bpm <= TEMPO_BPM_MAX ? bpm : null;
}

export type MidiClockEvent = "clock" | "start" | "continue" | "stop";

export interface MidiClockUpdate {
  event: MidiClockEvent;
  /** BPM estimé sur la fenêtre récente (absent tant qu'il y a moins de deux impulsions). */
  bpm?: number;
  /** Fraction de battement [0, 1) à cette impulsion. */
  phase?: number;
}

export class MidiClockDecoder {
  private readonly windowPulses: number;
  private times: number[] = [];
  private pulseCount = 0;

  constructor(windowPulses = 96) {
    this.windowPulses = windowPulses;
  }

  /** Traite un octet de statut temporel à l'instant `atMs`. Renvoie null pour tout autre message. */
  push(status: number, atMs: number): MidiClockUpdate | null {
    switch (status) {
      case MIDI_STATUS.start:
        this.times = [];
        this.pulseCount = 0;
        return { event: "start", phase: 0 };
      case MIDI_STATUS.continue:
        return { event: "continue" };
      case MIDI_STATUS.stop:
        return { event: "stop" };
      case MIDI_STATUS.clock: {
        const phase = (this.pulseCount % MIDI_PULSES_PER_BEAT) / MIDI_PULSES_PER_BEAT;
        this.pulseCount += 1;
        this.times.push(atMs);
        if (this.times.length > this.windowPulses) this.times.shift();
        const bpm = bpmFromClockTimes(this.times);
        return bpm === null ? { event: "clock", phase } : { event: "clock", bpm, phase };
      }
      default:
        return null;
    }
  }
}
