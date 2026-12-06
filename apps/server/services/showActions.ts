import { dispatch, type CommandResult } from "../core/commandBus";
import type { CommandOrigin } from "../core/commands";
import type { HazardType, OutputMode } from "./safetyGate";
import { addSupportLog } from "./supportLog";

// Lot d'actions (route /api/... show) : chaque action passe par le bus de commandes.
// Le lot s'arrête à la première action bloquée par la Safety Gate (comportement historique).

export type ShowActionSource = "manual" | "midi" | "ai" | "api" | "timeline";

export interface ShowActionInput {
  type: string;
  source?: ShowActionSource;
  outputMode?: OutputMode;
  hazard?: HazardType;
  description?: string;
  payload?: Record<string, unknown>;
}

export type ShowActionResult = CommandResult;

export interface ShowActionBatchResult {
  ok: boolean;
  executedAt: string;
  results: ShowActionResult[];
}

function clampInt(value: unknown, min: number, max: number, fallback: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

/**
 * Entrée API : les univers sont bornés à 1..8 (limite publique de l'API show),
 * le reste de la normalisation est fait par le bus.
 */
function toBusInput(action: ShowActionInput): Record<string, unknown> {
  const type = String(action.type || "").trim();
  const payload: Record<string, unknown> = { ...(action.payload || {}) };
  if (type === "dmx.set" || type === "dmx.blackout") {
    payload.universe = clampInt(payload.universe, 1, 8, 1);
  }
  if (type === "dmx.batch" && Array.isArray(payload.updates)) {
    payload.updates = payload.updates.map((item) => {
      const record = typeof item === "object" && item ? item as Record<string, unknown> : {};
      return { ...record, universe: clampInt(record.universe, 1, 8, 1) };
    });
  }
  return {
    type,
    payload,
    hazard: action.hazard,
    outputMode: action.outputMode || "simulation",
    description: action.description,
  };
}

export async function executeShowActions(actions: ShowActionInput[]): Promise<ShowActionBatchResult> {
  const results: ShowActionResult[] = [];

  for (const action of actions) {
    const origine: CommandOrigin = action.source || "api";
    const result = dispatch(toBusInput(action), origine);
    results.push(result);
    if (result.blocked) break;
  }

  const ok = results.every((result) => result.success);
  addSupportLog("SHOW_ACTIONS", `Batch ${ok ? "ok" : "partial"} (${results.length} actions)`, ok ? "info" : "warning", {
    actions: results.map((result) => ({ type: result.type, success: result.success, blocked: result.blocked })),
  });
  return {
    ok,
    executedAt: new Date().toISOString(),
    results,
  };
}
