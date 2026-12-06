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

/** Roue de couleurs standard 12 canaux → RGB 0..1. */
export function colorWheelRgb(cw: number): [number, number, number] {
  if (cw >= 140) {
    const phase = ((cw - 140) / 115) % 1;
    const f = (shift: number) => Math.round((Math.sin(phase * Math.PI * 2 + shift) * 0.5 + 0.5) * 10) / 10;
    return [f(0), f(2.094), f(4.189)];
  }
  if (cw >= 130) return [0.9, 0.8, 0.6];
  if (cw >= 120) return [0, 0, 1];
  if (cw >= 110) return [0.4, 0.8, 1];
  if (cw >= 100) return [0.9, 0, 0.9];
  if (cw >= 90) return [1, 0.7, 0];
  if (cw >= 80) return [1, 0.4, 0.7];
  if (cw >= 70) return [1, 0.9, 0];
  if (cw >= 60) return [0.6, 0.6, 1];
  if (cw >= 50) return [0.5, 1, 0.5];
  if (cw >= 40) return [0, 1, 0];
  if (cw >= 30) return [0, 0.9, 0.9];
  if (cw >= 20) return [1, 0.5, 0];
  if (cw >= 10) return [1, 0, 0];
  return [1, 1, 1];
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
