import { TEMPO_BPM_MAX, TEMPO_BPM_MIN, type TempoObservation, type TempoSourceId } from "./inputs/types";

// ============================================================
// Horloge musicale (PHASE 2). Classe PURE : l'heure vient de now(),
// jamais de Date.now(). Aucune E/S, aucun timer : l'appelant appelle advance().
//
// Modèle : position en battements = ancrage + (t - tAncre) * bpm / 60000.
// - mesure = floor(battement / temps par mesure), phrase = floor(mesure / mesures par phrase) ;
// - recalage à chaque battement externe (beat) ou phase fournie ;
// - arbitrage : première source de la priorité encore "vivante" (vue depuis
//   moins de holdBars mesures). Si aucune, l'horloge continue à son dernier tempo ;
// - décalage light_sync_offset_ms : positif = les sorties sont en avance de
//   ce délai (compensation de latence). Les positions de sortie et les
//   événements utilisent t + offset.
// ============================================================

export const DEFAULT_SOURCE_PRIORITY: readonly TempoSourceId[] = ["tap", "httpSync", "midiClock", "audio"];
const DEFAULT_BPM = 128;
const TICK_MIN_INTERVAL_MS = 1000 / 30;
const MAX_CATCHUP_BEATS = 16;

export interface MusicalClockOptions {
  now: () => number;
  initialBpm?: number;
  beatsPerBar?: number;
  barsPerPhrase?: number;
  holdBars?: number;
  lightSyncOffsetMs?: number;
  priority?: readonly TempoSourceId[];
  minConfidence?: number;
}

export interface MusicalClockState {
  bpm: number;
  /** Position en battements, avec décalage de sortie. */
  position: number;
  beat: number;
  bar: number;
  phrase: number;
  phase: number;
  source: TempoSourceId | "manual" | null;
  locked: boolean;
  lightSyncOffsetMs: number;
}

export interface BeatEvent {
  beat: number;
  bar: number;
  phrase: number;
  bpm: number;
  source: MusicalClockState["source"];
  at: number;
}

export interface TickEvent extends MusicalClockState {
  at: number;
}

type Listener<T> = (event: T) => void;

interface SourceMemory {
  at: number;
  bpm?: number;
  confidence: number;
}

const clampBpm = (value: number) => Math.max(TEMPO_BPM_MIN, Math.min(TEMPO_BPM_MAX, value));

export class MusicalClock {
  private readonly now: () => number;
  private readonly beatsPerBar: number;
  private readonly barsPerPhrase: number;
  private readonly holdBars: number;
  private readonly minConfidence: number;
  private priority: readonly TempoSourceId[];
  private lightSyncOffsetMs: number;

  private bpm: number;
  private anchorTime: number;
  private anchorPosition = 0;
  private lastEmittedBeat: number;
  private lastTickAt = Number.NEGATIVE_INFINITY;

  private activeSource: TempoSourceId | null = null;
  private locked = false;
  private readonly memory = new Map<TempoSourceId, SourceMemory>();

  private readonly listeners = {
    tick: new Set<Listener<TickEvent>>(),
    beat: new Set<Listener<BeatEvent>>(),
    bar: new Set<Listener<BeatEvent>>(),
    phrase: new Set<Listener<BeatEvent>>(),
  };

  constructor(options: MusicalClockOptions) {
    this.now = options.now;
    this.bpm = clampBpm(options.initialBpm ?? DEFAULT_BPM);
    this.beatsPerBar = options.beatsPerBar ?? 4;
    this.barsPerPhrase = options.barsPerPhrase ?? 4;
    this.holdBars = options.holdBars ?? 2;
    this.minConfidence = options.minConfidence ?? 0.5;
    this.lightSyncOffsetMs = options.lightSyncOffsetMs ?? 0;
    this.priority = options.priority ?? DEFAULT_SOURCE_PRIORITY;
    this.anchorTime = this.now();
    this.lastEmittedBeat = Math.floor(this.outputPositionAt(this.anchorTime));
  }

  // ---------- Abonnements ----------

  onTick(listener: Listener<TickEvent>): () => void {
    return this.subscribe(this.listeners.tick, listener);
  }

  onBeat(listener: Listener<BeatEvent>): () => void {
    return this.subscribe(this.listeners.beat, listener);
  }

  onBar(listener: Listener<BeatEvent>): () => void {
    return this.subscribe(this.listeners.bar, listener);
  }

  onPhrase(listener: Listener<BeatEvent>): () => void {
    return this.subscribe(this.listeners.phrase, listener);
  }

  private subscribe<T>(set: Set<Listener<T>>, listener: Listener<T>): () => void {
    set.add(listener);
    return () => { set.delete(listener); };
  }

  // ---------- Entrées ----------

