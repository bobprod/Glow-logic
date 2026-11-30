// ─────────────────────────────────────────────────────────────────────────
// effectPresets.ts — bibliothèque d'effets prêts à l'emploi (pur, sans store ni réseau).
//
// Un effet = plusieurs COUCHES. Chaque couche vise un RÔLE (rouge, dimmer, pan…) et module ce
// canal sur toutes les fixtures sélectionnées avec un oscillateur : forme, vitesse, amplitude,
// déphasage entre fixtures (chase), paquets (group) et bornes (min/max).
// `resolveEffect` traduit un effet en couches concrètes (canaux DMX absolus) pour le pilote
// d'oscillateurs, qui travaille dans l'univers 1.
// ─────────────────────────────────────────────────────────────────────────

import type { OscillatorConfig } from "./oscillatorEngine";

export type EffectRole = "red" | "green" | "blue" | "dimmer" | "pan" | "tilt" | "wheel" | "gobo";

export interface EffectLayer {
  role: EffectRole;
  config: Partial<OscillatorConfig>;
  /** Couche d'appoint (ex. dimmer à fond pour que l'effet se voie) : son absence n'est pas signalée. */
  optional?: boolean;
}

/** Dimmer maintenu à 255 : sans lui, un effet de couleur reste invisible sur une fixture éteinte. */
const FULL_DIMMER: EffectLayer = { role: "dimmer", optional: true, config: { waveform: "sine", amount: 0, center: 255 } };

export interface EffectPreset {
  id: string;
  name: string;
  description: string;
  layers: EffectLayer[];
}

/** Types de canaux (champ `type` d'un canal patché) qui répondent à chaque rôle. */
export const ROLE_TYPES: Record<EffectRole, string[]> = {
  red: ["red"],
  green: ["green"],
  blue: ["blue"],
  dimmer: ["dimmer", "intensity"],
  pan: ["pan"],
  tilt: ["tilt"],
  wheel: ["color_wheel", "color"],
  gobo: ["gobo"],
};

// Cercle rond : sur une lyre standard le pan parcourt 540° et le tilt 270°. À amplitude DMX égale,
// le pan balaierait donc deux fois plus d'angle et le cercle deviendrait une ellipse : on réduit
// l'amplitude du pan du rapport des courses (270 / 540).
export const PAN_TILT_CIRCLE_RATIO = 270 / 540;

// Spectre : trois sinus R / V / B décalés d'un tiers de cycle, puis déphasés entre fixtures.
const spectreLayer = (role: EffectRole, phase: number): EffectLayer => ({
  role,
  config: { waveform: "sine", amount: 1, center: 128, speedBars: 2, chase: 1, phase },
});

export const EFFECT_PRESETS: EffectPreset[] = [
  {
    id: "spectre",
    name: "Spectre",
    description: "Arc-en-ciel fluide : R, V et B en sinus décalés d'un tiers de cycle, relayés d'une fixture à l'autre.",
    layers: [spectreLayer("red", 0), spectreLayer("green", 1 / 3), spectreLayer("blue", 2 / 3), FULL_DIMMER],
  },
  {
    id: "poursuite",
    name: "Poursuite",
    description: "Les lyres dessinent un cercle (pan + tilt en quadrature) et s'allument une par une.",
    layers: [
      { role: "pan", config: { waveform: "sine", amount: 0.3 * PAN_TILT_CIRCLE_RATIO, center: 127, speedBars: 2, chase: 1, phase: 0 } },
      { role: "tilt", config: { waveform: "sine", amount: 0.3, center: 127, speedBars: 2, chase: 1, phase: 0.25 } },
      { role: "dimmer", config: { waveform: "square", amount: 1, center: 128, speedBars: 2, chase: 1, shape: 1 } },
    ],
  },
  {
    id: "rouge-blanc",
    name: "Rouge → Blanc",
    description: "Transition fluide du rouge vers le blanc, par paquets de 5 fixtures qui se relaient.",
    layers: [
      { role: "red", config: { waveform: "sine", amount: 0, center: 255 } },
      { role: "green", config: { waveform: "triangle", amount: 1, center: 128, speedBars: 2, chase: 1, group: 5 } },
      { role: "blue", config: { waveform: "triangle", amount: 1, center: 128, speedBars: 2, chase: 1, group: 5 } },
      FULL_DIMMER,
    ],
  },
  {
    id: "vague-dimmer",
    name: "Vague de lumière",
    description: "Une vague d'intensité qui traverse toutes les fixtures de gauche à droite.",
    layers: [{ role: "dimmer", config: { waveform: "sine", amount: 1, center: 128, speedBars: 1, chase: 1 } }],
  },
  {
    id: "cercle-lyres",
    name: "Cercle de lyres",
    description: "Toutes les lyres tournent en cercle, déphasées, avec le gobo borné pour ménager la roue.",
    layers: [
      { role: "pan", config: { waveform: "sine", amount: 0.3 * PAN_TILT_CIRCLE_RATIO, center: 127, speedBars: 4, chase: 0.5, phase: 0 } },
      { role: "tilt", config: { waveform: "sine", amount: 0.3, center: 127, speedBars: 4, chase: 0.5, phase: 0.25 } },
      { role: "gobo", config: { waveform: "triangle", amount: 1, center: 128, speedBars: 8, min: 30, max: 200 } },
      FULL_DIMMER,
    ],
  },
];

