// lyreWheel.ts — roue de couleur d'une lyre et niveaux de strobe communs.
// PUR : aucune API navigateur, testable sous node.
//
// Roue de la lyre 12 canaux (canal 8 « Color »), relevée sur la lyre réelle (valeurs DMX) :
//   0–9 Blanc · 10–19 Rouge · 20–29 Orange · 30–39 Jaune · 40–49 Vert
//   50–59 Bleu · 60–69 Violet · 70–79 Cyan
// Entre les couleurs pures, la roue fait des mélanges (80–159), relevés un par un :
//   80–89 Blanc/rouge · 90–99 Rouge/orange · 100–109 Orange/jaune · 110–119 Jaune/vert
//   120–129 Bleu/vert · 130–139 Magenta/bleu · 140–149 Cyan/magenta
// 150–255 : auto-défilement (non proposé).
// Les `rgb` ci-dessous ne servent qu'à l'affichage des pastilles et à trouver la couleur la plus proche.

export interface WheelSlot {
  id: string;
  label: string;
  /** Plage DMX de ce cran sur le canal de roue (bornes incluses). */
  range: [number, number];
  /** Couleur d'affichage de la pastille. */
  rgb: [number, number, number];
}

export interface WheelMix {
  label: string;
  range: [number, number];
}

export const WHEEL_SLOTS: readonly WheelSlot[] = [
  { id: "white", label: "Blanc", range: [0, 9], rgb: [255, 255, 255] },
  { id: "red", label: "Rouge", range: [10, 19], rgb: [255, 40, 40] },
  { id: "orange", label: "Orange", range: [20, 29], rgb: [255, 140, 0] },
  { id: "yellow", label: "Jaune", range: [30, 39], rgb: [255, 230, 40] },
  { id: "green", label: "Vert", range: [40, 49], rgb: [40, 200, 60] },
  { id: "blue", label: "Bleu", range: [50, 59], rgb: [40, 70, 255] },
  { id: "violet", label: "Violet", range: [60, 69], rgb: [150, 60, 220] },
  { id: "cyan", label: "Cyan", range: [70, 79], rgb: [40, 200, 220] },
];

/** Mélanges observés entre deux couleurs pures (ni pastille, ni couleur pure). */
export const WHEEL_MIXES: readonly WheelMix[] = [
  { label: "Blanc / rouge", range: [80, 89] },
  { label: "Rouge / orange", range: [90, 99] },
  { label: "Orange / jaune", range: [100, 109] },
  { label: "Jaune / vert", range: [110, 119] },
  { label: "Bleu / vert", range: [120, 129] },
  { label: "Magenta / bleu", range: [130, 139] },
  { label: "Cyan / magenta", range: [140, 149] },
];

function clampDmx(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** Valeur DMX à envoyer pour choisir un cran : le milieu de sa plage. */
export function wheelValueOfSlot(index: number): number {
  const slot = WHEEL_SLOTS[Math.max(0, Math.min(WHEEL_SLOTS.length - 1, Math.round(index)))];
  return Math.round((slot.range[0] + slot.range[1]) / 2);
}

/** Cran de couleur pure correspondant à une valeur DMX lue, ou -1 si la valeur est un mélange ou l'auto-défilement. */
export function wheelSlotOfValue(value: number): number {
  const v = clampDmx(value);
  return WHEEL_SLOTS.findIndex((slot) => v >= slot.range[0] && v <= slot.range[1]);
}

/** Nom affiché pour une valeur DMX lue : couleur pure, mélange, ou auto-défilement. */
export function wheelLabelOfValue(value: number): string {
  const v = clampDmx(value);
  const slot = WHEEL_SLOTS.find((s) => v >= s.range[0] && v <= s.range[1]);
  if (slot) return slot.label;
  const mix = WHEEL_MIXES.find((m) => v >= m.range[0] && v <= m.range[1]);
  if (mix) return mix.label;
  return "Auto-défilement";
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
