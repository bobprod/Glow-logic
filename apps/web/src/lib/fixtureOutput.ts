// ─────────────────────────────────────────────────────────────────────────
// fixtureOutput — calcul PUR de ce qu'un projecteur « montre » à partir de ses
// valeurs DMX. Source unique pour le plan de feu 2D, la vue 3D et la timeline :
// tous affichent la même chose parce qu'ils appellent cette fonction.
// ─────────────────────────────────────────────────────────────────────────

export interface FixtureValues {
  dimmer?: number;
  red?: number;
  green?: number;
  blue?: number;
  white?: number;
  amber?: number;
  pan?: number;
  tilt?: number;
  strobe?: number;
  zoom?: number;
  color_wheel?: number;
  gobo?: number;
  prism?: number;
}

export interface FixtureOutput {
  /** Niveau lumineux 0..1 (dimmer × couleur la plus forte). */
  level: number;
  /** Couleur affichée, composantes 0..1 (avant dimmer). */
  r: number;
  g: number;
  b: number;
  /** Intensité de lumière 3D (échelle historique). */
  intensity: number;
  /** Vrai si le projecteur émet de la lumière visible. */
  lit: boolean;
  /** Vrai si le canal strobe est dans la zone « stroboscope » (> ~10). */
  strobing: boolean;
  /** Couleur CSS rgb() avec le dimmer appliqué, prête pour le plan 2D. */
  css: string;
}

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);

// Couleurs pures de la roue (relevées sur la lyre) et mélanges entre deux couleurs voisines.
const WHEEL_PURE: Record<"white" | "red" | "orange" | "yellow" | "green" | "blue" | "violet" | "cyan" | "magenta", [number, number, number]> = {
  white: [1, 1, 1],
  red: [1, 0, 0],
  orange: [1, 0.5, 0],
  yellow: [1, 1, 0],
  green: [0, 1, 0],
  blue: [0, 0, 1],
  violet: [0.6, 0.2, 1],
  cyan: [0, 1, 1],
  magenta: [1, 0, 1],
};

const mixRgb = (a: readonly number[], b: readonly number[]): [number, number, number] => [
  (a[0] + b[0]) / 2,
  (a[1] + b[1]) / 2,
  (a[2] + b[2]) / 2,
];

/** Bandes de la roue : chaque valeur DMX de début de bande, puis sa couleur affichée. */
const WHEEL_BANDS: ReadonlyArray<readonly [number, [number, number, number]]> = [
  [0, WHEEL_PURE.white],
  [10, WHEEL_PURE.red],
  [20, WHEEL_PURE.orange],
  [30, WHEEL_PURE.yellow],
  [40, WHEEL_PURE.green],
  [50, WHEEL_PURE.blue],
  [60, WHEEL_PURE.violet],
  [70, WHEEL_PURE.cyan],
  [80, mixRgb(WHEEL_PURE.white, WHEEL_PURE.red)],
  [90, mixRgb(WHEEL_PURE.red, WHEEL_PURE.orange)],
  [100, mixRgb(WHEEL_PURE.orange, WHEEL_PURE.yellow)],
  [110, mixRgb(WHEEL_PURE.yellow, WHEEL_PURE.green)],
  [120, mixRgb(WHEEL_PURE.blue, WHEEL_PURE.green)],
  [130, mixRgb(WHEEL_PURE.magenta, WHEEL_PURE.blue)],
  [140, mixRgb(WHEEL_PURE.cyan, WHEEL_PURE.magenta)],
];

/** Roue de couleurs de la lyre 12 canaux → RGB 0..1 (d'après les valeurs relevées). 150+ : auto-défilement. */
export function colorWheelRgb(cw: number): [number, number, number] {
  if (cw >= 150) {
    const phase = ((cw - 150) / 105) % 1;
    const f = (shift: number) => Math.round((Math.sin(phase * Math.PI * 2 + shift) * 0.5 + 0.5) * 10) / 10;
    return [f(0), f(2.094), f(4.189)];
  }
  let color: [number, number, number] = [1, 1, 1];
  for (const [start, rgb] of WHEEL_BANDS) {
    if (cw >= start) color = rgb;
  }
  return color;
}

/** Calcule la sortie visible d'un projecteur. Un canal absent = valeur par défaut « ouvert ». */
export function fixtureOutput(v: FixtureValues): FixtureOutput {
  let r = (v.red ?? 255) / 255;
  let g = (v.green ?? 255) / 255;
  let b = (v.blue ?? 255) / 255;
  const w = (v.white ?? 0) / 255;
  const a = (v.amber ?? 0) / 255;
  const dim = (v.dimmer ?? 255) / 255;

  if (v.color_wheel !== undefined) [r, g, b] = colorWheelRgb(v.color_wheel);

  // Ambre ≈ orange (255,160,0), blanc ajoute sur les trois composantes.
  const outR = clamp01(r + w + a);
  const outG = clamp01(g + w + a * 0.63);
  const outB = clamp01(b + w);

  const level = clamp01(dim * Math.max(r, g, b, w, a));
  const intensity = (dim * (r + g + b + w + a)) / 4 * 50;
  const to255 = (n: number) => Math.round(clamp01(n * dim) * 255);

  return {
    level,
    r: outR,
    g: outG,
    b: outB,
    intensity,
    lit: level > 0.01,
    strobing: (v.strobe ?? 0) > 10,
    css: `rgb(${to255(outR)}, ${to255(outG)}, ${to255(outB)})`,
  };
}

/** Type de canal (profil) → clé de FixtureValues. */
export function valueKeyForChannelType(type: string): keyof FixtureValues | null {
  switch (type) {
    case "dimmer":
    case "intensity": return "dimmer";
    case "red": case "green": case "blue": case "white": case "amber":
    case "pan": case "tilt": case "strobe": case "zoom": case "gobo": case "prism":
      return type;
    case "color_wheel":
    case "color": return "color_wheel";
    default: return null;
  }
}

/** Rassemble les valeurs d'un projecteur via un lecteur de canal (injecté : store, test…). */
export function collectFixtureValues(
  universe: number,
  startAddress: number,
  channels: ReadonlyArray<{ channel: number; type: string }>,
  read: (universe: number, channel: number) => number,
): FixtureValues {
  const out: FixtureValues = {};
  for (const ch of channels) {
    const key = valueKeyForChannelType(ch.type);
    if (key) out[key] = read(universe, startAddress + ch.channel - 1);
  }
  return out;
}