export function getEffectPreset(id: string): EffectPreset | undefined {
  return EFFECT_PRESETS.find((preset) => preset.id === id);
}

// ─── Résolution : effet + fixtures sélectionnées → couches concrètes ─────

export interface FixtureLike {
  startAddress?: number;
  start_address?: number;
  universe?: number;
  gridPosition?: { x?: number } | null;
  channels?: Array<{ channel: number; type: string }>;
}

export interface ResolvedLayer {
  role: EffectRole;
  /** Un canal DMX absolu par fixture, dans l'ordre gauche → droite du plan de feu. */
  channels: number[];
  config: Partial<OscillatorConfig>;
}

export interface ResolvedEffect {
  layers: ResolvedLayer[];
  /** Rôles de l'effet qu'aucune fixture sélectionnée ne peut jouer (couche ignorée). */
  missingRoles: EffectRole[];
  /** Fixtures ignorées car hors de l'univers 1 (le pilote d'oscillateurs n'écrit que dans l'univers 1). */
  skippedOtherUniverse: number;
}

const DRIVER_UNIVERSE = 1;

export function resolveEffect(preset: EffectPreset, fixtures: FixtureLike[]): ResolvedEffect {
  const usable = fixtures.filter((fixture) => Number(fixture.universe ?? DRIVER_UNIVERSE) === DRIVER_UNIVERSE);
  const skippedOtherUniverse = fixtures.length - usable.length;

  // Gauche → droite sur le plan de feu ; sans position, l'ordre du patch est conservé (tri stable).
  const ordered = usable
    .map((fixture, index) => ({ fixture, index }))
    .sort((a, b) => {
      const ax = a.fixture.gridPosition?.x;
      const bx = b.fixture.gridPosition?.x;
      if (typeof ax === "number" && typeof bx === "number" && ax !== bx) return ax - bx;
      return a.index - b.index;
    })
    .map((entry) => entry.fixture);

  const layers: ResolvedLayer[] = [];
  const missingRoles: EffectRole[] = [];

  for (const layer of preset.layers) {
    const types = ROLE_TYPES[layer.role];
    const channels: number[] = [];
    for (const fixture of ordered) {
      const start = Number(fixture.startAddress || fixture.start_address || 1);
      const channel = (fixture.channels || []).find((candidate) => types.includes(String(candidate.type).toLowerCase()));
      if (!channel) continue;
      const absolute = start + Number(channel.channel || 1) - 1;
      if (absolute >= 1 && absolute <= 512) channels.push(absolute);
    }
    if (channels.length === 0) {
      if (!layer.optional && !missingRoles.includes(layer.role)) missingRoles.push(layer.role);
      continue;
    }
    layers.push({ role: layer.role, channels, config: { ...layer.config } });
  }

  return { layers, missingRoles, skippedOtherUniverse };
}
