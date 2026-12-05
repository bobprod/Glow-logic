/**
 * spreadClip — clip « vague » de la timeline.
 *
 * Un clip spread ne stocke pas de valeurs DMX : il stocke la configuration (projecteurs,
 * ordre, mode, déphasage, centre, amplitude, cycle). Les valeurs sont recalculées à chaque
 * image à partir de la position du playhead dans le clip et du tempo. Conséquences :
 *   - rejouable à l'identique à tempo constant ;
 *   - suit le tempo du show si on le change pendant la lecture ;
 *   - rien n'est écrit en dehors du clip.
 *
 * Fonctions pures, sans état. Le branchement dans le moteur de lecture est dans MacroTimeline.
 */

import { cycleAt, phaseOffsets, spreadValue, type SpreadMode, type SpreadOrder, type SpreadTarget } from "./selectionSpread";

export interface SpreadClipFixture {
  id: string;
  /** Univers et canal absolu de l'intensité du projecteur (1..512). */
  universe: number;
  channel: number;
  x: number;
  y: number;
}

export interface SpreadClipConfig {
  fixtures: SpreadClipFixture[];
  order: SpreadOrder;
  mode: SpreadMode;
  /** Étendue de la vague 0..1. */
  spread: number;
  /** Valeur centrale 0..255. */
  center: number;
  /** Amplitude 0..1. */
  depth: number;
  /** Durée d'un cycle, en mesures. */
  cycleBars: number;
}

export interface DmxWrite {
  universe: number;
  channel: number;
  value: number;
}

const MS_PER_BEAT = (bpm: number) => 60000 / (Number.isFinite(bpm) && bpm > 0 ? bpm : 120);

/** Nombre de temps écoulés depuis le début du clip. */
export function beatsIntoClip(clipElapsedMs: number, bpm: number): number {
  if (!Number.isFinite(clipElapsedMs) || clipElapsedMs <= 0) return 0;
  return clipElapsedMs / MS_PER_BEAT(bpm);
}

/** Durée en millisecondes de `bars` mesures (4 temps par mesure) au tempo donné. */
export function barsToMs(bars: number, bpm: number): number {
  return bars * 4 * MS_PER_BEAT(bpm);
}

/**
 * Écritures DMX du clip à `clipElapsedMs` ms après son début.
 * Hors du clip (négatif) : aucune écriture. Projecteur hors plage : ignoré.
 */
export function spreadClipWrites(config: SpreadClipConfig, clipElapsedMs: number, bpm: number): DmxWrite[] {
  if (clipElapsedMs < 0 || config.fixtures.length === 0) return [];

  const targets: SpreadTarget[] = config.fixtures.map((f) => ({ id: f.id, x: f.x, y: f.y }));
  const phases = phaseOffsets(targets, { order: config.order, mode: config.mode, spread: config.spread });
  const cycle = cycleAt(beatsIntoClip(clipElapsedMs, bpm), config.cycleBars);

  return config.fixtures.map((f) => ({
    universe: f.universe,
    channel: f.channel,
    value: spreadValue(config.center, config.depth, cycle, phases[f.id] ?? 0),
  }));
}

/**
 * Courbe d'intensité d'un clip vague, pour l'afficher dans la timeline.
 * Retourne une série de valeurs 0..255 par projecteur, échantillonnée sur toute la durée du clip.
 * Même calcul que la lecture : ce qu'on voit est ce qui sera envoyé.
 */
export function spreadClipCurve(
  config: SpreadClipConfig,
  durationMs: number,
  bpm: number,
  samples = 96,
): number[][] {
  const count = Math.max(2, Math.floor(samples));
  const series: number[][] = config.fixtures.map(() => []);
  for (let i = 0; i < count; i += 1) {
    const writes = spreadClipWrites(config, (durationMs * i) / (count - 1), bpm);
    config.fixtures.forEach((fixture, index) => {
      const hit = writes.find((w) => w.universe === fixture.universe && w.channel === fixture.channel);
      series[index].push(hit ? hit.value : 0);
    });
  }
  return series;
}
