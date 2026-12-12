// COB LED 13CH (2 COB blanc chaud/froid + 48 RGB) — description pure, sans navigateur.
// Source : notice « mode emploi » (Yiflamefly 260W, 13CH), tableau « Channel description »
// et annexe « Built-in effect ». Voir docs/fiches/cob-13ch-mode-emploi.md.
//
//  CH1  gradateur général          000–255
//  CH2  strobe général             005–255 (000–004 = pas de strobe)
//  CH3  COB 1 blanc chaud          000–255
//  CH4  COB 1 blanc                000–255
//  CH5  COB 2 blanc chaud          000–255
//  CH6  COB 2 blanc                000–255
//  CH7  RGB rouge                  000–255
//  CH8  RGB vert                   000–255
//  CH9  RGB bleu                   000–255
//  CH10 effet COB                  005–220 = 24 effets (pas de 9), 221–244 non décrit, 245–255 = mode son (⚠️ voir ci-dessous)
//  CH11 vitesse effet COB          000–127 = avant, 128–255 = arrière (+ sensibilité son en mode son)
//  CH12 effet RGB                  005–207 = 29 effets (pas de 7), 208–255 non décrit, 000–004 = aucun
//  CH13 vitesse effet RGB          000–127 = avant, 128–255 = arrière
//
// ⚠️ Notice contradictoire : le début du mode son est 245 (tableau des canaux) ou 221 (annexe).
// On garde 245 en attendant un test sur l'appareil.

export const COB_STROBE_MIN = 5;
export const COB_SOUND_FROM = 245;

// Début de chaque effet, tel que listé dans la notice (la notice ne donne aucune plage pour
// l'effet COB 11 : la numérotation saute, la liste reste sans trou).
export const COB_EFFECT_STARTS: readonly number[] = [
  5, 14, 23, 32, 41, 50, 59, 68, 77, 86, 95, 104,
  113, 122, 131, 140, 149, 158, 167, 176, 185, 194, 203, 212,
];
const COB_EFFECT_LAST_END = 220; // dernier effet (boucle 25) : 212–220

// Début de chaque effet RGB (CH12). Pas de 7, 29 effets listés (le 15 n'a pas de plage dans la notice).
export const RGB_EFFECT_STARTS: readonly number[] = [
  5, 12, 19, 26, 33, 40, 47, 54, 61, 68, 75, 82, 89, 96, 103, 110,
  117, 124, 131, 138, 145, 152, 159, 166, 173, 180, 187, 194, 201,
];
const RGB_EFFECT_LAST_END = 207; // dernier effet (boucle 30) : 201–207

export const COB_EFFECT_COUNT = COB_EFFECT_STARTS.length; // 24
export const RGB_EFFECT_COUNT = RGB_EFFECT_STARTS.length; // 29

export type CobEffectInfo =
  | { kind: "none"; label: string; value: number }
  | { kind: "effect"; label: string; index: number; value: number }
  | { kind: "undefined"; label: string; value: number }
  | { kind: "sound"; label: string; value: number };

// Index 1-based d'un effet (0 si la valeur est sous le premier effet ou hors plage décrite).
function effectIndexOf(starts: readonly number[], lastEnd: number, value: number): number {
  if (value < starts[0] || value > lastEnd) return 0;
  let index = 0;
  for (let i = 0; i < starts.length; i++) if (starts[i] <= value) index = i + 1;
  return index;
}

// Valeur de départ d'un effet COB (1-based).
export function cobEffectStart(index: number): number {
  return COB_EFFECT_STARTS[index - 1];
}

// Valeur de départ d'un effet RGB (1-based).
export function rgbEffectStart(index: number): number {
  return RGB_EFFECT_STARTS[index - 1];
}

// Décrit la valeur brute du canal effet COB (CH10).
export function describeCobEffect(value: number): CobEffectInfo {
  const v = Math.max(0, Math.min(255, Math.round(value)));
  if (v < COB_EFFECT_STARTS[0]) return { kind: "none", label: "Aucun effet", value: v };
  if (v >= COB_SOUND_FROM) return { kind: "sound", label: "Mode son", value: v };
  const index = effectIndexOf(COB_EFFECT_STARTS, COB_EFFECT_LAST_END, v);
  if (index === 0) return { kind: "undefined", label: "Non décrit (notice)", value: v };
  return { kind: "effect", label: `Effet ${index} / ${COB_EFFECT_COUNT}`, index, value: v };
}

// Décrit la valeur brute du canal effet RGB (CH12).
export function describeRgbEffect(value: number): CobEffectInfo {
  const v = Math.max(0, Math.min(255, Math.round(value)));
  if (v < RGB_EFFECT_STARTS[0]) return { kind: "none", label: "Aucun effet", value: v };
  const index = effectIndexOf(RGB_EFFECT_STARTS, RGB_EFFECT_LAST_END, v);
  if (index === 0) return { kind: "undefined", label: "Non décrit (notice)", value: v };
  return { kind: "effect", label: `Effet ${index} / ${RGB_EFFECT_COUNT}`, index, value: v };
}

// Snap d'un réglage libre vers une valeur valide du canal effet COB.
export function snapCobEffect(value: number): number {
  const v = Math.round(value);
  if (v < COB_EFFECT_STARTS[0]) return 0;
  if (v >= COB_SOUND_FROM) return COB_SOUND_FROM;
  const index = Math.max(1, effectIndexOf(COB_EFFECT_STARTS, Number.POSITIVE_INFINITY, v));
  return cobEffectStart(index);
}

// Snap d'un réglage libre vers une valeur valide du canal effet RGB.
export function snapRgbEffect(value: number): number {
  const v = Math.round(value);
  if (v < RGB_EFFECT_STARTS[0]) return 0;
  const index = Math.max(1, effectIndexOf(RGB_EFFECT_STARTS, Number.POSITIVE_INFINITY, v));
  return rgbEffectStart(index);
}

// Stroboscope : 0 = arrêté, sinon 5..255 (1..4 sont ignorées par la notice).
export function snapCobStrobe(value: number): number {
  const v = Math.round(value);
  if (v < COB_STROBE_MIN) return 0;
  return Math.min(255, v);
}

// Vitesse d'un effet (CH11 / CH13) : avant = 0..127, arrière = 128..255 (notice).
// Dans chaque sens, plus la valeur est grande, plus c'est rapide.
export function describeCobSpeed(value: number): { forward: boolean; speed: number } {
  const v = Math.max(0, Math.min(255, Math.round(value)));
  return v <= 127 ? { forward: true, speed: v } : { forward: false, speed: v - 128 };
}

export function encodeCobSpeed(forward: boolean, speed: number): number {
  const s = Math.max(0, Math.min(127, Math.round(speed)));
  return forward ? s : 128 + s;
}

// Blanc chaud ou froid, d'après le nom du canal de la fiche (« COB 1 blanc chaud », « COB 2 blanc »…).
export function isWarmWhiteName(name: string): boolean {
  return /chaud|warm/i.test(name);
}
