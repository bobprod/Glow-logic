import { dmxRouter } from "../services/dmxRouter";
import { fixtureResolver, type DmxUpdate } from "../services/fixtureResolver";
import { getSafetyState, validateSafetyAction, type OperatorRole } from "../services/safetyGate";
import { ingestSyncClock } from "../services/syncClock";
import { triggerResolumeAction } from "../services/resolume";
import { addSupportLog } from "../services/supportLog";
import {
  CommandValidationError,
  DEMO_BEAM,
  gateCommand,
  isPriorityCommand,
  parseCommand,
  toSafetySource,
  type Command,
  type CommandOrigin,
  type CommandType,
} from "./commands";
import { journal } from "./journal";

// ============================================================
// Bus de commandes. Ordre d'exécution, pour toute entrée :
//   1. validation du schéma (parseCommand)
//   2. contrôle du rôle (MIN_ROLE)
//   3. Safety Gate (validateSafetyAction) si la commande porte un hazard
//   4. handler (calcule les mises à jour DMX et/ou des données)
//   5. application au routeur DMX (dmxRouter.setChannel)
// Le blackout est prioritaire : il saute les étapes 2 et 3 et force l'envoi immédiat.
// ============================================================

export interface CommandResult {
  type: string;
  success: boolean;
  blocked: boolean;
  reason?: string;
  dmxUpdates: DmxUpdate[];
  data?: unknown;
}

const ROLE_RANK: Record<OperatorRole, number> = { beginner: 0, expert: 1, admin: 2 };

// Rôle minimum par type de commande. Tout ce qui est DMX / tempo / fixture reste
// accessible au débutant (comportement inchangé) ; la simulation de fonction dangereuse
// exige au moins « expert », comme la Safety Gate l'impose déjà.
const MIN_ROLE: Record<CommandType, OperatorRole> = {
  "dmx.set": "beginner",
  "dmx.batch": "beginner",
  "dmx.blackout": "beginner",
  "fixture.action": "beginner",
  "resolume.action": "beginner",
  "system.blackout": "beginner",
  "tempo.bpm": "beginner",
  "hazard.simulate": "expert",
  "safety.validate": "beginner",
};

const BEGINNER_BLOCKED_REASON = "Fonction bloquee en role debutant";

interface Outcome {
  success: boolean;
  blocked: boolean;
  reason?: string;
  dmxUpdates: DmxUpdate[];
  data?: unknown;
}

function refused(reason: string, blocked: boolean): Outcome {
  return { success: false, blocked, reason, dmxUpdates: [] };
}

function applyUpdates(updates: DmxUpdate[]) {
  for (const update of updates) {
    dmxRouter.setChannel(update.universe, update.channel, update.value);
  }
}

function fixtureAction(action: string, payload: Record<string, unknown>): DmxUpdate[] {
  const target = typeof payload.groupName === "string" && payload.groupName.trim()
    ? { groupName: payload.groupName.trim() }
    : {};
  const intOf = (value: unknown, min: number, max: number, fallback: number) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(min, Math.min(max, Math.round(parsed)));
  };

  if (action === "fixture.intensity") {
    return fixtureResolver.setAllIntensity(intOf(payload.value, 0, 255, 0), target);
  }
  if (action === "fixture.center") {
    return fixtureResolver.centerMovingHeads(target);
  }
  if (action === "fixture.color") {
    return fixtureResolver.setAllColorByName(String(payload.color || payload.name || "blanc"), target);
  }
  if (action === "fixture.strobe") {
    return fixtureResolver.setAllStrobe(intOf(payload.value, 0, 255, 0), target);
  }
  if (action === "fixture.gobo") {
    return fixtureResolver.setAllGobo(intOf(payload.index ?? payload.value, 0, 32, 0), target);
  }
  if (action === "fixture.prism") {
    return fixtureResolver.setAllPrism(intOf(payload.value, 0, 255, 0), target);
  }
  return [];
}

/** Mises à jour du blackout : fixtures patchées, sinon le gradateur du rig de démo. */
function blackoutUpdates(active: boolean): DmxUpdate[] {
  const level = active ? 0 : 255;
  const fixtureUpdates = fixtureResolver.setAllIntensity(level);
  if (fixtureUpdates.length > 0) return fixtureUpdates;
  return [{ universe: DEMO_BEAM.universe, channel: DEMO_BEAM.dimmer, value: level }];
}

