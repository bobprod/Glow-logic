// resolve.ts — traduit une recette de look en valeurs DMX, selon les projecteurs patchés.
//
// PUR : aucune API navigateur, testable sous node.
//
// Règles de sécurité :
//  - seuls les canaux de la liste WRITTEN_TYPES sont écrits (jamais reset, lampe, mode, gobo, prisme,
//    vitesse de réglage…) : une recette ne peut pas déclencher une action de maintenance du projecteur ;
//  - les familles à armer (laser, pyro, fumigène, hazer, CO₂, ventilateur) sont ignorées ;
//  - une couche sans projecteur compatible est ignorée en silence (comptée dans la couverture).

import type { DmxChannel, PatchedFixture } from "../../types/dmx";
import { fixtureFamily } from "../controlProfiles";
import { PAN_TILT_CIRCLE_RATIO } from "../effectPresets";
import { isArmingRequired } from "../fixtureCategories";
import { absChannel, channelRange, fromPercent } from "../fixtureChannels";
import type { LightRecFrame, LightRecWrite } from "../lightRec";
import type { SceneMotion } from "../sceneMotion";
import type { Capability, ColorSpec, LookRecipe, MotionShape, PositionPreset, RecipeParams, Rgb } from "./types";

// Types de canaux qu'une recette a le droit d'écrire.
export const WRITTEN_TYPES: ReadonlySet<string> = new Set([
  "dimmer", "intensity", "red", "green", "blue", "white", "amber", "uv", "pan", "tilt", "strobe",
]);

// Positions de départ des lyres. Seul « centre » est sûr ; les autres dépendent de l'installation
// (lyre au sol ou sous une structure) et seront calibrées par projecteur plus tard.
const POSITIONS: Record<PositionPreset, { pan: number; tilt: number; approximate: boolean; label: string }> = {
  centre: { pan: 0.5, tilt: 0.5, approximate: false, label: "Centre" },
  face: { pan: 0.5, tilt: 0.4, approximate: true, label: "Face" },
  public: { pan: 0.5, tilt: 0.6, approximate: true, label: "Public" },
  sol: { pan: 0.5, tilt: 0.85, approximate: true, label: "Sol" },
  plafond: { pan: 0.5, tilt: 0.15, approximate: true, label: "Plafond" },
};

// Pas des images d'un mouvement : fin pour un motif de lyre, plus large pour une teinte qui glisse.
const PATTERN_STEP_MS = 50;
const COLOR_STEP_MS = 125;

export interface ResolvedRecipe {
  // Univers 1, au même format que les pads existants.
  dmxValues: Record<number, number>;
  // Autres univers.
  dmxCommands: Array<{ universe: number; channel: number; value: number }>;
  // Partie animée (motif de lyre, arc-en-ciel, respiration), rejouée en boucle par le pad.
  motion?: SceneMotion;
  usedFixtureIds: string[];
  // Projecteurs jouables (hors familles à armer) parmi ceux fournis.
  eligibleCount: number;
  warnings: string[];
  channelCount: number;
  // Couleur représentative, « #rrggbb », pour teinter le pad.
  dominantColor: string;
}

export interface Compatibility {
  ok: boolean;
  missing: Capability[];
  eligibleCount: number;
}

const typeOf = (channel: DmxChannel): string => String(channel.type).toLowerCase();

function channelOf(fixture: PatchedFixture, types: string[]): DmxChannel | undefined {
  return (fixture.channels ?? []).find((channel) => types.includes(typeOf(channel)));
}

export function fixtureCapabilities(fixture: PatchedFixture): Capability[] {
  const caps: Capability[] = [];
  if (channelOf(fixture, ["red"]) && channelOf(fixture, ["green"]) && channelOf(fixture, ["blue"])) caps.push("rgb");
  if (channelOf(fixture, ["pan"]) && channelOf(fixture, ["tilt"])) caps.push("movement");
  if (channelOf(fixture, ["strobe"])) caps.push("strobe");
  return caps;
}