  /** Enregistre une observation d'une source et, si elle est prioritaire, recale l'horloge. */
  observe(obs: TempoObservation): void {
    const confidence = obs.confidence ?? 1;
    const bpm = obs.bpm !== undefined && Number.isFinite(obs.bpm) ? clampBpm(obs.bpm) : undefined;
    this.memory.set(obs.source, { at: obs.at, bpm, confidence });

    if (this.locked) return;
    this.arbitrate(obs.at);
    if (obs.source !== this.activeSource) return;
    if (!(confidence >= this.minConfidence)) return;

    if (bpm !== undefined) this.setBpm(bpm, obs.at);
    const hasPhase = obs.phase !== undefined && Number.isFinite(obs.phase);
    if (obs.beat || hasPhase) {
      const phase = hasPhase ? Math.max(0, Math.min(1, obs.phase as number)) : 0;
      this.resync(obs.at, phase);
    }
  }

  /** Verrouille le tempo à une valeur manuelle. Les observations ne modifient plus le tempo. */
  lockTempo(bpm: number): void {
    const t = this.now();
    this.locked = true;
    this.activeSource = null;
    this.setBpm(clampBpm(bpm), t);
  }

  unlockTempo(): void {
    this.locked = false;
    this.arbitrate(this.now());
  }

  setLightSyncOffset(ms: number): void {
    this.lightSyncOffsetMs = Number.isFinite(ms) ? ms : 0;
  }

  /** Remplace la priorité. Les sources inconnues sont écartées ; les sources absentes restent à la fin dans l'ordre par défaut. */
  setPriority(order: readonly TempoSourceId[]): void {
    const known = order.filter((s, i) => DEFAULT_SOURCE_PRIORITY.includes(s) && order.indexOf(s) === i);
    const missing = DEFAULT_SOURCE_PRIORITY.filter((s) => !known.includes(s));
    this.priority = [...known, ...missing];
  }

  // ---------- Avance et lecture ----------

  /** À appeler régulièrement par l'appelant. Émet les battements franchis et, au plus 30 fois par seconde, un tick. */
  advance(): void {
    const t = this.now();
    if (!this.locked) this.arbitrate(t);

    const reached = Math.floor(this.outputPositionAt(t));
    if (reached - this.lastEmittedBeat > MAX_CATCHUP_BEATS) {
      this.lastEmittedBeat = reached - MAX_CATCHUP_BEATS;
    }
    while (this.lastEmittedBeat < reached) {
      this.lastEmittedBeat += 1;
      const beat = this.lastEmittedBeat;
      const event: BeatEvent = this.beatEvent(beat, t);
      this.emit(this.listeners.beat, event);
      if (beat % this.beatsPerBar === 0) this.emit(this.listeners.bar, event);
      if (beat % (this.beatsPerBar * this.barsPerPhrase) === 0) this.emit(this.listeners.phrase, event);
    }

    if (t - this.lastTickAt >= TICK_MIN_INTERVAL_MS) {
      this.lastTickAt = t;
      this.emit(this.listeners.tick, { ...this.getState(), at: t });
    }
  }

  getState(): MusicalClockState {
    const position = this.outputPositionAt(this.now());
    const beat = Math.floor(position);
    return {
      bpm: this.bpm,
      position,
      beat,
      bar: Math.floor(beat / this.beatsPerBar),
      phrase: Math.floor(beat / (this.beatsPerBar * this.barsPerPhrase)),
      phase: position - beat,
      source: this.locked ? "manual" : this.activeSource,
      locked: this.locked,
      lightSyncOffsetMs: this.lightSyncOffsetMs,
    };
  }

  // ---------- Internes ----------

  private positionAt(t: number): number {
    return this.anchorPosition + ((t - this.anchorTime) * this.bpm) / 60000;
  }

  private outputPositionAt(t: number): number {
    return this.positionAt(t + this.lightSyncOffsetMs);
  }

  /** Change le tempo sans saut de position : on réancre à l'instant t. */
  private setBpm(nextBpm: number, t: number): void {
    this.anchorPosition = this.positionAt(t);
    this.anchorTime = t;
    this.bpm = nextBpm;
  }

  /** Recale le temps zéro : le battement le plus proche de la position courante, plus la phase observée. */
  private resync(t: number, phase: number): void {
    const p = this.positionAt(t);
    this.anchorPosition = Math.round(p - phase) + phase;
    this.anchorTime = t;
  }

  private isFresh(source: TempoSourceId, t: number): boolean {
    const entry = this.memory.get(source);
    if (!entry) return false;
    if (!(entry.confidence >= this.minConfidence)) return false;
    const holdMs = (this.holdBars * this.beatsPerBar * 60000) / this.bpm;
    return t - entry.at <= holdMs;
  }

  private arbitrate(t: number): void {
    let next: TempoSourceId | null = null;
    for (const source of this.priority) {
      if (this.isFresh(source, t)) {
        next = source;
        break;
      }
    }
    if (next === this.activeSource) return;
    this.activeSource = next;
    const bpm = next ? this.memory.get(next)?.bpm : undefined;
    if (bpm !== undefined) this.setBpm(bpm, t);
  }

  private beatEvent(beat: number, t: number): BeatEvent {
    return {
      beat,
      bar: Math.floor(beat / this.beatsPerBar),
      phrase: Math.floor(beat / (this.beatsPerBar * this.barsPerPhrase)),
      bpm: this.bpm,
      source: this.locked ? "manual" : this.activeSource,
      at: t,
    };
  }

  private emit<T>(set: Set<Listener<T>>, event: T): void {
    for (const listener of set) listener(event);
  }
}
