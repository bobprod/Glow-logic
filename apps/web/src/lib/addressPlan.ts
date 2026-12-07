// Calcul des adresses pour l'ajout de projecteurs : pur, sans accès au store, testable.

export type BusyFixture = { universe: number; startAddress: number; totalChannels: number; name?: string };

export type AddressPlan = {
  universe: number;
  first: number;
  last: number;
  /** Adresse de départ de chaque projecteur, dans l'ordre. */
  starts: number[];
  /** Noms proposés : « Face 1 », « Face 2 »… (numérotation à la suite de l'existant). */
  names: string[];
};

/** Premier bloc contiguë libre de `size` canaux dans un univers, ou null s'il n'y en a pas. */
export function findFreeBlock(busy: BusyFixture[], universe: number, size: number): number | null {
  if (size < 1 || size > 512) return null;
  const used = new Array<boolean>(513).fill(false);
  for (const f of busy) {
    if (f.universe !== universe) continue;
    for (let i = 0; i < f.totalChannels; i++) {
      const ch = f.startAddress + i;
      if (ch >= 1 && ch <= 512) used[ch] = true;
    }
  }
  let run = 0;
  for (let ch = 1; ch <= 512; ch++) {
    run = used[ch] ? 0 : run + 1;
    if (run === size) return ch - size + 1;
  }
  return null;
}

/** Prochain numéro libre pour un nom du type « Face N ». */
export function nextNameIndex(busy: BusyFixture[], prefix: string): number {
  let max = 0;
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} (\\d+)$`, 'i');
  for (const f of busy) {
    const m = f.name ? re.exec(f.name.trim()) : null;
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

/**
 * Place `count` projecteurs de `channelsEach` canaux, côte à côte, sans conflit.
 * Essaie l'univers 1, puis 2, 3, 4. Renvoie null si rien ne tient.
 */
export function planAddresses(
  busy: BusyFixture[],
  prefix: string,
  channelsEach: number,
  count: number,
  maxUniverse = 4,
): AddressPlan | null {
  if (count < 1 || channelsEach < 1) return null;
  const size = channelsEach * count;
  for (let universe = 1; universe <= maxUniverse; universe++) {
    const first = findFreeBlock(busy, universe, size);
    if (first === null) continue;
    const startIndex = nextNameIndex(busy, prefix);
    return {
      universe,
      first,
      last: first + size - 1,
      starts: Array.from({ length: count }, (_, i) => first + i * channelsEach),
      names: Array.from({ length: count }, (_, i) => `${prefix} ${startIndex + i}`),
    };
  }
  return null;
}
