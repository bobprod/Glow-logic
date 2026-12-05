/**
 * effectLayers — couches d'effets empilables (plusieurs effets actifs sur les mêmes projecteurs).
 *
 * Une couche = un objet de configuration typé (cible, canal, forme, vitesse, amplitude, bornes,
 * délai, phase, groupement, sens, position, couleur, pad). Le calcul de chaque valeur réutilise
 * `oscillatorValue` (moteur LFO existant) : on ne recrée pas la forme d'onde ici.
 *
 * Fonctions pures, sans état ni effet de bord (testées dans tests/effectLayers.test.ts).
 *
 * Règle de combinaison (documentée ici, appliquée dans `composeEffectLayers`) :
 *   - ordre : les couches sont évaluées dans l'ordre du tableau ; la dernière gagne ;
 *   - blend 'replace' (défaut) : la valeur de la couche écrase la valeur précédente sur la même
 *     cible/canal. Adapté aux positions (pan/tilt) et à l'intensité d'un effet « principal » ;
 *   - blend 'add' : la valeur précédente reçoit l'écart de la couche par rapport à son centre
 *     (valeur - centre), borné 0..255. Adapté à empiler des ondulations d'intensité sans
 *     qu'elles se remplacent. Sans valeur précédente, 'add' se comporte comme 'replace'.
 *
 * Plafond par groupe : `applyMaxIntensity` borne l'intensité (canal 'intensity' uniquement, jamais
 * pan/tilt) à `groupMaxIntensity[groupId]` % ; `effectiveGroupLevel` fait de même pour le niveau
 * de groupe envoyé au serveur (IA et curseur de groupe).
 */

import { DEFAULT_OSC_CONFIG, oscillatorValue, type OscWaveform, type OscillatorConfig } from "./oscillatorEngine";

export type EffectLayerChannel = "intensity" | "pan" | "tilt";
export type EffectLayerBlend = "replace" | "add";

/** Nombre de pads d'effet (E1 à E8). */
export const EFFECT_PAD_COUNT = 8;

export interface EffectLayerTarget {
  universe: number;
  /** Canal DMX absolu (1..512) du canal contrôlé. */
  channel: number;
}

export interface EffectLayer {
  id: string;
  /** Nom affiché (libre). */
  name: string;
  enabled: boolean;
  /** Pad d'affectation 1..8 (E1..E8), null = pas de pad. */
  padSlot: number | null;
  /** Cible : canaux à piloter. L'ordre du tableau = ordre de la vague (chase). */
  targets: EffectLayerTarget[];
  /** Canal contrôlé : intensité, pan ou tilt. */
  channel: EffectLayerChannel;
  /** Groupe de plafond (id de DmxGroup) ou null = pas de plafond. */
  groupId: string | null;
  /** Forme d'onde. */
  waveform: OscWaveform;
  /** Vitesse : nombre de mesures pour un cycle complet. */
  speedBars: number;
  /** Amplitude 0..1. */
  amount: number;
  /** Position : valeur centrale 0..255 autour de laquelle l'onde oscille. */
  center: number;
  /** Bornes de la valeur finale 0..255. */
  min: number;
  max: number;
  /** Délai en mesures (>= 0) : décale la couche dans le temps. */
  delayBars: number;
  /** Phase 0..1 (décalage absolu du cycle). */
  phase: number;
  /** Déphasage réparti 0..1 sur la cible (effet chase). */
  chase: number;
  /** Groupement des membres pour le chase : paquets de `chaseGroup` qui partagent la phase (>=1). */
  chaseGroup: number;
  /** Sens : 1 = ordre de la cible, -1 = ordre inverse. */
  direction: 1 | -1;
  /** Morph de forme 0..1. */
  shape: number;
  /** Couleur (hex). Informative pour cette étape : non envoyée en DMX. */
  color: string;
  blend: EffectLayerBlend;
}

export const DEFAULT_EFFECT_LAYER: Omit<EffectLayer, "id"> = {
  name: "Couche",
  enabled: true,
  padSlot: null,
  targets: [],
  channel: "intensity",
  groupId: null,
  waveform: DEFAULT_OSC_CONFIG.waveform,
  speedBars: 1,
  amount: 0.5,
  center: 128,
  min: 0,
  max: 255,
  delayBars: 0,
  phase: 0,
  chase: 0,
  chaseGroup: 1,
  direction: 1,
  shape: 0,
  color: "#ffffff",
  blend: "replace",
};

export interface EffectLayerWrite {
  universe: number;
  channel: number;
  value: number;
  /** Dernière couche ayant écrit sur ce canal. */
  layerId: string;
}

