// lyreWheel.ts — roue de couleur d'une lyre et niveaux de strobe communs.
// PUR : aucune API navigateur, testable sous node.
//
// Une lyre n'a pas de mélange RVB : sa couleur est une roue à crans. Les 8 crans ci-dessous sont
// PROVISOIRES : ils découpent la plage 0..255 en 8 zones égales, en attendant le calibrage de la
// roue de chaque modèle sur le matériel réel (noms et valeurs à confirmer).

export interface WheelSlot {
  id: string;
  label: string;
  /** Couleur de référence, pour l'affichage et pour trouver le cran le plus proche d'une teinte. */
  rgb: [number, number, number];
}

export const WHEEL_SLOTS: readonly WheelSlot[] = [
  { id: "white", label: "Blanc", rgb: [255, 255, 255] },
  { id: "red", label: "Rouge", rgb: [255, 40, 40] },
  { id: "orange", label: "Orange", rgb: [255, 140, 0] },
  { id: "yellow", label: "Jaune", rgb: [255, 230, 40] },
  { id: "green", label: "Vert", rgb: [40, 200, 60] },
  { id: "cyan", label: "Cyan", rgb: [40, 200, 220] },
  { id: "blue", label: "Bleu", rgb: [40, 70, 255] },
  { id: "violet", label: "Violet", rgb: [150, 60, 220] },
];

const ZONE = 32; // 256 / 8

function clampDmx(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** Valeur DMX à envoyer pour choisir un cran : le milieu de sa zone. */
export function wheelValueOfSlot(index: number): number {
  const slot = Math.max(0, Math.min(WHEEL_SLOTS.length - 1, Math.round(index)));
  return slot * ZONE + ZONE / 2;
}

/** Cran correspondant à une valeur DMX lue. */
export function wheelSlotOfValue(value: number): number {
  return Math.min(WHEEL_SLOTS.length - 1, Math.floor(clampDmx(value) / ZONE));
}

/** Cran de la roue le plus proche d'une couleur RVB (pour piloter une lyre avec une couleur commune). */
export function nearestWheelSlot(red: number, green: number, blue: number): number {
  const r = clampDmx(red);
  const g = clampDmx(green);
  const b = clampDmx(blue);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  // Quasi gris ou blanc : le cran Blanc, quelle que soit la teinte résiduelle.
  if (max - min < 40) return 0;
  let best = 1;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let index = 1; index < WHEEL_SLOTS.length; index += 1) {
    const [sr, sg, sb] = WHEEL_SLOTS[index].rgb;
    const distance = (r - sr) ** 2 + (g - sg) ** 2 + (b - sb) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return best;
}

// ── Strobe commun (sélection mixte) ─────────────────────────────────────────

export type StrobeLevel = "off" | "slow" | "medium" | "fast";

export const STROBE_LEVELS: ReadonlyArray<{ id: StrobeLevel; label: string }> = [
  { id: "off", label: "Off" },
  { id: "slow", label: "Lent" },
  { id: "medium", label: "Moyen" },
  { id: "fast", label: "Rapide" },
];

// Valeurs génériques (0 = arrêté, puis de plus en plus rapide). À valider sur le matériel de chaque famille.
const STROBE_VALUE: Record<StrobeLevel, number> = { off: 0, slow: 60, medium: 140, fast: 230 };

export function strobeValueOfLevel(level: StrobeLevel): number {
  return STROBE_VALUE[level];
}

/** Niveau le plus proche d'une valeur de strobe lue (pour allumer le bon bouton). */
export function strobeLevelOfValue(value: number): StrobeLevel {
  const v = clampDmx(value);
  if (v < 5) return "off";
  let best: StrobeLevel = "slow";
  let bestDistance = Number.POSITIVE_INFINITY;
  (["slow", "medium", "fast"] as const).forEach((level) => {
    const distance = Math.abs(STROBE_VALUE[level] - v);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = level;
    }
  });
  return best;
}
