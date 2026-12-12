// fixtureEncodings.ts — encodages DMX PAR MODÈLE (et non par marque ni par nombre de canaux).
// PUR : aucune API navigateur, testable sous node.
//
// Principe : une valeur DMX n'a de sens que si on connaît sa table. Chaque modèle décrit ses
// bandes (effets, vitesse, strobe, son) dans un encodage. Une valeur hors table reste « inconnue »
// (jamais une valeur par défaut inventée). Les noms de fonctions suivent GDTF 1.2.
//
// Sources des valeurs : voir docs/fiches/cob-13ch-mode-emploi.md et reports/COB blinder DMX channel modes.md.

// Une bande d'effet : la plage de valeurs DMX [from, to] correspond à l'effet numéro `index` (1-based).
export interface EffectBand {
  from: number;
  to: number;
  index: number;
}

// Table d'un canal d'effet : bandes ordonnées, valeur « aucun effet » et début du mode son.
export interface EffectEncoding {
  bands: EffectBand[];
  // Valeurs de 0 à noneMax incluses : aucun effet.
  noneMax: number;
  // Valeur à partir de laquelle le canal passe en mode son (undefined = pas de mode son).
  soundFrom?: number;
}

// Vitesse d'un effet : sens et plage d'arrêt éventuelle.
export interface SpeedEncoding {
  // true = avant de 0 à 127, arrière de 128 à 255 (notice COB Yiflamefly).
  // false = avant de 128 à 255, arrière de 0 à 127.
  forwardLow: boolean;
  // Plage d'arrêt (ex. 126–130 = stop chez certains fabricants). Absente = pas de plage d'arrêt.
  stop?: [number, number];
}

// Strobe : valeurs <= offMax = éteint. Hz : plage annoncée, sinon null (inconnue).
export interface StrobeEncoding {
  offMax: number;
  hzRange: [number, number] | null;
}

// Encodage complet d'un modèle pour les canaux que le shell pilote.
export interface ModelEncoding {
  id: string;
  label: string;
  effect?: EffectEncoding;
  rgbEffect?: EffectEncoding;
  speed?: SpeedEncoding;
  strobe?: StrobeEncoding;
}

// Construit des bandes continues à partir d'une liste de débuts (style notice : un effet par début).
// `lastEnd` est la dernière valeur décrite. `firstIndex` : numéro du premier effet.
export function bandsFromStarts(starts: readonly number[], lastEnd: number, firstIndex = 1): EffectBand[] {
  return starts.map((from, i) => ({
    from,
    to: i + 1 < starts.length ? starts[i + 1] - 1 : lastEnd,
    index: firstIndex + i,
  }));
}

export type EffectReading =
  | { kind: "none"; value: number }
  | { kind: "effect"; index: number; count: number; value: number }
  | { kind: "undefined"; value: number } // dans la plage du canal, mais pas décrite par la notice
  | { kind: "sound"; value: number };

// Lit une valeur de canal d'effet selon l'encodage du modèle.
export function readEffect(value: number, enc: EffectEncoding): EffectReading {
  const v = Math.max(0, Math.min(255, Math.round(value)));
  if (v <= enc.noneMax) return { kind: "none", value: v };
  if (enc.soundFrom !== undefined && v >= enc.soundFrom) return { kind: "sound", value: v };
  const band = enc.bands.find((b) => v >= b.from && v <= b.to);
  if (!band) return { kind: "undefined", value: v };
  return { kind: "effect", index: band.index, count: enc.bands.length, value: v };
}

// Valeur à envoyer pour un effet donné (début de bande), 0 pour « aucun ».
export function effectValue(index: number, enc: EffectEncoding): number {
  const band = enc.bands.find((b) => b.index === index);
  return band ? band.from : 0;
}

// Snap d'une valeur libre vers la valeur valide la plus proche par le bas.
export function snapEffect(value: number, enc: EffectEncoding): number {
  const v = Math.round(value);
  if (v <= enc.noneMax) return 0;
  if (enc.soundFrom !== undefined && v >= enc.soundFrom) return enc.soundFrom;
  let start = 0;
  for (const band of enc.bands) if (band.from <= v) start = band.from;
  return start;
}

