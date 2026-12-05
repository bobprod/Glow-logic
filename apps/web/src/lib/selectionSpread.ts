/**
 * selectionSpread — répartition du déphasage sur une sélection de projecteurs.
 *
 * Fonctions pures et déterministes (aucun état, aucun effet de bord). Le même calcul sert
 * à tous les paramètres (dimmer, strobe, couleur, position) : on donne à chaque projecteur
 * une phase 0..1, puis la valeur est `spreadValue(...)`.
 *
 * Inspiré de l'effet « Décalage / Déphasage » de MyStrow : la vague se répartit sur la
 * sélection dans un ordre choisi (haut→bas, gauche→droite, ordre de sélection).
 */

export type SpreadOrder = 'as-selected' | 'top-down' | 'bottom-up' | 'left-right' | 'right-left';

/**
 * Mode de répartition :
 * - sync      : tous à la même phase (pas de vague).
 * - chase     : phase croissante le long de l'ordre (la vague « passe » d'un bout à l'autre).
 * - mirror    : symétrie : les projecteurs situés à égale distance des extrémités partagent la phase.
 * - odd-even  : un projecteur sur deux à la phase opposée (alternance).
 * - random    : phase pseudo-aléatoire stable (dérivée de l'identifiant, donc rejouable).
 */
export type SpreadMode = 'sync' | 'chase' | 'mirror' | 'odd-even' | 'random';

export interface SpreadTarget {
  id: string;
  /** Position sur le plan de feu (x vers la droite, y vers le bas). */
  x: number;
  y: number;
}

export interface SpreadOptions {
  order: SpreadOrder;
  mode: SpreadMode;
  /** Étendue de la vague 0..1 : 0 = tout ensemble, 1 = un cycle complet réparti sur la sélection. */
  spread: number;
}

export const DEFAULT_SPREAD_OPTIONS: SpreadOptions = {
  order: 'top-down',
  mode: 'chase',
  spread: 0,
};

const clamp01 = (v: number): number => {
  if (!Number.isFinite(v)) return 0;
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
};

/** Hash FNV-1a 32 bits → [0,1). Stable d'une session à l'autre pour un même identifiant. */
function hashUnit(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 4294967296;
}

/**
 * Ordonne les identifiants selon `order`. L'égalité est départagée par x puis par id,
 * pour que le résultat ne dépende jamais de l'ordre d'arrivée des données.
 * `as-selected` garde l'ordre d'entrée (l'ordre dans lequel l'opérateur a sélectionné).
 */
export function orderTargets(targets: SpreadTarget[], order: SpreadOrder): string[] {
  if (order === 'as-selected') return targets.map((t) => t.id);

  const sorted = [...targets].sort((a, b) => {
    switch (order) {
      case 'top-down':
        return a.y - b.y || a.x - b.x || a.id.localeCompare(b.id);
      case 'bottom-up':
        return b.y - a.y || a.x - b.x || a.id.localeCompare(b.id);
      case 'left-right':
        return a.x - b.x || a.y - b.y || a.id.localeCompare(b.id);
      case 'right-left':
        return b.x - a.x || a.y - b.y || a.id.localeCompare(b.id);
      default:
        return 0;
    }
  });
  return sorted.map((t) => t.id);
}

/**
 * Phase 0..1 de chaque projecteur de la sélection.
 * Une sélection d'un seul projecteur reçoit toujours la phase 0.
 */
export function phaseOffsets(targets: SpreadTarget[], options: SpreadOptions): Record<string, number> {
  const out: Record<string, number> = {};
  const count = targets.length;
  if (count === 0) return out;

  const spread = clamp01(options.spread);
  const ordered = orderTargets(targets, options.order);
  const index = new Map(ordered.map((id, i) => [id, i]));
  const half = Math.ceil(count / 2);

  for (const id of ordered) {
    const i = index.get(id) ?? 0;
    let phase = 0;
    if (count > 1 && options.mode !== 'sync') {
      switch (options.mode) {
        case 'chase':
          phase = (spread * i) / count;
          break;
        case 'mirror': {
          // Distance à l'extrémité la plus proche : deux projecteurs symétriques partagent la phase.
          const edge = Math.min(i, count - 1 - i);
          phase = (spread * edge) / Math.max(1, half);
          break;
        }
        case 'odd-even':
          phase = (i % 2) * spread * 0.5;
          break;
        case 'random':
          phase = spread * hashUnit(id);
          break;
      }
    }
    out[id] = clamp01(phase);
  }
  return out;
}

/**
 * Avance le compteur de temps (en temps = noires) selon le tempo courant.
 * Intégré à chaque tick : un changement de BPM en cours de route est suivi sans saut.
 */
export function advanceBeats(beats: number, dtMs: number, bpm: number): number {
  if (!Number.isFinite(dtMs) || dtMs <= 0) return beats;
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  return beats + (dtMs / 60000) * safeBpm;
}

/**
 * Position 0..1 dans le cycle de la vague, à partir du nombre de temps écoulés.
 * `barsPerCycle` : durée d'un cycle complet en mesures (1 mesure = 4 temps).
 */
export function cycleAt(beats: number, barsPerCycle: number): number {
  const bars = Number.isFinite(barsPerCycle) && barsPerCycle > 0 ? barsPerCycle : 1;
  const cycle = beats / (4 * bars);
  return ((cycle % 1) + 1) % 1;
}

/**
 * Valeur DMX 0..255 d'une onde sinusoïdale centrée, décalée de `phase`.
 * `cycle` est la position dans le cycle (0..1, déjà calée sur le tempo par l'appelant).
 */
export function spreadValue(center: number, amount: number, cycle: number, phase: number): number {
  const a = clamp01(amount);
  const wave = Math.sin(2 * Math.PI * (cycle + phase));
  const raw = center + a * 127.5 * wave;
  return Math.max(0, Math.min(255, Math.round(raw)));
}