export interface EffectLayerContext {
  bpm: number;
  timeMs: number;
  /** Multiplicateur global de vitesse (défaut 1). */
  speedMultiplier?: number;
  /** Plafonds par groupe, en % (absent = 100). */
  groupMaxIntensity?: Record<string, number>;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Plafond saisi en % : entier-like 0..100, non fini = 100 (pas de plafond). */
export function normalizeMaxIntensity(percent: unknown): number {
  if (typeof percent !== "number" || !Number.isFinite(percent)) return 100;
  return clamp(Math.round(percent), 0, 100);
}

/**
 * Borne une valeur DMX 0..255 à `maxPercent` % de sa pleine échelle.
 * 100 % = inchangé ; 0 % = 0 ; 50 % de 255 = 128.
 */
export function applyMaxIntensity(value: number, maxPercent: number | undefined): number {
  const v = clamp(Number.isFinite(value) ? value : 0, 0, 255);
  const pct = normalizeMaxIntensity(maxPercent);
  if (pct >= 100) return Math.round(v);
  return Math.round(Math.min(v, (255 * pct) / 100));
}

/** Niveau de groupe (0..100 %) plafonné à `maxPercent`. Sert à la sortie vers le serveur. */
export function effectiveGroupLevel(level: number, maxPercent: number | undefined): number {
  const lvl = clamp(Number.isFinite(level) ? level : 0, 0, 100);
  return Math.min(lvl, normalizeMaxIntensity(maxPercent));
}

/** Configuration du moteur LFO correspondant à une couche. */
export function layerToOscillatorConfig(layer: EffectLayer): OscillatorConfig {
  return {
    waveform: layer.waveform,
    amount: layer.amount,
    speedBars: layer.speedBars,
    chase: layer.chase,
    shape: layer.shape,
    center: layer.center,
    phase: layer.phase,
    group: layer.chaseGroup,
    min: layer.min,
    max: layer.max,
  };
}

/**
 * Valeur DMX 0..255 d'une couche pour le membre `index` (sur `count`) à l'instant `timeMs`.
 * Le délai décale le temps d'autant de mesures ; le sens inverse l'ordre des membres.
 */
export function effectLayerValue(
  layer: EffectLayer,
  index: number,
  count: number,
  ctx: EffectLayerContext,
): number {
  const bpm = ctx.bpm > 0 ? ctx.bpm : 120;
  const barMs = (60000 / bpm) * 4;
  const delay = Number.isFinite(layer.delayBars) && layer.delayBars > 0 ? layer.delayBars : 0;
  const shiftedMs = ctx.timeMs - delay * barMs;
  const safeCount = count > 0 ? count : 1;
  const effectiveIndex = layer.direction === -1 ? safeCount - 1 - index : index;
  return oscillatorValue(layerToOscillatorConfig(layer), {
    index: effectiveIndex,
    count: safeCount,
    bpm,
    timeMs: shiftedMs,
    speedMultiplier: ctx.speedMultiplier,
  });
}

/**
 * Calcule les écritures DMX de toutes les couches activées, dans l'ordre du tableau.
 * Résultat : une écriture par (univers, canal), dans l'ordre de première apparition.
 */
export function composeEffectLayers(layers: EffectLayer[], ctx: EffectLayerContext): EffectLayerWrite[] {
  const out = new Map<string, EffectLayerWrite>();

  for (const layer of layers) {
    if (!layer.enabled || layer.targets.length === 0) continue;
    const count = layer.targets.length;
    const cap = layer.channel === "intensity" && layer.groupId ? ctx.groupMaxIntensity?.[layer.groupId] : undefined;

    layer.targets.forEach((target, index) => {
      if (!Number.isFinite(target.channel) || target.channel <= 0) return;
      let value = effectLayerValue(layer, index, count, ctx);
      if (layer.channel === "intensity") value = applyMaxIntensity(value, cap);

      const key = `${target.universe}:${target.channel}`;
      const previous = out.get(key);
      let next = value;
      if (layer.blend === "add" && previous) {
        next = clamp(previous.value + (value - layer.center), 0, 255);
      }
      out.set(key, { universe: target.universe, channel: target.channel, value: Math.round(next), layerId: layer.id });
    });
  }

  return [...out.values()];
}

/** Couches affectées à un pad (E1..E8). */
export function layersForPad(layers: EffectLayer[], slot: number): EffectLayer[] {
  return layers.filter((layer) => layer.padSlot === slot);
}

/** Active ou coupe toutes les couches d'un pad. Les autres couches sont inchangées. */
export function setPadLayersEnabled(layers: EffectLayer[], slot: number, enabled: boolean): EffectLayer[] {
  return layers.map((layer) => (layer.padSlot === slot ? { ...layer, enabled } : layer));
}

/** True si au moins une couche activée a une cible (le pilote doit tourner). */
export function hasActiveEffectLayers(layers: EffectLayer[]): boolean {
  return layers.some((layer) => layer.enabled && layer.targets.length > 0);
}
