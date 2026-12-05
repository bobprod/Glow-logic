// ─────────────────────────────────────────────────────────────────────────
// dmxMonitor — logique pure du Moniteur DMX (aucune dépendance React/socket).
//   • computeUniverseActivity : à partir d'une fonction de lecture de canal,
//     renvoie les canaux non nuls, leur nombre et le pourcentage de la barre.
//   • findActiveUniverses : univers à proposer dans le sélecteur.
//   • getPageRange / valueToPercent : pagination de la grille et barres.
// ─────────────────────────────────────────────────────────────────────────

export const DMX_UNIVERSE_SIZE = 512;
export const DMX_PAGE_SIZE = 128;
export const DMX_GRID_COLUMNS = 16;
export const DMX_PAGE_COUNT = DMX_UNIVERSE_SIZE / DMX_PAGE_SIZE;
export const DEFAULT_MONITOR_UNIVERSE = 1;

export interface ActiveChannel {
  /** Numéro de canal DMX (1-based). */
  channel: number;
  value: number;
  /** Largeur de la barre, 0 à 100. */
  percent: number;
}

export interface UniverseActivity {
  active: ActiveChannel[];
  activeCount: number;
}

export interface PageRange {
  /** Premier canal de la page (1-based, inclus). */
  first: number;
  /** Dernier canal de la page (inclus). */
  last: number;
}

/** Pourcentage de la barre pour une valeur DMX (0 à 255). */
export function valueToPercent(value: number): number {
  const clamped = Math.min(255, Math.max(0, value));
  return (clamped / 255) * 100;
}

/**
 * Parcourt les canaux 1..size d'un univers via `readChannel` et renvoie
 * uniquement les canaux non nuls, avec leur valeur et la largeur de barre.
 */
export function computeUniverseActivity(
  readChannel: (channel: number) => number,
  size: number = DMX_UNIVERSE_SIZE,
): UniverseActivity {
  const active: ActiveChannel[] = [];
  for (let channel = 1; channel <= size; channel += 1) {
    const value = readChannel(channel);
    if (value > 0) {
      active.push({ channel, value, percent: valueToPercent(value) });
    }
  }
  return { active, activeCount: active.length };
}

/**
 * Univers à proposer : ceux qui ont au moins un canal non nul, plus l'univers
 * par défaut. `entries` suit le format des clés du store : "univers:canal".
 */
export function findActiveUniverses(
  entries: Iterable<[string, number]>,
  fallback: number = DEFAULT_MONITOR_UNIVERSE,
): number[] {
  const universes = new Set<number>([fallback]);
  for (const [key, value] of entries) {
    if (!(value > 0)) continue;
    const universe = Number(key.split(":")[0]);
    if (Number.isFinite(universe)) universes.add(universe);
  }
  return [...universes].sort((a, b) => a - b);
}

/** Plage de canaux de la page `page` (0 à DMX_PAGE_COUNT - 1). */
export function getPageRange(page: number, pageSize: number = DMX_PAGE_SIZE): PageRange {
  const safePage = Math.max(0, Math.floor(page));
  const first = safePage * pageSize + 1;
  return { first, last: first + pageSize - 1 };
}