export interface SpeedReading {
  forward: boolean;
  speed: number; // 0..127, plus grand = plus rapide dans le sens donné
  stopped: boolean;
}

export function readSpeed(value: number, enc: SpeedEncoding): SpeedReading {
  const v = Math.max(0, Math.min(255, Math.round(value)));
  if (enc.stop && v >= enc.stop[0] && v <= enc.stop[1]) return { forward: true, speed: 0, stopped: true };
  const low = v <= 127;
  const forward = enc.forwardLow ? low : !low;
  const speed = low ? v : v - 128;
  return { forward, speed, stopped: false };
}

export function encodeSpeed(forward: boolean, speed: number, enc: SpeedEncoding): number {
  const s = Math.max(0, Math.min(127, Math.round(speed)));
  const lowHalf = enc.forwardLow ? forward : !forward;
  return lowHalf ? s : 128 + s;
}

export interface StrobeReading {
  off: boolean;
  // Fréquence estimée. Interpolation linéaire entre le premier niveau actif et 255 : HYPOTHÈSE,
  // la notice ne donne pas la courbe. Null si la plage Hz n'est pas annoncée.
  hz: number | null;
}

export function readStrobe(value: number, enc: StrobeEncoding): StrobeReading {
  const v = Math.max(0, Math.min(255, Math.round(value)));
  if (v <= enc.offMax) return { off: true, hz: null };
  if (!enc.hzRange) return { off: false, hz: null };
  const [min, max] = enc.hzRange;
  const ratio = (v - enc.offMax - 1) / Math.max(1, 255 - enc.offMax - 1);
  return { off: false, hz: Math.round((min + ratio * (max - min)) * 10) / 10 };
}

export function snapStrobe(value: number, enc: StrobeEncoding): number {
  const v = Math.round(value);
  return v <= enc.offMax ? 0 : Math.min(255, v);
}

// ── Modèles connus ─────────────────────────────────────────────────────────

// COB LED 13CH « Yiflamefly 260W » (notice « mode emploi », annexe 1).
// Effets COB : pas de 9 (table de la notice), 24 effets, boucle 25 jusqu'à 220.
// Effets RGB : pas de 7, 29 effets jusqu'à 207.
// Son : 245 (tableau des canaux) ou 221 (annexe) — À VÉRIFIER (O1).
// Strobe : « démarre au-dessus de 5 » ; Hz 1–20 selon l'annonce du produit (non vérifié sur notice).
const YIFLAMEFLY_COB_STARTS = [5, 14, 23, 32, 41, 50, 59, 68, 77, 86, 95, 104, 113, 122, 131, 140, 149, 158, 167, 176, 185, 194, 203, 212];
const YIFLAMEFLY_RGB_STARTS = [5, 12, 19, 26, 33, 40, 47, 54, 61, 68, 75, 82, 89, 96, 103, 110, 117, 124, 131, 138, 145, 152, 159, 166, 173, 180, 187, 194, 201];

export const YIFLAMEFLY_13CH: ModelEncoding = {
  id: "yiflamefly-cob-13ch",
  label: "COB 2×100 W + RGB, 13CH (Yiflamefly)",
  effect: { bands: bandsFromStarts(YIFLAMEFLY_COB_STARTS, 220), noneMax: 4, soundFrom: 245 },
  rgbEffect: { bands: bandsFromStarts(YIFLAMEFLY_RGB_STARTS, 207), noneMax: 4 },
  speed: { forwardLow: true },
  strobe: { offMax: 4, hzRange: [1, 20] },
};

// Modèle inconnu : aucun encodage. L'interface doit afficher la valeur brute.
export const UNKNOWN_MODEL: ModelEncoding = { id: "unknown", label: "Modèle non décrit" };

export const MODEL_ENCODINGS: Record<string, ModelEncoding> = {
  [YIFLAMEFLY_13CH.id]: YIFLAMEFLY_13CH,
};

export function encodingOf(modelId: string | null | undefined): ModelEncoding {
  return (modelId && MODEL_ENCODINGS[modelId]) || UNKNOWN_MODEL;
}
