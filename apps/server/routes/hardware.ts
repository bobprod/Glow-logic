import { Router } from "express";
import { SerialPort } from "serialport";
import type { Server } from "socket.io";
import { dmxRouter } from "../services/dmxRouter";
import { usbDmx } from "../services/usbDmx";
import { outputHealth } from "../services/outputHealth";
import { pythonDmx } from "../services/pythonDmx";
import { detectDmxPort, listDmxPortCandidates } from "../services/dmxPortDetect";
import { getNetworkAdapters, configureStaticIp, pollArtNetNodes, diagnoseUsbPort } from "../services/network";
import { getSetting, saveScene, getScenes, getSceneById, saveCueList, getCueLists, getCueListById, updateCueList, deleteScene as deleteSceneDb, deleteCueList as deleteCueListDb, } from "../services/database";

// Routes matériel et scènes/cues : USB DMX, patch, réseau, routeur DMX, flush, live, scènes, cues.
// `io` et `getDmxOutputStatus` viennent de index.ts (la route flush émet sur les sockets).
export function createHardwareRouter(io: Server, getDmxOutputStatus: () => unknown): Router {
  const router = Router();

// ── USB DMX Routes ──────────────────────────────────────────
// Même règle de reconnaissance que la détection automatique du pont (services/dmxPortDetect).
router.get("/api/dmx/ports", async (_req, res) => {
  try {
    const ports = await SerialPort.list();
    const candidats = listDmxPortCandidates(
      ports.map((p) => ({ path: p.path, vendorId: p.vendorId, manufacturer: p.manufacturer }))
    );
    const parChemin = new Map(ports.map((p) => [p.path, p]));
    res.json(candidats.map((c) => parChemin.get(c.path)));
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Diagnostic : quel port la détection choisit, et quel port le pont utilise réellement.
// Lu par l'assistant de configuration pour préselectionner le bon port.
router.get("/api/dmx/detect", async (_req, res) => {
  try {
    const configured = getSetting("python_dmx_port") || getSetting("usb_dmx_port") || "";
    const choice = await detectDmxPort(configured);
    const bridge = pythonDmx.getStatus();
    res.json({ ...choice, configured, bridgePort: bridge.port, bridgeReady: bridge.ready });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get("/api/dmx/usb-status", (_req, res) => {
  res.json(usbDmx.getStatus());
});

// Option A : la sortie USB passe par le pont Python (dmx_bridge.py, SetCommBreak).
// L'envoi USB direct depuis Node ne produit pas de signal de break fiable avec les
// dongles FTDI sous Windows : il reste désactivé sauf drapeau expérimental
// (GLOW_EXPERIMENTAL_NODE_USB=1), pour pouvoir le réévaluer plus tard (option B).
const NODE_USB_DIRECT_ENABLED = process.env.GLOW_EXPERIMENTAL_NODE_USB === "1";

router.post("/api/dmx/usb-config", (req, res) => {
  try {
    const { enabled, portPath, universe, transport } = req.body;
    if (!NODE_USB_DIRECT_ENABLED) {
      usbDmx.updateConfig(false, "", 1);
      dmxRouter.setOutputs({ usbDmx: false });
      return res.status(409).json({
        success: false,
        error: "usb_direct_disabled",
        message: "La sortie USB passe par le pont Python. Activer GLOW_EXPERIMENTAL_NODE_USB=1 pour tester l'envoi direct.",
      });
    }
    usbDmx.updateConfig(
      enabled === true || enabled === "1",
      String(portPath || ""),
      parseInt(universe || "1", 10),
      transport === "pro" ? "pro" : "open"
    );
    // Expérimental : n'active que la sortie USB directe, jamais la sortie Python
    setTimeout(() => {
      dmxRouter.setOutputs({ usbDmx: usbDmx.getStatus().connected });
    }, 500);
    res.json({ success: true, status: usbDmx.getStatus() });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── Patch table (re-patch logique→physique, univers 1) ────────
router.get("/api/patch", (_req, res) => {
  try {
    res.json({ spec: dmxRouter.getPatchSpec() });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post("/api/patch", (req, res) => {
  try {
    const spec = typeof req.body?.spec === "string" ? req.body.spec : "";
    dmxRouter.setPatch(spec);
    res.json({ spec: dmxRouter.getPatchSpec() });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── Network & Hardware Wizard Routes ──────────────────────────
router.get("/api/network/adapters", async (_req, res) => {
  try {
    const adapters = await getNetworkAdapters();
    res.json(adapters);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post("/api/network/configure", async (req, res) => {
  try {
    const { name, ip, mask } = req.body;
    if (!name || !ip || !mask) {
      return res.status(400).json({ error: "name, ip, and mask are required" });
    }
    const result = await configureStaticIp(name, ip, mask);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get("/api/network/poll", async (_req, res) => {
  try {
    const nodes = await pollArtNetNodes();
    res.json(nodes);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get("/api/network/usb-diagnose", async (req, res) => {
  try {
    const portPath = req.query.port as string;
    const result = await diagnoseUsbPort(portPath);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── DMX Router Config ─────────────────────────────────────────
router.get("/api/dmx/router", (_req, res) => {
  res.json(dmxRouter.getOutputs());
});

router.get("/api/dmx/output-status", (_req, res) => {
  res.json(getDmxOutputStatus());
});

router.post("/api/dmx/router", (req, res) => {
  try {
    dmxRouter.setOutputs(req.body);
    const outputs = dmxRouter.getOutputs();
    res.json({ success: true, outputs, outputStatus: outputHealth.getSnapshot(outputs) });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── DMX Force Flush ──────────────────────────────────────────
router.post("/api/dmx/flush", (_req, res) => {
  io.emit("dmx_flush", { timestamp: Date.now() });
  res.json({ success: true, message: "Flush broadcast sent to all clients" });
});

// ── DMX Live State ──────────────────────────────────────────
router.get("/api/dmx/live", (_req, res) => {
  const universe = 1;
  res.json({ universe, channels: dmxRouter.getLiveUniverse(universe), timestamp: Date.now() });
});

// ── Scenes API ───────────────────────────────────────────────
router.get("/api/scenes", (_req, res) => {
  try {
    const scenes = getScenes();
    res.json(scenes);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get("/api/scenes/:id", (req, res) => {
  const scene = getSceneById(parseInt(req.params.id));
  if (!scene) return res.status(404).json({ error: "Scene not found" });
  res.json(scene);
});

router.post("/api/scenes", (req, res) => {
  try {
    const { name, color, values } = req.body;
    if (!name) return res.status(400).json({ error: "Name is required" });
    const id = saveScene(name, color || "#06b6d4", values || []);
    const scene = getSceneById(id);
    res.status(201).json(scene);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.delete("/api/scenes/:id", (req, res) => {
  try {
    deleteSceneDb(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── Cue Lists API ────────────────────────────────────────────
router.get("/api/cues", (_req, res) => {
  try {
    const cueLists = getCueLists();
    res.json(cueLists);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get("/api/cues/:id", (req, res) => {
  const cueList = getCueListById(parseInt(req.params.id));
  if (!cueList) return res.status(404).json({ error: "Cue list not found" });
  res.json(cueList);
});

router.post("/api/cues", (req, res) => {
  try {
    const { name, cues } = req.body;
    if (!name) return res.status(400).json({ error: "Name is required" });
    const id = saveCueList(name, cues || []);
    const cueList = getCueListById(id);
    res.status(201).json(cueList);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.put("/api/cues/:id", (req, res) => {
  try {
    const { name, cues } = req.body;
    updateCueList(parseInt(req.params.id), name, cues || []);
    const cueList = getCueListById(parseInt(req.params.id));
    res.json(cueList);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.delete("/api/cues/:id", (req, res) => {
  try {
    deleteCueListDb(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});
  return router;
}
