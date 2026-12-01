import type { DmxUpdate } from "../services/fixtureResolver";
import { validateSafetyAction, type HazardType, type OutputMode } from "../services/safetyGate";

// ============================================================
// Union discriminée des commandes du bus + validateurs.
// Entrée brute (`ShowActionInput` historique) : { type, payload?, hazard?, outputMode?, description? }.
// Les normalisations (clamps) reprennent exactement celles de l'ancien showActions.ts.
// ============================================================

export type CommandOrigin = "manual" | "midi" | "ai" | "api" | "timeline" | "osc" | "socket";

export const DEMO_BEAM = {
  universe: 1,
  pan: 1,
  tilt: 3,
  dimmer: 6,
  strobe: 7,
  colorWheel: 8,
  gobo: 9,
  prism: 10,
};

export const RESOLUME_ACTIONS = ["play", "pause", "clip", "column", "layer_opacity", "bpm"] as const;
export type ResolumeActionName = (typeof RESOLUME_ACTIONS)[number];

const HAZARDS: HazardType[] = ["laser", "pyro", "drone", "external_api"];

export interface CommandEnvelope {
  hazard?: HazardType;
  outputMode?: OutputMode;
  description?: string;
  /** Payload brut, transmis à la Safety Gate (limites laser, geofence drone). */
  payload?: Record<string, unknown>;
}

export type CommandBody =
  | { type: "dmx.set"; universe: number; channel: number; value: number }
  | { type: "dmx.batch"; updates: DmxUpdate[] }
  | { type: "dmx.blackout"; universe: number; startChannel: number; channelCount: number }
  | { type: "fixture.action"; action: string; payload: Record<string, unknown> }
  | { type: "resolume.action"; action: ResolumeActionName; payload: Record<string, unknown> }
  | { type: "system.blackout"; active: boolean }
  | { type: "tempo.bpm"; bpm: number }
  | { type: "hazard.simulate"; hazard: HazardType; actionType: string }
  | { type: "safety.validate" };

export type Command = CommandEnvelope & CommandBody;
export type CommandType = CommandBody["type"];

/** Entrée brute acceptée par le bus (forme historique des actions). */
export interface RawCommand {
  type?: unknown;
  payload?: unknown;
  hazard?: unknown;
  outputMode?: unknown;
  description?: unknown;
}

export class CommandValidationError extends Error {}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function normalizeUpdate(item: unknown): DmxUpdate {
  const record = asRecord(item);
  return {
    universe: clampInt(record.universe, 1, Number.MAX_SAFE_INTEGER, 1),
    channel: clampInt(record.channel, 1, 512, 1),
    value: clampInt(record.value, 0, 255, 0),
  };
}

/** Détection historique : hazard explicite valide, sinon déduit du nom de l'action. */
function detectHazard(type: string, explicit: unknown): HazardType | undefined {
  if (typeof explicit === "string" && HAZARDS.includes(explicit as HazardType)) return explicit as HazardType;
  const lower = type.toLowerCase();
  if (lower.includes("laser")) return "laser";
  if (lower.includes("pyro")) return "pyro";
  if (lower.includes("drone") || lower.includes("mavlink")) return "drone";
  if (lower.includes("external")) return "external_api";
  return undefined;
}

/**
 * Valide le schéma d'une entrée brute et la transforme en Command typée.
 * Lève CommandValidationError avec le message historique en cas d'échec.
 */
export function parseCommand(raw: unknown): Command {
  const input = asRecord(raw) as RawCommand;
  const type = String(input.type ?? "").trim();
  const payload = asRecord(input.payload);
  const envelope: CommandEnvelope = {
    hazard: detectHazard(type, input.hazard),
    outputMode: input.outputMode === "physical" ? "physical" : "simulation",
    description: typeof input.description === "string" ? input.description : undefined,
    payload,
  };

  if (type === "dmx.set") {
    return {
      ...envelope,
      type,
      universe: clampInt(payload.universe, 1, Number.MAX_SAFE_INTEGER, 1),
      channel: clampInt(payload.channel, 1, 512, 1),
      value: clampInt(payload.value, 0, 255, 0),
    };
  }
  if (type === "dmx.batch") {
    const items = Array.isArray(payload.updates) ? payload.updates : [];
    return { ...envelope, type, updates: items.map(normalizeUpdate) };
  }
  if (type === "dmx.blackout") {
    return {
      ...envelope,
      type,
      universe: clampInt(payload.universe, 1, Number.MAX_SAFE_INTEGER, 1),
      startChannel: clampInt(payload.startChannel ?? payload.start, 1, 512, 1),
      channelCount: clampInt(payload.channelCount ?? payload.channels, 1, 512, 512),
    };
  }
  if (type.startsWith("fixture.")) {
    return { ...envelope, type: "fixture.action", action: type, payload };
  }
  if (type === "resolume.action") {
    if (!RESOLUME_ACTIONS.includes(payload.action as ResolumeActionName)) {
      throw new CommandValidationError("Action Resolume invalide");
    }
    return { ...envelope, type, action: payload.action as ResolumeActionName, payload };
  }
  if (type === "system.blackout") {
    return { ...envelope, type, active: Boolean(payload.active) };
  }
  if (type === "tempo.bpm") {
    return { ...envelope, type, bpm: Number(payload.bpm) };
  }
  if (type === "safety.validate") {
    return { ...envelope, type };
  }
  if (envelope.hazard) {
    return { ...envelope, type: "hazard.simulate", hazard: envelope.hazard, actionType: type };
  }
  throw new CommandValidationError(`Action inconnue: ${type}`);
}

/** Commandes exécutées sans passer par la Safety Gate (le blackout est toujours prioritaire). */
export function isPriorityCommand(command: Command): boolean {
  return command.type === "system.blackout";
}

/** Résultat de validation sécurité pour une commande à hazard (réutilisé par le bus). */
export function gateCommand(command: Command, origine: CommandOrigin) {
  return validateSafetyAction({
    hazard: command.hazard,
    outputMode: command.outputMode || "simulation",
    source: toSafetySource(origine),
    description: command.description || command.type,
    payload: command.payload,
  });
}

/** Les origines externes (osc, socket) sont traitées comme manuelles ou API, jamais comme IA. */
export function toSafetySource(origine: CommandOrigin): "manual" | "midi" | "ai" | "api" | "timeline" {
  if (origine === "osc") return "api";
  if (origine === "socket") return "manual";
  return origine;
}