export function isEligibleFixture(fixture: PatchedFixture): boolean {
  return !isArmingRequired(fixtureFamily(fixture));
}

export function checkCompatibility(recipe: LookRecipe, fixtures: PatchedFixture[]): Compatibility {
  const eligible = fixtures.filter(isEligibleFixture);
  const missing = recipe.requires.filter(
    (capability) => !eligible.some((fixture) => fixtureCapabilities(fixture).includes(capability)),
  );
  return { ok: missing.length === 0, missing, eligibleCount: eligible.length };
}

const fixtureKey = (fixture: PatchedFixture): string => String(fixture.nodeId ?? fixture.id);

// Gauche → droite sur le plan de feu ; sans position, l'ordre du patch est conservé.
function orderLeftToRight(fixtures: PatchedFixture[]): PatchedFixture[] {
  return fixtures
    .map((fixture, index) => ({ fixture, index }))
    .sort((a, b) => {
      const ax = a.fixture.gridPosition?.x;
      const bx = b.fixture.gridPosition?.x;
      if (typeof ax === "number" && typeof bx === "number" && ax !== bx) return ax - bx;
      return a.index - b.index;
    })
    .map((entry) => entry.fixture);
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
const wrap01 = (value: number): number => ((value % 1) + 1) % 1;

// Onde triangle de -1 à 1 : -1 en 0, +1 en 0,5.
const triangle = (phase: number): number => 1 - 4 * Math.abs(wrap01(phase) - 0.5);

function shapeXY(shape: MotionShape, phase: number): [number, number] {
  const angle = phase * Math.PI * 2;
  switch (shape) {
    case "circle":
      return [Math.cos(angle), Math.sin(angle)];
    case "eight":
      return [Math.sin(angle), Math.sin(angle * 2)];
    case "line":
      return [Math.sin(angle), 0];
    case "diamond":
      return [triangle(phase + 0.25), triangle(phase)];
  }
}

function hsvToRgb(hue: number): Rgb {
  const h = wrap01(hue) * 6;
  const sector = Math.floor(h);
  const f = h - sector;
  const q = 1 - f;
  const table: Array<[number, number, number]> = [
    [1, f, 0], [q, 1, 0], [0, 1, f], [0, q, 1], [f, 0, 1], [1, 0, q],
  ];
  const [r, g, b] = table[sector % 6];
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function colorAt(spec: ColorSpec, index: number, count: number, rainbowPhase: number): Rgb {
  switch (spec.kind) {
    case "solid":
      return spec.rgb;
    case "alternate":
      return spec.rgbs[index % spec.rgbs.length];
    case "rainbow":
      return hsvToRgb(rainbowPhase + (count > 0 ? (index / count) * spec.spread : 0));
  }
}

const toHex = (rgb: Rgb): string =>
  `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;

export function recipeDominantColor(recipe: LookRecipe): string {
  const color = recipe.color;
  if (!color) return "#ffffff";
  if (color.kind === "solid") return toHex(color.rgb);
  if (color.kind === "alternate") return toHex(color.rgbs[0]);
  return toHex([255, 60, 200]);
}

type Emit = (fixture: PatchedFixture, channel: DmxChannel, percent: number) => void;

// full : tout (gradateur, couleur, blanc/ambre/UV remis à zéro) ; rgb : seulement R, V, B ; level : seulement l'intensité.
function writeColor(fixture: PatchedFixture, rgb: Rgb, level: number, emit: Emit, mode: "full" | "rgb" | "level"): void {
  const dimmer = channelOf(fixture, ["dimmer", "intensity"]);
  const scale = dimmer ? 1 : level;
  if (dimmer && mode !== "rgb") emit(fixture, dimmer, level * 100);
  if (mode === "level" && dimmer) return;
  const red = channelOf(fixture, ["red"]);
  const green = channelOf(fixture, ["green"]);
  const blue = channelOf(fixture, ["blue"]);
  if (red) emit(fixture, red, ((rgb[0] * scale) / 255) * 100);
  if (green) emit(fixture, green, ((rgb[1] * scale) / 255) * 100);
  if (blue) emit(fixture, blue, ((rgb[2] * scale) / 255) * 100);
  if (mode !== "full") return;
  // Les canaux blanc, ambre, UV ne doivent pas salir la couleur : blanc seulement pour un blanc franc.
  const nearWhite = Math.min(rgb[0], rgb[1], rgb[2]) >= 200;
  const white = channelOf(fixture, ["white"]);
  if (white) emit(fixture, white, nearWhite ? level * 100 : 0);
  const amber = channelOf(fixture, ["amber"]);
  if (amber) emit(fixture, amber, 0);
  const uv = channelOf(fixture, ["uv"]);
  if (uv) emit(fixture, uv, 0);
}

function buildMotion(
  recipe: LookRecipe,
  level: number,
  colorTargets: PatchedFixture[],
  moverTargets: PatchedFixture[],
): SceneMotion | undefined {
  const shape = recipe.mover?.shape;
  const patternSeconds = shape ? recipe.mover?.seconds ?? 6 : 0;
  const rainbow = recipe.color?.kind === "rainbow" ? recipe.color : null;
  const pulse = recipe.pulse;
  const seconds = Math.max(patternSeconds, rainbow?.seconds ?? 0, pulse?.seconds ?? 0);
  const animatedMovers = shape && moverTargets.length > 0;
  const animatedColors = (rainbow || pulse) && colorTargets.length > 0;
  if (seconds <= 0 || (!animatedMovers && !animatedColors)) return undefined;

  const durationMs = Math.round(seconds * 1000);
  const step = patternSeconds > 0 ? PATTERN_STEP_MS : COLOR_STEP_MS;
  const frameCount = Math.max(1, Math.round(durationMs / step));
  const spec = recipe.mover ?? {};
  const center = POSITIONS[spec.position ?? "centre"];
  const frames: LightRecFrame[] = [];

  for (let k = 0; k < frameCount; k += 1) {
    const offsetMs = k * step;
    const time = offsetMs / 1000;
    const writes: LightRecWrite[] = [];
    const emit: Emit = (fixture, channel, percent) => {
      const absolute = absChannel(fixture, channel);
      if (absolute < 1 || absolute > 512) return;
      writes.push({ universe: Number(fixture.universe || 1), channel: absolute, value: fromPercent(percent, channelRange(channel)) });
    };

    if (animatedMovers && shape) {
      const phase = time / patternSeconds;
      moverTargets.forEach((fixture, j) => {
        const [x, y] = shapeXY(shape, phase + (j / moverTargets.length) * (spec.spread ?? 0));
        const pan = channelOf(fixture, ["pan"]);
        const tilt = channelOf(fixture, ["tilt"]);
        if (pan) emit(fixture, pan, clamp01(center.pan + x * (spec.width ?? 0.25) * PAN_TILT_CIRCLE_RATIO) * 100);
        if (tilt) emit(fixture, tilt, clamp01(center.tilt + y * (spec.height ?? 0.25)) * 100);
      });
    }

    if (animatedColors && recipe.color) {
      const count = colorTargets.length;
      const pulseFactor = pulse ? pulse.min + (1 - pulse.min) * (0.5 - 0.5 * Math.cos((time / pulse.seconds) * Math.PI * 2)) : 1;
      colorTargets.forEach((fixture, i) => {
        const rgb = colorAt(recipe.color as ColorSpec, i, count, rainbow ? time / rainbow.seconds : 0);
        writeColor(fixture, rgb, level * pulseFactor, emit, rainbow && !pulse ? "rgb" : "level");
      });
    }

    frames.push({ offsetMs, writes });
  }

  return { durationMs, frames };
}

export function resolveRecipe(recipe: LookRecipe, params: RecipeParams, fixtures: PatchedFixture[]): ResolvedRecipe {
  const eligible = orderLeftToRight(fixtures.filter(isEligibleFixture));
  const level = clamp01((recipe.level ?? 1) * (params.intensity / 100));
  const writes = new Map<string, { universe: number; channel: number; value: number }>();
  const warnings = new Set<string>();
  const used = new Map<string, PatchedFixture>();

  const emit: Emit = (fixture, channel, percent) => {
    const absolute = absChannel(fixture, channel);
    if (absolute < 1 || absolute > 512) return;
    const universe = Number(fixture.universe || 1);
    writes.set(`${universe}:${absolute}`, { universe, channel: absolute, value: fromPercent(percent, channelRange(channel)) });
    used.set(fixtureKey(fixture), fixture);
  };

  const withCaps = (fixture: PatchedFixture, capability: Capability) => fixtureCapabilities(fixture).includes(capability);
  const colorTargets = recipe.color
    ? eligible.filter((f) => withCaps(f, "rgb") && (recipe.affects !== "movers" || withCaps(f, "movement")))
    : [];
  const moverTargets = recipe.mover ? eligible.filter((f) => withCaps(f, "movement")) : [];

  // Couleur fixe de départ (l'arc-en-ciel et la respiration sont complétés par le mouvement).
  if (recipe.color) {
    colorTargets.forEach((fixture, i) => {
      writeColor(fixture, colorAt(recipe.color as ColorSpec, i, colorTargets.length, 0), level, emit, "full");
    });
  }

  // Lyres sans couleur RVB (roue de couleurs) : faisceau blanc, la roue n'est pas calibrée.
  if (recipe.color && recipe.color.kind !== "rainbow") {
    const lightOnly = moverTargets.filter((f) => !withCaps(f, "rgb"));
    lightOnly.forEach((fixture) => {
      const dimmer = channelOf(fixture, ["dimmer", "intensity"]);
      if (dimmer) emit(fixture, dimmer, level * 100);
    });
    if (lightOnly.length > 0) {
      warnings.add("Lyres à roue de couleurs : faisceau blanc, la roue n'est pas encore calibrée.");
    }
  }

  // Position de départ des lyres.
  if (recipe.mover) {
    const position = POSITIONS[recipe.mover.position ?? "centre"];
    moverTargets.forEach((fixture) => {
      const pan = channelOf(fixture, ["pan"]);
      const tilt = channelOf(fixture, ["tilt"]);
      if (pan) emit(fixture, pan, position.pan * 100);
      if (tilt) emit(fixture, tilt, position.tilt * 100);
    });
    if (moverTargets.length > 0 && position.approximate) {
      warnings.add(`Position « ${position.label} » approximative : à régler à la main pour l'instant.`);
    }
  }

  // Strobe : réglé sur les projecteurs utilisés, remis à zéro quand la recette n'en veut pas.
  const strobe = recipe.strobe ?? 0;
  let strobeCount = 0;
  [...used.values()].forEach((fixture) => {
    const channel = channelOf(fixture, ["strobe"]);
    if (!channel) return;
    emit(fixture, channel, strobe * 100);
    strobeCount += 1;
  });
  if (strobe > 0 && strobeCount === 0) warnings.add("Aucun strobe sur les projecteurs choisis.");

  const motion = buildMotion(recipe, level, colorTargets, moverTargets);

  const dmxValues: Record<number, number> = {};
  const dmxCommands: ResolvedRecipe["dmxCommands"] = [];
  writes.forEach((write) => {
    if (write.universe === 1) dmxValues[write.channel] = write.value;
    else dmxCommands.push(write);
  });

  return {
    dmxValues,
    dmxCommands,
    ...(motion ? { motion } : {}),
    usedFixtureIds: [...used.keys()],
    eligibleCount: eligible.length,
    warnings: [...warnings],
    channelCount: writes.size,
    dominantColor: recipeDominantColor(recipe),
  };
}
