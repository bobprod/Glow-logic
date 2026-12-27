// ─────────────────────────────────────────────────────────────────────────
// padSlots.ts — emplacements des pads (4 pages × 16) et noms uniques des looks.
// Une seule source pour LooksBoard, la grille APC et l'enregistrement de scène.
// ─────────────────────────────────────────────────────────────────────────

export const SLOTS_PER_PAGE = 16;
export const PAGE_COUNT = 4;

export interface SlotPad {
  page: number;
  slot: number;
  name?: string;
}

/** Première case libre, page par page. Si tout est plein, renvoie la toute première case. */
export function firstFreeSlot(pads: SlotPad[]): { page: number; slot: number } {
  const used = new Set(pads.map((pad) => `${pad.page}:${pad.slot}`));
  for (let page = 0; page < PAGE_COUNT; page += 1) {
    for (let slot = 0; slot < SLOTS_PER_PAGE; slot += 1) {
      if (!used.has(`${page}:${slot}`)) return { page, slot };
    }
  }
  return { page: 0, slot: 0 };
}

/**
 * Nombre de rangées à afficher : jusqu'au dernier pad occupé, et toujours jusqu'à la prochaine case libre.
 * Les rangées vides suivantes sont inutiles à l'écran ; l'ordre des pads (et celui de la manette) ne change pas.
 */
export function visibleRowCount(pads: SlotPad[], columns: number, slots = PAGE_COUNT * SLOTS_PER_PAGE): number {
  const used = new Set(pads.map((pad) => pad.page * SLOTS_PER_PAGE + pad.slot));
  let nextFree = 0;
  while (used.has(nextFree)) nextFree += 1;
  const last = Math.min(slots - 1, Math.max(nextFree, ...used));
  return Math.floor(last / columns) + 1;
}

/** « Look 3 » si libre ; sinon le premier « Look N » qui n'existe pas encore (sans tenir compte de la casse). */
export function uniqueName(base: string, pads: Array<{ name?: string }>): string {
  const taken = new Set(pads.map((pad) => (pad.name ?? "").trim().toLowerCase()));
  const wanted = base.trim() || "Look";
  if (!taken.has(wanted.toLowerCase())) return wanted;
  // « Look 4 » -> on cherche « Look 5 », « Look 6 »… ; « Chaud » -> « Chaud 2 », « Chaud 3 »…
  const match = wanted.match(/^(.*?)(?:\s+(\d+))?$/);
  const stem = (match?.[1] || wanted).trim();
  let n = match?.[2] ? Number(match[2]) + 1 : 2;
  while (taken.has(`${stem} ${n}`.toLowerCase())) n += 1;
  return `${stem} ${n}`;
}