function execute(command: Command, origine: CommandOrigin): Outcome {
  switch (command.type) {
    case "dmx.set":
      return { success: true, blocked: false, dmxUpdates: [{ universe: command.universe, channel: command.channel, value: command.value }] };
    case "dmx.batch":
      return { success: true, blocked: false, dmxUpdates: command.updates };
    case "dmx.blackout": {
      const endChannel = Math.min(512, command.startChannel + command.channelCount - 1);
      const updates: DmxUpdate[] = [];
      for (let channel = command.startChannel; channel <= endChannel; channel += 1) {
        updates.push({ universe: command.universe, channel, value: 0 });
      }
      return { success: true, blocked: false, dmxUpdates: updates };
    }
    case "fixture.action": {
      const updates = fixtureAction(command.action, command.payload);
      return { success: true, blocked: false, dmxUpdates: updates };
    }
    case "resolume.action":
      return { success: true, blocked: false, dmxUpdates: [], data: triggerResolumeAction(command.action, command.payload) };
    case "system.blackout":
      return { success: true, blocked: false, dmxUpdates: blackoutUpdates(command.active), data: { active: command.active } };
    case "tempo.bpm":
      return { success: true, blocked: false, dmxUpdates: [], data: ingestSyncClock({ bpm: command.bpm, source: "manual" }) };
    case "hazard.simulate":
      return {
        success: true,
        blocked: false,
        dmxUpdates: [],
        data: {
          simulated: true,
          hazard: command.hazard,
          message: "Action dangereuse conservee en simulation dans le MVP.",
        },
      };
    case "safety.validate":
      return {
        success: true,
        blocked: false,
        dmxUpdates: [],
        data: validateSafetyAction({
          hazard: command.hazard,
          outputMode: command.outputMode || "simulation",
          source: toSafetySource(origine),
          description: command.description,
          payload: command.payload,
        }),
      };
  }
}

function run(command: Command, origine: CommandOrigin): Outcome {
  if (isPriorityCommand(command)) {
    // Blackout : jamais bloqué, appliqué et envoyé immédiatement (sans attendre la boucle 25 ms).
    const outcome = execute(command, origine);
    applyUpdates(outcome.dmxUpdates);
    dmxRouter.flushNow();
    return outcome;
  }

  if (command.type !== "safety.validate") {
    const minRole = MIN_ROLE[command.type];
    if (ROLE_RANK[getSafetyState().operatorRole] < ROLE_RANK[minRole]) {
      const reason = minRole === "expert" && getSafetyState().operatorRole === "beginner"
        ? BEGINNER_BLOCKED_REASON
        : `Rôle insuffisant (requis : ${minRole})`;
      return refused(reason, true);
    }
    if (command.hazard) {
      const gate = gateCommand(command, origine);
      if (!gate.allowed) return refused(gate.reason, true);
    }
  }

  const outcome = execute(command, origine);
  applyUpdates(outcome.dmxUpdates);
  return outcome;
}

/**
 * Point d'entrée unique : exécute une commande brute émise par une origine donnée.
 * Ne lève jamais : toute erreur devient un résultat `success: false`.
 */
export function dispatch(input: unknown, origine: CommandOrigin): CommandResult {
  const rawType = typeof input === "object" && input !== null
    ? String((input as { type?: unknown }).type ?? "").trim()
    : "";

  let outcome: Outcome;
  try {
    outcome = run(parseCommand(input), origine);
  } catch (error) {
    const reason = error instanceof CommandValidationError || error instanceof Error
      ? error.message
      : String(error);
    outcome = refused(reason, false);
  }

  const dmxUpdates = outcome.dmxUpdates;
  const reason = outcome.success
    ? outcome.reason ?? (dmxUpdates.length > 0 ? `${dmxUpdates.length} canal(aux) DMX envoyes` : "Action executee")
    : outcome.reason;

  journal.record({
    origine,
    type: rawType,
    success: outcome.success,
    blocked: outcome.blocked,
    reason,
  });

  if (!outcome.success && !outcome.blocked) {
    addSupportLog("COMMAND_BUS", `Commande refusee: ${rawType}`, "error", { type: rawType, origine, message: reason });
  }

  return {
    type: rawType,
    success: outcome.success,
    blocked: outcome.blocked,
    reason,
    dmxUpdates,
    data: outcome.data,
  };
}
