import express, { Router } from "express";
import type { Server } from "socket.io";
import { updateArtNetTarget } from "../services/artnet";
import { updateSacnTarget } from "../services/sacn";
import { activateLicense, createLocalLicenseKey, getLicenseStatus } from "../services/license";
import { addSupportLog, clearSupportLogs, getSupportLogPath, getSupportLogs } from "../services/supportLog";
import {
  getSafetyState,
  setHazardArmed,
  setOperatorRole,
  validateSafetyAction,
  type HazardType,
  type OperatorRole,
} from "../services/safetyGate";
import {
  getResolumeStatus,
  setResolumeConfig,
  sendResolumeOsc,
  triggerResolumeAction,
  type ResolumeAction,
} from "../services/resolume";
import { getSyncClockState, ingestSyncClock, setSyncClockConfig, type SyncSource } from "../services/syncClock";
import { executeShowActions, type ShowActionInput } from "../services/showActions";
import { diagnoseSystem } from "../services/anomalyDetector";
import { getAllSettings, setSetting } from "../services/database";

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

// Routes système : réglages, diagnostic, support, licence, safety, Show Actions, Resolume, sync.
// Montées dans index.ts au même endroit qu'avant (après le middleware /api requireAuth).
export function createSystemRouter(io: Server): Router {
  const router = Router();

router.get("/api/settings", (_req, res) => {
  try {
    const settings = getAllSettings();
    // Mask API key values — never expose full keys over the network
    const masked: Record<string, string> = {};
    for (const [k, v] of Object.entries(settings)) {
      masked[k] =
        k.endsWith("_key") && v.length > 8
          ? v.slice(0, 4) + "*".repeat(v.length - 8) + v.slice(-4)
          : v;
    }
    res.json(masked);
  } catch {
    res.status(500).json({ error: "Erreur lecture settings" });
  }
});

router.get("/api/diagnose", async (_req, res) => {
  try {
    const result = await diagnoseSystem();
    addSupportLog("DIAGNOSE", "Diagnostic requested", result.hasAnomalies ? "warning" : "info");
    res.json(result);
  } catch (err: unknown) {
    const message = getErrorMessage(err);
    addSupportLog("DIAGNOSE", `Diagnostic failed: ${message}`, "error");
    res.status(500).json({ error: "Erreur lors du diagnostic", details: message });
  }
});

router.get("/api/support/logs", (req, res) => {
  const limit = Number(req.query.limit || 100);
  res.json({
    path: getSupportLogPath(),
    logs: getSupportLogs(Number.isFinite(limit) ? limit : 100),
  });
});

router.post("/api/support/logs/clear", (_req, res) => {
  clearSupportLogs();
  addSupportLog("SUPPORT", "Support logs cleared", "info");
  res.json({ success: true });
});

router.get("/api/support/report", async (_req, res) => {
  try {
    const diagnosis = await diagnoseSystem();
    res.json({
      generatedAt: new Date().toISOString(),
      app: "Glow Logic",
      logPath: getSupportLogPath(),
      diagnosis,
      logs: getSupportLogs(200),
    });
  } catch (err: unknown) {
    const message = getErrorMessage(err);
    addSupportLog("SUPPORT", `Support report failed: ${message}`, "error");
    res.status(500).json({ error: "Erreur rapport support", details: message });
  }
});

router.get("/api/license", (_req, res) => {
  try {
    res.json(getLicenseStatus());
  } catch (err: any) {
    addSupportLog("LICENSE", `License status failed: ${err.message}`, "error");
    res.status(500).json({ error: "Erreur statut licence", details: err.message });
  }
});

router.post("/api/license/activate", (req, res) => {
  try {
    const { key } = req.body as { key?: string };
    if (!key) return res.status(400).json({ error: "Clé de licence obligatoire" });
    res.json(activateLicense(key));
  } catch (err: any) {
    addSupportLog("LICENSE", `Activation failed: ${err.message}`, "warning");
    res.status(400).json({ error: "Activation impossible", details: err.message });
  }
});

router.post("/api/license/dev-key", (req, res) => {
  try {
    if (process.env.NODE_ENV === "production") {
      return res.status(403).json({ error: "Route disponible uniquement en développement" });
    }
    const { licenseName = "Glow Logic Dev", machineId, expiresAt } = req.body || {};
    res.json({ key: createLocalLicenseKey(String(licenseName), machineId, expiresAt) });
  } catch (err: any) {
    res.status(500).json({ error: "Erreur génération licence", details: err.message });
  }
});

router.get("/api/safety", (_req, res) => {
  try {
    res.json(getSafetyState());
  } catch (err: any) {
    addSupportLog("SAFETY", `Safety status failed: ${err.message}`, "error");
    res.status(500).json({ error: "Erreur statut safety", details: err.message });
  }
});

router.get("/api/safety/status", (_req, res) => {
  try {
    const state = getSafetyState();
    res.json({
      laserArmed: state.armed.laser,
      pyroArmed: state.armed.pyro,
      operatorRole: state.operatorRole,
      dangerousPhysicalOutputsEnabled: state.dangerousPhysicalOutputsEnabled,
    });
  } catch (err: any) {
    addSupportLog("SAFETY", `Safety compact status failed: ${err.message}`, "error");
    res.status(500).json({ error: "Erreur statut safety", details: err.message });
  }
});

router.post("/api/safety/role", (req, res) => {
  try {
    const { role } = req.body as { role?: OperatorRole };
    if (role !== "beginner" && role !== "expert" && role !== "admin") {
      return res.status(400).json({ error: "Role invalide" });
    }
    const state = setOperatorRole(role);
    io.emit("safety_status", {
      laserArmed: state.armed.laser,
      pyroArmed: state.armed.pyro,
      operatorRole: state.operatorRole,
      dangerousPhysicalOutputsEnabled: state.dangerousPhysicalOutputsEnabled,
    });
    res.json(state);
  } catch (err: any) {
    addSupportLog("SAFETY", `Role update failed: ${err.message}`, "warning");
    res.status(400).json({ error: "Role safety impossible", details: err.message });
  }
});

router.post("/api/safety/arm", (req, res) => {
  try {
    const { hazard, type, armed, state, confirmation } = req.body as {
      hazard?: HazardType;
      type?: HazardType;
      armed?: boolean;
      state?: boolean;
      confirmation?: string;
    };
    const selectedHazard = hazard || type;
    if (!selectedHazard) return res.status(400).json({ error: "Hazard obligatoire" });
    const safetyState = setHazardArmed(selectedHazard, Boolean(armed ?? state), confirmation);
    io.emit("safety_status", {
      laserArmed: safetyState.armed.laser,
      pyroArmed: safetyState.armed.pyro,
      operatorRole: safetyState.operatorRole,
      dangerousPhysicalOutputsEnabled: safetyState.dangerousPhysicalOutputsEnabled,
    });
    res.json(safetyState);
  } catch (err: any) {
    addSupportLog("SAFETY", `Arm update failed: ${err.message}`, "warning");
    res.status(403).json({ error: "Armement impossible", details: err.message });
  }
});

router.post("/api/safety/validate", (req, res) => {
  try {
    res.json(validateSafetyAction(req.body || {}));
  } catch (err: any) {
    addSupportLog("SAFETY", `Validation failed: ${err.message}`, "error");
    res.status(500).json({ error: "Validation safety impossible", details: err.message });
  }
});

async function handleShowActionsRequest(req: express.Request, res: express.Response) {
  try {
    const actions = Array.isArray(req.body?.actions)
      ? req.body.actions
      : req.body?.type
        ? [req.body]
        : [];

    if (actions.length === 0) {
      return res.status(400).json({ error: "actions obligatoire" });
    }

    const result = await executeShowActions(actions as ShowActionInput[]);
    for (const actionResult of result.results) {
      for (const update of actionResult.dmxUpdates) {
        io.emit("dmx_sync", update);
      }
    }
    if (result.results.some((actionResult) => actionResult.blocked)) {
      addSupportLog("SAFETY", "Show Action bloquee par Safety Gate", "warning", {
        ip: req.ip || req.socket.remoteAddress,
        route: req.path,
      });
      return res.status(403).json(result);
    }
    return res.status(result.ok ? 200 : 207).json(result);
  } catch (err: any) {
    addSupportLog("SHOW_ACTIONS", `Batch failed: ${err.message}`, "error");
    return res.status(500).json({ error: "Execution Show Actions impossible", details: err.message });
  }
}

router.post("/api/show-actions", handleShowActionsRequest);
router.post("/api/actions/execute", handleShowActionsRequest);

router.post("/api/settings", (req, res) => {
  try {
    const entries = req.body as Record<string, string>;
    if (typeof entries !== "object" || Array.isArray(entries)) {
      return res
        .status(400)
        .json({ error: "Body doit être un objet {key: value}" });
    }
    for (const [key, value] of Object.entries(entries)) {
      if (typeof key === "string" && typeof value === "string") {
        setSetting(key, value);
      }
    }
    // Propagate host change to Art-Net service immediately
    // artnet_host is the current key; qlc_host is accepted from older clients.
    const artnetHost = entries.artnet_host || entries.qlc_host;
    if (artnetHost) updateArtNetTarget(artnetHost);
    if (entries.sacn_host) updateSacnTarget(entries.sacn_host);
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Erreur sauvegarde settings" });
  }
});

router.get("/api/video/resolume", (_req, res) => {
  try {
    res.json(getResolumeStatus());
  } catch (err: any) {
    res.status(500).json({ error: "Erreur statut Resolume", details: err.message });
  }
});

router.post("/api/video/resolume/config", (req, res) => {
  try {
    const body = req.body || {};
    res.json(setResolumeConfig({
      enabled: Boolean(body.enabled),
      host: body.host,
      port: body.port,
      localPort: body.localPort,
    }));
  } catch (err: any) {
    res.status(500).json({ error: "Erreur configuration Resolume", details: err.message });
  }
});

router.post("/api/video/resolume/osc", (req, res) => {
  try {
    const { address, args = [] } = req.body || {};
    if (typeof address !== "string" || !address.startsWith("/")) {
      return res.status(400).json({ error: "Adresse OSC obligatoire" });
    }
    res.json(sendResolumeOsc(address, Array.isArray(args) ? args : []));
  } catch (err: any) {
    res.status(500).json({ error: "Erreur envoi OSC Resolume", details: err.message });
  }
});

router.post("/api/video/resolume/action", (req, res) => {
  try {
    const { action, payload = {} } = req.body || {};
    const allowed: ResolumeAction[] = ["play", "pause", "clip", "column", "layer_opacity", "bpm"];
    if (!allowed.includes(action)) {
      return res.status(400).json({ error: "Action Resolume invalide" });
    }
    res.json(triggerResolumeAction(action, payload));
  } catch (err: any) {
    res.status(500).json({ error: "Erreur action Resolume", details: err.message });
  }
});

router.get("/api/sync/status", (_req, res) => {
  try {
    res.json(getSyncClockState());
  } catch (err: any) {
    res.status(500).json({ error: "Erreur statut sync", details: err.message });
  }
});

router.post("/api/sync/config", (req, res) => {
  try {
    const { enabled, trustExternalBpm, source } = req.body || {};
    const state = setSyncClockConfig({
      enabled: enabled === undefined ? undefined : Boolean(enabled),
      trustExternalBpm: trustExternalBpm === undefined ? undefined : Boolean(trustExternalBpm),
      source,
    });
    io.emit("sync:status", state);
    res.json(state);
  } catch (err: any) {
    res.status(500).json({ error: "Erreur configuration sync", details: err.message });
  }
});

router.post("/api/sync/bpm", (req, res) => {
  try {
    const { bpm, phase, source = "manual", confidence = 1 } = req.body || {};
    const state = ingestSyncClock({
      bpm,
      phase,
      source: source as SyncSource,
      confidence,
    });
    io.emit("sync:bpm", state);
    res.json(state);
  } catch (err: any) {
    res.status(500).json({ error: "Erreur ingestion sync", details: err.message });
  }
});
  return router;
}
